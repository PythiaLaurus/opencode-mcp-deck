import { createHash } from 'node:crypto'
import { isAbsolute } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { desktopPresentation } from '../sidebar-settings/server/desktop'
import { readSessionPreferences } from '../sidebar-settings/server/mcp-deck-preferences'

import {
  type ReadonlyReason,
  type Row,
  SessionUnavailableError,
  changeConnection,
  localApi,
  localInventory,
  reviews,
  sanitize,
  switchable,
} from './backend'
import { registeredService } from './service'

import type { Context } from '@opencode/plugin/promise/plugin'

function matches(actual: Row[], expected: Row[]) {
  const byName = new Map(expected.map((row) => [row.name, row]))

  return (
    actual.length === expected.length &&
    actual.every((row) => {
      const item = byName.get(row.name)

      return item?.status === row.status && item.action === row.action
    })
  )
}

// The live inventory includes plugin registrations. Keep a digest of native
// definitions to invalidate a stale switch even if the name did not change.
async function configRevision(api: ReturnType<typeof localApi>, directory: string) {
  const documents = await api(`/api/config?location[directory]=${encodeURIComponent(directory)}`)

  if (!Array.isArray(documents)) throw new Error('Missing configuration')

  const revision = createHash('sha256')

  for (const document of documents) {
    if (document?.type !== 'document') continue

    const definitions = document.info?.mcp?.servers

    if (definitions === undefined) continue

    if (!definitions || typeof definitions !== 'object' || Array.isArray(definitions))
      throw new Error('Invalid MCP configuration')

    revision.update(JSON.stringify(definitions))
  }

  return revision.digest('hex')
}

async function scope(
  host: Context,
  makeApi: typeof localApi,
): Promise<{
  access: {
    source: string
    allowed: { has: typeof switchable }
    api: ReturnType<typeof localApi>
    registered: string
  } | null
  readonlyReason?: ReadonlyReason
}> {
  if (host.location.workspaceID) return { access: null, readonlyReason: 'workspace' }

  const folder = host.location.directory

  if (!isAbsolute(folder)) return { access: null, readonlyReason: 'config' }

  let service: Awaited<ReturnType<typeof registeredService>>

  try {
    service = await registeredService(makeApi)
  } catch {
    return { access: null, readonlyReason: 'unregistered' }
  }

  try {
    const revision = await configRevision(service.api, folder)

    return {
      access: {
        source: service.source + revision,
        allowed: { has: switchable },
        api: service.api,
        registered: service.registered,
      },
    }
  } catch {
    return { access: null, readonlyReason: 'config' }
  }
}

const STREAM_RETRY_DELAYS = [1000, 2000, 4000, 8000, 15_000] as const

function watchSessionLifecycle(
  host: Context,
  directory: string,
  signal: AbortSignal,
  forget: (sessionID: string) => void,
) {
  const subscribe = host.event?.subscribe

  if (typeof subscribe !== 'function') return

  void (async () => {
    let attempt = 0

    while (!signal.aborted && attempt < 10) {
      let received = false

      try {
        const stream = subscribe.call(host.event, {
          types: ['session.archived', 'session.deleted', 'session.moved'] as const,
          signal,
        })

        for await (const event of stream) {
          if (signal.aborted) return

          received = true
          attempt = 0

          if (
            event.type === 'session.archived' ||
            event.type === 'session.deleted' ||
            (event.type === 'session.moved' && event.data.location.directory !== directory)
          )
            forget(event.data.sessionID)
        }
      } catch {
        if (signal.aborted) return
      }

      if (signal.aborted) return

      const waitMs = STREAM_RETRY_DELAYS[Math.min(attempt, STREAM_RETRY_DELAYS.length - 1)]

      attempt = received ? 0 : attempt + 1
      await delay(waitMs, undefined, { signal }).catch(() => {})
    }
  })()
}

function isDefinitiveSessionMissing(error: unknown, sessionID: string) {
  if (!error || typeof error !== 'object') return false

  const info = error as { _tag?: unknown; name?: unknown; sessionID?: unknown }

  if (info._tag === 'SessionNotFoundError' || info.name === 'SessionNotFoundError')
    return info.sessionID === undefined || info.sessionID === sessionID

  return false
}

type SessionPreferencesResult = Omit<Awaited<ReturnType<typeof readSessionPreferences>>, 'serverId' | 'resolveServer'> &
  Partial<Pick<Awaited<ReturnType<typeof readSessionPreferences>>, 'serverId' | 'resolveServer'>>

export function appController(
  host: Context,
  makeApi = localApi,
  preferences: (host: Context, sessionID: string) => Promise<SessionPreferencesResult> = readSessionPreferences,
  active = () => true,
) {
  const directory = host.location.directory

  async function check(sessionID: string) {
    let session: Awaited<ReturnType<Context['session']['get']>>

    try {
      session = await host.session.get({ sessionID })
    } catch (error) {
      if (isDefinitiveSessionMissing(error, sessionID)) throw new SessionUnavailableError('Unavailable session', true)

      throw error
    }

    if (session.id === sessionID && (session.location.directory !== directory || session.time.archived != null))
      throw new SessionUnavailableError('Unavailable session', true)

    if (!active() || session.id !== sessionID) throw new SessionUnavailableError('Unavailable session', false)
  }

  async function isAlive(sessionID: string) {
    if (!active()) return true

    try {
      const session = await host.session.get({ sessionID })

      if (session.id !== sessionID) return true

      return session.location.directory === directory && session.time.archived == null
    } catch (error) {
      return !isDefinitiveSessionMissing(error, sessionID)
    }
  }

  const controller = reviews(
    directory,
    async (sessionID, verify) => {
      await check(sessionID)
      const { access, readonlyReason } = await scope(host, makeApi)
      const pref = await preferences(host, sessionID)
      const { layout, choices, remember } = pref
      const display = await desktopPresentation(host, access?.registered, layout.mcpServerGroups)
      const server = pref.resolveServer ? pref.resolveServer(display.server, access?.registered) : display.server
      const listing = await host.mcp.list()

      if (listing.location.directory !== directory) throw new Error('Location changed')

      const rows = sanitize(listing.data, access?.allowed ?? new Set<string>())

      if (verify && access) {
        const remote = await localInventory(access.api, directory, sessionID, access.allowed)

        if (!matches(remote.rows, rows)) throw new Error('Inventory changed')
      }

      return {
        rows,
        layout,
        server,
        desired: choices(server),
        name: display.name,
        language: display.language,
        ...(readonlyReason && { readonlyReason }),
        revision: createHash('sha256')
          .update(access?.source ?? '')
          .digest('hex'),
        remember:
          verify && access
            ? async (names, action) => {
                await check(sessionID)
                await remember(server, names, action)
              }
            : undefined,
        write: access
          ? async (row: Row) => {
              await check(sessionID)

              return changeConnection(access.api, directory, row)
            }
          : undefined,
      }
    },
    { isAlive },
  )

  const events = new AbortController()

  watchSessionLifecycle(host, directory, events.signal, controller.forget)

  return {
    ...controller,
    dispose() {
      events.abort()
      controller.dispose()
    },
  }
}
