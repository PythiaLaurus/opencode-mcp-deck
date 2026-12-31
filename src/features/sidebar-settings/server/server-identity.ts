import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

import {
  type PreferencesDocument,
  hasScopedStateForServer,
  parseServerId,
  scopedMcpIdentity,
  scopedServerKeys,
} from '../../../entities/preferences/server'

import { readRegisteredService } from './registered-service'

const fallbackServerIdByRoot = new Map<string, string>()

export function isCanonicalServerId(value: string | undefined) {
  return Boolean(value && value.startsWith('srv:'))
}

export async function resolveServerIdentity(root: string, document: PreferencesDocument): Promise<string> {
  const existing = parseServerId(document.user.serverId)

  if (existing) return existing

  try {
    const service = await readRegisteredService(root)
    const derived = service.id ? parseServerId(`srv:${service.id}`) : undefined

    if (derived) return derived
  } catch {
    // Standalone server without a current-PID service.json falls back to a per-root UUID.
  }

  const key = resolve(root)
  let fallback = fallbackServerIdByRoot.get(key)

  if (!fallback) {
    fallback = `srv:${randomUUID()}`
    fallbackServerIdByRoot.set(key, fallback)
  }

  return fallback
}

export function withServerId(document: PreferencesDocument, serverId: string): PreferencesDocument {
  if (document.user.serverId) return document

  const parsed = parseServerId(serverId)

  if (!parsed) return document

  return { ...document, user: { ...document.user, serverId: parsed } }
}

export function findLegacySelfKey(
  document: PreferencesDocument,
  ownServerId: string,
  options: { explicitLegacy?: string; desktopServer?: string; registeredUrl?: string } = {},
): string | undefined {
  const { user } = document

  if (hasScopedStateForServer(user, ownServerId)) return

  const { explicitLegacy, desktopServer, registeredUrl } = options

  if (explicitLegacy && explicitLegacy !== ownServerId && hasScopedStateForServer(user, explicitLegacy))
    return explicitLegacy

  if (explicitLegacy === 'local') return

  if (desktopServer === 'local') return hasScopedStateForServer(user, 'local') ? 'local' : undefined

  if (desktopServer && desktopServer !== ownServerId && hasScopedStateForServer(user, desktopServer))
    return desktopServer

  if (registeredUrl && registeredUrl !== ownServerId && hasScopedStateForServer(user, registeredUrl))
    return registeredUrl

  if (!desktopServer && hasScopedStateForServer(user, 'local')) return 'local'

  const remoteCandidates = [...scopedServerKeys(user)].filter(
    (key) => key !== 'local' && !isCanonicalServerId(key) && key !== ownServerId,
  )

  return remoteCandidates.length === 1 ? remoteCandidates[0] : undefined
}

export function canonicalWorktreeScopeKey(scopeKey: string, ownServerId: string): string {
  const identity = scopedMcpIdentity(scopeKey)

  if (!identity || identity[0] === 'local' || identity[0] === ownServerId) return scopeKey

  return JSON.stringify([ownServerId, identity[1]])
}

export function resolveWorktreeEntry(
  document: PreferencesDocument,
  scopeKey: string,
  ownServerId: string,
  legacyKey?: string,
) {
  const canonical = canonicalWorktreeScopeKey(scopeKey, ownServerId)

  if (Object.hasOwn(document.worktrees, canonical)) return document.worktrees[canonical]

  if (Object.hasOwn(document.worktrees, scopeKey)) return document.worktrees[scopeKey]

  const identity = scopedMcpIdentity(scopeKey)

  if (!identity || !legacyKey || legacyKey === 'local') return

  const legacyScope = JSON.stringify([legacyKey, identity[1]])

  return Object.hasOwn(document.worktrees, legacyScope) ? document.worktrees[legacyScope] : undefined
}
