import { changeCodexBinding } from './codex-account-bindings'
import { assignGroup, assignMcpGroup, normalizeMcpGroupPath } from './group-assignments'
import {
  type McpServerGroups,
  type PreferencesDocument,
  type SkillGroups,
  type WorkspaceProfiles,
  parseCodexAccountBindings,
  parseDesiredMcpStates,
  parseFavoriteQuickActions,
  parseLayoutPresets,
  parseMcpGroupOrder,
  parseMcpGroupPaths,
  parseMcpPresets,
  parseMcpServerGroups,
  parsePluginSettings,
  parseRecentQuickActions,
  parseRecentSkills,
  parseSectionLayout,
  parseSkillGroups,
  parseWorkspaceProfiles,
} from './schema'
import { changeToolbarPins } from './toolbar-pins'

import type { PreferenceTarget, PreferencesUpdate } from './updates'

function parseSkillConfirmations(value: unknown) {
  if (!Array.isArray(value)) return []

  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))].sort()
}

function targetPreferences(document: PreferencesDocument, target: PreferenceTarget) {
  return target.kind === 'global' ? document.global : (document.worktrees[target.key] ?? {})
}

function isEmptyScope(value: PreferencesDocument['global']) {
  return !value.behavior && !value.layout && !value.mcp
}

function addMcpGroupPath(paths: Set<string>, path: string) {
  if (!path) return

  paths.add(path)

  const segments = path.split('/')

  for (let index = 1; index < segments.length; index += 1) paths.add(segments.slice(0, index).join('/'))
}

function parseGroupSegmentOrder(value: readonly string[]) {
  const seen = new Set<string>()
  const order: string[] = []

  for (const raw of value) {
    const name = typeof raw === 'string' ? raw.trim() : ''
    const key = name.toLocaleLowerCase()

    if (!name || name.length > 64 || name.includes('/') || seen.has(key)) continue

    seen.add(key)
    order.push(name)
  }

  return order
}

function deletedGroupReplacement(
  value: string,
  target: string,
  targetLower: string,
  parentPath: string,
): string | undefined {
  const normalized = normalizeMcpGroupPath(value)
  const lower = normalized.toLocaleLowerCase()

  if (lower === targetLower) return parentPath

  if (
    lower.length > targetLower.length &&
    lower.slice(0, targetLower.length) === targetLower &&
    lower.charAt(targetLower.length) === '/'
  ) {
    const suffix = normalized.slice(target.length + 1)

    return parentPath ? [parentPath, suffix].join('/') : ''
  }

  return undefined
}

function uniqueOrderNames(names: readonly string[]) {
  const seen = new Set<string>()
  const result: string[] = []

  for (const name of names) {
    const lower = name.toLocaleLowerCase()

    if (seen.has(lower)) continue

    seen.add(lower)
    result.push(name)
  }

  return result
}

function rewriteDeletedGroupOrder(
  order: Record<string, string[]>,
  target: string,
  targetLower: string,
  parentPath: string,
  parentLower: string,
  segment: string,
) {
  const oldEntries = Object.entries(order)
  let parentKey = parentPath

  for (const [key] of oldEntries) {
    if (normalizeMcpGroupPath(key).toLocaleLowerCase() === parentLower) parentKey = key
  }

  let deletedChildren: string[] = []
  const nextOrder: Record<string, string[]> = {}

  for (const [key, list] of oldEntries) {
    const keyLower = normalizeMcpGroupPath(key).toLocaleLowerCase()

    if (keyLower === targetLower) {
      deletedChildren = list
      continue
    }

    if (
      targetLower.length < keyLower.length &&
      keyLower.slice(0, targetLower.length) === targetLower &&
      keyLower.charAt(targetLower.length) === '/'
    ) {
      if (parentPath) {
        const suffix = key.slice(target.length + 1)
        const nextKey = [parentPath, suffix].join('/')

        nextOrder[nextKey] = uniqueOrderNames([...(nextOrder[nextKey] ?? []), ...list])
      }

      continue
    }

    nextOrder[key] = list
  }

  const parentList = [...(nextOrder[parentKey] ?? [])]
  const children = parentPath
    ? deletedChildren.filter((name) => name.toLocaleLowerCase() !== segment.toLocaleLowerCase())
    : []
  const index = parentList.findIndex((name) => name.toLocaleLowerCase() === segment.toLocaleLowerCase())

  if (index !== -1) parentList.splice(index, 1, ...children)
  else if (children.length > 0) parentList.push(...children)

  const cleaned = uniqueOrderNames(parentList)

  if (cleaned.length > 0) nextOrder[parentKey] = cleaned
  else delete nextOrder[parentKey]

  for (const key of Object.keys(order)) delete order[key]
  for (const [key, list] of Object.entries(nextOrder)) order[key] = list
}

