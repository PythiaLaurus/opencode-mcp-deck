import {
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
  parseDesiredMcpStates,
  parseGroupAfterRow,
  parseGroupOrderNames,
  parseMcpGroupOrder,
  parseMcpGroupPaths,
  parseMcpPresets,
  parseMcpRowOrder,
  parseMcpServerGroups,
  parsePluginSettings,
} from './schema'

import type { PreferenceTarget, PreferencesUpdate } from './updates'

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

function updateScopes(current: PreferencesDocument, update: PreferencesUpdate) {
  const target =
    update.target ?? (update.mcp?.scope ? targetForLegacyScope(update.mcp.scope) : { kind: 'global' as const })
  const existing = targetPreferences(current, target)

  const behavior = { ...existing.behavior, ...parsePluginSettings(update.behavior) }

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
    ...(existing.layout && { layout: existing.layout }),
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

  return { global: globalScope, worktrees }
}

function updatePresets(current: PreferencesDocument, update: PreferencesUpdate) {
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

  return parseMcpPresets(mcpPresets)
}

function updateFavorites(current: PreferencesDocument, update: PreferencesUpdate) {
  const favoriteMcpServers = new Set(current.user.favoriteMcpServers)
  const mcpFavorite = update.user?.favoriteMcpServer

  if (mcpFavorite?.name) {
    if (mcpFavorite.favorite) favoriteMcpServers.add(mcpFavorite.name)
    else favoriteMcpServers.delete(mcpFavorite.name)
  }

  return favoriteMcpServers
}

function updateGroups(current: PreferencesDocument, update: PreferencesUpdate) {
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

  createGroup(groupPaths, update)
  const mcpServerGroupOrder = updateOrder(current, update)
  const groupDelete = update.user?.mcpServerGroupDelete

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

  return { mcpServerGroups, mcpRowOrder, anchors, groupPaths, mcpServerGroupOrder }
}

function createGroup(groupPaths: Set<string>, update: PreferencesUpdate) {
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
}

function updateOrder(current: PreferencesDocument, update: PreferencesUpdate) {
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

  return mcpServerGroupOrder
}

export function applyPreferencesUpdate(current: PreferencesDocument, update: PreferencesUpdate): PreferencesDocument {
  const parsedMcpPresets = updatePresets(current, update)
  const favoriteMcpServers = updateFavorites(current, update)
  const { mcpServerGroups, mcpRowOrder, anchors, groupPaths, mcpServerGroupOrder } = updateGroups(current, update)

  return {
    ...updateScopes(current, update),
    user: {
      ...(Object.keys(parsedMcpPresets).length > 0 && { mcpPresets: parsedMcpPresets }),
      ...(favoriteMcpServers.size > 0 && { favoriteMcpServers: [...favoriteMcpServers].sort() }),
      ...(Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups: parseMcpServerGroups(mcpServerGroups) }),
      ...(mcpRowOrder.length > 0 && { mcpRowOrder }),
      ...(Object.keys(anchors).length > 0 && { mcpGroupAfterRow: anchors }),
      ...(current.user.mcpGroupEdits && { mcpGroupEdits: current.user.mcpGroupEdits }),
      ...(groupPaths.size > 0 && { mcpServerGroupPaths: parseMcpGroupPaths([...groupPaths]) }),
      ...(Object.keys(mcpServerGroupOrder).length > 0 && {
        mcpServerGroupOrder: parseMcpGroupOrder(mcpServerGroupOrder),
      }),
    },
  }
}

function targetForLegacyScope(scope: string): PreferenceTarget {
  return scope === 'global' ? { kind: 'global' } : { kind: 'worktree', key: scope }
}
