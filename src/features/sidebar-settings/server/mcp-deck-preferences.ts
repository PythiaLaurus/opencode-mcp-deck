import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

import {
  type GroupTransition,
  type PreferenceTarget,
  type PreferencesDocument,
  type PreferencesUpdate,
  SERVER_GROUP_PREFIX,
  applyGroupLayout,
  applyPreferencesUpdate,
  builtInPreferences,
  groupFields,
  groupLayout,
  groupPathKey,
  hasScopedStateForServer,
  isEmptyGroupUser,
  isEmptyLayout,
  knownPaths,
  layoutKey,
  mergeGroupLayouts,
  migrateServerKey,
  moveGroup,
  normalizeMcpGroupPath,
  normalizePresetName,
  parseDesiredMcpStates,
  parseGroupLayout,
  parseServerGroupIdentity,
  parseServerId,
  recordTransition,
  resolvePreferences,
  restoreGroups,
  scopedMcpIdentity,
  scopedServerKeys,
  serverGroupScopeKey,
  sharedPreferencesStore,
  validGroupOrderName,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'
import { McpDeckBasePreferencesRpc, McpDeckPreferencesRpc } from '../rpc'

import { readServerConfiguredDefaults } from './configured-defaults'
import { panelOwners, readDesktopServer, saveDesktop } from './desktop'
import { type OrganizationInput, organizationRequest } from './organization'
import { readRegisteredService, stateRoot } from './registered-service'
import {
  canonicalWorktreeScopeKey,
  findLegacySelfKey,
  folderScope,
  hasServerState,
  isLegacyTransport,
  migrateFolder,
  projectDefaults,
  projectLayout,
  resolveServerIdentity,
  resolveWorktreeEntry,
  withServerId,
} from './server-identity'

import type { Context } from '@opencode/plugin/promise/plugin'

export { stateRoot } from './registered-service'

type PreferenceInput = {
  sessionID?: string
  scopeKey?: string
  bindings?: string
  preferenceScope?: 'global' | 'worktree'
}

type ScopedValues = {
  behavior?: PreferencesDocument['global']['behavior']
  layout?: PreferencesDocument['global']['layout']
  desiredMcpStates?: PreferencesDocument['global']['mcp']
}

function scopedValues(value: PreferencesDocument['global'] | undefined): ScopedValues {
  return {
    behavior: value?.behavior,
    layout: value?.layout,
    desiredMcpStates: value?.mcp,
  }
}

function targetForScope(scope: string): PreferenceTarget {
  return scope === 'global' ? { kind: 'global' } : { kind: 'worktree', key: scope }
}

function scopeOf(input: PreferenceInput) {
  const scopeKey = input.scopeKey && input.scopeKey !== 'global' ? input.scopeKey : undefined

  return {
    scopeKey,
    activeTarget: scopeKey ? ({ kind: 'worktree', key: scopeKey } as const) : ({ kind: 'global' } as const),
    preferenceScope: input.preferenceScope === 'worktree' && scopeKey ? ('worktree' as const) : ('global' as const),
  }
}

function selectedTarget(preferenceScope: 'global' | 'worktree', activeTarget: PreferenceTarget): PreferenceTarget {
  return preferenceScope === 'worktree' && activeTarget.kind === 'worktree' ? activeTarget : { kind: 'global' }
}

type PreferenceState = Awaited<ReturnType<typeof readState>>

async function verifySession(host: Context, input: PreferenceInput) {
  if (!input.sessionID) return

  const session = await host.session.get({ sessionID: input.sessionID })

  if (session.location.directory !== host.location.directory)
    throw new Error('Preferences session location changed. Reopen MCP Deck.')
}

function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined
}

async function readState(host: Context, input: PreferenceInput) {
  await verifySession(host, input)
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input)
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID))
  const root = stateRoot()
  const store = sharedPreferencesStore(root)
  const document = await store.readOnlySnapshot()
  const serverId = await resolveServerIdentity(root, document)

  if (hasScopedStateForServer(document.user, serverId)) {
    const transport = (await readDesktopServer(host)) ?? 'local'

    defaults.mcpServerGroups = projectDefaults(defaults.mcpServerGroups, transport, serverId) ?? {}
  }

  return {
    store,
    serverId,
    document,
    defaults,
    warnings,
    scopeKey,
    activeTarget,
    preferenceScope,
    mcpPresets: { ...defaults.mcpPresets, ...document.user.mcpPresets },
    mcpServerGroups: { ...defaults.mcpServerGroups, ...document.user.mcpServerGroups },
  }
}

function effectivePreferences(
  host: Context,
  defaults: PreferenceState['defaults'],
  document: PreferencesDocument,
  scopeKey?: string,
  serverId?: string,
) {
  let worktree: PreferencesDocument['worktrees'][string] | undefined

  if (scopeKey)
    worktree = serverId ? resolveWorktreeEntry(document, scopeKey, serverId) : own(document.worktrees, scopeKey)

  return resolvePreferences({
    builtIns: builtInPreferences(pluginConfig(host.options)),
    pluginOptions: defaults,
    global: scopedValues(document.global),
    worktree: scopedValues(worktree),
  })
}

