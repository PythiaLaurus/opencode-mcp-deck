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
  moveGroup,
  normalizeMcpGroupPath,
  normalizePresetName,
  parseDesiredMcpStates,
  parseGroupLayout,
  parseServerGroupIdentity,
  recordTransition,
  resolvePreferences,
  restoreGroups,
  scopedMcpIdentity,
  serverGroupScopeKey,
  sharedPreferencesStore,
  validGroupOrderName,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'
import { McpDeckBasePreferencesRpc, McpDeckPreferencesRpc } from '../rpc'

import { readServerConfiguredDefaults } from './configured-defaults'
import { panelOwners, saveDesktop } from './desktop'
import { type OrganizationInput, organizationRequest } from './organization'
import { stateRoot } from './registered-service'

import type { Context } from '@opencode/plugin/promise/plugin'

export { stateRoot } from './registered-service'

type PreferenceInput = {
  sessionID?: string
  scopeKey?: string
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

async function loadDocument(store: ReturnType<typeof sharedPreferencesStore>, mode: 'load' | 'snapshot' | 'readonly') {
  if (mode === 'readonly') return store.readOnlySnapshot()

  if (mode === 'snapshot') return store.snapshot()

  return store.load()
}

async function readState(host: Context, input: PreferenceInput, mode: 'load' | 'snapshot' | 'readonly' = 'load') {
  await verifySession(host, input)
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input)
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID))
  const store = sharedPreferencesStore(stateRoot())
  const document = await loadDocument(store, mode)

  return {
    store,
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
) {
  return resolvePreferences({
    builtIns: builtInPreferences(pluginConfig(host.options)),
    pluginOptions: defaults,
    global: scopedValues(document.global),
    worktree: scopedValues(scopeKey ? own(document.worktrees, scopeKey) : undefined),
  })
}

export async function readSessionPreferences(host: Context, sessionID: string) {
  const { document, mcpServerGroups, defaults, store } = await readState(host, { sessionID }, 'readonly')
  const { mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow } = document.user
  const directory = host.location.directory

  const scope = (server: string) => (server === 'local' ? directory : JSON.stringify([server, directory]))

  function choices(server: string) {
    const active = effectivePreferences(host, defaults, document, scope(server))

    return active.behavior.persistMcp ? active.desiredMcpStates : undefined
  }

  async function remember(server: string, names: string[], action: 'connect' | 'disconnect') {
    const key = scope(server)
    const desired = action === 'connect' ? 'enabled' : 'disabled'

    const previous = choices(server)

    await store.transform((current) => {
      if (layoutKey(current) !== layoutKey(document)) throw new Error('MCP groups changed during sync')

      const active = effectivePreferences(host, defaults, current, key)

      if (
        active.behavior.persistMcp !== Boolean(previous) ||
        (previous && names.some((name) => previous[name] !== active.desiredMcpStates[name]))
      )
        throw new Error('MCP preferences changed. Refresh and try again.')

      if (!active.behavior.persistMcp) return current

      return applyPreferencesUpdate(current, {
        target: { kind: 'worktree', key },
        mcp: { states: Object.fromEntries(names.map((name) => [name, desired])) },
      })
    })
  }

  return { layout: { mcpServerGroups, mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow }, choices, remember }
}

