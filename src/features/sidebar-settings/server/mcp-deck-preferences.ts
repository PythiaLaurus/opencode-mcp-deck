import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  type PreferenceTarget,
  type PreferencesDocument,
  type PreferencesUpdate,
  builtInPreferences,
  createPreferencesStore,
  normalizeMcpGroupPath,
  normalizePresetName,
  parseDesiredMcpStates,
  resolvePreferences,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'
import { McpDeckPreferencesRpc } from '../rpc'

import { readServerConfiguredDefaults } from './configured-defaults'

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

function stateRoot() {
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

async function readState(host: Context, input: PreferenceInput) {
  await verifySession(host, input)
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input)
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID))
  const store = createPreferencesStore(stateRoot())
  const document = await store.load()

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

function serializeState(host: Context, state: PreferenceState) {
  const builtIns = builtInPreferences(pluginConfig(host.options))
  const global = scopedValues(state.document.global)
  const worktreeDocument = state.scopeKey ? state.document.worktrees[state.scopeKey] : undefined
  const worktree = scopedValues(worktreeDocument)
  const active = resolvePreferences({
    builtIns,
    pluginOptions: state.defaults,
    global,
    worktree,
  })
  const selected =
    state.preferenceScope === 'worktree'
      ? active
      : resolvePreferences({ builtIns, pluginOptions: state.defaults, global })

  return JSON.stringify({
    scopeKey: state.scopeKey ?? 'global',
    preferenceScope: state.preferenceScope,
    canUseWorktreeScope: Boolean(state.scopeKey),
    favoriteMcpServers: state.document.user.favoriteMcpServers ?? [],
    mcpServerGroups: state.mcpServerGroups,
    mcpGroupPaths: state.document.user.mcpServerGroupPaths ?? [],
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

async function stateRequest(host: Context, input: PreferenceInput) {
  return snapshot(host, input)
}

async function toggleFavoriteRequest(host: Context, input: PreferenceInput & { server?: string }) {
  const server = requireText(input.server, 'MCP server')

  return apply(host, input, (state) => {
    const next = !(state.document.user.favoriteMcpServers?.includes(server) ?? false)

    return { user: { favoriteMcpServer: { name: server, favorite: next } } }
  })
}

async function setGroupRequest(host: Context, input: PreferenceInput & { server?: string; group?: string }) {
  const server = requireText(input.server, 'MCP server')
  const rawGroup = typeof input.group === 'string' ? input.group : undefined
  const group = rawGroup === undefined ? undefined : normalizeMcpGroupPath(rawGroup)

  if (rawGroup !== undefined && !group) throw new Error('Group name is required')

  if (group !== undefined && group.length > 64) throw new Error('Group names can contain at most 64 characters')

  return apply(host, input, () => ({ user: { mcpServerGroup: { name: server, group } } }))
}

function knownGroupPaths(state: PreferenceState) {
  const paths = new Set<string>()
  const add = (raw: unknown) => {
    if (typeof raw !== 'string') return

    const path = normalizeMcpGroupPath(raw)

    if (!path) return

    const segments = path.split('/')

    for (let index = 1; index <= segments.length; index += 1) paths.add(segments.slice(0, index).join('/'))
  }

  const savedPaths = state.document.user.mcpServerGroupPaths ?? []
  const assignedGroups = Object.values(state.mcpServerGroups)

  for (const path of savedPaths) add(path)
  for (const group of assignedGroups) add(group)

  return paths
}

async function createGroupRequest(host: Context, input: PreferenceInput & { parent?: string; name?: string }) {
  const rawName = requireText(input.name, 'Group name').trim()

  if (rawName.includes('/')) throw new Error('Group names cannot contain /.')

  const initialParent = normalizeMcpGroupPath(typeof input.parent === 'string' ? input.parent : '')

  return apply(host, input, (state) => {
    const existing = knownGroupPaths(state)
    let parent = initialParent

    if (parent) {
      const match = [...existing].find((path) => path.toLocaleLowerCase() === parent.toLocaleLowerCase())

      parent = match ?? parent
    }

    const fullPath = [parent, rawName].filter(Boolean).join('/')

    if (fullPath.length > 64) throw new Error('Group names can contain at most 64 characters')

    if ([...existing].some((path) => path.toLocaleLowerCase() === fullPath.toLocaleLowerCase()))
      throw new Error('A group with this name already exists.')

    return { user: { mcpServerGroupCreate: { parent, name: rawName } } }
  })
}

async function deleteGroupRequest(host: Context, input: PreferenceInput & { group?: string }) {
  const group = normalizeMcpGroupPath(requireText(input.group, 'Group name'))

  if (!group) throw new Error('Group name is required')

  return apply(host, input, (state) => {
    const existing = knownGroupPaths(state)
    const match = [...existing].find((path) => path.toLocaleLowerCase() === group.toLocaleLowerCase())

    if (!match) throw new Error('Group no longer exists. Refresh and try again.')

    return { user: { mcpServerGroupDelete: { path: match } } }
  })
}

async function setGroupOrderRequest(host: Context, input: PreferenceInput & { parent?: string; order?: string }) {
  const parent = normalizeMcpGroupPath(typeof input.parent === 'string' ? input.parent : '')

  if (typeof input.order !== 'string') throw new Error('Group order is required')

  let raw: unknown

  try {
    raw = JSON.parse(input.order)
  } catch {
    throw new Error('Group order is invalid')
  }

  if (!Array.isArray(raw) || raw.length > 500) throw new Error('Group order is invalid')

  const seen = new Set<string>()
  const order: string[] = []

  for (const item of raw) {
    if (typeof item !== 'string') throw new Error('Group order is invalid')

    const name = item.trim()

    if (!name || name.length > 64 || name.includes('/')) throw new Error('Group order is invalid')

    const key = name.toLocaleLowerCase()

    if (seen.has(key)) continue

    seen.add(key)
    order.push(name)
  }

  return apply(host, input, () => ({ user: { mcpServerGroupOrder: { parent, order } } }))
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
  const rpc = await host.rpc.register(McpDeckPreferencesRpc, {
    state: (input) => stateRequest(host, input as PreferenceInput),
    toggleFavorite: (input) => toggleFavoriteRequest(host, input as PreferenceInput & { server?: string }),
    setGroup: (input) => setGroupRequest(host, input as PreferenceInput & { server?: string; group?: string }),
    createGroup: (input) => createGroupRequest(host, input as PreferenceInput & { parent?: string; name?: string }),
    deleteGroup: (input) => deleteGroupRequest(host, input as PreferenceInput & { group?: string }),
    setGroupOrder: (input) =>
      setGroupOrderRequest(host, input as PreferenceInput & { parent?: string; order?: string }),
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