function removeDeletedGroup(
  groupPaths: Set<string>,
  assignments: McpServerGroups,
  order: Record<string, string[]>,
  path: string,
) {
  const target = normalizeMcpGroupPath(path)

  if (!target) return

  const targetLower = target.toLocaleLowerCase()
  const slash = target.lastIndexOf('/')
  const parentPath = slash === -1 ? '' : target.slice(0, slash)
  const parentLower = parentPath.toLocaleLowerCase()
  const segment = slash === -1 ? target : target.slice(slash + 1)

  for (const key of Object.keys(assignments)) {
    const replacement = deletedGroupReplacement(assignments[key], target, targetLower, parentPath)

    if (replacement === undefined) continue

    if (replacement) assignments[key] = replacement
    else delete assignments[key]
  }

  for (const pathValue of groupPaths) {
    const replacement = deletedGroupReplacement(pathValue, target, targetLower, parentPath)

    if (replacement === undefined) continue

    groupPaths.delete(pathValue)

    if (replacement) addMcpGroupPath(groupPaths, replacement)
  }

  if (parentPath) addMcpGroupPath(groupPaths, parentPath)

  rewriteDeletedGroupOrder(order, target, targetLower, parentPath, parentLower, segment)
}

function retargetProfileMcp(profiles: WorkspaceProfiles, previous: string, next?: string) {
  for (const layout of Object.keys(profiles)) {
    if (profiles[layout].toLocaleLowerCase() !== previous.toLocaleLowerCase()) continue

    if (next) profiles[layout] = next
    else delete profiles[layout]
  }
}

