import {
  type DesiredMcpState,
  type DesiredMcpStates,
  LEGACY_VERSION_FIELDS,
  type LayoutPresets,
  type McpPresets,
  type McpServerGroups,
  type PluginSettings,
  QUICK_ACTION_IDS,
  type QuickActionId,
  type SectionLayoutDefault,
  type SectionVisibility,
  type SidebarSection,
  type SkillGroups,
  parseLimitsRefreshMinutes,
  parseQuickActionOrder,
  parseQuickActionVisibility,
  parseSectionItemLimits,
  parseSectionLayout,
  parseSectionOrder,
  parseSectionPreferences,
} from '../../../shared/config'

import { migrateCodexAccountBindings as parseCodexAccountBindings } from './codex-account-bindings'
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
import { type ToolbarPin, parseToolbarPins } from './toolbar-pins'

export type {
  DesiredMcpState,
  DesiredMcpStates,
  LayoutPresets,
  McpPresets,
  McpServerGroups,
  PluginSettings,
  QuickActionId,
  QuickActionVisibility,
  SectionItemLimits,
  SectionLayoutDefault,
  SectionVisibility,
  SidebarRowDensity,
  SidebarSection,
  SkillGroups,
} from '../../../shared/config'

export {
  parseSectionItemLimits,
  parseSectionLayout,
  parseSectionOrder,
  parseSectionPreferences,
  preferencesScope,
} from '../../../shared/config'

export type PreferenceValues = {
  behavior?: Partial<PluginSettings>
  layout?: Partial<SectionLayoutDefault>
  desiredMcpStates?: DesiredMcpStates
}

export type PreferencesDocument = {
  global: ScopedPreferences
  worktrees: Record<string, ScopedPreferences>
  user: {
    skippedSkillConfirmations?: string[]
    onboardingCompleted?: boolean
    lastMcpDeckVersion?: string
    previousMcpDeckVersion?: string
    layoutPresets?: LayoutPresets
    mcpPresets?: McpPresets
    workspaceProfiles?: WorkspaceProfiles
    favoriteSkills?: string[]
    favoriteMcpServers?: string[]
    favoriteQuickActions?: QuickActionId[]
    recentSkills?: string[]
    recentQuickActions?: QuickActionId[]
    mcpServerGroups?: McpServerGroups
    mcpRowOrder?: string[]
    mcpGroupAfterRow?: Record<string, string>
    mcpGroupEdits?: GroupTransition[]
    mcpServerGroupPaths?: string[]
    mcpServerGroupOrder?: Record<string, string[]>
    skillGroups?: SkillGroups
    autoApprovePermissions?: boolean
    toolbarPins?: ToolbarPin[]
    codexAccountBindings?: Record<string, string>
    pendingResetAttempt?: PendingResetAttempt
  }
}
export type PendingResetAttempt = {
  providerID: string
  modelID: string
  accountID: string
  creditID?: string
  idempotencyKey: string
  createdAt: number
  connectionID?: string
}
export type WorkspaceProfiles = Record<string, string>

