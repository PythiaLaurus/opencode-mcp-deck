import { createMemo } from 'solid-js'

import {
  buildMcpGroupedView,
  matchingMcpPreset,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpToggleAction,
} from '../../../entities/mcp'
import { matchesFilter } from '../lib/matches-filter'

import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { Accessor } from 'solid-js'

export function createMcpSectionModel(
  props: { controller: McpController; preferences: PreferencesController },
  query: Accessor<string>,
) {
  const target = createMemo(() => props.controller.target())
  const favorites = createMemo(() => props.preferences.favoriteMcpServers?.() ?? new Set<string>())
  const groups = createMemo(() => props.preferences.mcpServerGroups?.() ?? {})
  const grouped = createMemo(() => Object.keys(groups()).length > 0)
  const list = createMemo(() => buildMcpGroupedView(props.controller.list(target()), favorites(), groups()))
  const groupedBuckets = createMemo(() => {
    const map = new Map<string, ReturnType<typeof list>>()

    for (const item of list()) {
      const existing = map.get(item.bucket)

      if (existing) existing.push(item)
      else map.set(item.bucket, [item])
    }

    return map
  })
  const groupItems = (bucket: string) => groupedBuckets().get(bucket) ?? []
  const filtered = createMemo(() =>
    list().filter((item) => matchesFilter(query(), `${item.name} ${item.assignedGroup ?? ''}`)),
  )
  const itemsByName = createMemo(() => new Map(filtered().map((item) => [item.name, item])))
  const filteredNames = createMemo(() => filtered().map((item) => item.name))
  const active = createMemo(() => list().filter((item) => item.status === 'connected').length)
  const state = createMemo(() => props.controller.state(target()))
  const bulk = createMemo(
    () =>
      props.controller.bulkState?.(target()) ?? {
        action: 'connect' as const,
        status: 'idle' as const,
        completed: 0,
        total: 0,
        failed: [],
      },
  )
  const bulkRunning = createMemo(() => bulk().status === 'running')
  const mutationRunning = createMemo(() => props.controller.mutating?.(target()))
  const canChange = (action: ReturnType<typeof mcpToggleAction>) =>
    !action || props.controller.canChange?.(action, target()) !== false
  const connectable = createMemo(() =>
    canChange('connect') ? list().filter((item) => mcpToggleAction(item.status) === 'connect').length : 0,
  )
  const disconnectable = createMemo(() =>
    canChange('disconnect') ? list().filter((item) => mcpToggleAction(item.status) === 'disconnect').length : 0,
  )
  const errors = createMemo(
    () =>
      list().filter(
        (item) =>
          item.status === 'failed' || item.status === 'needs_auth' || item.status === 'needs_client_registration',
      ).length,
  )
  const presetName = createMemo(() => {
    const presets = props.preferences.mcpPresets?.() ?? {}
    const selected = props.controller.selectedPreset?.(target())

    return selected && Object.hasOwn(presets, selected) ? selected : matchingMcpPreset(list(), presets)
  })

  return {
    target,
    canChange,
    canChangeGroup: (bucket: string) => canChange(mcpGroupToggleAction(groupItems(bucket))),
    favorites,
    groups,
    grouped,
    list,
    groupNames(bucket: string) {
      return groupItems(bucket).map((item) => item.name)
    },
    groupStatus(bucket: string) {
      const items = groupItems(bucket)
      const operation = bulk()
      const busy =
        (operation.status === 'running' && 'group' in operation && operation.group === bucket) ||
        items.some((item) =>
          ['loading', 'refreshing'].includes(props.controller.serverState(item.name, target()).status),
        )

      return mcpGroupStatus(items, busy)
    },
    filtered,
    filteredNames,
    itemByName: (name: string) => itemsByName().get(name),
    active,
    state,
    bulk,
    bulkRunning,
    mutationRunning,
    connectable,
    disconnectable,
    errors,
    presetName,
  }
}
