import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  type PreferenceTarget,
  type PreferencesDocument,
  type PreferencesUpdate,
  builtInPreferences,
  createPreferencesStore,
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
    mcpPresets: state.mcpPresets,
    persistMcp: active.behavior.persistMcp,
    selectedPersistMcp: selected.behavior.persistMcp,
    itemLimit: active.behavior.sectionItemLimits.mcp ?? 0,
    selectedItemLimit: selected.behavior.sectionItemLimits.mcp ?? 0,
    folderOverrides: {
      persistMcp: worktreeDocument?.behavior?.persistMcp !== undefined,
      itemLimit: worktreeDocument?.behavior?.sectionItemLimits?.mcp !== undefined,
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
  const group = typeof input.group === 'string' ? input.group : undefined

  if (group !== undefined && group.trim().length === 0) throw new Error('Group name is required')

  if (group !== undefined && group.length > 64) throw new Error('Group names can contain at most 64 characters')

  return apply(host, input, () => ({ user: { mcpServerGroup: { name: server, group } } }))
}

async function setPersistMcpRequest(host: Context, input: PreferenceInput & { value?: boolean }) {
  if (typeof input.value !== 'boolean') throw new Error('MCP persistence value is required')

  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    behavior: { persistMcp: input.value },
  }))
}

async function setItemLimitRequest(host: Context, input: PreferenceInput & { value?: number }) {
  if (typeof input.value !== 'number' || !Number.isSafeInteger(input.value) || input.value < 0)
    throw new Error('Enter a non-negative whole number (0 for All)')

  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    behavior: { sectionItemLimits: { mcp: input.value as number } },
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
    setPersistMcp: (input) => setPersistMcpRequest(host, input as PreferenceInput & { value?: boolean }),
    setItemLimit: (input) => setItemLimitRequest(host, input as PreferenceInput & { value?: number }),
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
