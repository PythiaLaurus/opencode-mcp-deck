import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'

import server from '../src/app/opencode-v2/server-plugin'
import { setupDeckCommand } from '../src/features/mobile/command'
import { targets } from '../src/features/mobile/groups'
import { mobileLabels } from '../src/features/mobile/labels'
import { saveDesktop } from '../src/features/sidebar-settings/server/desktop'

import type { Context } from '@opencode/plugin/promise/plugin'

type Form = {
  id: string
  sessionID: string
  metadata: { message: string }
  fields: {
    key: string
    type: string
    required: boolean
    custom: boolean
    title: string
    description: string
    options: { value: string; label: string; description?: string }[]
  }[]
}
type Command = { name: string; execute: (input: { sessionID: string; prompt: { text: string } }) => Promise<void> }
type Event = { type: string; data: { sessionID: string; id: string; answer: { choice: string } } }
const sid = 'ses_deck_test'

async function fixture(mode = 'read', mobileLanguage = 'en') {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-command-'))
  const file = join(directory, 'private.json')
  const state = {
    directory,
    connected: false,
    deny: '',
    archived: false,
    stale: false,
    disposed: false,
    stuck: false,
    second: false,
    failSecond: false,
    configError: false,
    reloads: 0,
    extra: '',
    definitions: { example: { type: 'local', command: ['PRIVATE'] } },
    display: undefined as unknown,
  }
  const grouped = mode === 'group'
  const layout = {
    mcpServerGroups: grouped
      ? { example: 'Work', second: 'Work/Child', other: 'Work/Child' }
      : { example: '', second: '', other: '' },
    mcpRowOrder: undefined,
    mcpServerGroupOrder: undefined,
    mcpGroupAfterRow: undefined,
  }
  const settings = async (writable: string[]) =>
    writeFile(file, JSON.stringify({ directory, writable, password: 'PRIVATE' }))

  await settings(grouped ? ['example', 'second'] : ['example'])
  const actions: string[] = [],
    writes: string[] = [],
    cancelled: string[] = [],
    reads: string[] = []
  const answers = new Map<string, string>()
  const shown: Form[] = []
  let post!: (event: Event) => void
  let registered: Command | undefined
  let created: ((form: Form) => void) | undefined
  const listing = () => ({
    location: { directory },
    data: [
      { name: 'example', status: { status: state.connected ? 'connected' : 'disabled', error: 'PRIVATE' } },
      ...(state.extra ? [{ name: state.extra, status: { status: 'disabled' } }] : []),
      ...(grouped ? [{ name: 'second', status: { status: state.second ? 'connected' : 'disabled' } }] : []),
      { name: 'other', status: { status: 'failed', error: 'PRIVATE' } },
    ],
  })
  const host = {
    storage: {
      get: async () => state.display,
      set: async (_key: string, value: unknown) => {
        state.display = value
      },
    },
    options:
      mode === 'auto'
        ? {}
        : {
            mobileLanguage,
            mobileServerName: 'Workstation',
            mobileSettings: mode === 'write' || grouped ? file : undefined,
            mobileWritable: mode === 'managed' ? ['example'] : undefined,
            deckCommand: mode !== 'disabled',
          },
    location: { directory },
    command: {
      reload: async () => {
        state.reloads++
      },
      list: async () => ({ data: mode === 'conflict' ? [{ name: 'deck' }] : [] }),
      transform: async (add: (editor: { add: (c: Command) => void }) => void) => {
        add({
          add: (c) => {
            registered = c
          },
        })

        return {
          dispose: async () => {
            state.disposed = true
          },
        }
      },
    },
    permission: {
      assert: async ({ action }: { action: string }) => {
        actions.push(action)

        if (state.deny === action) throw new Error('PRIVATE')
      },
    },
    mcp: { list: async () => listing() },
    event: {
      subscribe: ({ signal }: { signal: AbortSignal }) =>
        new ReadableStream<Event>({
          start(stream) {
            post = (e) => stream.enqueue(e)
            signal.addEventListener('abort', () => stream.close())
          },
        }),
    },
    session: {
      get: async ({ sessionID }: { sessionID: string }) => ({
        id: sessionID,
        location: { directory: state.directory },
        time: state.archived ? { archived: 1 } : {},
      }),
      form: {
        create: async (form: Form) => {
          shown.push(form)
          created?.(form)
          created = undefined

          return form
        },
        get: async ({ formID, sessionID }: { formID: string; sessionID: string }) => ({
          id: formID,
          sessionID,
          state: { status: 'answered', answer: { choice: answers.get(formID) } },
        }),
        cancel: async ({ formID }: { formID: string }) => {
          cancelled.push(formID)
        },
      },
    },
  }
  const cleanup = await setupDeckCommand(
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
    async () => structuredClone(layout),
  )
  const open = async () => {
    await registered!.execute({ sessionID: sid, prompt: { text: 'connect example' } })

    return shown.at(-1)!
  }

  function send(form: Form, choice: string, sessionID = sid, type = 'form.replied') {
    answers.set(form.id, choice)
    post({ type, data: { id: form.id, sessionID, answer: { choice: 'apply' } } })
  }
  function answer(form: Form, choice: string) {
    const next = new Promise<Form>((resolve) => {
      created = resolve
    })

    send(form, choice)

    return next
  }

  return {
    open,
    answer,
    send,
    state,
    shown,
    actions,
    reads,
    writes,
    cancelled,
    settings,
    registered,
    host: host as unknown as Context,
    layout,
    async dispose() {
      await cleanup()
      await rm(directory, { recursive: true, force: true })
    },
  }
}