function serializeState(host: Context, state: PreferenceState, groupUndo?: string, undoDepth?: number) {
  const worktreeDocument = state.scopeKey ? own(state.document.worktrees, state.scopeKey) : undefined
  const active = effectivePreferences(host, state.defaults, state.document, state.scopeKey)
  const selected =
    state.preferenceScope === 'worktree' ? active : effectivePreferences(host, state.defaults, state.document)

  return JSON.stringify({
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
  const currentKey = layoutKey(document)
  let token: string | undefined

  if (preferredToken) {
    const entry = undoEntries.get(preferredToken)

    if (entry && entry.expected === currentKey) token = preferredToken
  }

  if (!token) {
    for (const [candidate, entry] of undoEntries) {
      if (entry.expected === currentKey) token = candidate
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
  const state = await readState(host, input, 'readonly')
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
  const store = sharedPreferencesStore(stateRoot())

  const saved = await store.transform((current) => {
    const state: PreferenceState = {
      store,
      document: current,
      defaults,
      warnings,
      scopeKey,
      activeTarget,
      preferenceScope,
      mcpPresets: { ...defaults.mcpPresets, ...current.user.mcpPresets },
      mcpServerGroups: { ...defaults.mcpServerGroups, ...current.user.mcpServerGroups },
    }
    const change = build(state, input)

    return change ? applyPreferencesUpdate(current, change) : current
  })

  const { token, depth } = activeUndoFor(saved)

  return serializeState(
    host,
    {
      store,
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

type GroupSyncInput = { server?: string; expected?: string; base?: string; layout?: string }

async function groupLayoutRequest(input: GroupSyncInput) {
  const server = requireText(input.server, 'Server key')
  const store = sharedPreferencesStore(stateRoot())

  if (input.layout === undefined && input.expected === undefined)
    return JSON.stringify(groupLayout(await store.readOnlySnapshot(), server))

  const expected = parseGroupLayout(requireText(input.expected, 'Previous layout'), server)
  const layout = parseGroupLayout(requireText(input.layout, 'Group layout'), server)

  const saved = await store.transform((current) => {
    if (JSON.stringify(groupLayout(current, server)) !== JSON.stringify(expected))
      throw new Error('MCP groups changed during sync')

    return applyGroupLayout(current, server, layout)
  })

  return JSON.stringify(groupLayout(saved, server))
}

// Tracks peers that have completed a first-sync recovery after an empty local preferences file
// so concurrent or subsequent peers cannot have their assignments wiped by stale client baselines.
const emptyRecoveryPeersByRoot = new Map<string, Set<string>>()

async function mergeGroupsRequest(input: GroupSyncInput) {
  const server = requireText(input.server, 'Server key')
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
  const previous = JSON.stringify(groupLayout(await store.readOnlySnapshot(), server))

  if (base && previous === input.layout && previous === input.base)
    return JSON.stringify({ changed: false, layout: previous })

  const status = { changed: false, localWasEmpty: false }

  const saved = await store.transform((current) => {
    let effectiveBase = base
    let recoveredPeers = emptyRecoveryPeersByRoot.get(rootKey)

    if (isEmptyGroupUser(current.user) && !isEmptyLayout(remote)) {
      status.localWasEmpty = true
      effectiveBase = undefined
      recoveredPeers = new Set([server])
      emptyRecoveryPeersByRoot.set(rootKey, recoveredPeers)
    } else if (recoveredPeers && !recoveredPeers.has(server)) {
      recoveredPeers.add(server)

      if (!hasScopedStateForServer(current.user, server)) {
        status.localWasEmpty = true
        effectiveBase = undefined
      }
    }

    const layout = mergeGroupLayouts(groupLayout(current, server), remote, effectiveBase, server)
    const next = applyGroupLayout(current, server, layout)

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
  transition?: GroupTransition
  before: PreferencesDocument['user']
  expected: string
  previousToken?: string
}
const undoEntries = new Map<string, UndoEntry>()

async function editGroups(
  host: Context,
  input: PreferenceInput,
  change: (state: PreferenceState) => PreferencesDocument,
) {
  const state = await readState(host, input, 'readonly')
  let undo: UndoEntry | undefined

  const saved = await state.store.transform((current) => {
    const command = input as { group?: string; destination?: string; server?: string }
    const from = command.group && !command.server ? normalizeMcpGroupPath(command.group) : ''
    const defaults = Object.keys(state.defaults.mcpServerGroups ?? {})
    const assignments = new Map(Object.entries(current.user.mcpServerGroups ?? {}))

    for (const key of defaults) {
      const path = own(state.defaults.mcpServerGroups, key)

      if (
        from &&
        scopedMcpIdentity(key) &&
        path &&
        (path === from || path.startsWith(`${from}/`)) &&
        !assignments.has(key)
      )
        assignments.set(key, path)
    }
    const previousKey = layoutKey(current)
    let next = change({
      ...state,
      document: { ...current, user: { ...current.user, mcpServerGroups: Object.fromEntries(assignments) } },
      mcpServerGroups: { ...state.defaults.mcpServerGroups, ...current.user.mcpServerGroups },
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

      undo = { before: groupFields(current.user), expected, transition, previousToken: prior.token }
    }

    return next
  })
  const token = randomUUID()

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

  if (!entry) throw new Error('Undo expired. Refresh the groups.')

  const state = await readState(host, input, 'readonly')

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

  return apply(host, input, () => ({
    target: targetForScope(scope),
    mcp: { name: server, state: input.state },
  }))
}

async function setDesiredMcpStatesRequest(host: Context, input: PreferenceInput & { scope?: string; states?: string }) {
  const scope = requireText(input.scope, 'Preference scope')
  const states = parseDesiredMcpStates(presetStates(requireText(input.states, 'Preset states')))

  return apply(host, input, () => ({
    target: targetForScope(scope),
    mcp: { states },
  }))
}

export async function setupMcpDeckPreferencesServer(host: Context) {
  async function changed(result: Promise<string>, check?: (output: string) => boolean) {
    const output = await result

    if (!check || check(output)) await rpc.events?.emit('groupsChanged', {}).catch(() => {})

    return output
  }

  const baseHandlers = {
    desktopPresentation: (input: unknown) => saveDesktop(host, input),
    groupLayout: (input: unknown) => {
      const request = input as GroupSyncInput

      return request.layout === undefined ? groupLayoutRequest(request) : changed(groupLayoutRequest(request))
    },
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

  return () => rpc.dispose()
}
