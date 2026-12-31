import {
  type DesiredMcpState,
  type DesiredMcpStates,
  type McpPresets,
  type McpServerGroups,
  type PluginSettings,
  type SectionLayoutDefault,
  type SectionVisibility,
  parseSectionItemLimits,
  parseSectionLayout,
} from '../../../shared/config'

import {
  GROUP_START,
  groupPathKey,
  normalizeGroupStorageValue,
  parseServerGroupIdentity,
  scopedMcpIdentity,
  serverGroupScopeKey,
  validGroupOrderName,
} from './group-assignments'
import { type GroupTransition, transitions } from './group-edit'

export type {
  DesiredMcpState,
  DesiredMcpStates,
  McpPresets,
  McpServerGroups,
  PluginSettings,
  SectionItemLimits,
  SectionLayoutDefault,
  SectionVisibility,
  SidebarRowDensity,
  SidebarSection,
} from '../../../shared/config'

export { parseSectionItemLimits, parseSectionLayout, preferencesScope } from '../../../shared/config'

export type PreferenceValues = {
  behavior?: Partial<PluginSettings>
  layout?: Partial<SectionLayoutDefault>
  desiredMcpStates?: DesiredMcpStates
}

export type PreferencesDocument = {
  global: ScopedPreferences
  worktrees: Record<string, ScopedPreferences>
  user: {
    serverId?: string
    mcpPresets?: McpPresets
    favoriteMcpServers?: string[]
    mcpServerGroups?: McpServerGroups
    mcpRowOrder?: string[]
    mcpGroupAfterRow?: Record<string, string>
    mcpGroupEdits?: GroupTransition[]
    mcpServerGroupPaths?: string[]
    mcpServerGroupOrder?: Record<string, string[]>
  }
}

export type ResolvedPreferences = {
  behavior: PluginSettings
  layout: {
    expanded: SectionVisibility
  }
  desiredMcpStates: DesiredMcpStates
}

export type ScopedPreferences = {
  behavior?: Partial<PluginSettings>
  layout?: SectionLayoutDefault
  mcp?: DesiredMcpStates
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return

  return value as Record<string, unknown>
}

export function parsePluginSettings(value: unknown): Partial<PluginSettings> {
  const input = record(value)

  if (!input) return {}

  // The first MCP Deck release used this key for all terminal icons.
  const iconStyle = input.iconStyle ?? input.lspIconStyle

  return {
    ...(typeof input.focusKey === 'string' && input.focusKey.trim() && { focusKey: input.focusKey.trim() }),
    ...(typeof input.persistMcp === 'boolean' && { persistMcp: input.persistMcp }),
    ...(typeof input.cornerFont === 'boolean' && { cornerFont: input.cornerFont }),
    ...((iconStyle === 'nerd' || iconStyle === 'text') && { iconStyle }),
    ...((input.rowDensity === 'compact' || input.rowDensity === 'comfortable') && {
      rowDensity: input.rowDensity,
    }),
    ...(Object.keys(parseSectionItemLimits(input.sectionItemLimits)).length > 0 && {
      sectionItemLimits: parseSectionItemLimits(input.sectionItemLimits),
    }),
  }
}

export function parseDesiredMcpStates(value: unknown): DesiredMcpStates {
  const input = record(value)

  if (!input) return {}

  return Object.fromEntries(
    Object.entries(input)
      .filter(
        (entry): entry is [string, DesiredMcpState] =>
          Boolean(entry[0]) && (entry[1] === 'enabled' || entry[1] === 'disabled'),
      )
      .sort(([left], [right]) => left.localeCompare(right)),
  )
}

export function parseMcpPresets(value: unknown): McpPresets {
  const input = record(value)

  if (!input) return {}

  const presets = new Map<string, DesiredMcpStates>()
  const names = new Set<string>()
  const entries = Object.entries(input).sort(([left], [right]) => left.localeCompare(right))

  for (const [candidate, preset] of entries) {
    const name = candidate.trim()
    const states = parseDesiredMcpStates(preset)
    const key = name.toLocaleLowerCase()

    if (name && !names.has(key) && Object.keys(states).length > 0) {
      names.add(key)
      presets.set(name, states)
    }
  }

  return Object.fromEntries(presets)
}

