import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

// oxlint-disable-next-line typescript/no-require-imports
const require = createRequire(import.meta.url)

type PanelTreeNode = {
  name: string
  path: string
  parentPath: string
  kind: string
  special?: string
  notice?: string
  count: number
  members: { name: string }[]
  children: PanelTreeNode[]
}

// oxlint-disable-next-line typescript/no-var-requires
const logic = require('../../gui/mcp-logic.js') as {
  buildPanelView: (options: {
    items?: { name: string; status: string; title?: string; group?: string }[]
    itemGroups?: boolean
    serverKey?: string
    defaultGroup?: string
    groups?: Record<string, string>
    groupOrder?: Record<string, string[]>
    rowOrder?: string[]
    hiddenGroup?: { path: string; name: string; query: string }
    query?: string
  }) => {
    groupTree: PanelTreeNode[]
    all: { name: string; bucket: string; bucketPath: string }[]
    filtered: { name: string }[]
    visible: { name: string }[]
    buckets: {
      name: string
      path: string
      kind: string
      allItems: { name: string }[]
      visibleItems: { name: string }[]
    }[]
  }
  sortedChildSegments: (paths: Set<string>, parentPath: string, orderMap?: Record<string, string[]>) => string[]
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

test('panel grouping keeps named groups alphabetical and Ungrouped last', () => {
  const view = logic.buildPanelView({
    items,
    serverKey: 'local',
    groups: { '["local","beta"]': 'Tools', '["local","alpha"]': 'Tools' },
    query: '',
  })

  expect(view.buckets.map((bucket) => bucket.name)).toEqual(['Tools', 'Ungrouped'])
  expect(view.buckets[0].allItems.map((item) => item.name)).toEqual(['alpha', 'beta'])
  expect(view.buckets[1].allItems.map((item) => item.name)).toEqual(['broken', 'zeta'])
})

test('filter searches name, title and group without truncating matching rows', () => {
  expect(logic.matchesFilter('  ALP ', 'alpha')).toBe(true)
  expect(logic.matchesFilter('', 'anything')).toBe(true)
  expect(logic.matchesFilter('missing', 'alpha', undefined)).toBe(false)

  const filtered = logic.buildPanelView({
    items,
    serverKey: 'local',
    groups: { '["local","beta"]': 'Tools' },
    query: 'tools',
  })

  expect(filtered.filtered.map((item) => item.name)).toEqual(['beta'])
  expect(filtered.buckets[0].allItems.map((item) => item.name)).toEqual(['beta'])

  const all = logic.buildPanelView({
    items,
    query: '',
  })

  expect(all.all).toHaveLength(4)
  expect(all.visible.map((item) => item.name)).toEqual(['alpha', 'beta', 'broken', 'zeta'])
  expect(all.buckets.map((bucket) => bucket.name)).toEqual(['Ungrouped'])
  expect(all.buckets[0].allItems).toHaveLength(4)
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

test('a filtered parent controls all descendants including every assigned row', () => {
  const tree = logic.buildPanelView({
    items: ['a', 'hidden', 'star', 'match'].map((name) => ({ name, status: 'connected' })),
    serverKey: 'local',
    groups: {
      '["local","a"]': 'Work',
      '["local","hidden"]': 'Work/Other',
      '["local","star"]': 'Work',
      '["local","match"]': 'Work/Child',
    },
    query: 'match',
  }).groupTree

  expect(tree[0].count).toBe(4)
  expect(tree[0].members.map((item) => item.name).sort()).toEqual(['a', 'hidden', 'match', 'star'])
})

test('panel group tree preserves hierarchy, special names, sibling order, row order and hidden placeholder', () => {
  const view = logic.buildPanelView({
    items: [
      { name: 'srv-root', status: 'connected' },
      { name: 'srv-deep', status: 'disabled' },
      { name: 'srv-lower', status: 'connected' },
      { name: 'same-name', status: 'connected' },
      { name: 'proto-row', status: 'connected' },
      { name: 'work-b', status: 'connected' },
      { name: 'work-a', status: 'connected' },
      { name: 'work-sub', status: 'disabled' },
    ],
    serverKey: 'local',
    defaultGroup: 'local',
    groups: {
      '["local","srv-deep"]': '@server/local/Tools/Deep',
      '["local","srv-lower"]': '@server/local/tools',
      '["local","same-name"]': 'local',
      '["local","proto-row"]': 'constructor/toString/__proto__',
      '["local","work-b"]': 'Work',
      '["local","work-a"]': 'Work',
      '["local","work-sub"]': 'Work/Core',
    },
    groupOrder: {
      '': ['Work', '@server/local', 'Work', 'local'],
      '@server/local': ['tools', 'Tools'],
    },
    rowOrder: ['["local","work-b"]', '["local","work-a"]'],
    hiddenGroup: { path: 'Empty/Child', name: 'Child', query: '' },
    query: '',
  })

  expect(view.groupTree.map((node) => `${node.kind}:${node.path}:${node.name}`)).toEqual([
    'custom:Work:Work',
    'server:@server/local:local',
    'custom:local:local',
    'custom:constructor:constructor',
    'custom:Empty:Empty',
  ])

  const work = view.groupTree[0]

  expect(work.members.map((item) => item.name)).toEqual(['work-b', 'work-a', 'work-sub'])
  expect(work.children.map((node) => node.path)).toEqual(['Work/Core'])

  const server = view.groupTree[1]
  const [, tools] = server.children

  expect(server.special).toBe('default')
  expect(server.count).toBe(3)
  expect(server.children.map((node) => node.path)).toEqual(['@server/local/tools', '@server/local/Tools'])
  expect(tools.children.map((node) => node.path)).toEqual(['@server/local/Tools/Deep'])

  const proto = view.groupTree[3]
  const [protoChild] = proto.children
  const [protoGrandchild] = protoChild.children

  expect(protoChild.path).toBe('constructor/toString')
  expect(protoGrandchild.path).toBe('constructor/toString/__proto__')

  const placeholder = view.groupTree[4]
  const [emptyChild] = placeholder.children

  expect(placeholder.count).toBe(0)
  expect(placeholder.notice).toBe('Child')
  expect(emptyChild.notice).toBe('Child')
  expect(view.buckets.some((bucket) => bucket.path === 'Empty/Child')).toBe(false)

  expect(
    logic.sortedChildSegments(new Set(['@server/local', 'beta', 'alpha']), '', {
      '': ['beta', 'beta'],
    }),
  ).toEqual(['beta', 'alpha', '@server/local'])
})

test('panel bucket and group tree construction handles 2,500 distinct groups with exact ordering', () => {
  const count = 2500
  const largeItems = Array.from({ length: count }, (_, index) => ({
    name: `service-${index}`,
    status: 'connected',
    group: `group-${index}`,
  }))
  const order = Array.from({ length: count }, (_, index) => `group-${count - 1 - index}`)
  const view = logic.buildPanelView({
    items: largeItems,
    itemGroups: true,
    serverKey: 'picker',
    defaultGroup: 'None',
    groupOrder: { '': order },
    query: '',
  })

  expect(view.buckets).toHaveLength(count)
  expect(view.groupTree).toHaveLength(count)
  expect(view.groupTree[0].path).toBe(`group-${count - 1}`)
  expect(view.groupTree[count - 1].path).toBe('group-0')
  expect(view.groupTree[0].members.map((item) => item.name)).toEqual([`service-${count - 1}`])
  expect(view.buckets[0].allItems).toHaveLength(1)
  expect(view.buckets[0].visibleItems).toHaveLength(1)
})

test('pending status stays pending when desired is disabled, disconnect_failed has a hint, and search matches display paths', () => {
  const fullLogic = require('../../gui/mcp-logic.js') as {
    mcpSwitchState: (status: string, desired?: string, pending?: boolean) => { checked: boolean; result: string }
    mcpStatusHint: (status: string) => string
    buildPanelView: typeof logic.buildPanelView
  }

  expect(fullLogic.mcpSwitchState('pending', 'disabled', false)).toEqual({
    action: 'connect',
    checked: false,
    result: 'pending',
  })
  expect(fullLogic.mcpStatusHint('disconnect_failed')).toContain('disconnection attempt failed')

  const rawSearch = fullLogic.buildPanelView({
    items: [{ name: 'alpha', status: 'connected' }],
    serverKey: 'ssh:prod',
    defaultGroup: 'Production',
    groups: { [JSON.stringify(['ssh:prod', 'alpha'])]: '@server/ssh%3Aprod/Tools' },
    query: '@server',
  })

  expect(rawSearch.filtered).toEqual([])

  const displaySearch = fullLogic.buildPanelView({
    items: [{ name: 'alpha', status: 'connected' }],
    serverKey: 'ssh:prod',
    defaultGroup: 'Production',
    groups: { [JSON.stringify(['ssh:prod', 'alpha'])]: '@server/ssh%3Aprod/Tools' },
    query: 'Production/Tools',
  })

  expect(displaySearch.filtered.map((item) => item.name)).toEqual(['alpha'])
})