export type ResolvedPreferences = {
  behavior: PluginSettings
  layout: {
    sections: SectionVisibility
    expanded: SectionVisibility
    order: SidebarSection[]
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

function versionField(input: Record<string, unknown> | undefined, key: string, legacyKey: string) {
  const current = input?.[key]

  if (typeof current === 'string') return current

  const legacy = input?.[legacyKey]

  return typeof legacy === 'string' ? legacy : undefined
}

export function parsePluginSettings(value: unknown): Partial<PluginSettings> {
  const input = record(value)

  if (!input) return {}

  return {
    ...(typeof input.toggleKey === 'string' && input.toggleKey.trim() && { toggleKey: input.toggleKey.trim() }),
    ...(typeof input.focusKey === 'string' && input.focusKey.trim() && { focusKey: input.focusKey.trim() }),
    ...(typeof input.searchKey === 'string' && input.searchKey.trim() && { searchKey: input.searchKey.trim() }),
    ...(typeof input.persistMcp === 'boolean' && { persistMcp: input.persistMcp }),
    ...((input.codeModePlacement === 'mcp' || input.codeModePlacement === 'section') && {
      codeModePlacement: input.codeModePlacement,
    }),
    ...(parseLimitsRefreshMinutes(input.limitsRefreshMinutes) !== undefined && {
      limitsRefreshMinutes: parseLimitsRefreshMinutes(input.limitsRefreshMinutes),
    }),
    ...(typeof input.startInChat === 'boolean' && { startInChat: input.startInChat }),
    ...((input.toolbarOverflow === 'menu' || input.toolbarOverflow === 'wrap') && {
      toolbarOverflow: input.toolbarOverflow,
    }),
    ...(typeof input.showSessionTitle === 'boolean' && { showSessionTitle: input.showSessionTitle }),
    ...(typeof input.showSessionDate === 'boolean' && { showSessionDate: input.showSessionDate }),
    ...(typeof input.cornerFont === 'boolean' && { cornerFont: input.cornerFont }),
    ...((input.lspIconStyle === 'nerd' || input.lspIconStyle === 'text') && { lspIconStyle: input.lspIconStyle }),
    ...((input.rowDensity === 'compact' || input.rowDensity === 'comfortable') && {
      rowDensity: input.rowDensity,
    }),
    ...(Object.keys(parseSectionItemLimits(input.sectionItemLimits)).length > 0 && {
      sectionItemLimits: parseSectionItemLimits(input.sectionItemLimits),
    }),
    ...(parseQuickActionOrder(input.quickActionOrder) && {
      quickActionOrder: parseQuickActionOrder(input.quickActionOrder),
    }),
    ...(Object.keys(parseQuickActionVisibility(input.quickActionVisibility)).length > 0 && {
      quickActionVisibility: parseQuickActionVisibility(input.quickActionVisibility),
    }),
  }
}

export function parseLayoutPresets(value: unknown): LayoutPresets {
  const input = record(value)

  if (!input) return {}

  const presets: LayoutPresets = {}
  const entries = Object.entries(input).sort(([left], [right]) => left.localeCompare(right))

  for (const [candidate, preset] of entries) {
    const name = candidate.trim().slice(0, 64)
    const layout = parseSectionLayout(preset)

    if (name && layout && Object.keys(presets).length < 50) presets[name] = layout
  }

  return presets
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

  const presets: McpPresets = {}
  const names = new Set<string>()
  const entries = Object.entries(input).sort(([left], [right]) => left.localeCompare(right))

  for (const [candidate, preset] of entries) {
    const name = candidate.trim().slice(0, 64)
    const states = parseDesiredMcpStates(preset)
    const key = name.toLocaleLowerCase()

    if (name && !names.has(key) && Object.keys(states).length > 0 && Object.keys(presets).length < 50) {
      names.add(key)
      presets[name] = states
    }
  }

  return presets
}

function parseStringList(value: unknown) {
  if (!Array.isArray(value)) return

  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))].sort()
}

function parseRecentItems<T extends string>(value: unknown, accepts: (item: string) => item is T): T[] {
  if (!Array.isArray(value)) return []

  return [
    ...new Set(value.filter((item): item is T => typeof item === 'string' && item.length > 0 && accepts(item))),
  ].slice(0, 10)
}

export function parseRecentSkills(value: unknown): string[] {
  return parseRecentItems(value, (item): item is string => Boolean(item))
}

export function parseRecentQuickActions(value: unknown): QuickActionId[] {
  return parseRecentItems(value, (item): item is QuickActionId => QUICK_ACTION_IDS.includes(item as QuickActionId))
}

export function parseFavoriteQuickActions(value: unknown): QuickActionId[] {
  if (!Array.isArray(value)) return []

  const selected = new Set(
    value.filter((item): item is QuickActionId => QUICK_ACTION_IDS.includes(item as QuickActionId)),
  )

  return QUICK_ACTION_IDS.filter((id) => selected.has(id))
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

  return paths.slice(0, 500)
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

  return Object.fromEntries(entries.slice(0, 500)) as Record<string, string>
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

  const result: Record<string, string[]> = {}

  for (const [rawParent, rawOrder] of Object.entries(input)) {
    if (!Array.isArray(rawOrder)) continue

    const parent = normalizeGroupStorageValue(rawParent, true)

    if (rawParent.trim() && !parent) continue

    const order = parseGroupOrderNames(rawOrder, parent)

    if (order.length > 0) result[parent] = order
  }

  return result
}