function parseStringList(value: unknown) {
  if (!Array.isArray(value)) return

  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))].sort()
}

export function parseMcpServerGroups(value: unknown): McpServerGroups {
  const input = record(value)

  if (!input) return {}

  return Object.fromEntries(
    Object.entries(input).flatMap(([server, rawGroup]) => {
      const scoped = scopedMcpIdentity(server)
      const group =
        typeof rawGroup === 'string'
          ? normalizeGroupStorageValue(rawGroup, Boolean(scoped && rawGroup === serverGroupScopeKey(scoped[0])))
          : ''

      return server.trim() && group ? [[server, group]] : []
    }),
  )
}

export function parseMcpGroupPaths(value: unknown): string[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const paths: string[] = []

  for (const raw of value) {
    if (typeof raw !== 'string') continue

    const path = normalizeGroupStorageValue(raw)
    const key = groupPathKey(path)

    if (!path || seen.has(key)) continue

    seen.add(key)
    paths.push(path)
  }

  return paths
}

// An optional row anchor places a subgroup between two direct MCPs. A
// missing or filtered anchor leaves the subgroup in normal sibling order.
export function parseGroupAfterRow(value: unknown) {
  const entries = Object.entries(record(value) ?? {}).filter(([path, row]) => {
    if (typeof row !== 'string' || !path.includes('/') || normalizeGroupStorageValue(path) !== path) return false

    if (row === GROUP_START) return true

    const identity = scopedMcpIdentity(row)
    const scope = parseServerGroupIdentity(path)

    return identity && (!scope || scope.serverKey === identity[0])
  })

  return Object.fromEntries(entries) as Record<string, string>
}

export function parseMcpRowOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return []

  return [...new Set(value.filter((key): key is string => typeof key === 'string' && Boolean(scopedMcpIdentity(key))))]
}

export function parseGroupOrderNames(value: unknown, parent: string) {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const order: string[] = []

  for (const raw of value) {
    if (typeof raw !== 'string') continue

    const name = raw.trim()

    if (!validGroupOrderName(name, parent) || seen.has(name)) continue

    seen.add(name)
    order.push(name)
  }

  return order
}

export function parseMcpGroupOrder(value: unknown): Record<string, string[]> {
  const input = record(value)

  if (!input) return {}

  const result = new Map<string, string[]>()

  for (const [rawParent, rawOrder] of Object.entries(input)) {
    if (!Array.isArray(rawOrder)) continue

    const parent = normalizeGroupStorageValue(rawParent, true)

    if (rawParent.trim() && !parent) continue

    const order = parseGroupOrderNames(rawOrder, parent)

    if (order.length > 0) result.set(parent, order)
  }

  return Object.fromEntries(result)
}

export function emptyPreferencesDocument(): PreferencesDocument {
  return {
    global: {},
    worktrees: {},
    user: {},
  }
}

function parseWorktrees(value: unknown) {
  const worktreesInput = record(value)
  const worktrees = new Map<string, ScopedPreferences>()
  const entries = Object.entries(worktreesInput ?? {}).sort(([left], [right]) => left.localeCompare(right))

  for (const [scope, candidate] of entries) {
    if (!scope) continue

    const candidateInput = record(candidate)
    const scopedBehavior = parsePluginSettings(candidateInput?.behavior)
    const scopedLayout = parseSectionLayout(candidateInput?.layout)
    const mcp = parseDesiredMcpStates(candidateInput?.mcp)

    if (Object.keys(scopedBehavior).length > 0 || scopedLayout || Object.keys(mcp).length > 0) {
      worktrees.set(scope, {
        ...(Object.keys(scopedBehavior).length > 0 && { behavior: scopedBehavior }),
        ...(scopedLayout && { layout: scopedLayout }),
        ...(Object.keys(mcp).length > 0 && { mcp }),
      })
    }
  }

  return Object.fromEntries(worktrees)
}

