import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'

import server from '../src/app/opencode-v2/server-plugin'
import { targets } from '../src/features/mobile/groups'
import { appController } from '../src/features/mobile/inventory'
import { saveDesktop } from '../src/features/sidebar-settings/server/desktop'
import { readSessionPreferences } from '../src/features/sidebar-settings/server/mcp-deck-preferences'

import type { Context } from '@opencode/plugin/promise/plugin'

const sid = 'ses_deck_test'

async function fixture(mode = 'read') {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-command-'))
  const previous = process.env.XDG_STATE_HOME
  const state = {
    directory,
    connected: false,
    archived: false,
    stale: false,
    stuck: false,
    second: false,
    failSecond: false,
    configError: false,
    failSave: false,
    extra: '',
    definitions: { example: { type: 'local', command: ['PRIVATE'] } },
    display: undefined as unknown,
  }
  const grouped = mode === 'group'
  const layout = {
    mcpServerGroups: (grouped
      ? { '["local","example"]': 'Work', '["local","second"]': 'Work/Child', '["local","other"]': 'Work/Child' }
      : {}) as Record<string, string>,
    mcpRowOrder: undefined,
    mcpServerGroupOrder: undefined,
    mcpGroupAfterRow: undefined,
  }

  if (grouped) {
    process.env.XDG_STATE_HOME = directory
    await mkdir(join(directory, 'opencode'))
    await writeFile(
      join(directory, 'opencode/service.json'),
      JSON.stringify({ url: 'http://127.0.0.1:1', password: 'PRIVATE', pid: process.pid }),
    )
  }

  const reads: string[] = [],
    writes: string[] = []
  const desired: Record<string, 'enabled' | 'disabled'> = {}
  const remembered: { server: string; names: string[]; action: string; writes: number }[] = []
  const listing = () => ({
    location: { directory },
    data: [
      { name: 'example', status: { status: state.connected ? 'connected' : 'disabled', error: 'PRIVATE' } },
      ...(state.extra ? [{ name: state.extra, status: { status: 'disabled' } }] : []),
      ...(grouped ? [{ name: 'second', status: { status: state.second ? 'connected' : 'disabled' } }] : []),
      { name: 'other', status: { status: grouped ? 'unknown' : 'failed', error: 'PRIVATE' } },
    ],
  })
  const host = {
    storage: {
      get: async () => state.display,
      set: async (_key: string, value: unknown) => {
        state.display = value
      },
    },
    options: {},
    location: { directory },
    mcp: { list: async () => listing() },
    session: {
      get: async ({ sessionID }: { sessionID: string }) => ({
        id: sessionID,
        location: { directory: state.directory },
        time: state.archived ? { archived: 1 } : {},
      }),
    },
  }
  const backend = appController(
    host as unknown as Context,
    () => async (path, write) => {
      if (write) {
        writes.push(path)

        if (path.includes('/second/')) {
          if (state.failSecond) throw new Error('PRIVATE')

          state.second = path.includes('/connect?')
        } else if (!state.stuck) state.connected = path.includes('/connect?')

        return null
      }

      reads.push(path)

      if (path.startsWith('/api/config?')) {
        if (state.configError) throw new Error('PRIVATE')

        return [{ type: 'document', info: { mcp: { servers: state.definitions } } }]
      }

      if (path.startsWith('/api/session/'))
        return { data: { id: sid, location: { directory: state.stale ? 'other' : directory }, time: {} } }

      return listing()
    },
    async () => ({
      layout: structuredClone(layout),
      choices: () => structuredClone(desired),
      async remember(key, names, action) {
        if (state.failSave) throw new Error('Preferences unavailable')

        for (const name of names) desired[name] = action === 'connect' ? 'enabled' : 'disabled'
        remembered.push({ server: key, names, action, writes: writes.length })
      },
    }),
  )
  const open = () => backend.list(sid)
  const change = (token: string, group: string, action = 'connect') => backend.change(sid, { token, group, action })
  const dispose = () => {
    if (grouped) {
      if (previous === undefined) delete process.env.XDG_STATE_HOME
      else process.env.XDG_STATE_HOME = previous
    }

    return rm(directory, { recursive: true, force: true })
  }

  return { state, desired, open, change, dispose, host: host as unknown as Context, writes, layout, reads, remembered }
}

