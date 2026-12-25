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
  groups: Record<string, string>
  paths: string[]
  order: Record<string, string[]>
  rows: string[]
  afterRow?: Record<string, string>
  edits?: GroupTransition[]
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
// Only the peer can identify its old bare names as belonging to its own server.
export function groupLayout({ user }: PreferencesDocument, server: string, peer: boolean): Layout {
  const assignments = user.mcpServerGroups ?? {}
  const groups = new Map<string, string>()
  const paths = [...(user.mcpServerGroupPaths ?? []), ...Object.values(assignments)]

  for (const [key, value] of Object.entries(assignments)) {
    if (!visible(value, server)) continue

    const identity = scopedMcpIdentity(key)

    if (identity?.[0] === server) groups.set(key, value)
    else if (peer && !identity) {
      const scoped = JSON.stringify([server, key])

      if (!Object.hasOwn(assignments, scoped)) groups.set(scoped, value)
    }
  }

  const order = Object.entries(user.mcpServerGroupOrder ?? {}).flatMap(([parent, list]): [string, string[]][] => {
    if (!visible(parent, server)) return []

    const names = list.filter((name) => visible(name, server))

    return names.length > 0 ? [[parent, names]] : []
  })

  const projectedPaths = ancestors(paths.filter((path) => visible(path, server)))
  const anchors = Object.entries(user.mcpGroupAfterRow ?? {}).filter(
    ([path, row]) => projectedPaths.includes(path) && includesAnchor(row, server),
  )

  return {
    groups: sorted([...groups]),
    paths: projectedPaths,
    order: sorted(order),
    ...(user.mcpGroupEdits?.length && { edits: user.mcpGroupEdits }),
    rows: (user.mcpRowOrder ?? []).filter((key) => scopedMcpIdentity(key)?.[0] === server),
    ...(anchors.length > 0 && { afterRow: sorted(anchors) }),
  }
}

