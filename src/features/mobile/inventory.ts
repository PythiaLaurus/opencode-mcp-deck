import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { desktopPresentation } from '../sidebar-settings/server/desktop'
import { readSessionPreferences, stateRoot } from '../sidebar-settings/server/mcp-deck-preferences'

import { allowedNames, changeConnection, localApi, localInventory, reviews, sanitize, switchable } from './backend'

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

  const file: unknown = host.options?.mobileSettings
  const folder = host.location.directory

  try {
    if (file === undefined) {
      const names = host.options?.mobileWritable

      if (names !== undefined && (!Array.isArray(names) || names.length === 0)) return null

      const source = await readFile(join(stateRoot(), 'service.json'), 'utf8')
      const service = JSON.parse(source)

      if (
        service.pid !== process.pid ||
        typeof service.password !== 'string' ||
        !service.password ||
        !isAbsolute(folder)
      )
        return null

      const api = makeApi({ origin: service.url, password: service.password })

      if (names !== undefined)
        return { source, allowed: allowedNames(folder, names), api, registered: String(service.url) }

      const revision = await configRevision(api, folder)

      return { source: source + revision, allowed: { has: switchable }, api, registered: String(service.url) }
    }

    if (typeof file !== 'string' || !isAbsolute(file)) return null

    const source = await readFile(file, 'utf8')
    const settings = JSON.parse(source.replace(/^\u{FEFF}/u, ''))

    if (settings.directory !== folder || !settings.writable?.length) return null

    return { source, allowed: allowedNames(folder, settings.writable), api: makeApi(settings) }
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
    const { layout, remember } = await preferences(host, sessionID)
    const display = await desktopPresentation(host, access?.registered, layout.mcpServerGroups)
    const listing = await host.mcp.list()

    if (listing.location.directory !== directory) throw new Error('Location changed')

    const rows = sanitize(listing.data, access?.allowed ?? new Set<string>(), true)

    if (verify && access) {
      const remote = await localInventory(access.api, directory, sessionID, access.allowed, true)

      if (!matches(remote.rows, rows)) throw new Error('Inventory changed')
    }

    return {
      rows,
      layout,
      server: display.server,
      name: display.name || hostname(),
      language: typeof display.language === 'string' ? display.language : undefined,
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