const organizationEvents = new WeakMap<Context, () => Promise<void>>()

export async function readSessionPreferences(host: Context, sessionID: string) {
  const { document, serverId, mcpServerGroups, defaults, store } = await readState(host, { sessionID })
  const directory = host.location.directory
  const layout = {
    mcpServerGroups,
    mcpRowOrder: document.user.mcpRowOrder,
    mcpServerGroupOrder: document.user.mcpServerGroupOrder,
    mcpGroupAfterRow: document.user.mcpGroupAfterRow,
  }

  function resolveServer(desktopServer: string) {
    const projected = projectLayout(document, defaults.mcpServerGroups, desktopServer, serverId)
    const { mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow } = projected.document.user

    Object.assign(layout, { mcpServerGroups: projected.groups, mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow })

    return serverId
  }

  function choices(server: string) {
    const active = effectivePreferences(host, defaults, document, folderScope(server, directory), serverId)

    return active.behavior.persistMcp ? active.desiredMcpStates : undefined
  }

  async function remember(server: string, names: string[], action: 'connect' | 'disconnect') {
    const key = folderScope(server, directory)
    const desired = action === 'connect' ? 'enabled' : 'disabled'

    const previous = choices(server)

    await store.transform((current) => {
      if (current.user.serverId && current.user.serverId !== serverId)
        throw new Error('Server identity changed during sync')

      if (layoutKey(current) !== layoutKey(document)) throw new Error('MCP groups changed during sync')

      const active = effectivePreferences(host, defaults, current, key, serverId)

      if (
        active.behavior.persistMcp !== Boolean(previous) ||
        (previous && names.some((name) => previous[name] !== active.desiredMcpStates[name]))
      )
        throw new Error('MCP preferences changed. Refresh and try again.')

      if (!active.behavior.persistMcp) return current

      const targetKey = canonicalWorktreeScopeKey(key, serverId)
      const updated = applyPreferencesUpdate(targetKey === key ? current : migrateFolder(current, key, serverId), {
        target: { kind: 'worktree', key: targetKey },
        mcp: { states: Object.fromEntries(names.map((name) => [name, desired])) },
      })

      return withServerId(updated, serverId)
    })

    if (previous) await organizationEvents.get(host)?.()
  }

  return {
    serverId,
    resolveServer,
    layout,
    choices,
    remember,
  }
}

function serializeState(host: Context, state: PreferenceState, groupUndo?: string, undoDepth?: number) {
  const worktreeDocument = state.scopeKey
    ? resolveWorktreeEntry(state.document, state.scopeKey, state.serverId)
    : undefined
  const active = effectivePreferences(host, state.defaults, state.document, state.scopeKey, state.serverId)
  const selected =
    state.preferenceScope === 'worktree' ? active : effectivePreferences(host, state.defaults, state.document)

  return JSON.stringify({
    serverId: state.serverId,
    groupBindings: true,
    legacyLayout: [...scopedServerKeys(state.document.user, state.document.worktrees)].filter((key) =>
      isLegacyTransport(key),
    ),
    groupUndo: groupUndo ?? null,
    ...(undoDepth && undoDepth > 0 && { undoDepth }),
    ...(panelOwners.has(host) && { ownsDeck: true }),
    scopeKey: state.scopeKey ?? 'global',
    preferenceScope: state.preferenceScope,
    canUseWorktreeScope: Boolean(state.scopeKey),
    mcpServerGroups: state.mcpServerGroups,
    mcpGroupPaths: state.document.user.mcpServerGroupPaths ?? [],
    mcpRowOrder: state.document.user.mcpRowOrder ?? [],
    mcpGroupAfterRow: state.document.user.mcpGroupAfterRow ?? {},
    mcpGroupOrder: state.document.user.mcpServerGroupOrder ?? {},
    mcpPresets: state.mcpPresets,
    persistMcp: active.behavior.persistMcp,
    selectedPersistMcp: selected.behavior.persistMcp,
    folderOverrides: {
      persistMcp: worktreeDocument?.behavior?.persistMcp !== undefined,
    },
    desiredMcpStates: active.desiredMcpStates,
    warnings: state.warnings,
  })
}

function activeUndoFor(document: PreferencesDocument, preferredToken?: string) {
  const root = stateRoot()
  const currentKey = layoutKey(document)
  let token: string | undefined

  if (preferredToken) {
    const entry = undoEntries.get(preferredToken)

    if (entry?.root === root && entry.expected === currentKey) token = preferredToken
  }

  if (!token) {
    for (const [candidate, entry] of undoEntries) {
      if (entry.root === root && entry.expected === currentKey) token = candidate
    }
  }

  if (!token) return { token: undefined, depth: 0 }

  let depth = 0
  let cursor: string | undefined = token
  const seen = new Set<string>()

  while (cursor && !seen.has(cursor)) {
    const entry = undoEntries.get(cursor)

    if (!entry) break

    seen.add(cursor)
    depth += 1
    cursor = entry.previousToken
  }

  return { token, depth }
}

