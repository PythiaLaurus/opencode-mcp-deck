import { GROUP_START } from './group-assignments'

import type { PanelGroup } from '../../../../gui/mcp-logic'

export function visitPanelRows<T extends { name: string }>(
  group: PanelGroup<T>,
  server: string,
  anchors: Readonly<Record<string, string>>,
  addGroup: (child: PanelGroup<T>) => void,
  addItem: (item: T) => void,
) {
  const byAnchor = new Map<string, PanelGroup<T>[]>()

  for (const child of group.children) {
    const anchor = Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined

    if (!anchor) continue

    const list = byAnchor.get(anchor)

    if (list) list.push(child)
    else byAnchor.set(anchor, [child])
  }
  const placed = new Set<PanelGroup<T>>()

  function place(key: string) {
    const children = byAnchor.get(key) ?? []

    for (const child of children) {
      placed.add(child)
      addGroup(child)
    }
    byAnchor.delete(key)
  }
  place(GROUP_START)
  const items = group.bucket?.visibleItems ?? []

  for (const item of items) {
    addItem(item)

    if (byAnchor.size > 0) place(JSON.stringify([server, item.name]))
  }
  for (const child of group.children) if (!placed.has(child)) addGroup(child)
}