// Keep the ordered, independent mutations together as one atomic document update.
// oxlint-disable-next-line sonarjs/cognitive-complexity
export function applyPreferencesUpdate(current: PreferencesDocument, update: PreferencesUpdate): PreferencesDocument {
  const target =
    update.target ?? (update.mcp?.scope ? targetForLegacyScope(update.mcp.scope) : { kind: 'global' as const })
  const existing = targetPreferences(current, target)

  if (
    update.expectedScope &&
    update.expectedScope !== JSON.stringify({ layout: existing.layout, mcp: existing.mcp, behavior: existing.behavior })
  ) {
    throw new Error('Settings changed after this preview; reopen the import preview')
  }

  const behavior = {
    ...(!update.clearBehavior && existing.behavior),
    ...parsePluginSettings(update.behavior),
  }
  const sectionItemLimits = {
    ...(!update.clearBehavior && existing.behavior?.sectionItemLimits),
    ...parsePluginSettings(update.behavior).sectionItemLimits,
  }

  if (Object.keys(sectionItemLimits).length > 0) behavior.sectionItemLimits = sectionItemLimits

  const quickActionVisibility = {
    ...(!update.clearBehavior && existing.behavior?.quickActionVisibility),
    ...parsePluginSettings(update.behavior).quickActionVisibility,
  }

  if (Object.keys(quickActionVisibility).length > 0) behavior.quickActionVisibility = quickActionVisibility

  const mcpUpdate = {
    ...update.mcp?.states,
    ...(update.mcp?.name && update.mcp.state && { [update.mcp.name]: update.mcp.state }),
  }
  const mcp = parseDesiredMcpStates({
    ...(!update.clearMcp && existing.mcp),
    ...mcpUpdate,
  })
  const scope = {
    ...(Object.keys(behavior).length > 0 && { behavior }),
    ...((update.layout ?? (!update.clearLayout && existing.layout)) && {
      layout: parseSectionLayout(update.layout ?? existing.layout),
    }),
    ...(Object.keys(mcp).length > 0 && { mcp }),
  }
  const worktrees = { ...current.worktrees }

  if (target.kind === 'worktree') {
    if (isEmptyScope(scope)) delete worktrees[target.key]
    else worktrees[target.key] = scope
  }

  if (update.clearAllMcp) {
    for (const [key, value] of Object.entries(worktrees)) {
      if (!value.mcp) continue

      const rest = { ...value }

      delete rest.mcp

      if (isEmptyScope(rest)) delete worktrees[key]
      else worktrees[key] = rest
    }
  }

  let globalScope = target.kind === 'global' ? scope : current.global

  if (update.clearAllMcp && globalScope.mcp) {
    const rest = { ...globalScope }

    delete rest.mcp
    globalScope = rest
  }

  const skippedSkillConfirmations = new Set(
    update.user?.skippedSkillConfirmations
      ? parseSkillConfirmations(update.user.skippedSkillConfirmations)
      : current.user.skippedSkillConfirmations,
  )
  const skillConfirmation = update.user?.skillConfirmation

  if (update.user?.clearSkillConfirmations) skippedSkillConfirmations.clear()

  if (skillConfirmation?.location) {
    if (skillConfirmation.skipped) skippedSkillConfirmations.add(skillConfirmation.location)
    else skippedSkillConfirmations.delete(skillConfirmation.location)
  }

  const layoutPresets = { ...(update.user?.layoutPresets ?? current.user.layoutPresets) }
  const presetUpdate = update.user?.layoutPreset

  if (presetUpdate) {
    if (presetUpdate.previousName) delete layoutPresets[presetUpdate.previousName]

    const name = presetUpdate.name.trim().slice(0, 64)
    const layout = parseSectionLayout(presetUpdate.layout)

    if (name && layout) layoutPresets[name] = layout
    else if (name) delete layoutPresets[name]
  }

  const parsedLayoutPresets = parseLayoutPresets(layoutPresets)
  const mcpPresets = { ...(update.user?.mcpPresets ?? current.user.mcpPresets) }
  const mcpPresetUpdate = update.user?.mcpPreset

  if (mcpPresetUpdate) {
    const requested = mcpPresetUpdate.name.trim().slice(0, 64)
    const existingName = Object.keys(mcpPresets).find(
      (name) => name.toLocaleLowerCase() === requested.toLocaleLowerCase(),
    )

    if (mcpPresetUpdate.operation === 'save' && requested && !existingName && Object.keys(mcpPresets).length < 50) {
      const states = parseDesiredMcpStates(mcpPresetUpdate.states)

      if (Object.keys(states).length > 0) mcpPresets[requested] = states
    }

    if (mcpPresetUpdate.operation === 'update' && existingName) {
      const states = parseDesiredMcpStates(mcpPresetUpdate.states)

      if (Object.keys(states).length > 0) mcpPresets[existingName] = states
    }

    if (mcpPresetUpdate.operation === 'rename' && requested) {
      const previous = Object.keys(mcpPresets).find(
        (name) => name.toLocaleLowerCase() === mcpPresetUpdate.previousName.toLocaleLowerCase(),
      )

      if (previous && (!existingName || existingName === previous)) {
        const states = mcpPresets[previous]

        delete mcpPresets[previous]
        mcpPresets[requested] = states
      }
    }

    if (mcpPresetUpdate.operation === 'delete' && existingName) delete mcpPresets[existingName]
  }

  const parsedMcpPresets = parseMcpPresets(mcpPresets)
  const workspaceProfiles: WorkspaceProfiles = { ...current.user.workspaceProfiles }
  const profileUpdate = update.user?.workspaceProfile

  if (presetUpdate?.previousName && workspaceProfiles[presetUpdate.previousName]) {
    workspaceProfiles[presetUpdate.name] = workspaceProfiles[presetUpdate.previousName]
    delete workspaceProfiles[presetUpdate.previousName]
  } else if (presetUpdate && !presetUpdate.layout) delete workspaceProfiles[presetUpdate.name]

  const renamedMcp =
    mcpPresetUpdate?.operation === 'rename'
      ? Object.keys(parsedMcpPresets).find(
          (name) => name.toLocaleLowerCase() === mcpPresetUpdate.name.trim().toLocaleLowerCase(),
        )
      : undefined

  if (mcpPresetUpdate?.operation === 'rename' && renamedMcp) {
    retargetProfileMcp(workspaceProfiles, mcpPresetUpdate.previousName, renamedMcp)
  } else if (
    mcpPresetUpdate?.operation === 'delete' &&
    Object.keys(parsedMcpPresets).every((name) => name.toLocaleLowerCase() !== mcpPresetUpdate.name.toLocaleLowerCase())
  ) {
    retargetProfileMcp(workspaceProfiles, mcpPresetUpdate.name)
  }

  if (profileUpdate?.layout) {
    const layout = profileUpdate.layout.trim().slice(0, 64)
    const mcpName = profileUpdate.mcp?.trim().slice(0, 64)

    if (layout && mcpName) workspaceProfiles[layout] = mcpName
    else if (layout) delete workspaceProfiles[layout]
  }

  const favoriteMcpServers = new Set(current.user.favoriteMcpServers)
  const mcpFavorite = update.user?.favoriteMcpServer

  if (mcpFavorite?.name) {
    if (mcpFavorite.favorite) favoriteMcpServers.add(mcpFavorite.name)
    else favoriteMcpServers.delete(mcpFavorite.name)
  }

  const favoriteQuickActions = new Set(current.user.favoriteQuickActions)
  const quickActionFavorite = update.user?.favoriteQuickAction

  if (quickActionFavorite) {
    if (quickActionFavorite.favorite) favoriteQuickActions.add(quickActionFavorite.id)
    else favoriteQuickActions.delete(quickActionFavorite.id)
  }

  const recentSkills = parseRecentSkills([
    ...(update.user?.recentSkill ? [update.user.recentSkill] : []),
    ...(current.user.recentSkills ?? []),
  ])
  const recentQuickActions = parseRecentQuickActions([
    ...(update.user?.recentQuickAction ? [update.user.recentQuickAction] : []),
    ...(current.user.recentQuickActions ?? []),
  ])
  const mcpServerGroups: McpServerGroups = assignMcpGroup(
    current.user.mcpServerGroups,
    update.user?.mcpServerGroup?.name,
    update.user?.mcpServerGroup?.group,
  )
  const groupPaths = new Set(parseMcpGroupPaths(current.user.mcpServerGroupPaths))
  const groupCreate = update.user?.mcpServerGroupCreate

  if (groupCreate?.name) {
    const parent = normalizeMcpGroupPath(groupCreate.parent)
    const name = groupCreate.name.trim()

    if (name && name.length <= 64 && !name.includes('/')) {
      addMcpGroupPath(groupPaths, parent ? `${parent}/${name}` : name)
    }
  }

  const groupDelete = update.user?.mcpServerGroupDelete
  const mcpServerGroupOrder: Record<string, string[]> = {
    ...parseMcpGroupOrder(current.user.mcpServerGroupOrder),
  }
  const groupOrderUpdate = update.user?.mcpServerGroupOrder

  if (groupOrderUpdate) {
    const parent = normalizeMcpGroupPath(groupOrderUpdate.parent)
    const order = parseGroupSegmentOrder(groupOrderUpdate.order)

    if (order.length > 0) mcpServerGroupOrder[parent] = order
    else delete mcpServerGroupOrder[parent]
  }

  if (groupDelete?.path) {
    removeDeletedGroup(groupPaths, mcpServerGroups, mcpServerGroupOrder, groupDelete.path)
  }

  const skillGroups: SkillGroups = assignGroup(
    current.user.skillGroups,
    update.user?.skillGroup?.location,
    update.user?.skillGroup?.group,
  )
  const binding = update.user?.codexAccountBinding
  const legacyBindingKey =
    binding?.providerID && binding.modelID ? JSON.stringify([binding.providerID, binding.modelID]) : undefined
  const codexAccountBindings =
    binding?.providerID && !binding.modelID
      ? changeCodexBinding(current.user.codexAccountBindings, binding, binding.accountID)
      : assignGroup(current.user.codexAccountBindings, legacyBindingKey, binding?.accountID)
  const pendingUpdate = update.user?.pendingResetAttempt
  const currentAttempt = current.user.pendingResetAttempt

  if (pendingUpdate && currentAttempt && currentAttempt.idempotencyKey !== pendingUpdate.idempotencyKey) {
    throw new Error('Another reset attempt is still unresolved')
  }

  if (
    update.user?.clearPendingResetAttempt &&
    currentAttempt?.idempotencyKey !== update.user.clearPendingResetAttempt
  ) {
    throw new Error('Reset attempt changed; refresh before retrying')
  }

  const pendingResetAttempt = update.user?.clearPendingResetAttempt ? undefined : (pendingUpdate ?? currentAttempt)

  const favoriteSkills = update.user?.favoriteSkills
    ? parseSkillConfirmations(update.user.favoriteSkills)
    : [...(current.user.favoriteSkills ?? [])]
  const favoriteSkill = update.user?.favoriteSkill

  if (favoriteSkill?.location) {
    const index = favoriteSkills.indexOf(favoriteSkill.location)

    if (favoriteSkill.favorite && index === -1) favoriteSkills.push(favoriteSkill.location)

    if (!favoriteSkill.favorite && index !== -1) favoriteSkills.splice(index, 1)

    favoriteSkills.sort()
  }

  const onboardingCompleted =
    typeof update.user?.onboardingCompleted === 'boolean'
      ? update.user.onboardingCompleted
      : current.user.onboardingCompleted
  const toolbarPins = update.user?.toolbarPin
    ? changeToolbarPins(current.user.toolbarPins, update.user.toolbarPin)
    : current.user.toolbarPins

  return {
    global: globalScope,
    worktrees,
    user: {
      ...(skippedSkillConfirmations.size > 0 && {
        skippedSkillConfirmations: [...skippedSkillConfirmations].sort(),
      }),
      ...(typeof onboardingCompleted === 'boolean' && { onboardingCompleted }),
      ...(toolbarPins?.length && { toolbarPins }),
      ...((update.user?.lastMcpDeckVersion ?? current.user.lastMcpDeckVersion) && {
        lastMcpDeckVersion: update.user?.lastMcpDeckVersion ?? current.user.lastMcpDeckVersion,
      }),
      ...((update.user?.previousMcpDeckVersion ?? current.user.previousMcpDeckVersion) && {
        previousMcpDeckVersion: update.user?.previousMcpDeckVersion ?? current.user.previousMcpDeckVersion,
      }),
      ...(Object.keys(parsedLayoutPresets).length > 0 && { layoutPresets: parsedLayoutPresets }),
      ...(Object.keys(parsedMcpPresets).length > 0 && { mcpPresets: parsedMcpPresets }),
      ...(Object.keys(workspaceProfiles).length > 0 && {
        workspaceProfiles: parseWorkspaceProfiles(workspaceProfiles),
      }),
      ...(favoriteSkills.length > 0 && { favoriteSkills }),
      ...(favoriteMcpServers.size > 0 && { favoriteMcpServers: [...favoriteMcpServers].sort() }),
      ...(favoriteQuickActions.size > 0 && {
        favoriteQuickActions: parseFavoriteQuickActions([...favoriteQuickActions]),
      }),
      ...(recentSkills.length > 0 && { recentSkills }),
      ...(recentQuickActions.length > 0 && { recentQuickActions }),
      ...(Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups: parseMcpServerGroups(mcpServerGroups) }),
      ...(groupPaths.size > 0 && { mcpServerGroupPaths: parseMcpGroupPaths([...groupPaths]) }),
      ...(Object.keys(mcpServerGroupOrder).length > 0 && {
        mcpServerGroupOrder: parseMcpGroupOrder(mcpServerGroupOrder),
      }),
      ...(Object.keys(skillGroups).length > 0 && { skillGroups: parseSkillGroups(skillGroups) }),
      ...(Object.keys(codexAccountBindings).length > 0 && {
        codexAccountBindings: parseCodexAccountBindings(codexAccountBindings),
      }),
      ...(pendingResetAttempt && { pendingResetAttempt }),
      ...(typeof (update.user?.autoApprovePermissions ?? current.user.autoApprovePermissions) === 'boolean' && {
        autoApprovePermissions: update.user?.autoApprovePermissions ?? current.user.autoApprovePermissions,
      }),
    },
  }
}

function targetForLegacyScope(scope: string): PreferenceTarget {
  return scope === 'global' ? { kind: 'global' } : { kind: 'worktree', key: scope }
}
