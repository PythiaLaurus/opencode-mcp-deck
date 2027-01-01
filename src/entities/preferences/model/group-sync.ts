import { GROUP_START, parseServerGroupIdentity, scopedMcpIdentity, serverGroupScopeKey } from './group-assignments'
import {
  type GroupTransition,
  groupFields,
  knownPaths,
  layoutKey,
  moveGroup,
  restoreGroups,
  transitions,
} from './group-edit'
import { applyPreferencesUpdate } from './reducer'
import {
  type PreferencesDocument,
  parseGroupAfterRow,
  parseMcpGroupOrder,
  parseMcpGroupPaths,
  parseMcpRowOrder,
  parseMcpServerGroups,
} from './schema'

type Layout = {
  scoped: true
  groups: Record<string, string>
  paths: string[]
  order: Record<string, string[]>
  rows: string[]
  afterRow?: Record<string, string>
  edits?: GroupTransition[]
}

function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined
}

function same(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function sorted<T>(entries: [string, T][]) {
  return Object.fromEntries(entries.sort(([a], [b]) => Number(a > b) - Number(a < b)))
}

function visible(path: string, server: string) {
  const scope = parseServerGroupIdentity(path)

  return !scope || scope.serverKey === server
}

function includesAnchor(row: string, server: string) {
  return row === GROUP_START || scopedMcpIdentity(row)?.[0] === server
}

function ancestors(paths: string[]) {
  const result = new Set<string>()

  for (const path of paths) {
    const scope = parseServerGroupIdentity(path)
    let parent = scope?.root ?? ''

    const parts = scope?.segments ?? path.split('/')

    for (const part of parts) {
      parent = parent ? `${parent}/${part}` : part
      result.add(parent)
    }
  }

  return [...result].sort()
}

// Share custom paths, but only this peer's MCP identities and server-specific groups.
export function groupLayout({ user }: PreferencesDocument, server: string): Layout {
  const groups = new Map<string, string>()
  const assignments = Object.entries(user.mcpServerGroups ?? {})

  for (const [key, value] of assignments) {
    if (scopedMcpIdentity(key)?.[0] === server && visible(value, server)) groups.set(key, value)
  }

  const order = Object.entries(user.mcpServerGroupOrder ?? {}).flatMap(([parent, list]): [string, string[]][] => {
    if (!visible(parent, server)) return []

    const names = list.filter((name) => visible(name, server))

    return names.length > 0 ? [[parent, names]] : []
  })

  const projectedPaths = [...knownPaths(user)].filter((path) => visible(path, server)).sort()
  const projectedPathSet = new Set(projectedPaths)
  const anchors = Object.entries(user.mcpGroupAfterRow ?? {}).filter(
    ([path, row]) => projectedPathSet.has(path) && includesAnchor(row, server),
  )

  return {
    scoped: true,
    groups: sorted([...groups]),
    paths: projectedPaths,
    order: sorted(order),
    ...(user.mcpGroupEdits?.length && { edits: transitions(user.mcpGroupEdits) }),
    rows: (user.mcpRowOrder ?? []).filter((key) => scopedMcpIdentity(key)?.[0] === server),
    ...(anchors.length > 0 && { afterRow: sorted(anchors) }),
  }
}

// Reject a malformed or foreign projection in full. Silently dropping fields here
// would turn an invalid packet into deletions during three-way reconciliation.
export function parseGroupLayout(source: string, server: string) {
  let value: unknown

  try {
    value = JSON.parse(source)
  } catch (error) {
    throw new Error('Invalid or foreign MCP group layout', { cause: error })
  }

  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid or foreign MCP group layout')

  const raw = value as Record<string, unknown>
  const layout: Layout = {
    scoped: true,
    groups: parseMcpServerGroups(raw.groups),
    paths: parseMcpGroupPaths(raw.paths),
    order: parseMcpGroupOrder(raw.order),
    ...(raw.edits !== undefined && { edits: transitions(raw.edits, null) }),
    rows: parseMcpRowOrder(raw.rows),
    ...(raw.afterRow !== undefined && { afterRow: parseGroupAfterRow(raw.afterRow) }),
  }
  const layoutPathSet = new Set(layout.paths)

  if (
    !same(layout, value) ||
    !same(ancestors([...layout.paths, ...Object.values(layout.groups)]), layout.paths) ||
    Object.keys(layout.groups).some((key) => scopedMcpIdentity(key)?.[0] !== server) ||
    layout.rows.some((key) => scopedMcpIdentity(key)?.[0] !== server) ||
    Object.entries(layout.afterRow ?? {}).some(
      ([path, row]) => !layoutPathSet.has(path) || !includesAnchor(row, server),
    ) ||
    [
      ...layout.paths,
      ...Object.values(layout.groups),
      ...Object.keys(layout.order),
      ...Object.values(layout.order).flat(),
    ].some((path) => !visible(path, server))
  )
    throw new Error('Invalid or foreign MCP group layout')

  return layout
}

function union<T>(left: T[], right: T[]) {
  return [...new Set([...left, ...right])]
}

function mergeOrder(local: string[], remote: string[], base?: string[]) {
  if (base && same(local, base)) return remote

  if (base && same(remote, base)) return local

  return union(local, remote)
}

export function isEmptyLayout(layout: Layout) {
  return (
    layout.paths.length === 0 &&
    Object.keys(layout.groups).length === 0 &&
    Object.keys(layout.order).length === 0 &&
    layout.rows.length === 0 &&
    (!layout.afterRow || Object.keys(layout.afterRow).length === 0) &&
    (!layout.edits || layout.edits.length === 0)
  )
}

export function isEmptyGroupUser(user: PreferencesDocument['user']) {
  const hasScopedAssignments = Object.keys(user.mcpServerGroups ?? {}).some((key) => scopedMcpIdentity(key))

  return (
    !hasScopedAssignments &&
    (user.mcpServerGroupPaths?.length ?? 0) === 0 &&
    Object.keys(user.mcpServerGroupOrder ?? {}).length === 0 &&
    (user.mcpRowOrder?.length ?? 0) === 0 &&
    Object.keys(user.mcpGroupAfterRow ?? {}).length === 0 &&
    (user.mcpGroupEdits?.length ?? 0) === 0
  )
}

export function hasScopedStateForServer(user: PreferencesDocument['user'], server: string) {
  const root = serverGroupScopeKey(server)

  if (Object.keys(user.mcpServerGroups ?? {}).some((key) => scopedMcpIdentity(key)?.[0] === server)) return true

  if ((user.mcpRowOrder ?? []).some((key) => scopedMcpIdentity(key)?.[0] === server)) return true

  if ((user.mcpServerGroupPaths ?? []).some((path) => parseServerGroupIdentity(path)?.serverKey === server)) return true

  if (
    Object.entries(user.mcpServerGroupOrder ?? {}).some(
      ([parent, list]) =>
        parseServerGroupIdentity(parent)?.serverKey === server ||
        list.some((name) => name === root || parseServerGroupIdentity(name)?.serverKey === server),
    )
  )
    return true

  return Object.entries(user.mcpGroupAfterRow ?? {}).some(
    ([path, row]) => parseServerGroupIdentity(path)?.serverKey === server || scopedMcpIdentity(row)?.[0] === server,
  )
}

export function scopedServerKeys(user: PreferencesDocument['user'], worktrees: PreferencesDocument['worktrees'] = {}) {
  const keys = new Set<string>()
  const add = (key: string | undefined) => {
    if (key) keys.add(key)
  }
  const groupEntries = Object.entries(user.mcpServerGroups ?? {})
  const groupPaths = user.mcpServerGroupPaths ?? []
  const orderEntries = Object.entries(user.mcpServerGroupOrder ?? {})
  const rowOrder = user.mcpRowOrder ?? []
  const anchorEntries = Object.entries(user.mcpGroupAfterRow ?? {})

  for (const key of Object.keys(worktrees)) add(scopedMcpIdentity(key)?.[0])

  for (const [key, value] of groupEntries) {
    add(scopedMcpIdentity(key)?.[0])
    add(parseServerGroupIdentity(value)?.serverKey)
  }

  for (const path of groupPaths) add(parseServerGroupIdentity(path)?.serverKey)

  for (const [parent, list] of orderEntries) {
    add(parseServerGroupIdentity(parent)?.serverKey)
    for (const name of list) add(parseServerGroupIdentity(name)?.serverKey)
  }

  for (const key of rowOrder) add(scopedMcpIdentity(key)?.[0])

  for (const [path, row] of anchorEntries) {
    add(parseServerGroupIdentity(path)?.serverKey)
    add(scopedMcpIdentity(row)?.[0])
  }

  return keys
}

function rewriteServerPath(value: string, fromKey: string, toRoot: string) {
  const parsed = parseServerGroupIdentity(value)

  if (!parsed || parsed.serverKey !== fromKey) return value

  return parsed.segments.length > 0 ? [toRoot, ...parsed.segments].join('/') : toRoot
}

function rewriteScopedKey(key: string, fromKey: string, toKey: string) {
  const identity = scopedMcpIdentity(key)

  if (!identity || identity[0] !== fromKey) return key

  return JSON.stringify([toKey, identity[1]])
}

function migrateServerOrder(
  order: Record<string, string[]> | undefined,
  fromKey: string,
  fromRoot: string,
  toRoot: string,
) {
  if (!order) return

  const next = new Map<string, string[]>()

  for (const [parent, list] of Object.entries(order)) {
    const mappedParent = rewriteServerPath(parent, fromKey, toRoot)
    const mappedList = list.map((name) => (name === fromRoot ? toRoot : rewriteServerPath(name, fromKey, toRoot)))
    const existing = next.get(mappedParent)

    next.set(mappedParent, existing ? union(existing, mappedList) : union(mappedList, []))
  }

  return Object.fromEntries(next)
}

type Worktree = PreferencesDocument['worktrees'][string]

export function mergeWorktree(legacy: Worktree | undefined, current: Worktree | undefined) {
  if (!legacy || !current) return current ?? legacy

  const limits = legacy.behavior?.sectionItemLimits ?? current.behavior?.sectionItemLimits

  return {
    ...((legacy.behavior ?? current.behavior) && {
      behavior: {
        ...legacy.behavior,
        ...current.behavior,
        ...(limits && {
          sectionItemLimits: { ...legacy.behavior?.sectionItemLimits, ...current.behavior?.sectionItemLimits },
        }),
      },
    }),
    ...((legacy.layout ?? current.layout) && {
      layout: { expanded: { ...legacy.layout?.expanded, ...current.layout?.expanded } },
    }),
    ...((legacy.mcp ?? current.mcp) && { mcp: { ...legacy.mcp, ...current.mcp } }),
  }
}

function migrateServerWorktrees(worktrees: PreferencesDocument['worktrees'], fromKey: string, toKey: string) {
  if (fromKey === 'local') return worktrees

  const entries = Object.entries(worktrees)
  let changed = false
  const next = new Map(entries)

  for (const [key, value] of entries) {
    const identity = scopedMcpIdentity(key)

    if (!identity || identity[0] !== fromKey) continue

    const mapped = JSON.stringify([toKey, identity[1]])

    changed = true

    next.delete(key)
    next.set(mapped, mergeWorktree(value, next.get(mapped)) ?? value)
  }

  return changed ? Object.fromEntries(next) : worktrees
}

function migrateServerAssignments(rawGroups: [string, string][], fromKey: string, toKey: string, toRoot: string) {
  const groups = new Map<string, string>()

  for (const [key, value] of rawGroups) {
    if (scopedMcpIdentity(key)?.[0] !== fromKey) groups.set(key, value)
  }

  for (const [key, value] of rawGroups) {
    if (scopedMcpIdentity(key)?.[0] !== fromKey) continue

    const mappedKey = rewriteScopedKey(key, fromKey, toKey)

    if (!groups.has(mappedKey)) groups.set(mappedKey, rewriteServerPath(value, fromKey, toRoot))
  }

  return groups
}

function migrateServerAnchors(rawAnchors: [string, string][], fromKey: string, toKey: string, toRoot: string) {
  const anchors = new Map<string, string>()
  const matchesFrom = (path: string, row: string) =>
    parseServerGroupIdentity(path)?.serverKey === fromKey || scopedMcpIdentity(row)?.[0] === fromKey

  for (const [path, row] of rawAnchors) {
    if (!matchesFrom(path, row)) anchors.set(path, row)
  }

  for (const [path, row] of rawAnchors) {
    if (!matchesFrom(path, row)) continue

    const mappedPath = rewriteServerPath(path, fromKey, toRoot)
    const mappedRow = row === GROUP_START ? GROUP_START : rewriteScopedKey(row, fromKey, toKey)

    if (!anchors.has(mappedPath)) anchors.set(mappedPath, mappedRow)
  }

  return anchors
}

// Re-key a single server's scoped layout and remote worktree overrides without
// touching other servers or name-only TUI entries. Existing canonical entries win.
export function migrateServerKey(document: PreferencesDocument, fromKey: string, toKey: string): PreferencesDocument {
  if (!fromKey || !toKey || fromKey === toKey) return document

  const worktrees = migrateServerWorktrees(document.worktrees, fromKey, toKey)

  if (!hasScopedStateForServer(document.user, fromKey)) {
    return worktrees === document.worktrees ? document : { ...document, worktrees }
  }

  const fromRoot = serverGroupScopeKey(fromKey)
  const toRoot = serverGroupScopeKey(toKey)
  const { user } = document
  const groups = migrateServerAssignments(Object.entries(user.mcpServerGroups ?? {}), fromKey, toKey, toRoot)
  const paths = user.mcpServerGroupPaths
    ? parseMcpGroupPaths(user.mcpServerGroupPaths.map((path) => rewriteServerPath(path, fromKey, toRoot)))
    : undefined
  const order = migrateServerOrder(user.mcpServerGroupOrder, fromKey, fromRoot, toRoot)
  const rows = user.mcpRowOrder
    ? parseMcpRowOrder(user.mcpRowOrder.map((key) => rewriteScopedKey(key, fromKey, toKey)))
    : undefined
  const anchors = migrateServerAnchors(Object.entries(user.mcpGroupAfterRow ?? {}), fromKey, toKey, toRoot)

  const nextUser: PreferencesDocument['user'] = {
    ...user,
    ...(groups.size > 0 && { mcpServerGroups: Object.fromEntries(groups) }),
    ...(paths && paths.length > 0 && { mcpServerGroupPaths: paths }),
    ...(order && Object.keys(order).length > 0 && { mcpServerGroupOrder: order }),
    ...(rows && rows.length > 0 && { mcpRowOrder: rows }),
    ...(anchors.size > 0 && { mcpGroupAfterRow: Object.fromEntries(anchors) }),
  }

  return { ...document, worktrees, user: nextUser }
}

export function mergeGroupLayouts(local: Layout, remote: Layout, base: Layout | undefined, server: string): Layout {
  // Ignore a stale non-empty baseline when one side is completely empty
  // (missing/reset file with no deletion history) while the other has groups.
  const effectiveBase =
    base &&
    !isEmptyLayout(base) &&
    ((isEmptyLayout(local) && !isEmptyLayout(remote)) || (isEmptyLayout(remote) && !isEmptyLayout(local)))
      ? undefined
      : base
  const left = new Set(local.paths)
  const right = new Set(remote.paths)
  // A new child on an offline peer must not recreate a deleted ancestor.
  const deleted = new Set(effectiveBase?.paths.filter((path) => !left.has(path) || !right.has(path)))
  const paths = new Set(
    union(local.paths, remote.paths).filter((path) => ancestors([path]).every((parent) => !deleted.has(parent))),
  )
  const root = serverGroupScopeKey(server)
  const groups = new Map<string, string>()

  const identities = union(Object.keys(local.groups), Object.keys(remote.groups))

  for (const key of identities) {
    const a = own(local.groups, key)
    const b = own(remote.groups, key)
    // An explicit Desktop assignment wins a concurrent edit of that same MCP.
    const unchanged = a === own(effectiveBase?.groups, key)
    const chosen = unchanged ? b : a

    if (chosen && (chosen === root || paths.has(chosen))) groups.set(key, chosen)
    else if (a || b) groups.set(key, root)
  }

  const order = new Map<string, string[]>()

  const parents = union(Object.keys(local.order), Object.keys(remote.order))

  for (const parent of parents) {
    if (parent && parent !== root && !paths.has(parent)) continue

    const list = mergeOrder(
      own(local.order, parent) ?? [],
      own(remote.order, parent) ?? [],
      own(effectiveBase?.order, parent) ?? [],
    ).filter((name) => name === root || paths.has(parent ? `${parent}/${name}` : name))

    if (list.length > 0) order.set(parent, list)
  }

  const anchors = new Map<string, string>()

  for (const path of paths) {
    const a = own(local.afterRow, path)
    const row = a === own(effectiveBase?.afterRow, path) ? own(remote.afterRow, path) : a

    if (row && (row === GROUP_START || (groups.get(row) ?? root) === path.slice(0, path.lastIndexOf('/'))))
      anchors.set(path, row)
  }

  const edits = transitions([...(local.edits ?? []), ...(remote.edits ?? [])])

  return parseGroupLayout(
    JSON.stringify({
      scoped: true,
      groups: sorted([...groups]),
      paths: ancestors([...paths]),
      order: sorted([...order]),
      ...(edits.length > 0 && { edits }),
      rows: mergeOrder(local.rows, remote.rows, effectiveBase?.rows),
      ...(anchors.size > 0 && { afterRow: sorted([...anchors]) }),
    }),
    server,
  )
}

// Keep entries for other servers in their original slots, including offline rows.
function spliceOrder(original: string[], incoming: string[], included: (value: string) => boolean) {
  let index = 0
  const result = original.flatMap((value) => {
    if (!included(value)) return [value]

    return index < incoming.length ? [incoming[index++]] : []
  })

  return [...result, ...incoming.slice(index)]
}

const priorLayouts = new Map<string, { before: PreferencesDocument['user']; expected: string }>()

function replaySharedChanges(document: PreferencesDocument, current: Layout, next: Layout) {
  const seen = new Set(current.edits?.map((item) => item.id))
  const nextPaths = new Set(next.paths)
  let result = document
  const incoming = (next.edits ?? []).filter((item) => !seen.has(item.id))

  for (const edit of incoming) {
    const previous = edit.undo && priorLayouts.get(edit.undo)

    if (previous && nextPaths.has(edit.from) && layoutKey(result) === previous.expected) {
      result = restoreGroups(result, previous.before)
      continue
    }

    if (
      edit.to &&
      !edit.undo &&
      knownPaths(result.user).has(edit.from) &&
      !nextPaths.has(edit.from) &&
      !knownPaths(result.user).has(edit.to)
    ) {
      result = moveGroup(result, edit.from, edit.to)
    }
  }

  return result
}

function deleteStalePathsPass(document: PreferencesDocument, server: string, kept: Set<string>) {
  const stale = groupLayout(document, server).paths.filter((path) => !kept.has(path))

  if (stale.length === 0) return { document, changed: false }

  let result = document
  let changed = false

  for (const path of stale) {
    if (!new Set(groupLayout(result, server).paths).has(path)) continue

    const nextDoc = applyPreferencesUpdate(result, { user: { mcpServerGroupDelete: { path } } })

    if (layoutKey(nextDoc) !== layoutKey(result)) {
      result = nextDoc
      changed = true
    }
  }

  return { document: result, changed }
}

export function applyGroupLayout(document: PreferencesDocument, server: string, next: Layout) {
  const current = groupLayout(document, server)

  if (same(current, next)) return document

  const kept = new Set(next.paths)
  let result = replaySharedChanges(document, current, next)

  // Apply shared deletions to the other servers' scoped members too.
  // First pass deletes shallowest-first so lifted paths present in `kept` survive;
  // follow-up passes remove any lifted descendants that were also deleted.
  const maxPasses = current.paths.length + 8

  for (let pass = 0; pass < maxPasses; pass++) {
    const step = deleteStalePathsPass(result, server, kept)

    result = step.document

    if (!step.changed) break
  }

  const user = { ...result.user }
  const assignmentEntries = Object.entries(user.mcpServerGroups ?? {}).filter(
    ([key]) => scopedMcpIdentity(key)?.[0] !== server,
  )

  for (const [key, group] of Object.entries(next.groups)) assignmentEntries.push([key, group])

  const orderMap = new Map<string, string[]>(Object.entries(user.mcpServerGroupOrder ?? {}))
  const parents = union([...orderMap.keys()], Object.keys(next.order))

  for (const parent of parents) {
    if (!visible(parent, server)) continue

    const names = spliceOrder(orderMap.get(parent) ?? [], own(next.order, parent) ?? [], (value) =>
      visible(value, server),
    )

    if (names.length > 0) orderMap.set(parent, names)
    else orderMap.delete(parent)
  }

  const paths = [...(user.mcpServerGroupPaths ?? []).filter((path) => !visible(path, server)), ...next.paths]

  if (next.edits?.length) user.mcpGroupEdits = transitions(next.edits)

  const others = Object.entries(user.mcpGroupAfterRow ?? {}).filter(
    ([path, row]) => !visible(path, server) || !includesAnchor(row, server),
  )

  user.mcpGroupAfterRow = Object.fromEntries([...others, ...Object.entries(next.afterRow ?? {})])
  user.mcpServerGroups = Object.fromEntries(assignmentEntries)
  user.mcpServerGroupPaths = paths
  user.mcpServerGroupOrder = Object.fromEntries(orderMap)
  user.mcpRowOrder = spliceOrder(user.mcpRowOrder ?? [], next.rows, (key) => scopedMcpIdentity(key)?.[0] === server)

  const updated = { ...result, user }

  if (!same(groupLayout(updated, server), next)) throw new Error('MCP group layout changed during sync')

  const edits = next.edits ?? []
  const currentPaths = new Set(current.paths)
  const nextPaths = new Set(next.paths)

  for (const edit of edits) {
    if (
      edit.to ||
      edit.undo ||
      !currentPaths.has(edit.from) ||
      nextPaths.has(edit.from) ||
      current.edits?.some((item) => item.id === edit.id)
    )
      continue

    priorLayouts.set(edit.id, {
      before: groupFields(document.user),
      expected: layoutKey(updated),
    })
    const oldest = priorLayouts.keys().next().value

    if (priorLayouts.size > 32 && oldest) priorLayouts.delete(oldest)
  }

  return updated
}