test('/deck reads native status without a model, tools, HTTP or write opt-in', async () => {
  const f = await fixture()

  try {
    expect(f.registered?.name).toBe('deck')
    const form = await f.open()

    expect(form.fields[0].title).toContain('read only')
    expect(form.fields[0].options[0].label).toBe('▾ Workstation · 0/2')
    expect(form.fields[0].options[1].label).toContain('example')
    expect(form.fields[0].description).toBe(`${form.fields[0].title} · ${f.state.directory}`)
    const details = await f.answer(form, '0')

    expect(details.fields[0].title).toContain('example')
    const next = await f.answer(details, 'refresh')

    expect(next.id).not.toBe(form.id)
    expect(f.actions).toEqual(['deck_inventory', 'deck_inventory'])
    expect(f.reads).toEqual([])
    expect(f.writes).toEqual([])
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    await f.dispose()
  }
  expect(f.state.disposed).toBe(true)
  expect(f.cancelled).toEqual([f.shown.at(-1)!.id])
})

test('a matching second form plus host approval changes one reviewed server and verifies its state', async () => {
  const f = await fixture('write')

  try {
    const list = await f.open()

    f.send(list, '0', 'ses_other')
    const review = await f.answer(list, '0')

    expect(review.fields[0].title).toContain('Connect example')
    expect(f.writes).toEqual([])
    const pending = f.answer(review, 'apply')

    f.send(review, 'apply')
    const result = await pending

    expect(result.fields[0].title).toContain('Connected')
    const again = await f.answer(result, 'refresh')
    const back = await f.answer(again, '0')

    expect(back.fields[0].title).toContain('Disconnect example')
    const off = await f.answer(back, 'apply')

    expect(off.fields[0].title).toContain('Off')
    for (const screen of f.shown) {
      expect(screen.metadata).toEqual({ message: f.state.directory })
      expect(screen.fields).toHaveLength(1)
      expect(screen.fields[0]).toMatchObject({ key: 'choice', type: 'string', required: true, custom: false })
      expect(new Set(screen.fields[0].options.map((option) => option.value)).size).toBe(screen.fields[0].options.length)
    }
    expect(f.writes).toEqual(
      ['connect', 'disconnect'].map(
        (a) => `/api/experimental/mcp/example/${a}?location[directory]=${encodeURIComponent(f.state.directory)}`,
      ),
    )
    expect(f.actions).toEqual(['deck_inventory', 'deck_change', 'deck_inventory', 'deck_change'])
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    await f.dispose()
  }
})

test('fresh invocation replaces its own form, never accepting a stale or forged action', async () => {
  const f = await fixture('write')

  try {
    const first = await f.open()
    const review = await f.answer(first, '0')
    const current = await f.open()

    expect(f.cancelled).toEqual([review.id])
    f.send(review, 'apply')
    const next = await f.answer(current, '1')

    expect(next.fields[0].title).toContain('other')
    f.send(next, 'apply', sid, 'form.cancelled')
    const last = await f.open()
    const confirm = await f.answer(last, '0')

    f.send(confirm, 'close')
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(f.writes).toEqual([])
    expect(f.actions).not.toContain('deck_change')
  } finally {
    await f.dispose()
  }
})

