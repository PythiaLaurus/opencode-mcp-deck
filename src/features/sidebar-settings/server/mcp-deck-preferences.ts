import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  type GroupTransition,
  MAX_GROUP_NAME_LENGTH,
  MAX_GROUP_STORED_LENGTH,
  type PreferenceTarget,
  type PreferencesDocument,
  type PreferencesUpdate,
  SERVER_GROUP_PREFIX,
  applyGroupLayout,
  applyPreferencesUpdate,
  builtInPreferences,
  createPreferencesStore,
  groupFields,
  groupLayout,
  groupPathKey,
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
  validGroupOrderName,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'
import { McpDeckPreferencesRpc } from '../rpc'

import { readServerConfiguredDefaults } from './configured-defaults'
import { saveDesktop } from './desktop'

import type { Context } from '@opencode/plugin/promise/plugin'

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

export function stateRoot() {
  return join(process.env.XDG_STATE_HOME ?? join(homedir(), '.local', 'state'), 'opencode')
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

async function readState(host: Context, input: PreferenceInput, snapshotOnly = false) {
  await verifySession(host, input)
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input)
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID))
  const store = createPreferencesStore(stateRoot())
  const document = await (snapshotOnly ? store.snapshot() : store.load())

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
    worktree: scopedValues(scopeKey ? document.worktrees[scopeKey] : undefined),
  })
}

export async function readSessionPreferences(host: Context, sessionID: string) {
  const { document, mcpServerGroups, defaults, store } = await readState(host, { sessionID }, true)
  const { mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow } = document.user
  const directory = host.location.directory

  async function remember(server: string, names: string[], action: 'connect' | 'disconnect') {
    const key = server === 'local' ? directory : JSON.stringify([server, directory])
    const desired = action === 'connect' ? 'enabled' : 'disabled'

    await store.transform((current) => {
      if (layoutKey(current) !== layoutKey(document)) throw new Error('MCP groups changed during sync')

      const active = effectivePreferences(host, defaults, current, key)

      if (!active.behavior.persistMcp) return current

      return applyPreferencesUpdate(current, {
        target: { kind: 'worktree', key },
        mcp: { states: Object.fromEntries(names.map((name) => [name, desired])) },
      })
    })
  }

  return { layout: { mcpServerGroups, mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow }, remember }
}