test('a group switch connects eligible descendants once, then disconnects them', async () => {
  const f = await fixture('group')

  try {
    const data = await f.open()
    const root = data.entries[0]

    expect(root).toMatchObject({ name: 'Work', connected: 0, count: 3, changes: ['example', 'second'] })
    expect(JSON.stringify(data)).not.toContain('PRIVATE')
    const result = await f.change(data.token, root.group!)

    expect(result).toMatchObject({ verified: true, completed: 2, total: 2 })
    expect(result.entries[0]).toMatchObject({ action: 'disconnect', connected: 2 })
    const off = await f.change(result.token, root.group!, 'disconnect')

    expect(off.verified).toBe(true)
    expect(f.writes).toHaveLength(4)
    expect(f.state.connected || f.state.second).toBe(false)
  } finally {
    await f.dispose()
  }
})

test('a group remembers all writable members before switching only those that need it', async () => {
  const f = await fixture('group')

  try {
    f.state.connected = true
    const data = await f.open()

    expect(f.remembered).toEqual([])
    expect((await f.change(data.token, 'g0')).verified).toBe(true)
    expect(f.remembered).toEqual([{ server: 'local', names: ['example', 'second'], action: 'connect', writes: 0 }])
    expect(f.writes).toHaveLength(1)
    f.state.failSave = true
    await Promise.resolve(expect(f.change((await f.open()).token, 'g0', 'disconnect')).rejects.toThrow())
    expect(f.writes).toHaveLength(1)
  } finally {
    await f.dispose()
  }
})

test('a group skips enabled members and stops on a partial failure', async () => {
  const f = await fixture('group')

  try {
    f.state.connected = true
    expect((await f.open()).entries[0].changes).toEqual(['second'])
    f.state.connected = false
    f.state.failSecond = true
    const result = await f.change((await f.open()).token, 'g0')

    expect(result).toMatchObject({ verified: false, completed: 1, total: 2 })
    expect(result.entries[0]).toMatchObject({ action: 'disconnect', checked: true })
    expect(result.entries.find((row) => row.name === 'second')).toMatchObject({
      checked: true,
      result: 'failed',
      action: 'disconnect',
    })
    expect(f.writes).toHaveLength(2)
  } finally {
    await f.dispose()
  }
})

test('session, scope, inventory and saved layout are rechecked before a group change', async () => {
  type Fixture = Awaited<ReturnType<typeof fixture>>
  const changes: ((f: Fixture) => unknown)[] = [
    (f) => {
      f.desired.example = 'enabled'
    },
    (f) => {
      f.state.archived = true
    },
    (f) => {
      f.state.directory += '2'
    },
    (f) => {
      f.layout.mcpServerGroups['["local","second"]'] = 'Elsewhere'
    },
    (f) => {
      f.state.configError = true
    },
    (f) => {
      f.state.extra = 'new'
    },
    (f) => {
      f.state.stale = true
    },
  ]

  for (const change of changes) {
    const f = await fixture('group')

    try {
      const data = await f.open()

      await Promise.resolve(change(f))
      await Promise.resolve(expect(f.change(data.token, 'g0')).rejects.toThrow())
      expect(f.writes).toHaveLength(0)
      expect(f.remembered).toHaveLength(0)
    } finally {
      await f.dispose()
    }
  }
})

