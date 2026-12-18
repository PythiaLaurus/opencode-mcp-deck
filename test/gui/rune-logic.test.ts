import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

// oxlint-disable-next-line typescript/no-require-imports
const require = createRequire(import.meta.url)
// oxlint-disable-next-line typescript/no-var-requires
const logic = require('../../gui/mcp-logic.js') as {
  buildPanelView: (options: {
    items?: { name: string; status: string; title?: string }[]
    favorites?: string[]
    groups?: Record<string, string>
    query?: string
    limit?: number
    expanded?: boolean
  }) => {
    all: { name: string; bucket: string }[]
    filtered: { name: string }[]
    visible: { name: string }[]
    buckets: { name: string; allItems: { name: string }[]; visibleItems: { name: string }[] }[]
    canToggle: boolean
    expanded: boolean
    hiddenCount: number
  }
  captureMcpPreset: (items: { name: string; status: string }[]) => Record<string, string>
  matchesFilter: (query: string, ...values: unknown[]) => boolean
  matchingMcpPreset: (
    items: { name: string; status: string }[],
    presets: Record<string, Record<string, string>>,
  ) => string | undefined
  mcpGroupStatus: (items: { name: string; status: string }[], busy?: boolean) => string
  mcpGroupToggleAction: (items: { name: string; status: string }[]) => string | undefined
  mcpPresetPreview: (
    items: { name: string; status: string }[],
    states: Record<string, string>,
  ) => { rows: { name: string; change: string }[]; changes: { name: string; action: string }[] }
  mcpRestoreAction: (status: string, desired?: string) => string | undefined
  mcpToggleAction: (status: string) => string | undefined
  normalizeMcpItems: (items: unknown) => { name: string; status: string; title?: string; error?: string }[]
}

const items = [
  { name: 'zeta', status: 'disabled' },
  { name: 'alpha', status: 'connected' },
  { name: 'beta', status: 'disabled' },
  { name: 'broken', status: 'failed', error: 'boom' },
]

test('MCP toggle and restore rules preserve connected, auth, pending and disabled semantics', () => {
  expect(logic.mcpToggleAction('disabled')).toBe('connect')
  expect(logic.mcpToggleAction('connected')).toBe('disconnect')
  expect(logic.mcpToggleAction('failed')).toBe('disconnect')
  expect(logic.mcpToggleAction('needs_auth')).toBe('disconnect')
  expect(logic.mcpToggleAction('needs_client_registration')).toBe('disconnect')
  expect(logic.mcpToggleAction('pending')).toBe('disconnect')
  expect(logic.mcpToggleAction('other')).toBeUndefined()
  expect(logic.mcpRestoreAction('disabled', 'enabled')).toBe('connect')
  expect(logic.mcpRestoreAction('failed', 'enabled')).toBe('connect')
  expect(logic.mcpRestoreAction('connected', 'enabled')).toBeUndefined()
  expect(logic.mcpRestoreAction('pending', 'enabled')).toBeUndefined()
  expect(logic.mcpRestoreAction('connected', 'disabled')).toBe('disconnect')
  expect(logic.mcpRestoreAction('disabled', 'disabled')).toBeUndefined()
  expect(logic.mcpRestoreAction('disabled', undefined)).toBeUndefined()
})

test('MCP normalization handles string and nested statuses conservatively', () => {
  expect(
    logic.normalizeMcpItems([
      { name: 'alpha', status: 'connected' },
      { name: 'beta', status: { status: 'failed', error: 'bad' } },
      { name: 'gamma', status: 'disabled', title: 'Gamma' },
      { name: 'ignored', status: 'connected', error: '' },
      { nothing: true },
    ]),
  ).toEqual([
    { name: 'alpha', status: 'connected' },
    { name: 'beta', status: 'failed', error: 'bad' },
    { name: 'gamma', status: 'disabled', title: 'Gamma' },
    { name: 'ignored', status: 'connected' },
  ])
  expect(logic.normalizeMcpItems(undefined)).toEqual([])
  expect(logic.normalizeMcpItems('not-array')).toEqual([])
})

test('panel grouping keeps favorites first, named groups alphabetical and Ungrouped last', () => {
  const view = logic.buildPanelView({
    items,
    favorites: ['zeta'],
    groups: { beta: 'Tools', alpha: 'Tools' },
    query: '',
    limit: 0,
  })

  expect(view.buckets.map((bucket) => bucket.name)).toEqual(['Favorites', 'Tools', 'Ungrouped'])
  expect(view.buckets[0].allItems.map((item) => item.name)).toEqual(['zeta'])
  expect(view.buckets[1].allItems.map((item) => item.name)).toEqual(['alpha', 'beta'])
  expect(view.buckets[2].allItems.map((item) => item.name)).toEqual(['broken'])
})