async function snapshot(host: Context, input: PreferenceInput, preferredUndo?: string) {
  const state = await readState(host, input)
  const { token, depth } = activeUndoFor(state.document, preferredUndo)

  return serializeState(host, state, token, depth)
}

async function apply(
  host: Context,
  input: PreferenceInput,
  build: (state: PreferenceState, input: PreferenceInput) => PreferencesUpdate | undefined,
) {
  await verifySession(host, input)
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input)
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID))
  const root = stateRoot()
  const store = sharedPreferencesStore(root)
  const initialServerId = await resolveServerIdentity(root, await store.readOnlySnapshot())

  const saved = await store.transform((current) => {
    const serverId = current.user.serverId ?? initialServerId
    const canonicalScope = scopeKey ? canonicalWorktreeScopeKey(scopeKey, serverId) : undefined
    const canonicalTarget: PreferenceTarget = canonicalScope
      ? ({ kind: 'worktree', key: canonicalScope } as const)
      : activeTarget
    const working = scopeKey ? migrateFolder(current, scopeKey, serverId) : current

    const state: PreferenceState = {
      store,
      serverId,
      document: working,
      defaults,
      warnings,
      scopeKey: canonicalScope,
      activeTarget: canonicalTarget,
      preferenceScope,
      mcpPresets: { ...defaults.mcpPresets, ...working.user.mcpPresets },
      mcpServerGroups: { ...defaults.mcpServerGroups, ...working.user.mcpServerGroups },
    }
    const change = build(state, input)

    if (!change) return current

    return withServerId(applyPreferencesUpdate(working, change), serverId)
  })

  await organizationEvents.get(host)?.()
  const serverId = saved.user.serverId ?? initialServerId
  const { token, depth } = activeUndoFor(saved)

  return serializeState(
    host,
    {
      store,
      serverId,
      document: saved,
      defaults,
      warnings,
      scopeKey,
      activeTarget,
      preferenceScope,
      mcpPresets: { ...defaults.mcpPresets, ...saved.user.mcpPresets },
      mcpServerGroups: { ...defaults.mcpServerGroups, ...saved.user.mcpServerGroups },
    },
    token,
    depth,
  )
}

function presetStates(source: string) {
  let value: unknown

  try {
    value = JSON.parse(source)
  } catch {
    throw new Error('Invalid MCP preset states')
  }

  const states = parseDesiredMcpStates(value)

  if (Object.keys(states).length === 0) throw new Error('There are no MCP servers to save')

  return states
}

