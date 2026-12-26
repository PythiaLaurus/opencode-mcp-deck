import { type PanelGroup, buildPanelView } from '../../../gui/mcp-logic'

import type { PreferencesDocument } from '../../entities/preferences/server'
import type { Row } from './backend'

export type Layout = PreferencesDocument['user']
export type Entry = {
  name: string
  depth: number
  status?: string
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
export function targets(rows: Row[], layout: Layout, server: string, serverName: string) {
  const { groupTree } = buildPanelView({
    items: rows.filter((row) => row.name !== 'deck'),
    serverKey: server,
    defaultGroup: serverName,
    groups: layout.mcpServerGroups,
    groupOrder: layout.mcpServerGroupOrder,
    rowOrder: layout.mcpRowOrder,
  })
  const anchors = layout.mcpGroupAfterRow ?? {}
  const result: Entry[] = []

  function add(group: PanelGroup<Row>, depth: number) {
    const { members, children } = group
    const name = group.name.replaceAll(/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, ' ')
    const action = members.some((row) => row.action === 'connect') ? 'connect' : 'disconnect'
    const changes = members.filter((row) => row.action === action).map((row) => row.name)

    result.push({
      group: `g${result.length}`,
      name,
      depth,
      automatic: group.kind === 'server',
      count: members.length,
      connected: members.filter((row) => row.status === 'connected').length,
      action: changes.length > 0 ? action : undefined,
      members: members.filter((row) => row.action).map((row) => row.name),
      changes,
    })
    const pending = new Set(children)

    function place(anchor?: string) {
      for (const child of pending) {
        if (anchor && anchors[child.path] !== anchor) continue

        pending.delete(child)
        add(child, depth + 1)
      }
    }
    place('@start')
    const items = group.bucket?.visibleItems ?? []

    for (const { name: service, status, action: toggle, title } of items) {
      result.push({ depth: depth + 1, name: service, status, title, action: toggle, changes: toggle ? [service] : [] })
      place(JSON.stringify([server, service]))
    }
    place()
  }
  for (const group of groupTree) add(group, 0)

  return result
}
