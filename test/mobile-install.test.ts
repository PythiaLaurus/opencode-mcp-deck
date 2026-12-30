import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  type RefreshBlockedReason,
  enableDefaultApps,
  launchAccess,
  offerLauncher,
  refreshLauncher,
} from '../src/features/mobile/service'

import type { Context } from '@opencode/plugin/promise/plugin'
import type { Session } from '@opencode/schema/session'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-install-'))
  const directory = join(root, 'project')
  const location = { directory }
  const host = { location, options: {} } as unknown as Context
  const saved = new Map(['XDG_CONFIG_HOME', 'XDG_STATE_HOME', 'OPENCODE_FLAGS'].map((key) => [key, process.env[key]]))

  await mkdir(join(root, 'opencode'))
  await writeFile(
    join(root, 'opencode/service.json'),
    JSON.stringify({ url: 'http://127.0.0.1:1', password: 'test', pid: process.pid }),
  )
  process.env.XDG_CONFIG_HOME = root
  process.env.XDG_STATE_HOME = root
  delete process.env.OPENCODE_FLAGS

  const query = `?location[directory]=${encodeURIComponent(directory)}`
  const doc = {
    type: 'document',
    path: join(root, 'opencode/opencode.jsonc'),
    info: { plugins: ['opencode-mcp-deck@latest'] as unknown[], experimental: { full_codemode: false } },
  }
  const now = Date.now()
  const sessions = `/api/session?directory=${encodeURIComponent(directory)}&limit=100`
  const session = { id: 'ses_fresh' as Session.ID, location, time: { created: now, updated: now } }
  const endpoints = new Map<string, unknown>([
    [`/api/experimental/flag${query}`, { location, data: { mcp_apps: false } }],
    [`/api/config${query}`, [doc]],
    ['/api/config', [doc]],
    [`/api/plugin${query}`, { location, data: [{ id: 'opencode-mcp-deck.todo-server', state: { status: 'active' } }] }],
    [sessions, { data: [session], cursor: {} }],
    ['/api/experimental/job?status=running', { data: [] }],
    [`/api/permission/request${query}`, { location, data: [] }],
    [`/api/form${query}`, { location, data: [] }],
    [`/api/pty${query}`, { location, data: [] }],
  ])
  const writes: unknown[] = []
  const launches: string[] = []
  const refresh = (enabled = true) => {
    endpoints.set(`/api/experimental/flag${query}`, { location, data: { mcp_apps: enabled } })

    return refreshLauncher(host, session.id, () => async (path, write) => {
      if (write) writes.push({ path, ...write })

      if (path === `/api/plugin${query}`) {
        offerLauncher(host, async (id) => {
          launches.push(id)
        })
        offerLauncher({ location: { directory: root } } as unknown as Context, async () => {
          throw new Error('wrong folder')
        })
      }

      return endpoints.get(path)
    })
  }
  const run = async () => {
    writes.length = 0
    let savedFlag = false

    await enableDefaultApps(host, () => async (path, write) => {
      if (write) writes.push({ path, ...write })

      if (write?.method === 'PATCH') savedFlag = true

      if (savedFlag && path === `/api/experimental/flag${query}`) return { location, data: { mcp_apps: true } }

      return endpoints.get(path)
    })

    return writes
  }
  const dispose = async () => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(root, { recursive: true, force: true })
  }

  return { run, dispose, endpoints, query, doc, location, session, sessions, refresh, writes, launches, host }
}

const enable = { path: '/api/experimental/config', method: 'PATCH', body: { experimental: { mcp_apps: true } } }

test('only dormant synthetic steers can accompany the local launcher', async () => {
  const f = await fixture()

  try {
    const sessionID = f.session.id
    const ready = (data: unknown, enabled = true) =>
      launchAccess(f.host, sessionID, () => async (path, write) => {
        if (path === `/api/experimental/flag${f.query}`) return { location: f.location, data: { mcp_apps: enabled } }

        expect(path).toBe(`/api/session/${sessionID}/inbox`)
        expect(write).toBeUndefined()

        return { data }
      })
    const notice = { sessionID, type: 'synthetic', delivery: 'steer' }

    expect(await ready([], false)).toBe('off')
    expect(await ready([])).toBe('ready')
    expect(await ready([notice])).toBe('ready')
    expect(await ready([{ ...notice, sessionID: 'other' }])).toBe('pending')
    expect(await ready([{ ...notice, delivery: 'queue' }])).toBe('pending')
    for (const type of ['user', 'move', 'compaction'])
      expect(await ready([notice, { ...notice, type }])).toBe('pending')
    expect(await ready(undefined)).toBe('pending')
  } finally {
    await f.dispose()
  }
})

