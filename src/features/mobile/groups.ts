import {
  normalizeGroupStorageValue,
  parseServerGroupIdentity,
  serverGroupScopeKey,
} from '../../entities/preferences/server'

import type { PreferencesDocument } from '../../entities/preferences/server'
import type { Row } from './backend'

type Group = {
  path: string
  label: string
  children: Map<string, Group>
  members: Row[]
  rows: Row[]
}
export type Target = { value: string; label: string; changes: Row[]; group?: string }

const status: Record<string, string> = {
  connected: '已连接 · Connected',
  disabled: '已关闭 · Off',
  failed: '失败 · Failed',
  needs_auth: '需要登录 · Sign in',
  pending: '等待中 · Pending',
  unknown: '未知 · Unknown',
}

export function targets(rows: Row[], layout: PreferencesDocument['user'], server: string) {
  const {
    mcpServerGroups: groups = {},
    mcpRowOrder = [],
    mcpServerGroupOrder: order = {},
    mcpGroupAfterRow: anchors = {},
  } = layout
  const root = serverGroupScopeKey(server)
  const identity = (row: Row) => JSON.stringify([server, row.name])
  const ranks = new Map(mcpRowOrder.map((key, i) => [key, i]))
  const rank = (row: Row) => ranks.get(identity(row)) ?? ranks.size
  const tree = new Map<string, Group>()
  const ids = new Map(rows.map((row, i) => [row, String(i)]))

  const ordered = [...rows].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))

  for (const row of ordered) {
    const raw = groups[identity(row)] || groups[row.name]
    const path = typeof raw === 'string' ? normalizeGroupStorageValue(raw) : ''
    const scoped = parseServerGroupIdentity(path)
    let parts = path ? path.split('/') : [root]

    if (scoped) parts = [root, ...(scoped.serverKey === server ? scoped.segments : [])]

    let level = tree
    let parent = ''

    for (const [i, part] of parts.entries()) {
      parent = parent ? `${parent}/${part}` : part
      let node = level.get(part)

      if (!node) {
        const label = part === root ? '默认分组 · Server default' : part.replaceAll(/[\p{Cc}\p{Cf}]/gu, ' ')

        node = { path: parent, label, children: new Map(), members: [], rows: [] }
        level.set(part, node)
      }

      node.members.push(row)

      if (i === parts.length - 1) node.rows.push(row)

      level = node.children
    }
  }

  const result: Target[] = []

  function sorted(nodes: Map<string, Group>, parent: string) {
    const names = Object.hasOwn(order, parent) ? order[parent] : []
    const position = (name: string) => (names.includes(name) ? names.indexOf(name) : names.length)

    return [...nodes]
      .sort(([a], [b]) => position(a) - position(b) || Number(a === root) - Number(b === root) || a.localeCompare(b))
      .map(([, node]) => node)
  }
  function add(group: Group, depth: number, prefix: string) {
    const { members, children, path } = group
    const indent = '\u{3000}'.repeat(depth)
    const name = prefix + group.label
    const connected = members.filter((row) => row.status === 'connected').length
    const action = members.some((row) => row.action === 'connect') ? 'connect' : 'disconnect'
    const changes = members.filter((row) => row.action === action)

    result.push({
      value: `g${result.length}`,
      label: `${indent}▸ ${group.label} · ${connected}/${members.length}`,
      group: name,
      changes,
    })

    const pending = new Set(sorted(children, path))

    function place(anchor?: string) {
      for (const child of pending) {
        if (anchor && anchors[child.path] !== anchor) continue

        pending.delete(child)
        add(child, depth + 1, `${name}/`)
      }
    }
    place('@start')
    for (const row of group.rows) {
      result.push({
        value: ids.get(row)!,
        label: `${indent}\u{3000}${row.name} · ${status[row.status]}`,
        changes: row.action ? [row] : [],
      })
      place(identity(row))
    }
    place()
  }
  for (const group of sorted(tree, '')) add(group, 0, '')

  return result
}
