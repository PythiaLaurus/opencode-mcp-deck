import {
  GROUP_START,
  normalizeGroupStorageValue,
  parseServerGroupIdentity,
  scopedMcpIdentity,
} from './group-assignments'

import type { PreferencesDocument } from './schema'

type User = PreferencesDocument['user']
const fields = [
  'mcpServerGroups',
  'mcpServerGroupPaths',
  'mcpServerGroupOrder',
  'mcpRowOrder',
  'mcpGroupAfterRow',
] as const

export function groupFields(user: User) {
  return Object.fromEntries(
    fields.flatMap((key) => {
      const value = user[key]

      return value && Object.keys(value).length > 0 ? [[key, value]] : []
    }),
  ) as Pick<User, (typeof fields)[number]>
}

const entries = (map: object) => Object.entries(map).sort(([a], [b]) => Number(a > b) - Number(a < b))

// Synchronization may reorder object keys or explicit paths without changing
// the layout. Only sibling lists and row ranks are order-sensitive.
export function layoutKey({ user }: PreferencesDocument) {
  return JSON.stringify([
    entries(user.mcpServerGroups ?? {}),
    [...(user.mcpServerGroupPaths ?? [])].sort(),
    entries(user.mcpServerGroupOrder ?? {}),
    user.mcpRowOrder ?? [],
    entries(user.mcpGroupAfterRow ?? {}),
  ])
}

export function restoreGroups(document: PreferencesDocument, before: User) {
  const user = { ...document.user }

  for (const key of fields) delete user[key]

  return { ...document, user: { ...user, ...groupFields(before) } }
}

function parentOf(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}

function segment(path: string) {
  return path.slice(path.lastIndexOf('/') + 1)
}

export function knownPaths(user: User) {
  const paths = new Set<string>()
  const input = [...(user.mcpServerGroupPaths ?? [])]
  const assignments = Object.entries(user.mcpServerGroups ?? {})

  for (const [key, value] of assignments) {
    if (scopedMcpIdentity(key)) input.push(value)
  }

  for (const value of input) {
    let path = value
    const root = parseServerGroupIdentity(value)?.root

    while (path && path !== root) {
      paths.add(path)
      path = parentOf(path)
    }
  }

  return paths
}

function valid(path: string) {
  return path && normalizeGroupStorageValue(path) === path
}

function moveAnchors(
  user: User,
  source: string,
  destination: string,
  replace: (path: string) => string,
  placement?: { anchor: string },
  afterRow?: string,
) {
  const scope = parseServerGroupIdentity(destination)
  const to = parentOf(destination)
  const anchors = new Map(Object.entries(user.mcpGroupAfterRow ?? {}).map(([path, row]) => [replace(path), row]))

  if (parentOf(source) !== to || placement || afterRow !== undefined) anchors.delete(destination)

  const row = placement ? anchors.get(placement.anchor) : afterRow

  if (row === GROUP_START && to) anchors.set(destination, row)
  else if (row) {
    const identity = scopedMcpIdentity(row)

    if (!identity || !to || (scope && identity[0] !== scope.serverKey)) throw new Error('MCP order is invalid')

    const assigned = user.mcpServerGroups && Object.hasOwn(user.mcpServerGroups, row) ? user.mcpServerGroups[row] : ''

    if (assigned && assigned !== to) throw new Error('Group no longer exists. Refresh and try again.')

    anchors.set(destination, row)
  }

  return Object.fromEntries(anchors)
}