export function parseSkillGroups(value: unknown): SkillGroups {
  const input = record(value)

  if (!input) return {}

  return Object.fromEntries(
    Object.entries(input).flatMap(([server, rawGroup]) => {
      const group = typeof rawGroup === 'string' ? rawGroup.trim().slice(0, 64) : ''

      return server.trim() && group ? [[server, group]] : []
    }),
  )
}

export { migrateCodexAccountBindings as parseCodexAccountBindings } from './codex-account-bindings'

export function parsePendingResetAttempt(value: unknown): PendingResetAttempt | undefined {
  const input = record(value)

  if (
    !input ||
    typeof input.providerID !== 'string' ||
    typeof input.modelID !== 'string' ||
    typeof input.accountID !== 'string' ||
    typeof input.idempotencyKey !== 'string' ||
    !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu.test(input.idempotencyKey) ||
    typeof input.createdAt !== 'number' ||
    !Number.isFinite(input.createdAt) ||
    (input.creditID !== undefined && typeof input.creditID !== 'string') ||
    (input.connectionID !== undefined && (typeof input.connectionID !== 'string' || !input.connectionID))
  )
    return

  return {
    providerID: input.providerID,
    modelID: input.modelID,
    accountID: input.accountID,
    idempotencyKey: input.idempotencyKey,
    createdAt: input.createdAt,
    ...(input.creditID && { creditID: input.creditID }),
    ...(input.connectionID && { connectionID: input.connectionID }),
  }
}

export function parseWorkspaceProfiles(value: unknown): WorkspaceProfiles {
  return Object.fromEntries(
    Object.entries(record(value) ?? {})
      .flatMap(([layout, rawMcp]) => {
        const layoutName = layout.trim().slice(0, 64)
        const mcpName = typeof rawMcp === 'string' ? rawMcp.trim().slice(0, 64) : ''

        return layoutName && mcpName ? [[layoutName, mcpName]] : []
      })
      .slice(0, 50),
  )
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
  const worktrees: PreferencesDocument['worktrees'] = {}
  const entries = Object.entries(worktreesInput ?? {}).sort(([left], [right]) => left.localeCompare(right))

  for (const [scope, candidate] of entries) {
    if (!scope) continue

    const candidateInput = record(candidate)
    const scopedBehavior = parsePluginSettings(candidateInput?.behavior)
    const scopedLayout = parseSectionLayout(candidateInput?.layout)
    const mcp = parseDesiredMcpStates(candidateInput?.mcp)

    if (Object.keys(scopedBehavior).length > 0 || scopedLayout || Object.keys(mcp).length > 0) {
      worktrees[scope] = {
        ...(Object.keys(scopedBehavior).length > 0 && { behavior: scopedBehavior }),
        ...(scopedLayout && { layout: scopedLayout }),
        ...(Object.keys(mcp).length > 0 && { mcp }),
      }
    }
  }

  return worktrees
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
  const lastMcpDeckVersion = versionField(userInput, 'lastMcpDeckVersion', LEGACY_VERSION_FIELDS.last)
  const previousMcpDeckVersion = versionField(userInput, 'previousMcpDeckVersion', LEGACY_VERSION_FIELDS.previous)
  const skippedSkillConfirmations = parseStringList(userInput?.skippedSkillConfirmations)
  const layoutPresets = parseLayoutPresets(userInput?.layoutPresets)
  const mcpPresets = parseMcpPresets(userInput?.mcpPresets)
  const favoriteSkills = parseStringList(userInput?.favoriteSkills)
  const favoriteMcpServers = parseStringList(userInput?.favoriteMcpServers)
  const favoriteQuickActions = parseFavoriteQuickActions(userInput?.favoriteQuickActions)
  const recentSkills = parseRecentSkills(userInput?.recentSkills)
  const recentQuickActions = parseRecentQuickActions(userInput?.recentQuickActions)
  const mcpServerGroups = parseMcpServerGroups(userInput?.mcpServerGroups)
  const mcpRowOrder = parseMcpRowOrder(userInput?.mcpRowOrder)
  const mcpGroupAfterRow = parseGroupAfterRow(userInput?.mcpGroupAfterRow)
  const mcpGroupEdits = transitions(userInput?.mcpGroupEdits)
  const mcpServerGroupPaths = parseMcpGroupPaths(userInput?.mcpServerGroupPaths)
  const mcpServerGroupOrder = parseMcpGroupOrder(userInput?.mcpServerGroupOrder)
  const skillGroups = parseSkillGroups(userInput?.skillGroups)
  const codexAccountBindings = parseCodexAccountBindings(userInput?.codexAccountBindings)
  const pendingResetAttempt = parsePendingResetAttempt(userInput?.pendingResetAttempt)
  const workspaceProfiles = parseWorkspaceProfiles(userInput?.workspaceProfiles)

  return {
    global: {
      ...(Object.keys(behavior).length > 0 && { behavior }),
      ...(layout && { layout }),
      ...(Object.keys(globalMcp).length > 0 && { mcp: globalMcp }),
    },
    worktrees,
    user: {
      ...(skippedSkillConfirmations && { skippedSkillConfirmations }),
      ...(typeof userInput?.onboardingCompleted === 'boolean' && {
        onboardingCompleted: userInput.onboardingCompleted,
      }),
      ...(lastMcpDeckVersion !== undefined && { lastMcpDeckVersion }),
      ...(previousMcpDeckVersion !== undefined && { previousMcpDeckVersion }),
      ...(Object.keys(layoutPresets).length > 0 && { layoutPresets }),
      ...(Object.keys(mcpPresets).length > 0 && { mcpPresets }),
      ...(favoriteSkills && { favoriteSkills }),
      ...(favoriteMcpServers?.length && { favoriteMcpServers }),
      ...(favoriteQuickActions.length > 0 && { favoriteQuickActions }),
      ...(recentSkills.length > 0 && { recentSkills }),
      ...(recentQuickActions.length > 0 && { recentQuickActions }),
      ...(Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups }),
      ...(mcpRowOrder.length > 0 && { mcpRowOrder }),
      ...(Object.keys(mcpGroupAfterRow).length > 0 && { mcpGroupAfterRow }),
      ...(mcpGroupEdits.length > 0 && { mcpGroupEdits }),
      ...(mcpServerGroupPaths.length > 0 && { mcpServerGroupPaths }),
      ...(Object.keys(mcpServerGroupOrder).length > 0 && { mcpServerGroupOrder }),
      ...(Object.keys(skillGroups).length > 0 && { skillGroups }),
      ...(Object.keys(codexAccountBindings).length > 0 && { codexAccountBindings }),
      ...(pendingResetAttempt && { pendingResetAttempt }),
      ...(typeof userInput?.autoApprovePermissions === 'boolean' && {
        autoApprovePermissions: userInput.autoApprovePermissions,
      }),
      ...(Object.keys(workspaceProfiles).length > 0 && { workspaceProfiles }),
      ...(parseToolbarPins(userInput?.toolbarPins).length > 0 && {
        toolbarPins: parseToolbarPins(userInput?.toolbarPins),
      }),
    },
  }
}