export function parseServerId(value: unknown): string | undefined {
  if (typeof value !== 'string') return

  const trimmed = value.trim()

  if (
    !trimmed ||
    trimmed !== value ||
    trimmed.length > 256 ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}\s/?#@]/u.test(trimmed)
  )
    return

  return trimmed
}

export function parsePreferencesDocument(value: unknown): PreferencesDocument {
  const input = record(value)

  if (!input) throw new Error('Invalid preferences document')

  const globalInput = record(input.global)
  const behavior = parsePluginSettings(globalInput?.behavior)
  const layout = parseSectionLayout(globalInput?.layout)
  const globalMcp = parseDesiredMcpStates(globalInput?.mcp)
  const worktrees = parseWorktrees(input.worktrees)
  const userInput = record(input.user)
  const serverId = parseServerId(userInput?.serverId)
  const mcpPresets = parseMcpPresets(userInput?.mcpPresets)
  const favoriteMcpServers = parseStringList(userInput?.favoriteMcpServers)
  const mcpServerGroups = parseMcpServerGroups(userInput?.mcpServerGroups)
  const mcpRowOrder = parseMcpRowOrder(userInput?.mcpRowOrder)
  const mcpGroupAfterRow = parseGroupAfterRow(userInput?.mcpGroupAfterRow)
  const mcpGroupEdits = transitions(userInput?.mcpGroupEdits)
  const mcpServerGroupPaths = parseMcpGroupPaths(userInput?.mcpServerGroupPaths)
  const mcpServerGroupOrder = parseMcpGroupOrder(userInput?.mcpServerGroupOrder)

  return {
    global: {
      ...(Object.keys(behavior).length > 0 && { behavior }),
      ...(layout && { layout }),
      ...(Object.keys(globalMcp).length > 0 && { mcp: globalMcp }),
    },
    worktrees,
    user: {
      ...(serverId && { serverId }),
      ...(Object.keys(mcpPresets).length > 0 && { mcpPresets }),
      ...(favoriteMcpServers?.length && { favoriteMcpServers }),
      ...(Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups }),
      ...(mcpRowOrder.length > 0 && { mcpRowOrder }),
      ...(Object.keys(mcpGroupAfterRow).length > 0 && { mcpGroupAfterRow }),
      ...(mcpGroupEdits.length > 0 && { mcpGroupEdits }),
      ...(mcpServerGroupPaths.length > 0 && { mcpServerGroupPaths }),
      ...(Object.keys(mcpServerGroupOrder).length > 0 && { mcpServerGroupOrder }),
    },
  }
}

function parseValues(value: PreferenceValues | undefined): PreferenceValues {
  if (!value) return {}

  return {
    behavior: parsePluginSettings(value.behavior),
    layout: parseSectionLayout(value.layout),
    desiredMcpStates: parseDesiredMcpStates(value.desiredMcpStates),
  }
}

export function resolvePreferences(input: {
  builtIns: ResolvedPreferences
  pluginOptions?: PreferenceValues
  global?: PreferenceValues
  worktree?: PreferenceValues
  session?: PreferenceValues
}): ResolvedPreferences {
  const layers = [
    parseValues(input.pluginOptions),
    parseValues(input.global),
    parseValues(input.worktree),
    parseValues(input.session),
  ]
  const behavior = { ...input.builtIns.behavior }
  const expanded = { ...input.builtIns.layout.expanded }
  const desiredMcpStates = new Map<string, DesiredMcpState>(Object.entries(input.builtIns.desiredMcpStates))

  for (const layer of layers) {
    const sectionItemLimits = { ...behavior.sectionItemLimits, ...layer.behavior?.sectionItemLimits }

    Object.assign(behavior, layer.behavior)
    behavior.sectionItemLimits = sectionItemLimits
    Object.assign(expanded, layer.layout?.expanded)

    const desiredEntries = Object.entries(layer.desiredMcpStates ?? {})

    for (const [name, state] of desiredEntries) desiredMcpStates.set(name, state)
  }

  return { behavior, layout: { expanded }, desiredMcpStates: Object.fromEntries(desiredMcpStates) }
}
