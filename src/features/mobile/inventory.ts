import { createHash } from 'node:crypto'
import { isAbsolute } from 'node:path'

import { desktopPresentation } from '../sidebar-settings/server/desktop'
import { readSessionPreferences } from '../sidebar-settings/server/mcp-deck-preferences'

import { changeConnection, localApi, localInventory, reviews, sanitize, switchable } from './backend'
import { registeredService } from './service'

import type { Row } from './backend'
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

async function scope(host: Context, makeApi: typeof localApi) {
  if (host.location.workspaceID) return null

  const folder = host.location.directory

  if (!isAbsolute(folder)) return null

  try {
    const { source, api, registered } = await registeredService(makeApi)
    const revision = await configRevision(api, folder)

    return { source: source + revision, allowed: { has: switchable }, api, registered }
  } catch {
    return null
  }
}

export function appController(
  host: Context,
  makeApi = localApi,
  preferences = readSessionPreferences,
  active = () => true,
) {
  const directory = host.location.directory

  async function check(sessionID: string) {
    const session = await host.session.get({ sessionID })

    if (
      !active() ||
      session.id !== sessionID ||
      session.location.directory !== directory ||
      session.time.archived != null
    )
      throw new Error('Unavailable session')
  }

  return reviews(directory, async (sessionID, verify) => {
    await check(sessionID)
    const access = await scope(host, makeApi)
    const { layout, choices, remember } = await preferences(host, sessionID)
    const display = await desktopPresentation(host, access?.registered, layout.mcpServerGroups)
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
      server: display.server,
      desired: choices(display.server),
      name: display.name,
      language: display.language,
      revision: createHash('sha256')
        .update(access?.source ?? '')
        .digest('hex'),
      remember:
        verify && access
          ? async (names, action) => {
              await check(sessionID)
              await remember(display.server, names, action)
            }
          : undefined,
      write: access
        ? async (row: Row) => {
            await check(sessionID)

            return changeConnection(access.api, directory, row)
          }
        : undefined,
    }
  })
}