function parseValues(value: PreferenceValues | undefined): PreferenceValues {
  if (!value) return {}

  return {
    behavior: parsePluginSettings(value.behavior),
    layout: {
      sections: parseSectionPreferences(value.layout?.sections),
      expanded: parseSectionPreferences(value.layout?.expanded),
      ...(parseSectionOrder(value.layout?.order) && { order: parseSectionOrder(value.layout?.order) }),
    },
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
  const sections = { ...input.builtIns.layout.sections }
  const expanded = { ...input.builtIns.layout.expanded }
  let order = [...input.builtIns.layout.order]
  const desiredMcpStates = { ...input.builtIns.desiredMcpStates }

  for (const layer of layers) {
    const sectionItemLimits = { ...behavior.sectionItemLimits, ...layer.behavior?.sectionItemLimits }
    const quickActionVisibility = { ...behavior.quickActionVisibility, ...layer.behavior?.quickActionVisibility }

    Object.assign(behavior, layer.behavior)
    behavior.sectionItemLimits = sectionItemLimits
    behavior.quickActionVisibility = quickActionVisibility
    Object.assign(sections, layer.layout?.sections)
    Object.assign(expanded, layer.layout?.expanded)

    if (layer.layout?.order?.length) order = [...layer.layout.order]

    Object.assign(desiredMcpStates, layer.desiredMcpStates)
  }

  return { behavior, layout: { sections, expanded, order }, desiredMcpStates }
}
