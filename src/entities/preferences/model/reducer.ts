import { changeCodexBinding } from './codex-account-bindings'
import {
  assignGroup,
  assignMcpGroup,
  canonicalGroupStoragePath,
  groupPathKey,
  normalizeGroupStorageValue,
  parseServerGroupIdentity,
  scopedMcpIdentity,
  serverGroupScopeKey,
} from './group-assignments'
import {
  type McpServerGroups,
  type PreferencesDocument,
  type SkillGroups,
  type WorkspaceProfiles,
  parseCodexAccountBindings,
  parseDesiredMcpStates,
  parseFavoriteQuickActions,
  parseGroupAfterRow,
  parseGroupOrderNames,
  parseLayoutPresets,
  parseMcpGroupOrder,
  parseMcpGroupPaths,
  parseMcpPresets,
  parseMcpRowOrder,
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

function canonicalGroupPath(path: string) {
  return canonicalGroupStoragePath(path)
}

function groupSegments(path: string) {
  const canonical = canonicalGroupPath(path)
  const parsed = parseServerGroupIdentity(canonical)

  if (parsed) return { scoped: true, root: parsed.root, relative: parsed.segments }

  return { scoped: false, root: '', relative: canonical.split('/').filter(Boolean) }
}

function sameRelativePrefix(candidate: string[], target: string[]) {
  return candidate.length >= target.length && target.every((segment, index) => candidate[index] === segment)
}

function addMcpGroupPath(paths: Set<string>, path: string) {
  const canonical = canonicalGroupPath(path)

  if (!canonical) return

  const segments = groupSegments(canonical)

  if (segments.scoped) {
    for (let index = 1; index <= segments.relative.length; index += 1) {
      paths.add([segments.root, ...segments.relative.slice(0, index)].join('/'))
    }

    return
  }

  for (let index = 1; index <= segments.relative.length; index += 1) {
    paths.add(segments.relative.slice(0, index).join('/'))
  }
}

function deletedGroupReplacement(
  value: string,
  target: string,
  parentPath: string,
  directReplacement: string,
): string | undefined {
  const candidate = groupSegments(value)
  const removed = groupSegments(target)

  if (candidate.scoped !== removed.scoped) return undefined

  if (candidate.scoped && candidate.root !== removed.root) return undefined

  if (!sameRelativePrefix(candidate.relative, removed.relative)) return undefined

  if (candidate.relative.length === removed.relative.length) return directReplacement

  const suffix = candidate.relative.slice(removed.relative.length)

  if (removed.scoped) {
    const parent = groupSegments(parentPath)

    if (!parent.scoped) return ''

    return [parent.root, ...parent.relative, ...suffix].join('/')
  }

  return parentPath ? [canonicalGroupPath(parentPath), ...suffix].join('/') : ''
}

function uniqueOrderNames(names: readonly string[]) {
  const seen = new Set<string>()
  const result: string[] = []

  for (const name of names) {
    if (seen.has(name)) continue

    seen.add(name)
    result.push(name)
  }

  return result
}

function rewriteDeletedGroupOrder(
  order: Record<string, string[]>,
  target: string,
  parentPath: string,
  segment: string,
) {
  const removed = groupSegments(target)
  const parent = groupSegments(parentPath)
  const targetKey = groupPathKey(target)
  const parentKey = groupPathKey(parentPath)
  const grouped = new Map<string, { key: string; list: string[] }>()
  const addEntry = (rawKey: string, list: string[]) => {
    const key = canonicalGroupPath(rawKey)
    const identity = groupPathKey(key)
    const existing = grouped.get(identity)

    if (existing) existing.list = uniqueOrderNames([...existing.list, ...list])
    else grouped.set(identity, { key, list: [...list] })
  }
  let deletedChildren: string[] = []

  for (const [rawKey, list] of Object.entries(order)) {
    const key = canonicalGroupPath(rawKey)
    const keySegments = groupSegments(key)

    if (groupPathKey(key) === targetKey) {
      deletedChildren = list
      continue
    }

    if (
      keySegments.scoped === removed.scoped &&
      (!keySegments.scoped || keySegments.root === removed.root) &&
      keySegments.relative.length > removed.relative.length &&
      sameRelativePrefix(keySegments.relative, removed.relative)
    ) {
      if (!parentPath) continue

      const suffix = keySegments.relative.slice(removed.relative.length)
      const promoted = parent.scoped
        ? [parent.root, ...parent.relative, ...suffix].join('/')
        : [parent.relative.join('/'), ...suffix].join('/')

      addEntry(promoted, list)
      continue
    }

    addEntry(key, list)
  }

  const parentEntry = grouped.get(parentKey) ?? { key: canonicalGroupPath(parentPath), list: [] }
  const parentList = [...parentEntry.list]
  const children = parentPath ? uniqueOrderNames(deletedChildren.filter((name) => name !== segment)) : []
  const index = parentList.indexOf(segment)

  if (index === -1) parentList.push(...children)
  else parentList.splice(index, 1, ...children)

  const cleaned = uniqueOrderNames(parentList)

  if (cleaned.length > 0) grouped.set(parentKey, { ...parentEntry, list: cleaned })
  else grouped.delete(parentKey)

  for (const key of Object.keys(order)) delete order[key]
  for (const entry of grouped.values()) order[entry.key] = entry.list
}

// An explicit server root masks a bare-name fallback only for the MCP being reset.
function maskLegacyAssignment(assignments: McpServerGroups, key: string) {
  const identity = scopedMcpIdentity(key)

  if (identity && Object.hasOwn(assignments, identity[1])) assignments[key] = serverGroupScopeKey(identity[0])
}

function removeDeletedGroup(
  groupPaths: Set<string>,
  assignments: McpServerGroups,
  order: Record<string, string[]>,
  path: string,
) {
  const target = canonicalGroupPath(path)

  if (!target) return

  const targetSegments = groupSegments(target)

  if (targetSegments.scoped && targetSegments.relative.length === 0) return

  const slash = target.lastIndexOf('/')
  const parentPath = slash === -1 ? '' : target.slice(0, slash)
  const segment = slash === -1 ? target : target.slice(slash + 1)
  const parentSegments = groupSegments(parentPath)
  const parentIsScopeRoot = parentSegments.scoped && parentSegments.relative.length === 0
  const directReplacement = parentIsScopeRoot ? '' : parentPath

  const cleared: string[] = []

  for (const key of Object.keys(assignments)) {
    const replacement = deletedGroupReplacement(assignments[key], target, parentPath, directReplacement)

    if (replacement === undefined) continue

    if (replacement) assignments[key] = replacement
    else {
      delete assignments[key]
      cleared.push(key)
    }
  }
  for (const key of cleared) maskLegacyAssignment(assignments, key)

  const nextPaths = new Set<string>()

  for (const pathValue of groupPaths) {
    const replacement = deletedGroupReplacement(pathValue, target, parentPath, directReplacement)

    if (replacement === undefined) {
      nextPaths.add(pathValue)
      continue
    }

    if (replacement) addMcpGroupPath(nextPaths, replacement)
  }

  if (parentPath && !parentIsScopeRoot) addMcpGroupPath(nextPaths, parentPath)

  for (const pathValue of groupPaths) groupPaths.delete(pathValue)
  for (const pathValue of nextPaths) groupPaths.add(pathValue)

  rewriteDeletedGroupOrder(order, target, parentPath, segment)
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
  const move = update.user?.mcpServerGroup
  const mcpRowOrder = parseMcpRowOrder(move?.order ?? current.user.mcpRowOrder)
  const anchors = parseGroupAfterRow(current.user.mcpGroupAfterRow)

  if (move) {
    const identity = scopedMcpIdentity(move.name)
    const destination = move.group || (identity && serverGroupScopeKey(identity[0]))

    for (const [path, row] of Object.entries(anchors)) {
      const parent = path.slice(0, path.lastIndexOf('/'))

      if (row === move.name && parent !== destination) delete anchors[path]

      if (row === move.afterRow && parent === destination) anchors[path] = move.name
    }

    // Older documents only recorded groups indirectly through member assignments.
    const previous = current.user.mcpServerGroups ?? {}
    const from = previous[move.name] ?? (identity && previous[identity[1]])

    if (typeof from === 'string') addMcpGroupPath(groupPaths, from)

    if (!move.group) maskLegacyAssignment(mcpServerGroups, move.name)
  }

  const groupCreate = update.user?.mcpServerGroupCreate

  if (groupCreate?.name) {
    const rawParent = typeof groupCreate.parent === 'string' ? groupCreate.parent : ''
    const parent = normalizeGroupStorageValue(rawParent, true)
    const name = groupCreate.name.trim()

    if (name && name.length <= 64 && !name.includes('/') && (!rawParent.trim() || parent)) {
      const fullPath = parent ? [parent, name].join('/') : name
      const stored = normalizeGroupStorageValue(fullPath)

      if (stored) addMcpGroupPath(groupPaths, stored)
    }
  }

  const groupDelete = update.user?.mcpServerGroupDelete
  const mcpServerGroupOrder: Record<string, string[]> = {
    ...parseMcpGroupOrder(current.user.mcpServerGroupOrder),
  }
  const groupOrderUpdate = update.user?.mcpServerGroupOrder

  if (groupOrderUpdate) {
    const rawParent = typeof groupOrderUpdate.parent === 'string' ? groupOrderUpdate.parent : ''
    const parent = normalizeGroupStorageValue(rawParent, true)
    const order = parseGroupOrderNames(groupOrderUpdate.order, parent)

    if (!rawParent.trim() || parent) {
      const existingKey = Object.keys(mcpServerGroupOrder).find((key) => groupPathKey(key) === groupPathKey(parent))
      const key = existingKey ?? parent

      if (order.length > 0) mcpServerGroupOrder[key] = order
      else delete mcpServerGroupOrder[key]
    }
  }

  if (groupDelete?.path) {
    removeDeletedGroup(groupPaths, mcpServerGroups, mcpServerGroupOrder, groupDelete.path)
    const deleted = canonicalGroupPath(groupDelete.path)
    const parent = deleted.slice(0, Math.max(0, deleted.lastIndexOf('/')))

    for (const [path, row] of Object.entries(anchors)) {
      if (path !== deleted && !path.startsWith(`${deleted}/`)) continue

      delete anchors[path]

      if (path !== deleted && parent) anchors[parent + path.slice(deleted.length)] = row
    }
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
      ...(mcpRowOrder.length > 0 && { mcpRowOrder }),
      ...(Object.keys(anchors).length > 0 && { mcpGroupAfterRow: anchors }),
      ...(current.user.mcpGroupEdits && { mcpGroupEdits: current.user.mcpGroupEdits }),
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
