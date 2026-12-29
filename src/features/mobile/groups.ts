import { buildPanelView, mcpRestoreAction, mcpSwitchState } from '../../../gui/mcp-logic'

import type { PreferencesDocument } from '../../entities/preferences/server'
import type { Row } from './backend'

export type Layout = PreferencesDocument['user']
export type Entry = {
  name: string
  depth: number
  status?: string
  checked: boolean
  result?: string
  title?: string
  group?: string
  automatic?: boolean
  count?: number
  connected?: number
  action?: Row['action']
  changes: string[]
  members?: string[]
}

// Group identifiers live only for this inventory. Never send scoped storage
// keys, endpoints or missing services to the view.
export function targets(
  rows: Row[],
  layout: Layout,
  server: string,
  serverName: string,
  desired: Record<string, string> = {},
) {
  const { groupTree } = buildPanelView({
    items: rows
      .filter((row) => row.name !== 'deck')
      .map((row) => {
        const { checked, action, result } = mcpSwitchState(row.status, desired[row.name])

        return { ...row, checked, result, action: row.action && action }
      }),
    serverKey: server,
    defaultGroup: serverName,
    groups: layout.mcpServerGroups,
    groupOrder: layout.mcpServerGroupOrder,
    rowOrder: layout.mcpRowOrder,
  })
  const anchors = layout.mcpGroupAfterRow ?? {}
  const entries: Entry[] = []

  function add(group: (typeof groupTree)[number], depth: number) {
    const { members, children } = group
    const name = group.name.replaceAll(/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, ' ')
    const action = members.some((row) => row.action === 'connect') ? 'connect' : 'disconnect'
    const desiredState = action === 'connect' ? 'enabled' : 'disabled'
    const changes = members
      .filter((row) => row.action && (row.action === action || mcpRestoreAction(row.status, desiredState) === action))
      .map((row) => row.name)

    entries.push({
      group: `g${entries.length}`,
      name,
      depth,
      automatic: group.kind === 'server',
      count: members.length,
      checked: changes.length > 0 ? action === 'disconnect' : members.every((row) => row.checked),
      connected: members.filter((row) => row.status === 'connected').length,
      action: changes.length > 0 ? action : undefined,
      members: members.filter((row) => row.action).map((row) => row.name),
      changes,
    })

    const byAnchor = new Map<string, (typeof children)[number][]>()
    const trailing: (typeof children)[number][] = []

    for (const child of children) {
      const anchor = Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined

      if (anchor) {
        const list = byAnchor.get(anchor)

        if (list) list.push(child)
        else byAnchor.set(anchor, [child])
      } else {
        trailing.push(child)
      }
    }

    function place(anchor: string) {
      const list = byAnchor.get(anchor)

      if (!list) return

      byAnchor.delete(anchor)
      for (const child of list) add(child, depth + 1)
    }

    place('@start')
    const items = group.bucket?.visibleItems ?? []

    for (const { name: service, status, checked, result, action: toggle, title } of items) {
      entries.push({
        depth: depth + 1,
        name: service,
        status,
        title,
        checked,
        result,
        action: toggle,
        changes: toggle ? [service] : [],
      })
      place(JSON.stringify([server, service]))
    }

    for (const remaining of byAnchor.values()) {
      for (const child of remaining) add(child, depth + 1)
    }

    for (const child of trailing) add(child, depth + 1)
  }

  for (const group of groupTree) add(group, 0)

  return entries
}
