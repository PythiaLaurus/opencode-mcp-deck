import { randomUUID } from 'node:crypto'
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  type PreferencesDocument,
  hasScopedStateForServer,
  mergeWorktree,
  migrateServerKey,
  parseServerId,
  scopedMcpIdentity,
} from '../../../entities/preferences/server'
import { PLUGIN_ID } from '../../../shared/config'

import { readRegisteredService } from './registered-service'

// Keep the identity independently of preference schemas that discard unknown fields.
// Publish once with the same exclusive hard-link primitive as the preference lock.
export async function resolveServerIdentity(
  root: string,
  document: PreferencesDocument,
  readonly = false,
): Promise<string> {
  const existing = parseServerId(document.user.serverId)
  const dir = join(root, PLUGIN_ID)
  const path = join(dir, 'server-id')

  async function load() {
    const id = parseServerId(await readFile(path, 'utf8'))

    if (!id) throw new Error('Invalid MCP Deck server identity')

    return id
  }
  try {
    const saved = await load()

    return existing ?? saved
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  let id = existing

  if (!id) {
    try {
      const service = await readRegisteredService(root)

      if (service.id) id = parseServerId(`srv:${service.id}`)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code

      if ((code && code !== 'ENOENT') || error instanceof SyntaxError) throw error
    }
  }

  const candidate = id ?? `srv:${randomUUID()}`

  if (readonly) return candidate

  await mkdir(dir, { recursive: true, mode: 0o700 })
  const temp = join(dir, `server-id.${randomUUID()}`)

  await writeFile(temp, candidate, { flag: 'wx', mode: 0o600 })
  try {
    await link(temp, path)

    return candidate
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error

    return load()
  } finally {
    await unlink(temp)
  }
}

export function withServerId(document: PreferencesDocument, serverId: string): PreferencesDocument {
  if (document.user.serverId) return document

  const parsed = parseServerId(serverId)

  if (!parsed) return document

  return { ...document, user: { ...document.user, serverId: parsed } }
}

export function isLegacyTransport(key: string) {
  if (key === 'local' || /^ssh:[a-zA-Z0-9._-]+$/u.test(key)) return true

  if (!/^https?:\/\//u.test(key) || /[\s?#@\\]/u.test(key)) return false

  try {
    return Boolean(new URL(key).hostname)
  } catch {
    return false
  }
}

export function hasServerState(document: PreferencesDocument, server: string) {
  return (
    hasScopedStateForServer(document.user, server) ||
    Object.keys(document.worktrees).some((key) => scopedMcpIdentity(key)?.[0] === server)
  )
}

export function findLegacySelfKey(
  document: PreferencesDocument,
  ownServerId: string,
  options: { explicitLegacy?: string; desktopServer?: string; registeredUrl?: string; previousServer?: string } = {},
) {
  const { explicitLegacy, desktopServer, registeredUrl, previousServer } = options

  // A coordinator's own layout must never adopt an offline peer just because
  // another Desktop connected to the coordinator using that peer's transport.
  if (desktopServer === 'local' && explicitLegacy && explicitLegacy !== 'local') return

  const local = (explicitLegacy ?? desktopServer ?? registeredUrl ?? 'local') === 'local'
  const candidates = local ? ['local'] : [explicitLegacy, desktopServer, registeredUrl, previousServer]

  return candidates.find(
    (key) =>
      key &&
      key !== ownServerId &&
      (key === 'local') === local &&
      isLegacyTransport(key) &&
      hasServerState(document, key),
  )
}

export function projectDefaults(groups: PreferencesDocument['user']['mcpServerGroups'], transport: string, id: string) {
  if (!groups || !isLegacyTransport(transport)) return groups

  return migrateServerKey({ global: {}, worktrees: {}, user: { mcpServerGroups: groups } }, transport, id).user
    .mcpServerGroups
}

export function projectLayout(
  document: PreferencesDocument,
  defaults: PreferencesDocument['user']['mcpServerGroups'],
  transport: string,
  id: string,
) {
  const projected = migrateServerKey(document, transport, id)

  return {
    document: projected,
    groups: { ...projectDefaults(defaults, transport, id), ...projected.user.mcpServerGroups },
  }
}

export function migrateFolder(document: PreferencesDocument, key: string, id: string) {
  const canonical = canonicalWorktreeScopeKey(key, id)

  if (key === canonical || !Object.hasOwn(document.worktrees, key)) return document

  const worktrees = {
    ...document.worktrees,
    [canonical]: resolveWorktreeEntry(document, key, id) ?? document.worktrees[key],
  }

  delete worktrees[key]

  return { ...document, worktrees }
}

export function folderScope(transport: string, directory: string) {
  return transport === 'local' ? directory : JSON.stringify([transport, directory])
}

export function canonicalWorktreeScopeKey(scopeKey: string, ownServerId: string): string {
  const identity = scopedMcpIdentity(scopeKey)

  if (!identity || identity[0] === 'local' || identity[0] === ownServerId) return scopeKey

  if (identity[0].startsWith('srv:')) throw new Error('Invalid legacy server identity')

  return JSON.stringify([ownServerId, identity[1]])
}

export function resolveWorktreeEntry(
  document: PreferencesDocument,
  scopeKey: string,
  ownServerId: string,
  legacyKey?: string,
) {
  const canonical = canonicalWorktreeScopeKey(scopeKey, ownServerId)

  const get = (key: string) => (Object.hasOwn(document.worktrees, key) ? document.worktrees[key] : undefined)
  const current = get(canonical)
  const identity = scopedMcpIdentity(scopeKey)

  if (!identity) return current

  const legacy = legacyKey && legacyKey !== 'local' ? JSON.stringify([legacyKey, identity[1]]) : scopeKey

  return legacy === canonical ? current : mergeWorktree(get(legacy), current)
}