function serializeState(host: Context, state: PreferenceState, groupUndo?: string) {
  const worktreeDocument = state.scopeKey ? state.document.worktrees[state.scopeKey] : undefined
  const active = effectivePreferences(host, state.defaults, state.document, state.scopeKey)
  const selected =
    state.preferenceScope === 'worktree' ? active : effectivePreferences(host, state.defaults, state.document)

  return JSON.stringify({
    groupUndo,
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

async function snapshot(host: Context, input: PreferenceInput) {
  return serializeState(host, await readState(host, input))
}

async function apply(
  host: Context,
  input: PreferenceInput,
  build: (state: PreferenceState, input: PreferenceInput) => PreferencesUpdate | undefined,
) {
  const state = await readState(host, input)
  const change = build(state, input)

  if (change) {
    await state.store.update(change)
    await state.store.flush()
  }

  return snapshot(host, input)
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
  const store = createPreferencesStore(stateRoot())

  if (input.layout === undefined && input.expected === undefined)
    return JSON.stringify(groupLayout(await store.snapshot(), server))

  const expected = parseGroupLayout(requireText(input.expected, 'Previous layout'), server)
  const layout = parseGroupLayout(requireText(input.layout, 'Group layout'), server)

  const saved = await store.transform((current) => {
    if (JSON.stringify(groupLayout(current, server)) !== JSON.stringify(expected))
      throw new Error('MCP groups changed during sync')

    return applyGroupLayout(current, server, layout)
  })

  return JSON.stringify(groupLayout(saved, server))
}

async function mergeGroupsRequest(input: GroupSyncInput) {
  const server = requireText(input.server, 'Server key')
  const remote = parseGroupLayout(requireText(input.layout, 'Group layout'), server)
  const base = input.base === undefined ? undefined : parseGroupLayout(input.base, server)
  const store = createPreferencesStore(stateRoot())
  const previous = JSON.stringify(groupLayout(await store.snapshot(), server))

  if (previous === input.layout && previous === input.base) return JSON.stringify({ changed: false, layout: previous })

  let changed = false

  const saved = await store.transform((current) => {
    const layout = mergeGroupLayouts(groupLayout(current, server), remote, base, server)
    const next = applyGroupLayout(current, server, layout)

    changed = next !== current

    return next
  })

  return JSON.stringify({ changed, layout: JSON.stringify(groupLayout(saved, server)) })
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

      if (parsed.root.length > MAX_GROUP_STORED_LENGTH) throw new Error('Group path is too long')

      return parsed.root
    }

    if (parsed.segments.join('/').length > MAX_GROUP_NAME_LENGTH)
      throw new Error('Group names can contain at most 64 characters')

    const stored = [parsed.root, ...parsed.segments].join('/')

    if (stored.length > MAX_GROUP_STORED_LENGTH) throw new Error('Group path is too long')

    return stored
  }

  const lower = normalized.toLocaleLowerCase()

  if (lower === '@server' || lower.startsWith(SERVER_GROUP_PREFIX)) throw new Error('This group name is reserved.')

  if (normalized.length > MAX_GROUP_NAME_LENGTH) throw new Error('Group names can contain at most 64 characters')

  return normalized
}

type UndoEntry = { transition?: GroupTransition; before: PreferencesDocument['user']; expected: string }
const undoEntries = new Map<string, UndoEntry>()

async function editGroups(
  host: Context,
  input: PreferenceInput,
  change: (state: PreferenceState) => PreferencesDocument,
) {
  const state = await readState(host, input)
  let undo: UndoEntry | undefined

  const saved = await state.store.transform((current) => {
    const command = input as { group?: string; destination?: string; server?: string }
    const from = command.group && !command.server ? normalizeMcpGroupPath(command.group) : ''
    const defaults = Object.keys(state.defaults.mcpServerGroups ?? {})
    const assignments = { ...current.user.mcpServerGroups }

    for (const key of defaults) {
      const path = state.defaults.mcpServerGroups?.[key]

      if (from && scopedMcpIdentity(key) && (path === from || path?.startsWith(`${from}/`))) assignments[key] ??= path
    }
    let next = change({
      ...state,
      document: { ...current, user: { ...current.user, mcpServerGroups: assignments } },
      mcpServerGroups: { ...state.defaults.mcpServerGroups, ...current.user.mcpServerGroups },
    })

    // A deliberate return to the server must override a configured assignment
    // for this exact pair, even after the custom group itself is removed.
    for (const key of defaults) {
      const identity = scopedMcpIdentity(key)

      if (!identity || next.user.mcpServerGroups?.[key]) continue

      if (command.server === key || assignments[key]) {
        next.user.mcpServerGroups ??= {}
        next.user.mcpServerGroups[key] = serverGroupScopeKey(identity[0])
      }
    }
    const expected = layoutKey(next)

    if (expected !== layoutKey(current)) {
      const to = command.destination ? normalizeMcpGroupPath(command.destination) : undefined
      const transition =
        from && from !== to && !parseServerGroupIdentity(from) && !parseServerGroupIdentity(to)
          ? { id: `${Date.now()}-${randomUUID()}`, from, to }
          : undefined

      if (transition) next = recordTransition(next, transition)

      undo = { before: groupFields(current.user), expected, transition }
    }

    return next
  })
  const token = randomUUID()

  if (undo) {
    undoEntries.set(token, undo)
    const oldest = undoEntries.keys().next().value

    if (undoEntries.size > 32 && oldest) undoEntries.delete(oldest)
  }

  return serializeState(
    host,
    {
      ...state,
      document: saved,
      mcpServerGroups: { ...state.defaults.mcpServerGroups, ...saved.user.mcpServerGroups },
    },
    undo ? token : undefined,
  )
}

async function undoGroupRequest(host: Context, input: PreferenceInput & { token?: string }) {
  const token = requireText(input.token, 'Undo token')
  const entry = undoEntries.get(token)

  if (!entry) throw new Error('Undo expired. Refresh the groups.')

  const state = await readState(host, input)

  await state.store.transform((current) => {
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

  return snapshot(host, input)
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

  if (scope && identity && scope.serverKey !== identity[0]) throw new Error('MCP belongs to another server')

  let order: string[] | undefined

  if (input.order !== undefined) {
    const keys: unknown = JSON.parse(input.order)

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

  if (rawName.length > MAX_GROUP_NAME_LENGTH) throw new Error('Group names can contain at most 64 characters')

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

      if (parsedFull.segments.join('/').length > MAX_GROUP_NAME_LENGTH)
        throw new Error('Group names can contain at most 64 characters')

      storedFull = [parsedFull.root, ...parsedFull.segments].join('/')

      if (storedFull.length > MAX_GROUP_STORED_LENGTH) throw new Error('Group path is too long')
    } else {
      const lowerFull = normalizedFull.toLocaleLowerCase()

      if (lowerFull === '@server' || lowerFull.startsWith(SERVER_GROUP_PREFIX))
        throw new Error('This group name is reserved.')

      if (normalizedFull.length > MAX_GROUP_NAME_LENGTH)
        throw new Error('Group names can contain at most 64 characters')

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

  if (!Array.isArray(raw) || raw.length > 500) throw new Error('Group order is invalid')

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

    if (Object.keys(state.mcpPresets).length >= 50) throw new Error('You can save at most 50 MCP presets')

    return { user: { mcpPreset: { operation: 'save', name, states } } }
  })
}

async function updatePresetRequest(host: Context, input: PreferenceInput & { name?: string; states?: string }) {
  const name = requireText(input.name, 'Preset name')
  const states = presetStates(requireText(input.states, 'Preset states'))

  return apply(host, input, (state) => {
    if (!state.mcpPresets[name]) throw new Error('MCP preset no longer exists')

    return { user: { mcpPreset: { operation: 'update', name, states } } }
  })
}

async function renamePresetRequest(host: Context, input: PreferenceInput & { name?: string; next?: string }) {
  const current = requireText(input.name, 'Preset name')
  const next = normalizePresetName(requireText(input.next, 'New preset name'))

  return apply(host, input, (state) => {
    if (!state.mcpPresets[current]) throw new Error('MCP preset no longer exists')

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
    if (!state.mcpPresets[name]) throw new Error('MCP preset no longer exists')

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

  const rpc = await host.rpc.register(McpDeckPreferencesRpc, {
    desktopPresentation: (input) => saveDesktop(host, input),
    groupLayout: (input) => {
      const request = input as GroupSyncInput

      return request.layout === undefined ? groupLayoutRequest(request) : changed(groupLayoutRequest(request))
    },
    mergeGroups: (input) =>
      changed(mergeGroupsRequest(input as GroupSyncInput), (output) => JSON.parse(output).changed),
    state: (input) => stateRequest(host, input as PreferenceInput),
    moveGroup: (input) => changed(moveGroupRequest(host, input as PreferenceInput)),
    undoGroup: (input) => changed(undoGroupRequest(host, input as PreferenceInput)),
    setGroup: (input) =>
      changed(setGroupRequest(host, input as PreferenceInput & { server?: string; group?: string; order?: string })),
    createGroup: (input) =>
      changed(createGroupRequest(host, input as PreferenceInput & { parent?: string; name?: string })),
    deleteGroup: (input) => changed(deleteGroupRequest(host, input as PreferenceInput & { group?: string })),
    setGroupOrder: (input) =>
      changed(setGroupOrderRequest(host, input as PreferenceInput & { parent?: string; order?: string })),
    setPersistMcp: (input) => setPersistMcpRequest(host, input as PreferenceInput & { value?: boolean }),
    savePreset: (input) => savePresetRequest(host, input as PreferenceInput & { name?: string; states?: string }),
    updatePreset: (input) => updatePresetRequest(host, input as PreferenceInput & { name?: string; states?: string }),
    renamePreset: (input) => renamePresetRequest(host, input as PreferenceInput & { name?: string; next?: string }),
    deletePreset: (input) => deletePresetRequest(host, input as PreferenceInput & { name?: string }),
    clearMcpStates: (input) => clearMcpStatesRequest(host, input as PreferenceInput),
    setDesiredMcpState: (input) =>
      setDesiredMcpStateRequest(
        host,
        input as PreferenceInput & { scope?: string; server?: string; state?: 'enabled' | 'disabled' },
      ),
    setDesiredMcpStates: (input) =>
      setDesiredMcpStatesRequest(host, input as PreferenceInput & { scope?: string; states?: string }),
  })

  return () => rpc.dispose()
}