test('filter searches name, title and group while item limits affect presentation only', () => {
  expect(logic.matchesFilter('  ALP ', 'alpha')).toBe(true)
  expect(logic.matchesFilter('', 'anything')).toBe(true)
  expect(logic.matchesFilter('missing', 'alpha', undefined)).toBe(false)

  const filtered = logic.buildPanelView({
    items,
    groups: { beta: 'Tools' },
    query: 'tools',
    limit: 0,
  })

  expect(filtered.filtered.map((item) => item.name)).toEqual(['beta'])
  expect(filtered.buckets[0].allItems.map((item) => item.name)).toEqual(['beta'])

  const limited = logic.buildPanelView({
    items,
    favorites: ['alpha'],
    query: '',
    limit: 2,
  })

  expect(limited.all).toHaveLength(4)
  expect(limited.visible.map((item) => item.name)).toEqual(['alpha', 'beta'])
  expect(limited.buckets.map((bucket) => bucket.name)).toEqual(['Favorites', 'Ungrouped'])
  expect(limited.buckets[0].allItems.map((item) => item.name)).toEqual(['alpha'])
  expect(limited.buckets[1].allItems).toHaveLength(3)
  expect(limited.canToggle).toBe(true)
  expect(limited.expanded).toBe(false)
  expect(limited.hiddenCount).toBe(2)

  const expanded = logic.buildPanelView({ items, favorites: ['alpha'], limit: 2, expanded: true })

  expect(expanded.visible).toHaveLength(4)
  expect(expanded.expanded).toBe(true)
  expect(expanded.hiddenCount).toBe(0)
  expect(logic.buildPanelView({ items, limit: 0, expanded: true }).expanded).toBe(false)
})

test('group status and toggles consider the full bucket regardless of filters', () => {
  expect(logic.mcpGroupStatus([{ name: 'a', status: 'connected' }])).toBe('connected')
  expect(
    logic.mcpGroupStatus([
      { name: 'a', status: 'connected' },
      { name: 'b', status: 'disabled' },
    ]),
  ).toBe('disabled')
  expect(logic.mcpGroupStatus([{ name: 'a', status: 'failed' }])).toBe('failed')
  expect(logic.mcpGroupStatus([{ name: 'a', status: 'connected' }], true)).toBe('pending')
  expect(
    logic.mcpGroupToggleAction([
      { name: 'a', status: 'disabled' },
      { name: 'b', status: 'connected' },
    ]),
  ).toBe('connect')
  expect(
    logic.mcpGroupToggleAction([
      { name: 'a', status: 'connected' },
      { name: 'b', status: 'failed' },
    ]),
  ).toBe('disconnect')
  expect(logic.mcpGroupToggleAction([{ name: 'a', status: 'other' }])).toBeUndefined()
})

test('preset matching, preview, capture and state transitions are deterministic', () => {
  const presets = {
    Daily: { alpha: 'enabled', zeta: 'disabled' },
    Other: { alpha: 'disabled', zeta: 'disabled' },
  }

  expect(logic.matchingMcpPreset(items, presets)).toBeUndefined()
  expect(
    logic.matchingMcpPreset(
      [
        { name: 'alpha', status: 'connected' },
        { name: 'zeta', status: 'disabled' },
      ],
      presets,
    ),
  ).toBe('Daily')
  expect(logic.matchingMcpPreset([], presets)).toBeUndefined()

  const preview = logic.mcpPresetPreview(
    [
      { name: 'alpha', status: 'disabled' },
      { name: 'blocked', status: 'other' },
      { name: 'beta', status: 'connected' },
    ],
    { alpha: 'enabled', blocked: 'enabled', beta: 'disabled', missing: 'enabled' },
  )

  expect(preview.rows).toEqual([
    { name: 'alpha', status: 'disabled', desired: 'enabled', change: 'connect' },
    { name: 'beta', status: 'connected', desired: 'disabled', change: 'disconnect' },
    { name: 'blocked', status: 'other', desired: 'enabled', change: 'unavailable' },
    { name: 'missing', status: undefined, desired: 'enabled', change: 'missing' },
  ])
  expect(preview.changes).toEqual([
    { name: 'alpha', action: 'connect' },
    { name: 'beta', action: 'disconnect' },
  ])
  expect(logic.captureMcpPreset(items)).toEqual({
    zeta: 'disabled',
    alpha: 'enabled',
    beta: 'disabled',
    broken: 'disabled',
  })
})