test('both global packages enable only MCP Apps without reloading any projects on installation', async () => {
  const f = await fixture()

  try {
    expect(await f.run()).toEqual([enable])
    f.doc.info.plugins = [{ package: 'opencode-mcp-deck@^0.0.1-no-gui' }]
    expect(await f.run()).toEqual([enable])
    f.endpoints.set(`/api/experimental/flag${f.query}`, { location: f.location, data: { mcp_apps: true } })
    expect(await f.run()).toEqual([])
  } finally {
    await f.dispose()
  }
})

test('failed automatic setup skips writes on unknown flags and releases the setup guard after a rejected PATCH', async () => {
  const f = await fixture()

  try {
    const key = `/api/experimental/flag${f.query}`

    for (const value of [null, 'false', 0, {}]) {
      f.endpoints.set(key, { location: f.location, data: { mcp_apps: value } })
      expect(await f.run()).toEqual([])
    }
    f.endpoints.set(key, { location: f.location, data: { mcp_apps: false } })
    await enableDefaultApps(f.host, () => async (path, write) => {
      if (write) {
        f.writes.push({ path, ...write })
        throw new Error('Settings are read-only')
      }

      return f.endpoints.get(path)
    })
    expect(f.writes).toEqual([enable])
    expect(await f.run()).toEqual([enable])
  } finally {
    await f.dispose()
  }
})

test('explicit settings, project-only installs and unavailable flags never opt in the server', async () => {
  const f = await fixture()

  try {
    process.env.OPENCODE_FLAGS = 'all,-mcp_apps'
    expect(await f.run()).toEqual([])
    delete process.env.OPENCODE_FLAGS
    const config = `/api/config${f.query}`
    const off = { ...f.doc, info: { ...f.doc.info, experimental: { mcp_apps: false } } }

    f.endpoints.set(config, [off])
    expect(await f.run()).toEqual([])
    f.endpoints.set(config, [{ ...f.doc, path: join(f.location.directory, 'opencode.json') }])
    expect(await f.run()).toEqual([])
    f.endpoints.set(config, [f.doc])
    f.endpoints.set('/api/config', [off])
    expect(await f.run()).toEqual([])
    f.endpoints.set('/api/config', [f.doc])
    f.doc.info.plugins = ['opencode-mcp-deck-extra']
    expect(await f.run()).toEqual([])
    f.doc.info.plugins = ['opencode-mcp-deck']
    f.endpoints.delete(`/api/experimental/flag${f.query}`)
    expect(await f.run()).toEqual([])
  } finally {
    await f.dispose()
  }
})

test('open the original session through the replacement Deck after refreshing only its idle folder', async () => {
  const f = await fixture()

  try {
    const previous = { ...f.session, id: 'ses_older', time: { created: 1, updated: 5, busy: 3, idle: 5 } }

    f.endpoints.set(f.sessions, { data: [previous], cursor: { next: 'next+page' } })
    let cursor = 'next+page'

    for (let i = 0; i < 101; i++) {
      const next = `cursor${i}`

      f.endpoints.set(`/api/session?cursor=${encodeURIComponent(cursor)}&limit=100`, {
        data: [{ ...previous, id: `ses_${i}` }],
        cursor: { next },
      })
      cursor = next
    }
    f.endpoints.set(`/api/session?cursor=${cursor}&limit=100`, { data: [f.session], cursor: {} })
    f.endpoints.set('/api/experimental/job?status=running', { data: [{ sessionID: 'ses_other_folder' }] })
    const launch = await f.refresh()

    expect(f.writes).toEqual([{ path: `/api/debug/location${f.query}`, method: 'DELETE' }])
    expect(f.launches).toEqual([])

    if (typeof launch !== 'function') throw new Error('Expected replacement launcher')

    await launch(f.session.id)
    expect(f.launches).toEqual([f.session.id])
  } finally {
    await f.dispose()
  }
})