// Reject a malformed or foreign projection in full. Silently dropping fields here
// would turn an invalid packet into deletions during three-way reconciliation.
export function parseGroupLayout(source: string, server: string) {
  const value = JSON.parse(source)
  const layout: Layout = {
    groups: parseMcpServerGroups(value.groups),
    paths: parseMcpGroupPaths(value.paths),
    order: parseMcpGroupOrder(value.order),
    ...(value.edits !== undefined && { edits: transitions(value.edits) }),
    rows: parseMcpRowOrder(value.rows),
    ...(value.afterRow !== undefined && { afterRow: parseGroupAfterRow(value.afterRow) }),
  }

  if (
    !same(layout, value) ||
    !same(ancestors([...layout.paths, ...Object.values(layout.groups)]), layout.paths) ||
    Object.keys(layout.groups).some((key) => scopedMcpIdentity(key)?.[0] !== server) ||
    layout.rows.some((key) => scopedMcpIdentity(key)?.[0] !== server) ||
    Object.entries(layout.afterRow ?? {}).some(
      ([path, row]) => !layout.paths.includes(path) || !includesAnchor(row, server),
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

export function mergeGroupLayouts(local: Layout, remote: Layout, base: Layout | undefined, server: string): Layout {
  const left = new Set(local.paths)
  const right = new Set(remote.paths)
  // A new child on an offline peer must not recreate a deleted ancestor.
  const deleted = new Set(base?.paths.filter((path) => !left.has(path) || !right.has(path)))
  const paths = new Set(
    union(local.paths, remote.paths).filter((path) => ancestors([path]).every((parent) => !deleted.has(parent))),
  )
  const root = serverGroupScopeKey(server)
  const groups = new Map<string, string>()

  const identities = union(Object.keys(local.groups), Object.keys(remote.groups))

  for (const key of identities) {
    const a = local.groups[key]
    const b = remote.groups[key]
    // An explicit Desktop assignment wins a concurrent edit of that same MCP.
    const unchanged = a === base?.groups[key]
    const chosen = unchanged ? b : a

    if (chosen && (chosen === root || paths.has(chosen))) groups.set(key, chosen)
    else if (a || b) groups.set(key, root)
  }

  const order = new Map<string, string[]>()

  const parents = union(Object.keys(local.order), Object.keys(remote.order))

  for (const parent of parents) {
    if (parent && parent !== root && !paths.has(parent)) continue

    const list = mergeOrder(local.order[parent] ?? [], remote.order[parent] ?? [], base?.order[parent] ?? []).filter(
      (name) => name === root || paths.has(parent ? `${parent}/${name}` : name),
    )

    if (list.length > 0) order.set(parent, list)
  }

  const anchors = new Map<string, string>()

  for (const path of paths) {
    const a = local.afterRow?.[path]
    const row = a === base?.afterRow?.[path] ? remote.afterRow?.[path] : a

    if (row && (row === GROUP_START || (groups.get(row) ?? root) === path.slice(0, path.lastIndexOf('/'))))
      anchors.set(path, row)
  }

  const edits = transitions([...(local.edits ?? []), ...(remote.edits ?? [])])

  return parseGroupLayout(
    JSON.stringify({
      groups: sorted([...groups]),
      paths: ancestors([...paths]),
      order: sorted([...order]),
      ...(edits.length > 0 && { edits }),
      rows: mergeOrder(local.rows, remote.rows, base?.rows),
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
  let result = document
  const incoming = (next.edits ?? []).filter((item) => !seen.has(item.id))

  for (const edit of incoming) {
    const previous = edit.undo && priorLayouts.get(edit.undo)

    if (previous && next.paths.includes(edit.from) && layoutKey(result) === previous.expected) {
      result = restoreGroups(result, previous.before)
      continue
    }

    if (
      edit.to &&
      !edit.undo &&
      knownPaths(result.user).has(edit.from) &&
      !next.paths.includes(edit.from) &&
      !knownPaths(result.user).has(edit.to)
    ) {
      result = moveGroup(result, edit.from, edit.to)
    }
  }

  return result
}

export function applyGroupLayout(document: PreferencesDocument, server: string, peer: boolean, next: Layout) {
  const current = groupLayout(document, server, peer)

  if (same(current, next)) return document

  const kept = new Set(next.paths)
  let result = replaySharedChanges(document, current, next)

  // Reuse the normal deletion rules for legacy names and other servers' members.
  for (const path of current.paths) {
    if (kept.has(path)) continue

    if (!groupLayout(result, server, peer).paths.includes(path)) continue

    result = applyPreferencesUpdate(result, { user: { mcpServerGroupDelete: { path } } })
  }

  const user = { ...result.user }
  const assignments = { ...user.mcpServerGroups }

  for (const key of Object.keys(assignments)) {
    if (scopedMcpIdentity(key)?.[0] === server) delete assignments[key]
  }

  const order = { ...user.mcpServerGroupOrder }

  const parents = union(Object.keys(order), Object.keys(next.order))

  for (const parent of parents) {
    if (!visible(parent, server)) continue

    const names = spliceOrder(order[parent] ?? [], next.order[parent] ?? [], (value) => visible(value, server))

    if (names.length > 0) order[parent] = names
    else delete order[parent]
  }

  const paths = [...(user.mcpServerGroupPaths ?? []).filter((path) => !visible(path, server)), ...next.paths]

  if (paths.length > 500) throw new Error('Too many MCP groups to synchronize')

  for (const [key, group] of Object.entries(next.groups)) {
    const identity = scopedMcpIdentity(key)

    // Keep a peer's bare TUI assignment editable until Desktop actually overrides it.
    if (peer && identity && !Object.hasOwn(user.mcpServerGroups ?? {}, key) && assignments[identity[1]] === group)
      continue

    assignments[key] = group
  }

  if (next.edits?.length) user.mcpGroupEdits = next.edits

  const others = Object.entries(user.mcpGroupAfterRow ?? {}).filter(
    ([path, row]) => !visible(path, server) || !includesAnchor(row, server),
  )

  user.mcpGroupAfterRow = { ...Object.fromEntries(others), ...next.afterRow }
  user.mcpServerGroups = assignments
  user.mcpServerGroupPaths = paths
  user.mcpServerGroupOrder = order
  user.mcpRowOrder = spliceOrder(user.mcpRowOrder ?? [], next.rows, (key) => scopedMcpIdentity(key)?.[0] === server)

  const updated = { ...result, user }

  if (!same(groupLayout(updated, server, peer), next)) throw new Error('MCP group layout changed during sync')

  const edits = next.edits ?? []

  for (const edit of edits) {
    if (
      edit.to ||
      edit.undo ||
      !current.paths.includes(edit.from) ||
      next.paths.includes(edit.from) ||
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