function requireText(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required`)

  return value
}

type GroupSyncInput = { server?: string; legacyServer?: string; expected?: string; base?: string; layout?: string }

function optionalLegacyServer(value: unknown, server: string) {
  if (value === undefined) return

  if (typeof value !== 'string' || !isLegacyTransport(value) || !parseServerId(server))
    throw new Error('Invalid legacy server identity')

  return value
}

async function selfMigrationContext(host: Context, root: string) {
  const [desktopServer, registeredUrl, previous] = await Promise.all([
    readDesktopServer(host),
    readRegisteredService(root)
      .then((service) => service.url)
      .catch((): string | undefined => undefined),
    host.storage?.get('desktop.previousServer').catch(() => {}),
  ])

  return { desktopServer, registeredUrl, previousServer: typeof previous === 'string' ? previous : undefined }
}

async function groupLayoutRequest(host: Context, input: GroupSyncInput, notify: () => Promise<void>) {
  const server = requireText(input.server, 'Server key')
  const legacyServer = optionalLegacyServer(input.legacyServer, server)
  const root = stateRoot()
  const store = sharedPreferencesStore(root)
  const currentSnapshot = await store.readOnlySnapshot()
  const ownServerId = await resolveServerIdentity(root, currentSnapshot)

  if (legacyServer && server !== ownServerId) throw new Error('Server identity changed during sync')

  if (input.layout === undefined && input.expected === undefined) {
    if (server === ownServerId) {
      const migrationContext = await selfMigrationContext(host, root)
      const legacy = findLegacySelfKey(currentSnapshot, ownServerId, {
        explicitLegacy: legacyServer,
        ...migrationContext,
      })

      if (legacy) {
        let committed = false
        const migrated = await store.transform((current) => {
          const targetId = current.user.serverId ?? ownServerId

          if (server !== targetId) throw new Error('Server identity changed during sync')

          const key = findLegacySelfKey(current, targetId, { explicitLegacy: legacyServer, ...migrationContext })

          if (!key) return current

          const next = migrateServerKey(current, key, targetId)

          committed = next !== current

          return next === current ? current : withServerId(next, targetId)
        })

        if (committed) await notify()

        return JSON.stringify(groupLayout(migrated, server))
      }
    }

    return JSON.stringify(groupLayout(currentSnapshot, server))
  }

  const expected = parseGroupLayout(requireText(input.expected, 'Previous layout'), server)
  const layout = parseGroupLayout(requireText(input.layout, 'Group layout'), server)
  const migrationContext = server === ownServerId ? await selfMigrationContext(host, root) : undefined

  const saved = await store.transform((current) => {
    const targetId = current.user.serverId ?? ownServerId

    if (legacyServer && server !== targetId) throw new Error('Server identity changed during sync')

    let working = current

    if (server === targetId && migrationContext) {
      const key = findLegacySelfKey(current, targetId, { explicitLegacy: legacyServer, ...migrationContext })

      if (key) working = migrateServerKey(current, key, targetId)
    }

    if (JSON.stringify(groupLayout(working, server)) !== JSON.stringify(expected))
      throw new Error('MCP groups changed during sync')

    const next = applyGroupLayout(working, server, layout)

    return next === current ? current : withServerId(next, targetId)
  })

  await notify()

  return JSON.stringify(groupLayout(saved, server))
}

// Tracks peers that have completed a first-sync recovery after an empty local preferences file
// so concurrent or subsequent peers cannot have their assignments wiped by stale client baselines.
const emptyRecoveryPeersByRoot = new Map<string, Set<string>>()

async function mergeGroupsRequest(input: GroupSyncInput) {
  const server = requireText(input.server, 'Server key')
  const legacyServer = optionalLegacyServer(input.legacyServer, server)
  const remote = parseGroupLayout(requireText(input.layout, 'Group layout'), server)
  let base: ReturnType<typeof parseGroupLayout> | undefined

  if (input.base !== undefined) {
    try {
      base = parseGroupLayout(input.base, server)
    } catch {
      base = undefined
    }
  }

  const rootKey = resolve(stateRoot())
  const store = sharedPreferencesStore(rootKey)
  const initialSnapshot = await store.readOnlySnapshot()
  const ownServerId = await resolveServerIdentity(rootKey, initialSnapshot)

  if (legacyServer && (legacyServer === 'local' || server === ownServerId))
    throw new Error('Invalid legacy peer identity')

  const needsMigration = Boolean(legacyServer && hasServerState(initialSnapshot, legacyServer))
  const previous = JSON.stringify(groupLayout(initialSnapshot, server))

  if (!needsMigration && base && previous === input.layout && previous === input.base)
    return JSON.stringify({ changed: false, layout: previous })

  const status = { changed: false, localWasEmpty: false }

  const saved = await store.transform((current) => {
    const targetId = current.user.serverId ?? ownServerId
    const working =
      legacyServer && hasServerState(current, legacyServer) ? migrateServerKey(current, legacyServer, server) : current
    let effectiveBase = base
    let recoveredPeers = emptyRecoveryPeersByRoot.get(rootKey)

    if (isEmptyGroupUser(working.user) && !isEmptyLayout(remote)) {
      status.localWasEmpty = true
      effectiveBase = undefined
      recoveredPeers = new Set([server])
      emptyRecoveryPeersByRoot.set(rootKey, recoveredPeers)
    } else if (recoveredPeers && !recoveredPeers.has(server)) {
      recoveredPeers.add(server)

      if (!hasScopedStateForServer(working.user, server)) {
        status.localWasEmpty = true
        effectiveBase = undefined
      }
    }

    const layout = mergeGroupLayouts(groupLayout(working, server), remote, effectiveBase, server)
    const applied = applyGroupLayout(working, server, layout)
    const next = applied === current ? current : withServerId(applied, targetId)

    status.changed = next !== current

    return next
  })

  return JSON.stringify({
    changed: status.changed,
    layout: JSON.stringify(groupLayout(saved, server)),
    ...(status.localWasEmpty && { localWasEmpty: true }),
  })
}

async function stateRequest(host: Context, input: PreferenceInput) {
  return snapshot(host, input)
}

function normalizeGroupInput(raw: string, allowScopeRoot: boolean) {
  const normalized = normalizeMcpGroupPath(raw)

  if (!normalized) throw new Error('Group name is required')

  const parsed = parseServerGroupIdentity(normalized)

  if (parsed) {
    if (parsed.segments.length === 0) {
      if (!allowScopeRoot) throw new Error('Group name is required')

      return parsed.root
    }

    const stored = [parsed.root, ...parsed.segments].join('/')

    return stored
  }

  const lower = normalized.toLocaleLowerCase()

  if (lower === '@server' || lower.startsWith(SERVER_GROUP_PREFIX)) throw new Error('This group name is reserved.')

  return normalized
}

type UndoEntry = {
  root: string
  transition?: GroupTransition
  before: PreferencesDocument['user']
  expected: string
  previousToken?: string
}
const undoEntries = new Map<string, UndoEntry>()

function rebaseUndo(
  current: PreferencesDocument,
  previousKey: string,
  migrate: (doc: PreferencesDocument) => PreferencesDocument,
  rebased: Map<string, UndoEntry>,
) {
  let cursor = activeUndoFor(current).token
  let expected = previousKey

  while (cursor && !rebased.has(cursor)) {
    const prior = undoEntries.get(cursor)

    if (!prior) break

    const before = migrate(restoreGroups(current, prior.before))

    rebased.set(cursor, { ...prior, expected, before: groupFields(before.user) })
    expected = layoutKey(before)
    cursor = prior.previousToken
  }
}

function editBindings(command: { server?: string; legacyServer?: string; bindings?: string }, ownId: string) {
  const parsed: unknown = command.bindings === undefined ? {} : JSON.parse(command.bindings)

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid legacy server identity')

  const bindings = new Map<string, string>()

  for (const [key, id] of Object.entries(parsed)) {
    if (!parseServerId(id) || !isLegacyTransport(key)) throw new Error('Invalid legacy server identity')

    bindings.set(key, id)
  }

  if (command.legacyServer !== undefined) {
    const target = command.server && scopedMcpIdentity(command.server)?.[0]

    if (!target || !optionalLegacyServer(command.legacyServer, target))
      throw new Error('Invalid legacy server identity')

    const existing = bindings.get(command.legacyServer)

    if (existing && existing !== target) throw new Error('Invalid legacy server identity')

    bindings.set(command.legacyServer, target)
  }

  if (bindings.has('local') && bindings.get('local') !== ownId) throw new Error('Invalid legacy server identity')

  return bindings
}

function editIdentity(
  current: PreferencesDocument,
  command: PreferenceInput & { server?: string; legacyServer?: string },
  state: PreferenceState,
) {
  const bindings = editBindings(command, current.user.serverId ?? state.serverId)

  function migrate(doc: PreferencesDocument) {
    let next = doc

    for (const [legacy, id] of bindings) {
      if (!hasServerState(next, legacy)) continue

      const migrated = migrateServerKey(next, legacy, id)

      // A layout edit on the coordinator must not move another host's folder settings.
      next = id === (doc.user.serverId ?? state.serverId) ? migrated : { ...migrated, worktrees: next.worktrees }
    }

    return next
  }
  let configured = state.defaults.mcpServerGroups

  for (const [legacy, id] of bindings) configured = projectDefaults(configured, legacy, id) ?? {}

  return { working: migrate(current), migrate, configured }
}

async function editGroups(
  host: Context,
  input: PreferenceInput,
  change: (state: PreferenceState) => PreferencesDocument,
) {
  const state = await readState(host, input)
  let undo: UndoEntry | undefined
  const rebased = new Map<string, UndoEntry>()

  const saved = await state.store.transform((current) => {
    const command = input as PreferenceInput & {
      group?: string
      destination?: string
      server?: string
      legacyServer?: string
    }
    const { working, migrate, configured } = editIdentity(current, command, state)
    const from = command.group && !command.server ? normalizeMcpGroupPath(command.group) : ''
    const defaults = Object.keys(configured ?? {})
    const assignments = new Map(Object.entries(working.user.mcpServerGroups ?? {}))

    for (const key of defaults) {
      const path = own(configured, key)

      if (
        from &&
        scopedMcpIdentity(key) &&
        path &&
        (path === from || path.startsWith(`${from}/`)) &&
        !assignments.has(key)
      )
        assignments.set(key, path)
    }
    const previousKey = layoutKey(working)

    // Rebase the entire reachable chain, but publish it only once the write succeeds.
    if (working !== current) {
      rebaseUndo(current, previousKey, migrate, rebased)
    }

    let next = change({
      ...state,
      document: { ...working, user: { ...working.user, mcpServerGroups: Object.fromEntries(assignments) } },
      mcpServerGroups: { ...configured, ...working.user.mcpServerGroups },
    })

    // A deliberate return to the server must override a configured assignment
    // for this exact pair, even after the custom group itself is removed.
    const nextAssignments = new Map(Object.entries(next.user.mcpServerGroups ?? {}))

    for (const key of defaults) {
      const identity = scopedMcpIdentity(key)

      if (!identity || nextAssignments.has(key)) continue

      if (command.server === key || assignments.has(key)) nextAssignments.set(key, serverGroupScopeKey(identity[0]))
    }

    if (nextAssignments.size > 0)
      next = { ...next, user: { ...next.user, mcpServerGroups: Object.fromEntries(nextAssignments) } }

    const expected = layoutKey(next)

    if (expected !== previousKey) {
      const to = command.destination ? normalizeMcpGroupPath(command.destination) : undefined
      const transition =
        from && from !== to && !parseServerGroupIdentity(from) && !parseServerGroupIdentity(to)
          ? { id: `${Date.now()}-${randomUUID()}`, from, to }
          : undefined

      if (transition) next = recordTransition(next, transition)

      const prior = activeUndoFor(current)

      undo = { root: stateRoot(), before: groupFields(working.user), expected, transition, previousToken: prior.token }
    }

    return next === current ? current : withServerId(next, current.user.serverId ?? state.serverId)
  })
  const token = randomUUID()

  for (const [key, entry] of rebased) if (undoEntries.has(key)) undoEntries.set(key, entry)

  if (undo) {
    undoEntries.set(token, undo)
    const oldest = undoEntries.keys().next().value

    if (undoEntries.size > 32 && oldest) undoEntries.delete(oldest)
  }

  const resolvedUndo = undo ? activeUndoFor(saved, token) : activeUndoFor(saved)

  return serializeState(
    host,
    {
      ...state,
      serverId: saved.user.serverId ?? state.serverId,
      document: saved,
      mcpServerGroups: { ...state.defaults.mcpServerGroups, ...saved.user.mcpServerGroups },
    },
    resolvedUndo.token,
    resolvedUndo.depth,
  )
}

async function undoGroupRequest(host: Context, input: PreferenceInput & { token?: string }) {
  const token = requireText(input.token, 'Undo token')
  const entry = undoEntries.get(token)

  if (!entry || entry.root !== stateRoot()) throw new Error('Undo expired. Refresh the groups.')

  const state = await readState(host, input)

  const saved = await state.store.transform((current) => {
    if (layoutKey(current) !== entry.expected) throw new Error('Groups changed elsewhere. Undo cancelled.')

    const result = restoreGroups(current, entry.before)
    const prior = entry.transition

    if (!prior) return result

    return recordTransition(result, {
      id: `${Date.now()}-${randomUUID()}`,
      from: prior.to ?? prior.from,
      ...(prior.to ? { to: prior.from } : { undo: prior.id }),
    })
  })

  undoEntries.delete(token)
  const nextUndo = activeUndoFor(saved, entry.previousToken)

  return serializeState(
    host,
    {
      ...state,
      serverId: saved.user.serverId ?? state.serverId,
      document: saved,
      mcpServerGroups: { ...state.defaults.mcpServerGroups, ...saved.user.mcpServerGroups },
    },
    nextUndo.token,
    nextUndo.depth,
  )
}

async function moveGroupRequest(
  host: Context,
  input: PreferenceInput & {
    group?: string
    destination?: string
    anchor?: string
    after?: boolean
    afterRow?: string
  },
) {
  const group = normalizeGroupInput(requireText(input.group, 'Group name'), false)
  const destination = normalizeGroupInput(requireText(input.destination, 'Destination'), false)
  const placement = input.anchor
    ? { anchor: normalizeGroupInput(input.anchor, true), after: Boolean(input.after) }
    : undefined

  return editGroups(host, input, ({ document }) => moveGroup(document, group, destination, placement, input.afterRow))
}
async function updateGroups(
  host: Context,
  input: PreferenceInput,
  build: (state: PreferenceState) => PreferencesUpdate,
) {
  return editGroups(host, input, (state) => applyPreferencesUpdate(state.document, build(state)))
}

async function setGroupRequest(
  host: Context,
  input: PreferenceInput & { server?: string; group?: string; order?: string; afterRow?: string },
) {
  const server = requireText(input.server, 'MCP server')
  const rawGroup = typeof input.group === 'string' ? input.group : undefined
  const group = rawGroup === undefined ? undefined : normalizeGroupInput(rawGroup, false)

  const identity = scopedMcpIdentity(server)
  const scope = parseServerGroupIdentity(group)

  if (scope && (!identity || scope.serverKey !== identity[0])) throw new Error('MCP belongs to another server')

  let order: string[] | undefined

  if (input.order !== undefined) {
    let keys: unknown

    try {
      keys = JSON.parse(input.order)
    } catch {
      throw new Error('MCP order is invalid')
    }

    if (
      !Array.isArray(keys) ||
      !keys.includes(server) ||
      keys.some((key) => typeof key !== 'string' || !scopedMcpIdentity(key))
    )
      throw new Error('MCP order is invalid')

    order = keys
  }

  const afterRow = input.afterRow

  if (
    afterRow &&
    (!identity || !order || !order.includes(afterRow) || order.indexOf(server) !== order.indexOf(afterRow) + 1)
  )
    throw new Error('MCP order is invalid')

  return updateGroups(host, input, () => ({ user: { mcpServerGroup: { name: server, group, order, afterRow } } }))
}

function knownGroupPaths(state: PreferenceState) {
  return knownPaths({ ...state.document.user, mcpServerGroups: state.mcpServerGroups })
}

async function createGroupRequest(host: Context, input: PreferenceInput & { parent?: string; name?: string }) {
  const rawName = requireText(input.name, 'Group name').trim()

  if (rawName.includes('/')) throw new Error('Group names cannot contain /.')

  const rawParent = typeof input.parent === 'string' ? input.parent : ''
  let initialParent = ''

  if (rawParent.trim()) {
    try {
      initialParent = normalizeGroupInput(rawParent, true)
    } catch {
      throw new Error('Parent group no longer exists. Refresh and try again.')
    }
  }

  if (!initialParent && rawName.toLocaleLowerCase() === '@server') throw new Error('This group name is reserved.')

  return updateGroups(host, input, (state) => {
    const existing = knownGroupPaths(state)
    let parent = initialParent

    if (parent) {
      const parsed = parseServerGroupIdentity(parent)
      const isScopeRoot = Boolean(parsed && parsed.segments.length === 0)

      if (!isScopeRoot) {
        const match = [...existing].find((path) => groupPathKey(path) === groupPathKey(parent))

        if (!match) throw new Error('Parent group no longer exists. Refresh and try again.')

        parent = match
      }
    }

    const fullPath = parent ? [parent, rawName].join('/') : rawName
    const normalizedFull = normalizeMcpGroupPath(fullPath)
    const parsedFull = parseServerGroupIdentity(normalizedFull)
    let storedFull: string

    if (parsedFull) {
      if (parsedFull.segments.length === 0) throw new Error('Group name is required')

      storedFull = [parsedFull.root, ...parsedFull.segments].join('/')
    } else {
      const lowerFull = normalizedFull.toLocaleLowerCase()

      if (lowerFull === '@server' || lowerFull.startsWith(SERVER_GROUP_PREFIX))
        throw new Error('This group name is reserved.')

      storedFull = normalizedFull
    }

    if ([...existing].some((path) => groupPathKey(path) === groupPathKey(storedFull)))
      throw new Error('A group with this name already exists.')

    return { user: { mcpServerGroupCreate: { parent, name: rawName } } }
  })
}

async function deleteGroupRequest(host: Context, input: PreferenceInput & { group?: string }) {
  const group = normalizeGroupInput(requireText(input.group, 'Group name'), false)

  return updateGroups(host, input, (state) => {
    const existing = knownGroupPaths(state)
    const match = [...existing].find((path) => groupPathKey(path) === groupPathKey(group))

    if (!match) throw new Error('Group no longer exists. Refresh and try again.')

    return { user: { mcpServerGroupDelete: { path: match } } }
  })
}

async function setGroupOrderRequest(host: Context, input: PreferenceInput & { parent?: string; order?: string }) {
  if (typeof input.order !== 'string') throw new Error('Group order is required')

  let raw: unknown

  try {
    raw = JSON.parse(input.order)
  } catch {
    throw new Error('Group order is invalid')
  }

  if (!Array.isArray(raw)) throw new Error('Group order is invalid')

  const rawParent = typeof input.parent === 'string' ? input.parent : ''
  const parent = rawParent.trim() ? normalizeGroupInput(rawParent, true) : ''
  const seen = new Set<string>()
  const order: string[] = []

  for (const item of raw) {
    if (typeof item !== 'string') throw new Error('Group order is invalid')

    const name = item.trim()

    if (!validGroupOrderName(name, parent)) throw new Error('Group order is invalid')

    if (seen.has(name)) continue

    seen.add(name)
    order.push(name)
  }

  return updateGroups(host, input, () => ({ user: { mcpServerGroupOrder: { parent, order } } }))
}

async function setPersistMcpRequest(host: Context, input: PreferenceInput & { value?: boolean }) {
  if (typeof input.value !== 'boolean') throw new Error('MCP persistence value is required')

  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    behavior: { persistMcp: input.value },
  }))
}

async function savePresetRequest(host: Context, input: PreferenceInput & { name?: string; states?: string }) {
  const name = normalizePresetName(requireText(input.name, 'Preset name'))
  const states = presetStates(requireText(input.states, 'Preset states'))

  return apply(host, input, (state) => {
    if (Object.keys(state.mcpPresets).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase()))
      throw new Error('A preset with this name already exists')

    return { user: { mcpPreset: { operation: 'save', name, states } } }
  })
}

async function updatePresetRequest(host: Context, input: PreferenceInput & { name?: string; states?: string }) {
  const name = requireText(input.name, 'Preset name')
  const states = presetStates(requireText(input.states, 'Preset states'))

  return apply(host, input, (state) => {
    if (!own(state.mcpPresets, name)) throw new Error('MCP preset no longer exists')

    if (!own(state.document.user.mcpPresets, name))
      throw new Error('Configured default presets cannot be updated here; edit the configuration file')

    return { user: { mcpPreset: { operation: 'update', name, states } } }
  })
}

async function renamePresetRequest(host: Context, input: PreferenceInput & { name?: string; next?: string }) {
  const current = requireText(input.name, 'Preset name')
  const next = normalizePresetName(requireText(input.next, 'New preset name'))

  return apply(host, input, (state) => {
    if (!own(state.mcpPresets, current)) throw new Error('MCP preset no longer exists')

    if (!own(state.document.user.mcpPresets, current))
      throw new Error('Configured default presets cannot be renamed here; edit the configuration file')

    if (
      next.toLocaleLowerCase() !== current.toLocaleLowerCase() &&
      Object.keys(state.mcpPresets).some((candidate) => candidate.toLocaleLowerCase() === next.toLocaleLowerCase())
    )
      throw new Error('A preset with this name already exists')

    return { user: { mcpPreset: { operation: 'rename', name: next, previousName: current } } }
  })
}

async function deletePresetRequest(host: Context, input: PreferenceInput & { name?: string }) {
  const name = requireText(input.name, 'Preset name')

  return apply(host, input, (state) => {
    if (!own(state.mcpPresets, name)) throw new Error('MCP preset no longer exists')

    if (!own(state.document.user.mcpPresets, name))
      throw new Error('Configured default presets cannot be deleted here; edit the configuration file')

    return { user: { mcpPreset: { operation: 'delete', name } } }
  })
}

async function clearMcpStatesRequest(host: Context, input: PreferenceInput) {
  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    clearMcp: true,
    ...(state.preferenceScope === 'global' && { clearAllMcp: true }),
  }))
}

async function setDesiredMcpStateRequest(
  host: Context,
  input: PreferenceInput & { scope?: string; server?: string; state?: 'enabled' | 'disabled' },
) {
  const scope = requireText(input.scope, 'Preference scope')
  const server = requireText(input.server, 'MCP server')

  if (input.state !== 'enabled' && input.state !== 'disabled') throw new Error('Invalid MCP desired state')

  return apply(host, input, (state) => ({
    target: targetForScope(canonicalWorktreeScopeKey(scope, state.serverId)),
    mcp: { name: server, state: input.state },
  }))
}

async function setDesiredMcpStatesRequest(host: Context, input: PreferenceInput & { scope?: string; states?: string }) {
  const scope = requireText(input.scope, 'Preference scope')
  const states = parseDesiredMcpStates(presetStates(requireText(input.states, 'Preset states')))

  return apply(host, input, (state) => ({
    target: targetForScope(canonicalWorktreeScopeKey(scope, state.serverId)),
    mcp: { states },
  }))
}

export async function setupMcpDeckPreferencesServer(host: Context) {
  async function organizationChanged() {
    await rpc.events?.emit('organizationChanged', {}).catch(() => {})
  }
  async function groupsChanged() {
    await rpc.events?.emit('groupsChanged', {}).catch(() => {})
    await organizationChanged()
  }
  async function changed(result: Promise<string>, check?: (output: string) => boolean) {
    const output = await result

    if (!check || check(output)) await groupsChanged()

    return output
  }

  const baseHandlers = {
    desktopPresentation: (input: unknown) => saveDesktop(host, input),
    groupLayout: (input: unknown) => groupLayoutRequest(host, input as GroupSyncInput, groupsChanged),
    mergeGroups: (input: unknown) =>
      changed(mergeGroupsRequest(input as GroupSyncInput), (output) => JSON.parse(output).changed),
    state: (input: unknown) => stateRequest(host, input as PreferenceInput),
    moveGroup: (input: unknown) => changed(moveGroupRequest(host, input as PreferenceInput)),
    undoGroup: (input: unknown) => changed(undoGroupRequest(host, input as PreferenceInput)),
    setGroup: (input: unknown) =>
      changed(setGroupRequest(host, input as PreferenceInput & { server?: string; group?: string; order?: string })),
    createGroup: (input: unknown) =>
      changed(createGroupRequest(host, input as PreferenceInput & { parent?: string; name?: string })),
    deleteGroup: (input: unknown) => changed(deleteGroupRequest(host, input as PreferenceInput & { group?: string })),
    setGroupOrder: (input: unknown) =>
      changed(setGroupOrderRequest(host, input as PreferenceInput & { parent?: string; order?: string })),
    setPersistMcp: (input: unknown) => setPersistMcpRequest(host, input as PreferenceInput & { value?: boolean }),
    savePreset: (input: unknown) =>
      savePresetRequest(host, input as PreferenceInput & { name?: string; states?: string }),
    updatePreset: (input: unknown) =>
      updatePresetRequest(host, input as PreferenceInput & { name?: string; states?: string }),
    renamePreset: (input: unknown) =>
      renamePresetRequest(host, input as PreferenceInput & { name?: string; next?: string }),
    deletePreset: (input: unknown) => deletePresetRequest(host, input as PreferenceInput & { name?: string }),
    clearMcpStates: (input: unknown) => clearMcpStatesRequest(host, input as PreferenceInput),
    setDesiredMcpState: (input: unknown) =>
      setDesiredMcpStateRequest(
        host,
        input as PreferenceInput & { scope?: string; server?: string; state?: 'enabled' | 'disabled' },
      ),
    setDesiredMcpStates: (input: unknown) =>
      setDesiredMcpStatesRequest(host, input as PreferenceInput & { scope?: string; states?: string }),
  }

  const rpc =
    host.options?.sessionPicker === false
      ? await host.rpc.register(McpDeckBasePreferencesRpc, baseHandlers)
      : await host.rpc.register(McpDeckPreferencesRpc, {
          ...baseHandlers,
          organization: (input, context) => organizationRequest(host, input as OrganizationInput, context?.signal),
        })

  organizationEvents.set(host, organizationChanged)

  return () => {
    if (organizationEvents.get(host) === organizationChanged) organizationEvents.delete(host)

    return rpc.dispose()
  }
}