// Rename and reparent are the same path substitution. Build the entire change
// first so a rejected child, server mismatch or collision cannot split a tree.
export function moveGroup(
  document: PreferencesDocument,
  source: string,
  destination: string,
  placement?: { anchor: string; after: boolean },
  afterRow?: string,
) {
  const { user } = document
  const paths = knownPaths(user)
  const from = parentOf(source)
  const to = parentOf(destination)
  const scope = parseServerGroupIdentity(destination)

  if (parseServerGroupIdentity(source)?.root !== scope?.root)
    throw new Error('Move the group within the same server or shared groups.')

  const inside = (path: string) => path === source || path.startsWith(`${source}/`)
  const replace = (path: string) => (inside(path) ? destination + path.slice(source.length) : path)

  if (!valid(source) || !paths.has(source)) throw new Error('Group no longer exists. Refresh and try again.')

  if (!valid(destination)) throw new Error('Invalid group path.')

  const reposition = source === destination && (placement !== undefined || afterRow !== undefined)

  if (inside(destination) && !reposition) throw new Error('A group cannot be moved into itself or its children.')

  if (paths.has(destination) && !reposition) throw new Error('A group with this name already exists.')

  if (to && to !== scope?.root && !paths.has(to))
    throw new Error('Parent group no longer exists. Refresh and try again.')

  // A server root may anchor a top-level insertion, but is never a custom path.
  const rootAnchor = placement && parseServerGroupIdentity(placement.anchor)?.root === placement.anchor

  if (
    placement &&
    (rootAnchor
      ? to !== ''
      : parentOf(placement.anchor) !== to || !paths.has(placement.anchor) || inside(placement.anchor))
  )
    throw new Error('Group no longer exists. Refresh and try again.')

  const groups = Object.entries(user.mcpServerGroups ?? {}).map(([key, value]) => {
    const identity = scopedMcpIdentity(key)

    if (!identity) return [key, value]

    if (scope && inside(value) && identity[0] !== scope.serverKey)
      throw new Error('This group contains MCPs from another server or unscoped assignments.')

    return [key, replace(value)]
  })
  const nextPaths = [...paths].map((path) => replace(path))

  if (nextPaths.some((path) => !valid(path))) throw new Error('Invalid group path.')

  const order = new Map(
    Object.entries(user.mcpServerGroupOrder ?? {}).map(([path, names]) => [replace(path), [...names]]),
  )
  const old = order.get(from) ?? []
  const index = old.indexOf(segment(source))

  if (index !== -1) old.splice(index, 1)

  if (old.length === 0) order.delete(from)

  const siblings = order.get(to) ?? []
  const name = segment(destination)
  const existing = siblings.indexOf(name)

  if (existing !== -1) siblings.splice(existing, 1)

  if (placement) {
    const missing = [...paths]
      .filter((path) => parentOf(path) === to && !inside(path))
      .map((path) => segment(path))
      .filter((n) => !siblings.includes(n))
      .sort((a, b) => a.localeCompare(b))

    siblings.push(...missing)
    const anchor = rootAnchor ? placement.anchor : segment(placement.anchor)

    if (!siblings.includes(anchor)) siblings.push(anchor)

    siblings.splice(siblings.indexOf(anchor) + Number(placement.after), 0, name)
  } else if (afterRow) siblings.unshift(name)
  else if (from === to && index !== -1) siblings.splice(index, 0, name)
  else if (from !== to) siblings.push(name)

  if (siblings.length > 0) order.set(to, siblings)

  return {
    ...document,
    user: {
      ...user,
      mcpServerGroupPaths: nextPaths,
      mcpGroupAfterRow: moveAnchors(user, source, destination, replace, placement, afterRow),
      mcpServerGroups: Object.fromEntries(groups),
      mcpServerGroupOrder: Object.fromEntries(order),
    },
  }
}

// Only share transitions between public custom paths. Each peer uses its own
// previous assignments to carry members across moves and undo shared deletions.
export type GroupTransition = { id: string; from: string; to?: string; undo?: string }

function sharedPath(name: unknown) {
  return typeof name === 'string' && valid(name) && !parseServerGroupIdentity(name)
}

const MAX_GROUP_TRANSITIONS = 256

export function transitions(raw: unknown, limit: number | null = MAX_GROUP_TRANSITIONS) {
  if (!Array.isArray(raw)) return []

  const unique = new Map<string, GroupTransition>()

  for (const item of raw) {
    if (!item || typeof item.id !== 'string' || !/^\d{13}-[a-f0-9-]{36}$/u.test(item.id)) continue

    if (!sharedPath(item.from) || (item.to !== undefined && !sharedPath(item.to))) continue

    if (item.undo !== undefined && (typeof item.undo !== 'string' || !/^\d{13}-[a-f0-9-]{36}$/u.test(item.undo)))
      continue

    unique.set(item.id, {
      id: item.id,
      from: item.from,
      ...(item.to && { to: item.to }),
      ...(item.undo && { undo: item.undo }),
    })
  }

  const ordered = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id))

  if (limit === null) return ordered

  return limit <= 0 ? [] : ordered.slice(-limit)
}

export function recordTransition(document: PreferencesDocument, entry: GroupTransition) {
  const edits = transitions([...(document.user.mcpGroupEdits ?? []), entry])

  return { ...document, user: { ...document.user, ...(edits.length > 0 && { mcpGroupEdits: edits }) } }
}