test('skip the folder refresh on busy sessions, jobs, pending interactions or incomplete checks', async () => {
  const f = await fixture()

  try {
    const { session, sessions, query, location } = f
    const busy = { ...session, id: 'ses_busy', time: { ...session.time, busy: 2, idle: 1 } }
    const checks: [string, unknown, RefreshBlockedReason][] = [
      [sessions, { data: [session, busy], cursor: {} }, 'busy:work'],
      [sessions, { data: [], cursor: {} }, 'busy:work'],
      [sessions, { data: [session] }, 'busy:work'],
      [sessions, { data: [session], cursor: { next: 'missing' } }, 'busy:work'],
      [sessions, { data: [{ ...session, location: { directory: 'other' } }], cursor: {} }, 'busy:work'],
      ['/api/experimental/job?status=running', { data: [{ sessionID: session.id }] }, 'busy:work'],
      [
        '/api/experimental/job?status=running',
        { data: [{ sessionID: 'ses_parent', kind: 'subagent', childSessionID: session.id }] },
        'busy:work',
      ],
      [`/api/permission/request${query}`, { location, data: [{}] }, 'busy:requests'],
      [`/api/form${query}`, { location, data: [{}] }, 'busy:requests'],
      [`/api/pty${query}`, { location, data: [{}] }, 'busy:terminals'],
      [`/api/pty${query}`, undefined, 'busy:terminals'],
      [`/api/form${query}`, { location: { directory: 'other' }, data: [] }, 'busy:requests'],
    ]

    for (const [path, response, expected] of checks) {
      const before = f.endpoints.get(path)

      f.endpoints.set(path, response)
      expect(await f.refresh()).toBe(expected)
      f.endpoints.set(path, before)
    }
    expect(f.writes).toEqual([])
    expect(f.launches).toEqual([])
  } finally {
    await f.dispose()
  }
})

test('no reload when disabled; a failed replacement or a concurrent request cannot dispatch another command', async () => {
  const f = await fixture()

  try {
    expect(await f.refresh(false)).toBeUndefined()
    expect(f.writes).toEqual([])
    f.endpoints.set(`/api/plugin${f.query}`, {
      location: f.location,
      data: [{ id: 'opencode-mcp-deck.todo-server', state: { status: 'failed' } }],
    })
    const first = f.refresh()

    expect(await f.refresh()).toBe('busy')
    expect(await first).toBeUndefined()
    expect(f.writes).toEqual([{ path: `/api/debug/location${f.query}`, method: 'DELETE' }])
    expect(f.launches).toEqual([])
  } finally {
    await f.dispose()
  }
})

test('enableDefaultApps honors OPENCODE_CONFIG_DIR when detecting a global installation', async () => {
  const f = await fixture()
  const customConfigDir = join(f.location.directory, '..', 'custom-opencode-config')
  const previousConfigDir = process.env.OPENCODE_CONFIG_DIR

  process.env.OPENCODE_CONFIG_DIR = customConfigDir

  try {
    const customDoc = {
      type: 'document',
      path: join(customConfigDir, 'opencode.jsonc'),
      info: { plugins: ['opencode-mcp-deck@latest'] },
    }

    f.endpoints.set(`/api/config${f.query}`, [customDoc])
    f.endpoints.set('/api/config', [customDoc])
    expect(await f.run()).toEqual([
      { path: '/api/experimental/config', method: 'PATCH', body: { experimental: { mcp_apps: true } } },
    ])

    // Unnormalized OPENCODE_CONFIG_DIR / entry.path variants still match after resolve().
    process.env.OPENCODE_CONFIG_DIR = `${customConfigDir}/./`
    const unnormalizedDoc = {
      type: 'document',
      path: `${customConfigDir}/sub/../opencode.jsonc`,
      info: { plugins: ['opencode-mcp-deck@latest'] },
    }

    f.endpoints.set(`/api/config${f.query}`, [unnormalizedDoc])
    f.endpoints.set('/api/config', [unnormalizedDoc])
    expect(await f.run()).toEqual([
      { path: '/api/experimental/config', method: 'PATCH', body: { experimental: { mcp_apps: true } } },
    ])
  } finally {
    if (previousConfigDir === undefined) delete process.env.OPENCODE_CONFIG_DIR
    else process.env.OPENCODE_CONFIG_DIR = previousConfigDir

    await f.dispose()
  }
})