test('mobile uses Desktop folder persistence, including overrides and remote scopes', async () => {
  const saved = process.env.XDG_STATE_HOME
  const root = await mkdtemp(join(tmpdir(), 'deck-preferences-'))
  const f = await fixture()
  const directory = f.state.directory
  const key = JSON.stringify(['peer', directory])
  const path = join(root, 'opencode', 'opencode-mcp-deck')
  const file = join(path, 'preferences.json')
  const initial = JSON.stringify({
    global: { behavior: { persistMcp: false } },
    worktrees: { [key]: { behavior: { persistMcp: true }, mcp: { other: 'enabled' } } },
    user: { mcpServerGroups: { orbit: 'Shared' } },
  })

  try {
    process.env.XDG_STATE_HOME = root
    await mkdir(path, { recursive: true })
    await writeFile(file, initial)
    const { remember } = await readSessionPreferences(f.host, sid)

    await remember('local', ['orbit'], 'disconnect')
    expect(await readFile(file, 'utf8')).toBe(initial)
    await remember('peer', ['orbit'], 'disconnect')
    const prefs = JSON.parse(await readFile(file, 'utf8'))

    expect(prefs.worktrees[key].mcp).toEqual({ other: 'enabled', orbit: 'disabled' })
    expect(prefs.worktrees[directory]).toBeUndefined()
    const { choices } = await readSessionPreferences(f.host, sid)

    expect(choices('local')).toBeUndefined()
    expect(choices('peer')).toMatchObject({ orbit: 'disabled', other: 'enabled' })
    expect(prefs.user.mcpServerGroups).toEqual({ orbit: 'Shared' })
    prefs.global.behavior.persistMcp = true
    await writeFile(file, JSON.stringify(prefs))
    await (await readSessionPreferences(f.host, sid)).remember('local', ['orbit'], 'connect')
    expect(JSON.parse(await readFile(file, 'utf8')).worktrees[directory].mcp).toEqual({ orbit: 'enabled' })
    prefs.user.mcpServerGroups.orbit = 'Moved'
    await writeFile(file, JSON.stringify(prefs))
    await Promise.resolve(expect(remember('peer', ['orbit'], 'connect')).rejects.toThrow())
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
})

test('automatic access includes plugin registrations even without native MCP definitions', async () => {
  const saved = process.env.XDG_STATE_HOME
  const root = await mkdtemp(join(tmpdir(), 'deck-dynamic-'))
  const f = await fixture('auto')

  try {
    process.env.XDG_STATE_HOME = root
    await mkdir(join(root, 'opencode'))
    await writeFile(
      join(root, 'opencode/service.json'),
      JSON.stringify({ url: 'http://127.0.0.1:1', password: 'PRIVATE', pid: process.pid }),
    )
    Reflect.deleteProperty(f.state.definitions, 'example')
    f.state.connected = true
    f.state.extra = 'deck'
    f.layout.mcpServerGroups['["local","example"]'] = 'Dynamic'
    const data = await f.open()

    expect(data.entries.some((row) => row.name === 'deck')).toBe(false)
    expect(data.entries[0]).toMatchObject({ name: 'Dynamic', action: 'disconnect', changes: ['example'] })
    expect(data.entries[1]).toMatchObject({ name: 'example', action: 'disconnect' })
    expect((await f.change(data.token, 'g0', 'disconnect')).verified).toBe(true)
    expect(f.remembered[0].names).toEqual(['example'])
    expect(f.writes).toHaveLength(1)
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
})

test('fresh install discovers configured switches, Desktop renames, scope and language without options', async () => {
  const saved = process.env.XDG_STATE_HOME
  const root = await mkdtemp(join(tmpdir(), 'deck-auto-'))
  const dir = join(root, 'opencode')

  await mkdir(dir)
  await writeFile(
    join(dir, 'service.json'),
    JSON.stringify({ url: 'http://127.0.0.1:1', password: 'PRIVATE', pid: process.pid }),
  )
  const f = await fixture('auto')

  try {
    process.env.XDG_STATE_HOME = root
    expect(f.host.options).toEqual({})
    const initialKey = JSON.stringify(['http://127.0.0.1:1', 'example'])

    Object.assign(f.layout.mcpServerGroups, { [initialKey]: 'Initial' })
    const initial = await f.open()

    expect(initial.name).toBe(hostname())
    expect(initial.entries[0].name).toBe('Initial')
    expect(JSON.stringify(initial)).not.toContain('127.0.0.1')
    const key = 'ssh:MyMachine'
    const display = { server: key, name: 'My Server', language: 'zh' }

    await saveDesktop(f.host, display)
    Object.assign(f.layout.mcpServerGroups, { [JSON.stringify([key, 'example'])]: '团队/One' })
    const list = await f.open()

    expect(list).toMatchObject({ name: display.name, language: 'zh' })
    expect(list.entries.map((item) => item.name)).toEqual(['团队', 'One', 'example', 'My Server', 'other'])
    expect(f.reads[0]).toBe(`/api/config?location[directory]=${encodeURIComponent(f.state.directory)}`)
    expect(JSON.stringify(list)).not.toContain('PRIVATE')
    expect(JSON.stringify(list)).not.toContain(key)
    await saveDesktop(f.host, { ...display, name: 'New Server', language: 'en' })
    await Promise.resolve(expect(f.change(list.token, 'g0')).rejects.toThrow())
    const next = await f.open()

    expect(next).toMatchObject({ name: 'New Server', language: 'en' })
    f.state.definitions.example.command = ['changed']
    await Promise.resolve(expect(f.change(next.token, 'g0')).rejects.toThrow())
    expect(f.writes).toHaveLength(0)
    expect((await f.change((await f.open()).token, 'g0')).verified).toBe(true)
    for (const name of ['Example', 'Repo.文档', '../escape']) {
      f.state.extra = name
      Object.assign(f.state.definitions, { [name]: { type: 'remote' } })
      const { entries } = await f.open()

      expect(entries.find((e) => e.name === name)?.action).toBe(name === '../escape' ? undefined : 'connect')
      expect(entries.find((e) => e.name === 'example')?.action).toBe('disconnect')
    }
    f.state.configError = true
    expect((await f.open()).entries.some((e) => e.action)).toBe(false)
    f.state.configError = false
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
})
test('only the registered host process can switch live services', async () => {
  const saved = process.env.XDG_STATE_HOME
  const root = await mkdtemp(join(tmpdir(), 'deck-service-'))
  const dir = join(root, 'opencode')

  await mkdir(dir)
  const register = async (pid: number) =>
    writeFile(join(dir, 'service.json'), JSON.stringify({ url: 'http://127.0.0.1:1', password: 'PRIVATE', pid }))
  const f = await fixture('auto')

  try {
    process.env.XDG_STATE_HOME = root
    await register(process.pid)
    const first = await f.open()

    expect(first.entries.filter((v) => !v.group && v.action).map((v) => v.name)).toEqual(['example', 'other'])
    await register(process.pid + 1)
    expect((await f.open()).entries.every((e) => !e.action)).toBe(true)
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
})

test('mobile group switches only include exact server assignments, including after a reset', () => {
  const rows = [{ name: 'github', status: 'disabled', action: 'connect' as const }]
  const scoped = JSON.stringify(['local', 'github'])
  const groups: Record<string, string> = { github: 'Legacy', [scoped]: 'Tools' }
  const first = (key: string) => targets(rows, { mcpServerGroups: groups }, key, key)[0]

  expect(first('local')).toMatchObject({ name: 'Tools', automatic: false, changes: ['github'] })
  for (const key of ['wsl', 'ubuntu']) {
    expect(first(key)).toMatchObject({ name: key, automatic: true, changes: ['github'] })
  }
  delete groups[scoped]
  expect(first('local')).toMatchObject({ name: 'local', automatic: true, changes: ['github'] })
})

test('mobile lists populated groups in sidebar order, using only this server’s overrides', () => {
  const rows = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((name) => ({ name, status: 'disabled' }))
  const result = targets(
    rows,
    {
      mcpServerGroups: {
        a: 'Wrong',
        '["peer","a"]': 'Tools',
        '["peer","b"]': 'Tools',
        '["peer","c"]': 'Tools/First',
        '["peer","d"]': 'Tools/Middle',
        '["peer","e"]': '@server/peer/Media',
        f: '@server/other/Media',
        '["peer","g"]': 'tools',
        h: 'Tools',
        '["other","h"]': 'Other',
        missing: 'Absent',
      },
      mcpServerGroupOrder: { '': ['tools', 'Tools'], Tools: ['Middle', 'First'] },
      mcpRowOrder: ['["peer","b"]', '["peer","a"]'],
      mcpGroupAfterRow: { 'Tools/First': '@start', 'Tools/Middle': '["peer","b"]' },
    },
    'peer',
    '主机 A',
  )

  expect(result.map((item) => item.name)).toEqual([
    'tools',
    'g',
    'Tools',
    'First',
    'c',
    'b',
    'Middle',
    'd',
    'a',
    '主机 A',
    'f',
    'h',
    'Media',
    'e',
  ])
  expect(result[2]).toMatchObject({ connected: 0, count: 4 })
  expect(result.every((item) => item.changes.length === 0)).toBe(true)
})

test('the server heading and original MCP names follow the desktop tree after a move', () => {
  const key = 'http://127.0.0.1:43210'
  const root = `@server/${encodeURIComponent(key)}`
  const scoped = JSON.stringify([key, 'Mail_Bridge-v2'])
  const rows = [
    { name: 'Mail_Bridge-v2', status: 'connected', title: 'A different display title' },
    { name: 'orbit', status: 'connected' },
    { name: 'Repo.Tools', status: 'disabled' },
  ]
  const groups: Record<string, string> = {
    'Mail_Bridge-v2': 'Shared',
    [scoped]: `${root}/未归档`,
    [JSON.stringify([key, 'Repo.Tools'])]: 'wsl',
  }
  const show = () => targets(rows, { mcpServerGroups: groups }, key, 'wsl')

  expect(show().map((item) => [item.name, item.depth])).toEqual([
    ['wsl', 0],
    ['Repo.Tools', 1],
    ['wsl', 0],
    ['orbit', 1],
    ['未归档', 1],
    ['Mail_Bridge-v2', 2],
  ])
  groups[scoped] = 'Mail/主邮箱'
  const after = show()

  expect(after.filter((item) => item.group).map((item) => item.name)).toEqual(['Mail', '主邮箱', 'wsl', 'wsl'])
  expect(after.filter((item) => item.name === 'Mail_Bridge-v2')).toHaveLength(1)
  expect(JSON.stringify(after)).not.toContain(key)
})
test('a failed optional command leaves all desktop RPCs available and disposable', async () => {
  for (const failure of ['list', 'transform']) {
    const registered: string[] = []
    const disposed: string[] = []
    const attempts: string[] = []
    const host = {
      location: { directory: '/isolated' },
      rpc: {
        register: async ({ id }: { id: string }) => {
          registered.push(id)

          return {
            dispose: async () => {
              disposed.push(id)
            },
          }
        },
      },
      command: {
        list: async () => {
          attempts.push('list')

          if (failure === 'list') throw new Error('unavailable')

          return { data: [] }
        },
        transform: async () => {
          attempts.push('transform')
          throw new Error('unavailable')
        },
      },
      storage: { scan: async () => ({ entries: [] }), get: async () => {} },
      session: { hook: async () => ({ dispose: async () => {} }) },
      aisdk: { hook: async () => ({ dispose: async () => {} }) },
      model: { transform: async () => ({ dispose: async () => {} }) },
      mcp: { transform: Object },
    }
    const dispose = await server.setup(host as unknown as Context)

    expect(attempts).toEqual(failure === 'list' ? ['list'] : ['list', 'transform'])
    expect(registered).toEqual([
      'opencode-mcp-deck.defaults',
      'opencode-mcp-deck.preferences',
      'opencode-mcp-deck.native-config',
    ])
    expect(disposed).toEqual([])
    await dispose?.()
    expect(disposed).toEqual(registered)
  }
})

test('failed group choices remain reversible after refresh with persistence enabled', async () => {
  const f = await fixture('group')

  try {
    f.state.stuck = true
    const result = await f.change((await f.open()).token, 'g0')

    expect(result.verified).toBe(false)
    expect(f.desired).toEqual({ example: 'enabled', second: 'enabled' })
    const refreshed = await f.open()

    expect(refreshed.entries[0]).toMatchObject({ checked: true, action: 'disconnect' })
    const off = await f.change(refreshed.token, 'g0', 'disconnect')

    expect(off.verified).toBe(true)
    expect(f.desired).toEqual({ example: 'disabled', second: 'disabled' })
    expect(f.writes).toHaveLength(1)
  } finally {
    await f.dispose()
  }
})
