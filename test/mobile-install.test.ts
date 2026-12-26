import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { enableDefaultApps } from '../src/features/mobile/service'

import type { Context } from '@opencode/plugin/promise/plugin'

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
  const session = { location, time: { created: now, updated: now } }
  const endpoints = new Map<string, unknown>([
    [`/api/experimental/flag${query}`, { data: { mcp_apps: false } }],
    [`/api/config${query}`, [doc]],
    ['/api/config', [doc]],
    ['/api/experimental/flag', { data: { mcp_apps: true } }],
    ['/api/debug/location', [location]],
    ['/api/session?limit=2', { data: [session] }],
    ['/api/experimental/job?status=running', { data: [] }],
    [`/api/permission/request${query}`, { data: [] }],
    [`/api/form${query}`, { data: [] }],
    [`/api/pty${query}`, { data: [] }],
  ])
  const writes: unknown[] = []
  const run = async () => {
    writes.length = 0
    await enableDefaultApps(host, () => async (path, write) => {
      if (write) writes.push({ path, ...write })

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

  return { run, dispose, endpoints, query, doc, location, session, host }
}

const enable = { path: '/api/experimental/config', method: 'PATCH', body: { experimental: { mcp_apps: true } } }
const reload = { path: '/api/location/reload', method: 'POST' }

test('both global packages enable only MCP Apps and reload a pristine service for the first command', async () => {
  const f = await fixture()

  try {
    expect(await f.run()).toEqual([enable, reload])
    f.doc.info.plugins = [{ package: 'opencode-mcp-deck@^0.0.1-no-gui' }]
    f.endpoints.set('/api/session?limit=2', { data: [] })
    expect(await f.run()).toEqual([enable, reload])
    f.endpoints.set(`/api/experimental/flag${f.query}`, { data: { mcp_apps: true } })
    expect(await f.run()).toEqual([])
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

test('keep existing work intact and skip automatic reload on a failed readback or incomplete activity checks', async () => {
  const f = await fixture()

  try {
    const sessions = '/api/session?limit=2'
    const checks: [string, unknown][] = [
      ['/api/experimental/flag', { data: { mcp_apps: false } }],
      ['/api/debug/location', [f.location, { directory: join(f.location.directory, 'other') }]],
      [sessions, { data: [f.session, f.session] }],
      [sessions, { data: [{ ...f.session, time: { ...f.session.time, busy: Date.now() } }] }],
      [sessions, { data: [{ ...f.session, time: { created: 1, updated: 1 } }] }],
      ['/api/experimental/job?status=running', { data: [{}] }],
      [`/api/permission/request${f.query}`, { data: [{}] }],
      [`/api/form${f.query}`, { data: [{}] }],
      [`/api/pty${f.query}`, { data: [{}] }],
      [`/api/pty${f.query}`, undefined],
    ]

    for (const [path, response] of checks) {
      const before = f.endpoints.get(path)

      f.endpoints.set(path, response)
      expect(await f.run()).toEqual([enable])
      f.endpoints.set(path, before)
    }
  } finally {
    await f.dispose()
  }
})
