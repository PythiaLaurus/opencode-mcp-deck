import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { SERVER_PLUGIN_ID } from '../../shared/config/plugin-identity'
import { opencodeConfigRoot } from '../../shared/lib/xdg'
import { readRegisteredService } from '../sidebar-settings/server/registered-service'

import { localApi, locationQuery } from './backend'

import type { JobInfo, PluginListOutput, SessionInboxInfo, SessionsResponse } from '@opencode/client'
import type { Context } from '@opencode/plugin/promise/plugin'
import type { Session } from '@opencode/schema/session'

export async function registeredService(makeApi = localApi) {
  const { source, url, password } = await readRegisteredService()
  const api = makeApi({ origin: url, password })

  return { source, api, registered: url }
}

function normalizePath(path: string) {
  const resolved = resolve(path)

  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function installed(entry: unknown) {
  const spec = entry && typeof entry === 'object' && 'package' in entry ? entry.package : entry

  return (
    typeof spec === 'string' &&
    (/^opencode-mcp-deck(?:@[^/]+)?$/u.test(spec) ||
      (isAbsolute(spec) && normalizePath(spec) === normalizePath(resolve(import.meta.dirname, '..'))))
  )
}

function globalInstall(entries: unknown) {
  if (!Array.isArray(entries)) return false

  const root = opencodeConfigRoot()
  const paths = new Set([normalizePath(join(root, 'opencode.json')), normalizePath(join(root, 'opencode.jsonc'))])
  let found = false

  for (const entry of entries) {
    if (entry?.type === 'directory') continue

    if (entry?.type !== 'document' || !entry.info || entry.info.experimental?.mcp_apps !== undefined) return false

    const plugins = entry.info.plugins

    if (
      typeof entry.path === 'string' &&
      paths.has(normalizePath(entry.path)) &&
      Array.isArray(plugins) &&
      plugins.some((item) => installed(item))
    )
      found = true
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

  while (true) {
    const page = (await api(path)) as SessionsResponse

    if (!Array.isArray(page?.data) || !page.cursor) return false

    for (const row of page.data) {
      if (!row.id || row.location.directory !== folder || running.has(row.id)) return false

      if ((row.time.busy ?? 0) > (row.time.idle ?? 0)) return false

      if (row.id === session) found = true
    }

    const cursor = page.cursor.next

    if (!cursor) return found

    if (typeof cursor !== 'string' || page.data.length === 0) return false

    if (seen.has(cursor)) return false

    seen.add(cursor)
    path = `/api/session?cursor=${encodeURIComponent(cursor)}&limit=100`
  }
}

const waiting = new Map<string, Pending | null>()

export function offerLauncher(host: Context, launch: Launch) {
  const pending = waiting.get(host.location.directory)

  if (pending && !host.location.workspaceID) pending.launch = launch
}

function isFatalHttpStatus(error: unknown) {
  return (
    error instanceof Error &&
    'status' in error &&
    typeof error.status === 'number' &&
    (error.status === 401 || error.status === 403 || error.status === 404 || error.status === 410)
  )
}

async function replacement(api: Api, folder: string, pending: Pending) {
  const query = locationQuery(folder)

  // A registry read boots the new Location. Setup returns before OpenCode
  // publishes its transforms, so wait for the active state before launching.
  for (let i = 0; i < 80; i++) {
    let result: PluginListOutput

    try {
      result = (await api(`/api/plugin${query}`)) as PluginListOutput
    } catch (error) {
      if (isFatalHttpStatus(error)) throw error

      await delay(50)
      continue
    }

    if (result.location.directory !== folder) return

    const plugin = result.data.find((item) => item.id === SERVER_PLUGIN_ID)

    if (plugin?.state.status === 'failed') return

    if (pending.launch && plugin?.state.status === 'active') return pending.launch

    await delay(50)
  }

  throw new Error('MCP Deck activation timed out')
}

export type RefreshBlockedReason = 'busy' | 'busy:work' | 'busy:requests' | 'busy:terminals'

// 2.6.7 constructs the MCP service before it starts plugins. Refresh only the
// requesting Location when its effective flag and actual negotiation disagree.
// Hand the invocation directly to Deck, never to another plugin's /deck.
export async function refreshLauncher(
  host: Context,
  session: Session.ID,
  makeApi = localApi,
): Promise<Launch | RefreshBlockedReason | undefined> {
  const folder = host.location.directory

  if (host.location.workspaceID || !isAbsolute(folder)) return

  if (waiting.has(folder)) return 'busy'

  waiting.set(folder, null)
  try {
    const { api } = await registeredService(makeApi)

    if ((await flag(api, folder)) !== true) return

    if (!(await sessionsIdle(api, folder, session))) return 'busy:work'

    const [noPermissions, noForms, noTerminals] = await Promise.all(
      ['permission/request', 'form', 'pty'].map((name) => empty(api, folder, name)),
    )

    if (!noPermissions || !noForms) return 'busy:requests'

    if (!noTerminals) return 'busy:terminals'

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
      try {
        if ((await flag(api, folder)) !== false) return
      } catch (error) {
        if (isFatalHttpStatus(error)) return
      }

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
