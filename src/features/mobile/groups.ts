import { type PanelGroup, buildPanelView } from '../../../gui/mcp-logic'

import type { PreferencesDocument } from '../../entities/preferences/server'
import type { Row } from './backend'
import type { MobileLabels } from './labels'

export type Target = { value: string; label: string; changes: Row[]; group?: string }

const step = '\u{3000}\u{3000}'

export function targets(
  rows: Row[],
  layout: PreferencesDocument['user'],
  server: string,
  text: MobileLabels,
  serverName: string,
) {
  const status: Record<string, string> = text.status
  const { groupTree } = buildPanelView({
    items: rows,
    serverKey: server,
    defaultGroup: serverName,
    groups: layout.mcpServerGroups,
    groupOrder: layout.mcpServerGroupOrder,
    rowOrder: layout.mcpRowOrder,
  })
  const anchors = layout.mcpGroupAfterRow ?? {}
  const ids = new Map(rows.map((row, i) => [row.name, String(i)]))
  const result: Target[] = []

  function add(group: PanelGroup<Row>, depth: number, prefix: string) {
    const { members, children } = group
    const indent = step.repeat(depth)
    const heading = group.name.replaceAll(/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, ' ')
    const name = prefix + heading
    const connected = members.filter((row) => row.status === 'connected').length
    const action = members.some((row) => row.action === 'connect') ? 'connect' : 'disconnect'
    const changes = members.filter((row) => row.action === action)

    result.push({
      value: `g${result.length}`,
      label: `${indent}▾ ${heading} · ${connected}/${members.length}`,
      group: name,
      changes,
    })

    const pending = new Set(children)

    function place(anchor?: string) {
      for (const child of pending) {
        if (anchor && anchors[child.path] !== anchor) continue

        pending.delete(child)
        add(child, depth + 1, `${name}/`)
      }
    }
    place('@start')
    const items = group.bucket?.visibleItems ?? []

    for (const row of items) {
      // Align a leaf with a sibling subgroup's name, past its disclosure mark.
      result.push({
        value: ids.get(row.name)!,
        label: `${indent}${step}\u{3000}${row.name} · ${status[row.status]}`,
        changes: row.action ? [row] : [],
      })
      place(JSON.stringify([server, row.name]))
    }
    place()
  }
  for (const group of groupTree) add(group, 0, '')

  return result
}