test('permission denial, stale endpoint, changed list, revoked scope and uncertain readback fail safely', async () => {
  type Fixture = Awaited<ReturnType<typeof fixture>>
  const cases: Record<string, (f: Fixture) => void | Promise<void>> = {
    deny: (f) => {
      f.state.deny = 'deck_change'
    },
    stale: (f) => {
      f.state.stale = true
    },
    list: (f) => {
      f.state.connected = true
    },
    scope: (f) => f.settings([]),
    stuck: (f) => {
      f.state.stuck = true
    },
  }

  for (const [reason, change] of Object.entries(cases)) {
    const f = await fixture('write')

    try {
      const review = await f.answer(await f.open(), '0')

      await change(f)
      const result = await f.answer(review, 'apply')

      expect(result.fields[0].title).toContain('Unverified')
      expect(f.writes).toHaveLength(reason === 'stuck' ? 1 : 0)

      if (reason === 'deny') expect(f.reads).toEqual([])

      expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
    } finally {
      await f.dispose()
    }
  }
})

test('no form for denied, archived or moved sessions; explicit opt-out and command collisions are respected', async () => {
  const f = await fixture()

  try {
    f.state.deny = 'deck_inventory'
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    f.state.archived = true
    f.state.deny = ''
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    f.state.archived = false
    f.state.directory = 'other'
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    expect(f.shown).toEqual([])
  } finally {
    await f.dispose()
  }
  for (const mode of ['disabled', 'conflict']) {
    const other = await fixture(mode)

    expect(other.registered).toBeUndefined()
    await other.dispose()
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

    expect(initial.fields[0].title).toBe(hostname())
    expect(initial.fields[0].options[0].label).toContain('Initial')
    expect(JSON.stringify(initial)).not.toContain('127.0.0.1')
    const key = 'ssh:MyMachine'
    const display = { server: key, name: 'My Server', language: 'zh' }

    await saveDesktop(f.host, display)
    Object.assign(f.layout.mcpServerGroups, { [JSON.stringify([key, 'example'])]: '团队/One' })
    const list = await f.open()
    const labels = list.fields[0].options.map((o) => o.label)

    expect(list.fields[0].title).toBe('My Server')
    expect(list.fields[0].description).toBe(`My Server · ${f.state.directory}`)
    expect(f.state.reloads).toBe(1)
    expect(labels).toContain('▾ 团队 · 0/1 → 连接 × 1')
    expect(labels).toContain('▾ My Server · 0/1 · 只读')
    expect(f.reads[0]).toBe(`/api/config?location[directory]=${encodeURIComponent(f.state.directory)}`)
    const first = await f.answer(list, '0')

    await saveDesktop(f.host, { ...display, name: 'New Server', language: 'en' })
    const expired = await f.answer(first, 'apply')

    expect(expired.fields[0].title).toContain('0/1')
    const next = await f.answer(expired, 'refresh')

    expect(next.fields[0].title).toBe('New Server')
    expect(f.state.reloads).toBe(2)

    expect(next.fields[0].options.map((o) => o.label)).toContain('▾ New Server · 0/1 · Read only')
    const second = await f.answer(next, '0')

    f.state.definitions.example.command = ['changed']
    expect((await f.answer(second, 'apply')).fields[0].title).toContain('Unverified')
    expect(f.writes).toEqual([])
    const third = await f.answer(await f.open(), '0')

    expect((await f.answer(third, 'apply')).fields[0].title).toContain('Connected')
    expect(f.writes).toHaveLength(1)
    Object.assign(f.state.definitions, { other: { type: 'remote' } })
    const refreshed = await f.open()

    expect(refreshed.fields[0].options.map((o) => o.label)).toContain('▾ New Server · 0/1 → Disconnect × 1')
    for (const [name, expected] of [
      ['Example', 'Connect'],
      ['Repo.文档', 'Connect'],
      ['../escape', 'Read only'],
    ]) {
      f.state.extra = name
      Object.assign(f.state.definitions, { [name]: { type: 'remote' } })
      const distinct = await f.open()
      const choices = distinct.fields[0].options.map((o) => o.label.trim())

      expect(choices.find((l) => l.startsWith(`${name} · Off`))).toContain(expected)
      expect(choices).toContain('example · Connected → Disconnect')
    }
    f.state.configError = true
    expect((await f.open()).fields[0].title).toContain('read only')
    f.state.configError = false
    for (const options of [{ mobileWritable: [] }, { mobileWritable: false }, { mobileSettings: 'invalid' }]) {
      Object.assign(f.host.options, options)
      expect((await f.open()).fields[0].title).toContain('read only')
    }
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
    expect(JSON.stringify(f.shown)).not.toContain(key)
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
})

test('an explicit switch list restricts the registered service to reviewed names', async () => {
  const saved = process.env.XDG_STATE_HOME
  const root = await mkdtemp(join(tmpdir(), 'deck-service-'))
  const dir = join(root, 'opencode')

  await mkdir(dir)
  const register = async (pid: number) =>
    writeFile(join(dir, 'service.json'), JSON.stringify({ url: 'http://127.0.0.1:1', password: 'PRIVATE', pid }))
  const f = await fixture('managed')

  try {
    process.env.XDG_STATE_HOME = root
    await register(process.pid + 1)
    expect((await f.open()).fields[0].title).toContain('read only')
    await register(process.pid)
    const list = await f.open()

    expect(list.fields[0].options[1].label).toContain('Connect')
    expect(list.fields[0].options[2].label).toContain('Read only')
    const review = await f.answer(list, '0')

    await register(process.pid + 1)
    expect((await f.answer(review, 'apply')).fields[0].title).toContain('Unverified')
    expect(f.writes).toHaveLength(0)
    await register(process.pid)
    const next = await f.answer(await f.open(), '0')

    expect((await f.answer(next, 'apply')).fields[0].title).toContain('Connected')
    expect(f.writes).toHaveLength(1)
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await f.dispose()
    await rm(root, { recursive: true, force: true })
  }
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
        c: 'Tools/First',
        d: 'Tools/Middle',
        e: '@server/peer/Media',
        f: '@server/other/Media',
        g: 'tools',
        '["other","h"]': 'Other',
        missing: 'Absent',
      },
      mcpServerGroupOrder: { '': ['tools', 'Tools'], Tools: ['Middle', 'First'] },
      mcpRowOrder: ['["peer","b"]', '["peer","a"]'],
      mcpGroupAfterRow: { 'Tools/First': '@start', 'Tools/Middle': '["peer","b"]' },
    },
    'peer',
    mobileLabels('zh-CN'),
    '主机 A',
  )

  expect(result.map((item) => item.group ?? rows[Number(item.value)].name)).toEqual([
    'tools',
    'g',
    'Tools',
    'Tools/First',
    'c',
    'b',
    'Tools/Middle',
    'd',
    'a',
    '主机 A',
    'f',
    'h',
    '主机 A/Media',
    'e',
  ])
  expect(result[2].label).toContain('0/4')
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
  const groups: Record<string, string> = { 'Mail_Bridge-v2': 'Shared', [scoped]: `${root}/未归档`, 'Repo.Tools': 'wsl' }
  const show = () => targets(rows, { mcpServerGroups: groups }, key, mobileLabels('zh'), 'wsl')

  expect(show().map((item) => item.label)).toEqual([
    '▾ wsl · 0/1',
    '\u{3000}\u{3000}\u{3000}Repo.Tools · 已关闭',
    '▾ wsl · 2/2',
    '\u{3000}\u{3000}\u{3000}orbit · 已连接',
    '\u{3000}\u{3000}▾ 未归档 · 1/1',
    '\u{3000}\u{3000}\u{3000}\u{3000}\u{3000}Mail_Bridge-v2 · 已连接',
  ])
  groups[scoped] = 'Mail/主邮箱'
  const after = show()

  expect(after.filter((item) => item.group).map((item) => item.group)).toEqual(['Mail', 'Mail/主邮箱', 'wsl', 'wsl'])
  expect(after.filter((item) => item.label.includes('Mail_Bridge-v2'))).toHaveLength(1)
  expect(after.find((item) => item.value === '0')?.label).toContain('Mail_Bridge-v2')
  expect(JSON.stringify(after)).not.toContain(key)
})

