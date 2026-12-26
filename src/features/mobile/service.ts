import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { SERVER_PLUGIN_ID } from '../../shared/config/plugin-identity'
import { stateRoot } from '../sidebar-settings/server/mcp-deck-preferences'

import { localApi, locationQuery } from './backend'

import type { JobInfo, PluginListOutput, SessionInboxInfo, SessionsResponse } from '@opencode/client'
import type { Context } from '@opencode/plugin/promise/plugin'
import type { Session } from '@opencode/schema/session'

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
type Launch = (session: Session.ID) => Promise<void>
type Pending = { launch?: Launch }

// OpenCode admits shell results as dormant steers. A queued /deck would
// first wake those results on the selected model. Only join synthetic steers;
// leave queued requests, compaction and moves untouched.
export async function launchAccess(host: Context, session: Session.ID, makeApi = localApi) {
  const service = await registeredService(makeApi).catch(() => null)

  // Standalone hosts do not expose the registered service's inbox.
  if (!service) return 'ready'

  // A previously negotiated connection can outlive a manual opt-out.
  if (!host.location.workspaceID && (await flag(service.api, host.location.directory)) === false) return 'off'

  const inbox = (await service.api(`/api/session/${encodeURIComponent(session)}/inbox`)) as {
    data: SessionInboxInfo[]
  }

  if (!Array.isArray(inbox?.data)) return 'pending'

  const safe = inbox.data.every(
    (item) => item.sessionID === session && item.type === 'synthetic' && item.delivery === 'steer',
  )

  return safe ? 'ready' : 'pending'
}

async function flag(api: Api, folder: string) {
  // The host may retire its experimental switch while keeping MCP Apps.
  // Only a boolean can authorize a config change or a Location refresh.
  const flags = (await api(`/api/experimental/flag${locationQuery(folder)}`).catch((error: unknown) => {
    if (error instanceof Error && 'status' in error && (error.status === 404 || error.status === 410)) return

    throw error
  })) as
    | {
        location?: { directory: string }
        data?: { mcp_apps?: unknown }
      }
    | undefined

  const enabled = flags?.data?.mcp_apps

  return flags?.location?.directory === folder && typeof enabled === 'boolean' ? enabled : undefined
}

async function empty(api: Api, folder: string, name: string) {
  const result = (await api(`/api/${name}${locationQuery(folder)}`)) as {
    location?: { directory: string }
    data?: unknown
  }

  return result?.location?.directory === folder && Array.isArray(result.data) && result.data.length === 0
}

// History can span many pages. Only use session metadata for this folder;
// even old sessions may still be running or own a background job.
async function sessionsIdle(api: Api, folder: string, session: Session.ID) {
  const jobs = (await api('/api/experimental/job?status=running')) as { data: JobInfo[] }

  if (!Array.isArray(jobs?.data)) return false

  const running = new Set<string>()

  for (const job of jobs.data) {
    if (!job.sessionID) return false

    running.add(job.sessionID)

    if ('childSessionID' in job) running.add(job.childSessionID)
  }

  let path = `/api/session?directory=${encodeURIComponent(folder)}&limit=100`
  let found = false
  const seen = new Set<string>()

  while (seen.size < 100) {
    const page = (await api(path)) as SessionsResponse

    if (!Array.isArray(page?.data) || !page.cursor) return false

    for (const row of page.data) {
      if (!row.id || row.location.directory !== folder || running.has(row.id)) return false

      if ((row.time.busy ?? 0) > (row.time.idle ?? 0)) return false

      if (row.id === session) found = true
    }

    const cursor = page.cursor.next

    if (!cursor || page.data.length === 0) return found

    if (seen.has(cursor)) return false

    seen.add(cursor)
    path = `/api/session?cursor=${encodeURIComponent(cursor)}&limit=100`
  }

  return false
}

const waiting = new Map<string, Pending | null>()

export function offerLauncher(host: Context, launch: Launch) {
  const pending = waiting.get(host.location.directory)

  if (pending && !host.location.workspaceID) pending.launch = launch
}

async function replacement(api: Api, folder: string, pending: Pending) {
  const query = locationQuery(folder)

  // A registry read boots the new Location. Setup returns before OpenCode
  // publishes its transforms, so wait for the active state before launching.
  for (let i = 0; i < 80; i++) {
    const result = (await api(`/api/plugin${query}`)) as PluginListOutput

    if (result.location.directory !== folder) return

    const plugin = result.data.find((item) => item.id === SERVER_PLUGIN_ID)

    if (plugin?.state.status === 'failed') return

    if (pending.launch && plugin?.state.status === 'active') return pending.launch

    await delay(50)
  }

  throw new Error('MCP Deck activation timed out')
}

// 2.6.7 constructs the MCP service before it starts plugins. Refresh only the
// requesting Location when its effective flag and actual negotiation disagree.
// Hand the invocation directly to Deck, never to another plugin's /deck.
export async function refreshLauncher(host: Context, session: Session.ID, makeApi = localApi) {
  const folder = host.location.directory

  if (host.location.workspaceID || host.options?.mobileSettings !== undefined || !isAbsolute(folder)) return

  if (waiting.has(folder)) return 'busy'

  waiting.set(folder, null)
  try {
    const { api } = await registeredService(makeApi)

    if ((await flag(api, folder)) !== true) return

    if (!(await sessionsIdle(api, folder, session))) return 'busy'

    const checks = await Promise.all(['permission/request', 'form', 'pty'].map((name) => empty(api, folder, name)))

    if (!checks.every(Boolean)) return 'busy'

    const pending: Pending = {}

    waiting.set(folder, pending)
    await api(`/api/debug/location${locationQuery(folder)}`, { method: 'DELETE' })

    return await replacement(api, folder, pending)
  } finally {
    waiting.delete(folder)
  }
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

    if ((await flag(api, folder)) !== false || !globalInstall(await api(`/api/config${query}`))) return

    // Recheck the server configuration before writing; the project can have
    // a different view of the global file during a configuration update.
    if (!globalInstall(await api('/api/config'))) return

    await api('/api/experimental/config', { method: 'PATCH', body: { experimental: { mcp_apps: true } } })
    // The server default updates first; the Location can observe the change
    // slightly later. Give the configuration watcher time before registration.
    for (let attempt = 0; attempt < 10; attempt++) {
      if ((await flag(api, folder)) !== false) return

      await delay(25)
    }
  } catch {
    // Initialization is optional. A missing or read-only settings API must
    // not prevent command registration, ordinary MCP use or the Deck RPCs.
    return
  } finally {
    setup.initializing = false
  }
}
