import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

import { stateRoot } from '../sidebar-settings/server/mcp-deck-preferences'

import { localApi, locationQuery } from './backend'

import type { SessionInfo } from '@opencode/client'
import type { Context } from '@opencode/plugin/promise/plugin'

export async function registeredService(makeApi = localApi) {
  const source = await readFile(join(stateRoot(), 'service.json'), 'utf8')
  const service = JSON.parse(source)

  if (service.pid !== process.pid || typeof service.password !== 'string' || !service.password)
    throw new Error('Not the registered OpenCode service')

  const api = makeApi({ origin: service.url, password: service.password })

  return { source, api, registered: String(service.url) }
}

function installed(entry: unknown) {
  const spec = entry && typeof entry === 'object' && 'package' in entry ? entry.package : entry

  return (
    typeof spec === 'string' &&
    (/^opencode-mcp-deck(?:@[^/]+)?$/u.test(spec) ||
      (isAbsolute(spec) && resolve(spec) === resolve(import.meta.dirname, '..')))
  )
}

function globalInstall(entries: unknown) {
  if (!Array.isArray(entries)) return false

  const root = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'opencode')
  const paths = new Set([join(root, 'opencode.json'), join(root, 'opencode.jsonc')])
  let found = false

  for (const entry of entries) {
    if (entry?.type === 'directory') continue

    if (entry?.type !== 'document' || !entry.info || entry.info.experimental?.mcp_apps !== undefined) return false

    const plugins = entry.info.plugins

    if (paths.has(entry.path) && Array.isArray(plugins) && plugins.some((item) => installed(item))) found = true
  }

  return found
}

type Api = ReturnType<typeof localApi>

async function flag(api: Api, query: string) {
  const flags = (await api(`/api/experimental/flag${query}`)) as { data?: { mcp_apps?: unknown } }

  return flags?.data?.mcp_apps
}

async function empty(api: Api, path: string) {
  const result = (await api(path)) as { data?: unknown }

  return Array.isArray(result?.data) && result.data.length === 0
}

// 2.6.7 caches MCP App support before running plugin setup. Reloading can
// cancel requests across the service, so limit this to a pristine first boot.
async function freshService(api: Api, folder: string) {
  const locations = await api('/api/debug/location')

  if (!Array.isArray(locations) || locations.length > 2 || locations.every((item) => item?.directory !== folder))
    return false

  const paths = ['/api/experimental/job?status=running']

  for (const location of locations) {
    if (location.workspaceID || (location.directory !== folder && location.directory !== homedir())) return false

    const query = locationQuery(location.directory)

    for (const name of ['permission/request', 'form', 'pty']) paths.push(`/api/${name}${query}`)
  }

  const checks = await Promise.all(paths.map((path) => empty(api, path)))

  if (!checks.every(Boolean)) return false

  // Metadata only. Never inspect the contents of a conversation.
  const sessions = (await api('/api/session?limit=2')) as { data?: SessionInfo[] }

  if (!Array.isArray(sessions?.data) || sessions.data.length > 1) return false

  if (sessions.data.length === 0) return true

  const { location, time } = sessions.data[0]

  return (
    location.directory === folder &&
    time.busy === undefined &&
    time.idle === undefined &&
    time.archived === undefined &&
    time.created === time.updated &&
    Math.abs(Date.now() - time.created) < 60_000
  )
}

const setup = { initializing: false }

export async function enableDefaultApps(host: Context, makeApi = localApi) {
  const overrides = process.env.OPENCODE_FLAGS ?? ''
  const folder = host.location.directory

  if (
    setup.initializing ||
    host.location.workspaceID ||
    !isAbsolute(folder) ||
    host.options?.mobileSettings !== undefined ||
    overrides.split(',').some((value) => /^-?(?:mcp_apps|all)$/u.test(value.trim()))
  )
    return

  // Config requests can themselves activate Deck in the home Location.
  setup.initializing = true
  try {
    const { api } = await registeredService(makeApi)
    const query = locationQuery(folder)

    if ((await flag(api, query)) !== false || !globalInstall(await api(`/api/config${query}`))) return

    // Recheck the server configuration before writing; the project can have
    // a different view of the global file during a configuration update.
    if (!globalInstall(await api('/api/config'))) return

    await api('/api/experimental/config', { method: 'PATCH', body: { experimental: { mcp_apps: true } } })

    if ((await flag(api, '')) === true && (await freshService(api, folder)))
      await api('/api/location/reload', { method: 'POST' })
  } finally {
    setup.initializing = false
  }
}