test('Chinese /deck keeps nested rows, actions and read-only indicators in one label', async () => {
  const f = await fixture('group', 'zh-CN')

  try {
    const list = await f.open()
    const options = list.fields[0].options

    expect(options.map((option) => option.label)).toEqual([
      '▾ Work · 0/3 → 连接 × 2',
      '\u{3000}\u{3000}\u{3000}example · 已关闭 → 连接',
      '\u{3000}\u{3000}▾ Child · 0/2 → 连接 × 1',
      '\u{3000}\u{3000}\u{3000}\u{3000}\u{3000}other · 连接失败 · 只读',
      '\u{3000}\u{3000}\u{3000}\u{3000}\u{3000}second · 已关闭 → 连接',
      '刷新',
      '关闭',
    ])
    const review = await f.answer(list, 'g0')

    expect(review.fields[0].options[1].label).toBe('确认连接 example, second')
    expect(review.fields[0].description).toContain('影响本目录所有会话')
    const result = await f.answer(review, 'apply')

    expect(result.fields[0].title).toBe('Work · 2/2 · 已连接')
    const refreshed = await f.answer(result, 'refresh')

    expect(refreshed.fields[0].options[1].label).toBe('\u{3000}\u{3000}\u{3000}example · 已连接 → 断开')
    for (const form of f.shown) {
      const field = form.fields[0]

      expect(field.description).toBe(`${field.title} · ${f.state.directory}`)
      for (const option of field.options) {
        expect(option).not.toHaveProperty('description')
        expect(option.label).not.toMatch(/[\r\n]|Connect|Disconnect|Close|Refresh|Read only|Off/u)
      }
    }
  } finally {
    await f.dispose()
  }
})

test('a group connects eligible descendants once, then disconnects only enabled writable members', async () => {
  const f = await fixture('group')

  try {
    const list = await f.open()

    expect(list.fields[0].options[0]).toMatchObject({
      value: 'g0',
      label: '▾ Work · 0/3 → Connect × 2',
    })
    const review = await f.answer(list, 'g0')

    expect(review.fields[0].options.find((o) => o.value === 'apply')?.label).toContain('example, second')
    expect(JSON.stringify(review)).not.toContain('other')
    const back = await f.answer(review, 'refresh')

    expect(f.writes).toHaveLength(0)
    const confirm = await f.answer(back, 'g0')
    const pending = f.answer(confirm, 'apply')

    f.send(confirm, 'apply')
    const result = await pending

    expect(result.fields[0].title).toContain('2/2 · Connected')
    const updated = await f.answer(result, 'refresh')

    expect(updated.fields[0].options[0].label).toContain('2/3')
    const off = await f.answer(updated, 'g0')

    expect(off.fields[0].title).toContain('Disconnect Work')
    expect((await f.answer(off, 'apply')).fields[0].title).toContain('2/2 · Off')
    expect(f.writes.map((path) => path.split('?', 1)[0])).toEqual(
      ['example/connect', 'second/connect', 'example/disconnect', 'second/disconnect'].map(
        (part) => `/api/experimental/mcp/${part}`,
      ),
    )
    expect(f.actions.filter((a) => a === 'deck_change')).toHaveLength(2)
  } finally {
    await f.dispose()
  }
})

test('mixed groups leave connected members alone and stop when membership or readback changes', async () => {
  const f = await fixture('group')

  try {
    f.state.connected = true
    const mixed = await f.answer(await f.open(), 'g0')

    expect(mixed.fields[0].options[1].label).toContain('Connect second')
    expect(mixed.fields[0].options[1].label).not.toContain('example')
    f.layout.mcpServerGroups.second = 'Moved'
    expect((await f.answer(mixed, 'apply')).fields[0].title).toContain('0/1')
    expect(f.writes).toHaveLength(0)
    f.state.connected = false
    f.layout.mcpServerGroups.second = 'Work/Child'
    f.state.failSecond = true
    const review = await f.answer(await f.open(), 'g0')
    const partial = await f.answer(review, 'apply')

    expect(partial.fields[0].title).toContain('1/2')
    expect(partial.fields[0].title).toContain('Unverified')
    expect(f.writes).toHaveLength(2)
    expect(f.state.connected).toBe(true)
    expect(f.state.second).toBe(false)
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    await f.dispose()
  }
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
      session: { form: { create: Object, get: Object, cancel: Object } },
      event: { subscribe: Object },
      permission: { assert: Object },
      mcp: { list: Object },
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
