import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

import { desktopLocales } from '../../scripts/desktop-locales'

// oxlint-disable-next-line typescript/no-require-imports
const require = createRequire(import.meta.url)
const { createTranslator, formatMessage } = require('../../gui/i18n.js') as {
  createTranslator: (service?: unknown) => (key: string, args?: Record<string, unknown>) => string
  formatMessage: (template: string, args?: Record<string, unknown>) => string
}
const zh = require('../../gui/locales/zh.json') as Record<string, string>
const { renderPanel } = require('../../gui/panel.js') as {
  renderPanel: (view: unknown, runtime: unknown, ui: unknown, width?: number) => Node
}
const { renderPresetDialog, renderInfoDialog, renderNativeConfigDialog } = require('../../gui/dialogs.js') as {
  renderPresetDialog: (view: unknown, runtime: unknown, ui: unknown) => Node
  renderInfoDialog: (view: unknown, runtime: unknown, ui: unknown) => Node
  renderNativeConfigDialog: (view: unknown, runtime: unknown, ui: unknown) => Node
}
const { renderSettingsActions, renderSettingsPage } = require('../../gui/settings.js') as {
  renderSettingsActions: (view: unknown, runtime: unknown, ui: unknown) => Node
  renderSettingsPage: (view: unknown, runtime: unknown, ui: unknown) => Node
}

type Node = { type: string; props: Record<string, unknown>; children: Node[] }

function createUi() {
  const node =
    (type: string) =>
    (props: Record<string, unknown>, children: unknown[] = []) => ({
      type,
      props: props ?? {},
      children: children.filter((child): child is Node => Boolean(child && typeof child === 'object')),
    })
  const text = (content: string | number, props: Record<string, unknown> = {}) => ({
    type: 'text',
    props: { ...props, content: String(content) },
    children: [],
  })

  return {
    box: node('box'),
    row: node('row'),
    col: node('col'),
    text,
    field: (props: Record<string, unknown>) => ({ type: 'field', props, children: [] }),
    button: (props: Record<string, unknown>) => ({ type: 'button', props, children: [] }),
    iconButton: (props: Record<string, unknown>) => ({ type: 'iconButton', props, children: [] }),
    switch: (props: Record<string, unknown>) => ({ type: 'switch', props, children: [] }),
    select: (props: Record<string, unknown>) => ({ type: 'select', props, children: [] }),
    loader: (props: Record<string, unknown>) => ({ type: 'loader', props, children: [] }),
    settingsList: (props: Record<string, unknown>, rows: unknown[]) => ({
      type: 'settingsList',
      props,
      children: rows.filter((child): child is Node => Boolean(child && typeof child === 'object')),
    }),
    settingsRow: (props: Record<string, unknown>, control?: Node) => ({
      type: 'settingsRow',
      props,
      children: control ? [control] : [],
    }),
    dragItem: (props: Record<string, unknown>, children: unknown[] = []) => ({
      type: 'dragItem',
      props,
      children: children.filter((child): child is Node => Boolean(child && typeof child === 'object')),
    }),
    dropZone: (props: Record<string, unknown>, children: unknown[] = []) => ({
      type: 'dropZone',
      props,
      children: children.filter((child): child is Node => Boolean(child && typeof child === 'object')),
    }),
    dialogHeader: (props: Record<string, unknown>) => ({ type: 'dialogHeader', props, children: [] }),
  }
}

const view = {
  Memo: (_key: string, _version: unknown, build: () => Node) => build(),
  Handler: (callback: unknown) => callback,
}

function find(node: Node, predicate: (node: Node) => boolean): Node | undefined {
  if (predicate(node)) return node

  for (const child of node.children) {
    const match = find(child, predicate)

    if (match) return match
  }
}

function findAll(node: Node, predicate: (node: Node) => boolean, matches: Node[] = []): Node[] {
  if (predicate(node)) matches.push(node)

  for (const child of node.children) findAll(child, predicate, matches)

  return matches
}

function textContent(node: Node): string {
  return node.type === 'text' ? String(node.props.content) : node.children.map((child) => textContent(child)).join('')
}

function baseRuntime(overrides: Record<string, unknown> = {}) {
  const prefs = {
    scopeKey: '/synthetic/work',
    preferenceScope: 'global',
    canUseWorktreeScope: true,
    mcpServerGroups: { [JSON.stringify(['local', 'alpha'])]: 'Core' },
    mcpGroupPaths: [] as string[],
    mcpGroupOrder: {} as Record<string, string[]>,
    mcpPresets: { Daily: { alpha: 'enabled' } },
    persistMcp: true,
    selectedPersistMcp: true,
    folderOverrides: { persistMcp: false },
    desiredMcpStates: {},
    warnings: [],
  }
  const runtime = {
    t: createTranslator(),
    isCjk: () => false,
    state: {
      target: {
        sessionID: 'ses_demo',
        serverId: 'local',
        directory: '/synthetic/work',
        scopeKey: '/synthetic/work',
        isLocal: true,
      },
      preferenceScope: 'global',
      prefs,
      prefsLoading: false,
      prefsError: '',
      mcp: {
        items: [
          { name: 'alpha', status: 'connected', title: 'Alpha' },
          { name: 'beta', status: 'disabled', error: 'not ready' },
          { name: 'gamma', status: 'disabled' },
        ],
        loading: false,
        error: '',
        loadedKey: 'loaded',
        pending: new Set<string>(),
        actionErrors: {},
        mutating: 0,
        bulk: undefined,
        retry: [],
      },
      settings: { busy: false, status: '', statusError: false },
      groupFilter: undefined,
      hoveredGroup: '',
      collapsedGroups: [] as string[],
      dragging: '',
      dropTarget: '',
      nativeConfig: {
        loading: false,
        error: '',
        groups: [
          {
            key: 'local',
            name: 'WSL',
            label: 'Local',
            isLocal: true,
            error: '',
            warnings: [],
            servers: [
              {
                name: 'alpha',
                type: 'local',
                scope: 'global',
                source: '/synthetic/work/opencode.jsonc',
                editable: true,
                fields: {},
              },
              {
                name: 'beta',
                type: 'remote',
                scope: 'global',
                source: '/synthetic/work/opencode.json',
                editable: true,
                fields: { disabled: true },
              },
              {
                name: 'gamma',
                type: 'remote',
                scope: 'global',
                source: '/synthetic/work/opencode.json',
                editable: true,
                fields: {},
              },
            ],
          },
        ],
      },
      dialog: {
        info: { name: 'beta', status: 'disabled', error: 'transport failed' },
        preset: { mode: 'menu', name: '', error: '', busy: false, targetKey: 'target' },
        nativeConfig: {
          mode: 'closed',
          serverKey: '',
          server: '',
          serverName: '',
          serverLabel: '',
          serverIsLocal: false,
          source: '',
          scope: '',
          type: '',
          original: undefined,
          draft: undefined,
          error: '',
          targetKey: '',
        },
      },
    },
    editors: {
      filter: { Text: () => '', Version: () => 0 },
      groupSearch: { Text: () => '', Version: () => 0 },
      presetName: { Text: () => '', Version: () => 0 },
      presetFilter: { Text: () => '', Version: () => 0 },
      nativeStartup: { Text: () => '', Version: () => 0 },
      nativeCatalog: { Text: () => '', Version: () => 0 },
      nativeExecution: { Text: () => '', Version: () => 0 },
    },
    version: () => 'v1',
    folderPath: () => runtime.state.target?.directory ?? '',
    folderName: () => runtime.state.target?.directory.split('/').findLast(Boolean) ?? '',
    scopeLabel: (scope: string = runtime.state.preferenceScope) =>
      scope === 'worktree' && runtime.state.target ? `This folder — ${runtime.folderName()}` : 'All folders',
    canWrite: () => true,
    groupFilter: () => runtime.state.groupFilter ?? runtime.state.target?.serverId ?? 'all',
    setGroupFilter: (value: string) => {
      runtime.state.groupFilter = value
    },
    setHoveredGroup: (value: string) => {
      runtime.state.hoveredGroup = value
    },
    setDropTarget: (key: string) => {
      runtime.state.dropTarget = key
    },
    setDragging: (value: string) => {
      runtime.state.dragging = value
    },
    toggleGroupCollapsed: (key: string) => {
      const current = runtime.state.collapsedGroups ?? []

      runtime.state.collapsedGroups = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    },
    dropMcpIntoGroup: async () => true,
    deleteGroup: async () => true,
    promptNewGroup: async () => true,
    reorderGroup: async () => true,
    panelView: () => ({
      showKey: 'show',
      expanded: false,
      buckets: [
        {
          name: 'Team',
          allItems: [{ name: 'alpha', status: 'connected', title: 'Alpha' }],
          visibleItems: [{ name: 'alpha', status: 'connected', title: 'Alpha' }],
        },
        {
          name: 'Ungrouped',
          allItems: [
            { name: 'beta', status: 'disabled', error: 'not ready' },
            { name: 'gamma', status: 'disabled' },
          ],
          visibleItems: [
            { name: 'beta', status: 'disabled', error: 'not ready' },
            { name: 'gamma', status: 'disabled' },
          ],
        },
      ],
    }),
    presetDialogState: () => ({
      dialog: runtime.state.dialog.preset,
      blocked: '',
      preview: {
        rows: [
          { name: 'alpha', change: 'connect' },
          { name: 'beta', change: 'missing' },
          { name: 'gamma', change: 'unavailable' },
        ],
        changes: [{ name: 'alpha', action: 'connect' }],
      },
      preset: { alpha: 'enabled' },
    }),
    nativeConfigDialogState: () => ({
      dialog: runtime.state.dialog.nativeConfig,
      blocked: '',
      validation: { patch: {}, changes: [], errors: [] },
    }),
    ...overrides,
  }

  return runtime
}

test('panel renders guidance, grouped rows, stable info slots and the intended switch position while pending', () => {
  const ui = createUi()
  const idle = baseRuntime()
  const tree = renderPanel(view, idle, ui)

  expect(find(tree, (node) => node.type === 'field' && node.props.key === 'filter')?.props.label).toBe('Search in work')
  expect(find(tree, (node) => node.type === 'field' && node.props.key === 'filter')?.props.placeholder).toBe(
    'Search in work',
  )
  expect(find(tree, (node) => node.type === 'field' && node.props.key === 'filter')?.props.w).toBe('full')
  expect(find(tree, (node) => node.props.key === 'preset')).toBeUndefined()
  expect(find(tree, (node) => node.type === 'button' && node.props.key === 'show-more')).toBeUndefined()
  const header = find(tree, (node) => node.props.key === 'header')!

  expect(find(header, (node) => node.props.key === 'scope-hint')).toBeUndefined()
  expect(find(tree, (node) => node.props.key === 'scaled')?.props.scale).toBeLessThan(1)
  expect(find(tree, (node) => node.props.key === 'filter')?.props.help).toBe('/synthetic/work')
  const alphaRow = find(tree, (node) => node.type === 'row' && node.props.key === 'alpha')
  const betaRow = find(tree, (node) => node.type === 'row' && node.props.key === 'beta')
  const groupsCol = find(tree, (node) => node.type === 'col' && node.props.key === 'groups')!
  const firstGroup = find(groupsCol, (node) => node.type === 'col' && node.props.key === 'Team')!

  expect(find(groupsCol, (node) => String(node.props.key).startsWith('gap-'))?.props.h).toBe(14)
  expect(firstGroup.props.gap).toBe(0)
  expect(find(firstGroup, (node) => node.type === 'col' && node.props.key === 'rows')?.props.gap).toBe(0)
  expect(alphaRow?.props.py).toBe(2)
  expect(alphaRow).toBeDefined()
  expect(betaRow).toBeDefined()
  expect(find(tree, (node) => node.props.key === 'favorite' || node.props.key === 'bookmark')).toBeUndefined()
  expect(alphaRow?.props.pl).toBe(18)
  expect(find(alphaRow!, (node) => node.props.key === 'info-slot')?.props.opacity).toBe(0)
  expect(find(betaRow!, (node) => node.props.key === 'info-slot')?.props.opacity).toBe(1)
  expect(find(betaRow!, (node) => node.type === 'iconButton' && node.props.key === 'info')?.props.disabled).toBe(false)
  expect(find(alphaRow!, (node) => node.type === 'iconButton' && node.props.key === 'info')?.props.disabled).toBe(true)
  expect(find(alphaRow!, (node) => node.props.key === 'switch')?.children[0].type).toBe('switch')
  expect(find(tree, (node) => node.type === 'button' && node.props.key === 'toggle')).toBeUndefined()

  const statusRuntime = baseRuntime()
  const basePanel = statusRuntime.panelView()

  statusRuntime.panelView = () => ({
    ...basePanel,
    buckets: basePanel.buckets.map((bucket) => ({
      ...bucket,
      allItems: bucket.allItems.map((item: { name: string; status: string }) =>
        item.name === 'gamma' ? { ...item, status: 'needs_auth' } : item,
      ),
      visibleItems: bucket.visibleItems.map((item: { name: string; status: string }) =>
        item.name === 'gamma' ? { ...item, status: 'needs_auth' } : item,
      ),
    })),
  })
  const statusTree = renderPanel(view, statusRuntime, ui)
  const statusRow = find(statusTree, (node) => node.type === 'row' && node.props.key === 'gamma')!

  expect(find(statusRow, (node) => node.type === 'text' && node.props.content === 'Needs authentication')).toBeDefined()
  expect(find(statusRow, (node) => node.type === 'iconButton' && node.props.key === 'info')?.props.disabled).toBe(false)

  idle.state.mcp.pending.add('beta')
  Object.assign(idle.state.prefs.desiredMcpStates, { beta: 'enabled' })
  const pendingTree = renderPanel(view, idle, ui)
  const pendingBeta = find(pendingTree, (node) => node.type === 'row' && node.props.key === 'beta')!

  expect(find(pendingBeta, (node) => node.type === 'switch')?.props).toMatchObject({ checked: true, disabled: true })
  expect(textContent(pendingBeta)).toContain('Connecting')
  expect(textContent(find(pendingBeta, (node) => node.props.key === 'status')!)).toBe('Connecting')
  expect(find(pendingBeta, (node) => node.props.key === 'info-slot')?.props.opacity).toBe(0)
  expect(find(pendingBeta, (node) => node.props.key === 'retry')).toBeUndefined()
  idle.state.mcp.pending.clear()
  Object.assign(idle.state.prefs.desiredMcpStates, { alpha: 'disabled' })
  Object.assign(idle.state.mcp, { hoveredRetry: 'beta' })
  const errorTree = renderPanel(view, idle, ui)

  for (const [name, checked, label] of [
    ['alpha', false, 'Disconnect failed'],
    ['beta', true, 'Failed'],
  ] as const) {
    const row = find(errorTree, (node) => node.type === 'row' && node.props.key === name)!

    expect(find(row, (node) => node.type === 'switch')?.props).toMatchObject({ checked, disabled: false })
    const line = find(row, (node) => node.props.key === 'line')!
    const [copy, status] = line.children

    expect(line.children.map((node) => node.props.key)).toEqual(['copy', 'status', 'switch'])
    expect(textContent(copy)).not.toContain(label)
    expect(status.children.map((node) => node.props.key)).toEqual(['info-slot', 'message', 'retry-slot'])
    expect(textContent(status)).toBe(label)
    expect(status.props.align).toBe('center')
    for (const key of ['info-slot', 'retry-slot', 'switch']) {
      expect(find(line, (node) => node.props.key === key)?.props).toMatchObject({ h: 24, center: true })
    }
    expect(find(status, (node) => node.props.key === 'message')?.props).toMatchObject({
      lineHeight: 16,
      color: 'status-danger-strong',
    })
    expect(find(status, (node) => node.props.key === 'info')?.props.color).toBe('status-danger-strong')
    expect(find(status, (node) => node.props.key === 'retry')?.props).toMatchObject({
      color: 'status-danger-strong',
      help: 'Click to retry',
      helpOpen: name === 'beta',
      label: `Retry ${name}`,
      disabled: false,
    })
  }

  Object.assign(idle.state, { groupUndo: 'latest', undoOpacity: 0.5, hiddenGroup: { name: 'Tools' } })
  const snapshot = idle.panelView()

  idle.panelView = () => ({ ...snapshot, groupTree: [{ path: 'Tools', notice: 'Tools', children: [] }] })
  const changed = renderPanel(view, idle, ui)

  expect(
    find(
      find(changed, (node) => node.props.key === 'header')!,
      (node) => node.props.key === 'undo-group',
    )?.props.text,
  ).toBe('Undo')
  expect(
    find(
      find(changed, (node) => node.props.key === 'body')!,
      (node) => node.props.key === 'undo-group',
    ),
  ).toBeUndefined()
  expect(find(changed, (node) => node.props.key === 'undo-group')?.props.opacity).toBe(0.5)
  const notice = find(changed, (node) => node.props.key === 'hidden-Tools')!

  expect(find(notice, (node) => node.props.key === 'hidden-group')?.props.content).toBe('Tools hidden from sidebar')
  expect(find(notice, (node) => node.type === 'dropZone')).toBeUndefined()
  expect(find(notice, (node) => node.props.key === 'hidden-group')?.props.help).toBeUndefined()
  expect(
    find(
      find(changed, (node) => node.props.key === 'header')!,
      (node) => node.props.key === 'hidden-group',
    ),
  ).toBeUndefined()
  expect(find(changed, (node) => node.props.key === 'scope-hint')).toBeUndefined()
  const still = renderPanel({ ...view, reducedMotion: true }, idle, ui)

  expect(find(still, (node) => node.props.key === 'undo-group')?.props.opacity).toBe(1)
  const noSession = baseRuntime()

  noSession.state.target = undefined
  const guidance = renderPanel(view, noSession, ui)

  expect(
    find(guidance, (node) => node.type === 'text' && node.props.content === 'Open a session to manage MCP servers.'),
  ).toBeDefined()
  expect(find(guidance, (node) => node.type === 'text' && node.props.key === 'scope-hint')).toBeUndefined()

  const unavailable = baseRuntime()

  unavailable.state.prefs = undefined
  unavailable.state.prefsError = 'Preferences RPC unavailable'
  const unavailableTree = renderPanel(view, unavailable, ui)

  expect(
    find(unavailableTree, (node) => node.type === 'text' && node.props.content === 'Preferences RPC unavailable'),
  ).toBeDefined()
  expect(find(unavailableTree, (node) => node.type === 'button' && node.props.key === 'retry')?.props.text).toBe(
    'Retry',
  )
  expect(find(unavailableTree, (node) => node.props.key === 'alpha')).toBeUndefined()

  const failed = baseRuntime()

  failed.state.mcp.error = 'MCP endpoint offline'
  const failure = renderPanel(view, failed, ui)
  const errorCard = find(failure, (node) => node.type === 'col' && node.props.key === 'error')

  expect(errorCard).toBeDefined()
  expect(find(errorCard!, (node) => node.props.key === 'retry')?.props.text).toBe('Retry')
})

test('panel renders nested group trees with folder headings and child groups', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const bucket = {
    name: 'Work/Core',
    allItems: [{ name: 'beta', status: 'disabled', error: 'not ready' }],
    visibleItems: [{ name: 'beta', status: 'disabled', error: 'not ready' }],
  }

  runtime.panelView = () => ({
    showKey: 'show',
    expanded: false,
    buckets: [bucket],
    groupTree: [
      {
        name: 'Work',
        path: 'Work',
        bucket: null,
        count: 1,
        children: [{ name: 'Core', path: 'Work/Core', bucket, count: 1, children: [] }],
      },
    ],
  })

  const tree = renderPanel(view, runtime, ui)
  const folder = find(tree, (node) => node.props.key === 'group-folder-Work')!
  const core = find(tree, (node) => node.props.key === 'Work/Core')!

  expect(find(folder, (node) => node.props.key === 'title' && node.props.content === 'Work')).toBeDefined()
  expect(
    find(
      folder,
      (node) =>
        node.type === 'box' &&
        node.props.key === 'count' &&
        node.props.border === 'border-weak' &&
        node.props.borderWidth === 1 &&
        node.props.radius === 5 &&
        find(node, (child) => child.props.content === '1' && child.props.tabular === true) !== undefined,
    ),
  ).toBeDefined()
  expect(core.props.pl).toBe(28)
  expect(find(core, (node) => node.props.key === 'title' && node.props.content === 'Core')).toBeDefined()
  expect(
    find(
      core,
      (node) =>
        node.type === 'box' &&
        node.props.key === 'count' &&
        node.props.border === 'border-weak' &&
        node.props.borderWidth === 1 &&
        node.props.radius === 5 &&
        find(node, (child) => child.props.content === '1' && child.props.tabular === true) !== undefined,
    ),
  ).toBeDefined()
  expect(find(core, (node) => node.type === 'row' && node.props.key === 'beta')).toBeDefined()
})

test('panel group headings collapse their rows and nested children', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const coreBucket = {
    name: 'Work/Core',
    allItems: [{ name: 'beta', status: 'disabled' }],
    visibleItems: [{ name: 'beta', status: 'disabled' }],
  }

  runtime.panelView = () => ({
    showKey: 'show',
    expanded: false,
    buckets: [coreBucket],
    groupTree: [
      {
        name: 'Work',
        path: 'Work',
        parentPath: '',
        custom: true,
        bucket: null,
        count: 2,
        children: [
          {
            name: 'Core',
            path: 'Work/Core',
            parentPath: 'Work',
            custom: true,
            bucket: coreBucket,
            count: 2,
            children: [
              {
                name: 'Deep',
                path: 'Work/Core/Deep',
                parentPath: 'Work/Core',
                custom: true,
                bucket: {
                  name: 'Work/Core/Deep',
                  allItems: [{ name: 'alpha', status: 'connected' }],
                  visibleItems: [{ name: 'alpha', status: 'connected' }],
                },
                count: 1,
                children: [],
              },
            ],
          },
        ],
      },
    ],
  })

  runtime.state.collapsedGroups = ['Work/Core']
  const tree = renderPanel(view, runtime, ui)
  const core = find(tree, (node) => node.props.key === 'Work/Core')!
  const collapse = find(core, (node) => node.type === 'iconButton' && node.props.key === 'collapse')!

  expect(find(core, (node) => node.props.key === 'beta')).toBeUndefined()
  expect(find(tree, (node) => node.props.key === 'Work/Core/Deep')).toBeUndefined()
  expect(collapse.props.label).toBe('Expand Core')
  collapse.props.onPress()
  expect(runtime.state.collapsedGroups).toEqual([])
  const expanded = renderPanel(view, runtime, ui)

  expect(find(expanded, (node) => node.props.key === 'beta')).toBeDefined()
  expect(find(expanded, (node) => node.props.key === 'Work/Core/Deep')).toBeDefined()
})

test('panel wraps custom group headings with drag and drop handlers', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const calls: unknown[][] = []
  const bucket = {
    name: 'Work/Core',
    allItems: [{ name: 'beta', status: 'disabled' }],
    visibleItems: [{ name: 'beta', status: 'disabled' }],
  }

  runtime.reorderGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }
  runtime.panelView = () => ({
    showKey: 'show',
    expanded: false,
    buckets: [bucket],
    groupTree: [
      {
        name: 'Work',
        path: 'Work',
        parentPath: '',
        custom: true,
        bucket: null,
        count: 1,
        children: [
          { name: 'Core', path: 'Work/Core', parentPath: 'Work', custom: true, bucket, count: 1, children: [] },
        ],
      },
    ],
  })

  const tree = renderPanel(view, runtime, ui)
  const drag = find(tree, (node) => node.type === 'dragItem' && node.props.data === 'Work')!
  const drop = find(tree, (node) => node.type === 'dropZone' && node.props.key === 'drop-group-Work')!

  expect(drag.props).toMatchObject({ group: 'mcp-groups', data: 'Work', cursor: 'pointer', w: 14, ml: -8 })
  expect(find(drag, (node) => node.props.key === 'handle')?.props.cursor).toBe('pointer')
  drop.props.onDrop({ data: 'Work/Core', placement: 'before' })
  expect(calls).toEqual([['Work/Core', 'Work', 'before']])
})

test('settings and panels register drop zones on every render instead of caching them in view.Memo', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const strictView = {
    Handler: view.Handler,
    Memo: () => {
      throw new Error('Drop-zone surfaces must not rely on view.Memo or Rune prunes their zones')
    },
  }
  const page = renderSettingsPage(strictView, runtime, ui)

  expect(findAll(page, (node) => node.type === 'dropZone').length).toBeGreaterThan(0)
  expect(() => renderPanel(strictView, runtime, ui)).not.toThrow()
})

test('MCP Apps (Experimental) shows only server switches', () => {
  const ui = createUi()
  const calls: unknown[] = []
  const runtime = baseRuntime({
    setMcpApps: (key: string, enabled: boolean) => calls.push([key, enabled]),
  })
  const row = () => find(renderSettingsPage(view, runtime, ui), (node) => node.props.id === 'mcp-deck-apps-local')!

  expect(row().props.description).toContain('unavailable')
  expect(row().children).toHaveLength(0)
  Object.assign(runtime.state.nativeConfig.groups[0], { mcpApps: false })
  const toggle = find(row(), (node) => node.type === 'switch')!

  expect(toggle.props).toMatchObject({ label: 'MCP Apps on WSL', disabled: false, checked: false })
  toggle.props.onChange({ checked: true })
  expect(calls).toEqual([['local', true]])
  expect(find(row(), (node) => node.type === 'button')).toBeUndefined()
  const page = renderSettingsPage(view, runtime, ui)

  expect(JSON.stringify(page)).toContain('MCP Apps (Experimental)')
  expect(JSON.stringify(page)).toContain(
    'Enable MCP Apps per server. Once enabled, you can also use /deck on mobile to manage MCPs.',
  )
  runtime.canWrite = () => false
  expect(find(row(), (node) => node.type === 'switch')!.props.disabled).toBe(true)
})

test('MCP Apps keeps every server on Home and in sessions regardless of the MCP group filter', () => {
  const ui = createUi()
  const writes: unknown[] = []
  const runtime = baseRuntime({
    setMcpApps: (key: string, enabled: boolean) => writes.push([key, enabled]),
  })
  const local = runtime.state.nativeConfig.groups[0]
  const session = runtime.state.target

  runtime.state.nativeConfig.groups = [
    { ...local, mcpApps: true },
    { ...local, key: 'remote', name: 'Remote', isLocal: false, mcpApps: false },
    { ...local, key: 'offline', name: 'Offline', isLocal: false, error: 'Unavailable', servers: [] },
  ]
  for (const target of [undefined, session, { ...session, serverId: 'remote', isLocal: false }]) {
    runtime.state.target = target
    for (const filter of [undefined, 'all', 'local', 'remote']) {
      runtime.state.groupFilter = filter
      const page = renderSettingsPage(view, runtime, ui)
      const rows = findAll(page, (node) => String(node.props.id).startsWith('mcp-deck-apps-'))

      expect(rows.map((row) => row.props.title)).toEqual(['WSL', 'Remote', 'Offline'])
      expect(find(rows[0], (node) => node.type === 'switch')?.props.checked).toBe(true)
      expect(find(rows[1], (node) => node.type === 'switch')?.props.checked).toBe(false)
      expect(rows[2].props.description).toContain('unavailable')
      expect(rows[2].children).toHaveLength(0)
    }
  }
  expect(writes).toEqual([])
  const page = renderSettingsPage(view, runtime, ui)

  find(page, (node) => node.type === 'switch' && node.props.label === 'MCP Apps on WSL')!.props.onChange({
    checked: false,
  })
  expect(writes).toEqual([['local', false]])
})

test('settings pages expose groups, connection preferences, presets, scope and reload actions', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const page = renderSettingsPage(view, runtime, ui)

  const rememberRow = find(page, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-persist')

  expect(rememberRow?.props.title).toBe('Remember MCP states')
  expect(rememberRow?.props.description).toContain('Remembered on servers reconnect automatically')
  expect(rememberRow?.props.description).toContain('servers saved as off are disconnected automatically')
  expect(find(page, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-limit')).toBeUndefined()
  expect(JSON.stringify(page)).not.toContain('MCP item limit')
  expect(find(page, (node) => node.type === 'row' && node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()
  const groupBlocks = findAll(
    page,
    (node) =>
      node.type === 'col' &&
      (String(node.props.key).startsWith('group-block-') || String(node.props.key).startsWith('server-group-block-')),
  )

  expect(groupBlocks.map((block) => block.props.key)).toEqual(['group-block-Core', 'server-group-block-local'])
  expect(find(groupBlocks[0], (node) => node.type === 'text' && node.props.content === 'Core')).toBeDefined()
  expect(find(groupBlocks[0], (node) => node.type === 'text' && node.props.content === '1')).toBeDefined()
  expect(find(groupBlocks[1], (node) => node.type === 'text' && node.props.content === 'WSL')).toBeDefined()
  expect(find(groupBlocks[1], (node) => node.type === 'text' && node.props.content === 'Local')).toBeDefined()
  expect(find(page, (node) => node.props.content === 'Native MCP configuration')).toBeUndefined()
  expect(find(page, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-preset-Daily')).toBeDefined()
  expect(
    find(page, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-browse-presets')?.props.description,
  ).toBe('Applying a preset immediately changes the current connection states.')
  expect(find(page, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-about')?.props.title).toBe(
    'MCP Deck',
  )
  expect(JSON.stringify(page)).not.toContain('MCP-only fork')
  expect(JSON.stringify(page)).not.toContain('Assignments are user-wide')
  expect(JSON.stringify(page)).not.toContain('Save group')

  const groupSelects = findAll(page, (node) => node.type === 'select' && String(node.props.key).startsWith('group-'))

  expect(groupSelects).toEqual([])
  expect(
    findAll(page, (node) => node.type === 'dragItem' && node.props.group === 'mcp-rows').map((node) => node.props.data),
  ).toEqual([JSON.stringify(['local', 'alpha']), JSON.stringify(['local', 'beta']), JSON.stringify(['local', 'gamma'])])
  expect(
    findAll(page, (node) => node.type === 'dropZone' && node.props.group === 'mcp-rows').length,
  ).toBeGreaterThanOrEqual(2)

  const connectionSection = find(page, (node) => node.type === 'col' && node.props.key === 'Connection settings')!
  const list = find(connectionSection, (node) => node.type === 'settingsList')!
  const [scopeRow] = list.children

  expect(list.children.map((row) => row.props.id)).toEqual(['mcp-deck-scope', 'mcp-deck-persist', 'mcp-deck-clear'])
  expect(scopeRow.props).toMatchObject({
    title: 'Remembered settings scope',
    description: 'Applies to every folder.',
  })
  const scope = find(scopeRow, (node) => node.type === 'select')
  const rendered = JSON.stringify(page)

  expect(scope?.props.value).toBe('global')
  expect(scope?.props.label).toBe('Remembered settings scope')
  expect(scope?.props.options).toContainEqual({ value: 'global', label: 'All folders' })
  expect(scope?.props.options).toContainEqual({ value: 'worktree', label: 'This folder — work' })
  expect(rendered).not.toContain('Shared across all folders. Choose a group for each MCP server.')
  expect(rendered).not.toContain(
    'Shared across all folders. Applying a preset changes connections in the current session.',
  )
  expect(rendered).not.toContain('Saved immediately.')

  const actions = renderSettingsActions(view, runtime, ui)

  expect(find(actions, (node) => node.type === 'select')).toBeUndefined()
  expect(find(actions, (node) => node.type === 'iconButton')?.props.label).toBe('Reload preferences')

  const home = baseRuntime()

  home.state.target = undefined
  home.state.prefs = { ...runtime.state.prefs, canUseWorktreeScope: false }
  const homePage = renderSettingsPage(view, home, ui)
  const homeScopeRow = find(homePage, (node) => node.props.id === 'mcp-deck-scope')

  const homeDescription =
    "Applies to every folder. Click the settings button at the top right of the MCP Deck sidebar in a session, then choose This folder in the dropdown to override that folder's settings."
  const homeStatic = find(homeScopeRow!, (node) => node.type === 'row' && node.props.key === 'scope-static')

  expect(find(homeScopeRow!, (node) => node.type === 'select')).toBeUndefined()
  expect(find(homeScopeRow!, (node) => node.type === 'icon')).toBeUndefined()
  expect(homeStatic?.props.pr).toBe(24)
  expect(find(homeScopeRow!, (node) => node.type === 'text' && node.props.content === 'All folders')).toBeDefined()
  expect(
    find(homeStatic!, (node) => node.type === 'text' && node.props.content === 'All folders')?.props,
  ).toMatchObject({ size: 13, color: 'text-strong' })
  expect(homeScopeRow?.props.description).toBe(homeDescription)
  expect(JSON.stringify(homeScopeRow)).not.toContain('Open a folder or session')
  expect(JSON.stringify(homeScopeRow)).not.toContain('configure a folder override')

  const folderRuntime = baseRuntime()

  folderRuntime.state.preferenceScope = 'worktree'
  folderRuntime.state.prefs = {
    ...runtime.state.prefs,
    folderOverrides: { persistMcp: true },
  }
  const folderPage = renderSettingsPage(view, folderRuntime, ui)
  const folderPageScope = find(folderPage, (node) => node.props.id === 'mcp-deck-scope')

  expect(folderPageScope?.props.description).toBe('Applies only to this folder. Folder: /synthetic/work')
  expect(JSON.stringify(folderPage)).toContain('Overrides All folders.')

  const overrideRuntime = baseRuntime()

  overrideRuntime.state.prefs = {
    ...runtime.state.prefs,
    folderOverrides: { persistMcp: true },
  }
  const overridePage = renderSettingsPage(view, overrideRuntime, ui)
  const overrideScope = find(overridePage, (node) => node.props.id === 'mcp-deck-scope')

  expect(overrideScope?.props.description).not.toContain('Folder: /synthetic/work')
  expect(JSON.stringify(overridePage)).toContain('This folder has its own remembered settings.')

  runtime.state.settings = {
    ...runtime.state.settings,
    status: 'Group assignment saved for all folders.',
    statusError: false,
  }
  const successStatus = renderSettingsPage(view, runtime, ui)

  expect(find(successStatus, (node) => node.props.key === 'status')).toBeUndefined()
  runtime.state.settings = { ...runtime.state.settings, status: 'Could not save settings.', statusError: true }
  const errorStatus = renderSettingsPage(view, runtime, ui)

  expect(find(errorStatus, (node) => node.props.key === 'status')).toBeDefined()

  runtime.state.prefsError = 'Malformed preferences JSON'
  const error = renderSettingsPage(view, runtime, ui)

  expect(find(error, (node) => node.type === 'text' && node.props.role === 'alert')?.props.content).toBe(
    'Malformed preferences JSON',
  )
  expect(find(error, (node) => node.type === 'button')?.props.text).toBe('Retry')
})

test('settings group sections keep custom groups alphabetical and show server defaults last', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: { [JSON.stringify(['local', 'alpha'])]: 'Tools', [JSON.stringify(['local', 'beta'])]: 'Core' },
  }
  const page = renderSettingsPage(view, runtime, ui)
  const blocks = findAll(
    page,
    (node) =>
      node.type === 'col' &&
      (String(node.props.key).startsWith('group-block-') || String(node.props.key).startsWith('server-group-block-')),
  )

  expect(blocks.map((block) => block.props.key)).toEqual([
    'group-block-Core',
    'group-block-Tools',
    'server-group-block-local',
  ])
  expect(
    findAll(blocks[0], (node) => node.type === 'row' && String(node.props.id).startsWith('mcp-deck-group-')).map(
      (row) => row.props.id,
    ),
  ).toEqual(['mcp-deck-group-local-beta'])
  expect(
    findAll(blocks[1], (node) => node.type === 'row' && String(node.props.id).startsWith('mcp-deck-group-')).map(
      (row) => row.props.id,
    ),
  ).toEqual(['mcp-deck-group-local-alpha'])
  expect(
    findAll(blocks[2], (node) => node.type === 'row' && String(node.props.id).startsWith('mcp-deck-group-')).map(
      (row) => row.props.id,
    ),
  ).toEqual(['mcp-deck-group-local-gamma'])
})

test('same-name MCPs use their own server groups unless explicitly assigned', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const scoped = JSON.stringify(['ssh-ubuntu', 'alpha'])

  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      {
        key: 'local',
        name: 'WSL',
        label: 'Local',
        isLocal: true,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'local',
            source: '/synthetic/work/opencode.jsonc',
            editable: true,
            fields: {},
            runtime: { name: 'alpha', status: 'connected' },
          },
        ],
      },
      {
        key: 'ssh-ubuntu',
        name: 'ubuntu',
        label: 'SSH',
        isLocal: false,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'remote',
            source: '/home/ubuntu/.config/opencode/opencode.json',
            editable: true,
            runtime: { status: 'connected' },
            fields: { disabled: true },
            runtime: { name: 'alpha', status: 'disabled' },
          },
          {
            name: 'beta',
            type: 'remote',
            source: '/home/ubuntu/.config/opencode/opencode.json',
            editable: true,
            fields: {},
            runtime: { name: 'beta', status: 'connected' },
          },
        ],
      },
    ],
  }
  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: { [scoped]: 'Core' } }
  runtime.groupFilter = () => 'all'

  const page = renderSettingsPage(view, runtime, ui)
  const core = find(page, (node) => node.props.key === 'group-block-Core')!
  const local = find(page, (node) => node.props.key === 'server-group-block-local')!
  const remote = find(page, (node) => node.props.key === 'server-group-block-ssh-ubuntu')!
  const remoteRow = find(core, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-alpha')!
  const localRow = find(local, (node) => node.props.id === 'mcp-deck-group-local-alpha')!

  expect(remote).toBeDefined()
  expect(find(remote, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-alpha')).toBeUndefined()
  expect(find(remote, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-beta')).toBeDefined()
  expect(find(local, (node) => node.props.content === 'WSL')).toBeDefined()
  expect(find(remoteRow, (node) => node.props.content === 'alpha')).toBeDefined()
  expect(find(remoteRow, (node) => node.props.content === 'Off by default in config')).toBeDefined()
  expect(textContent(find(remoteRow, (node) => node.props.key === 'description')!)).toBe(
    'ubuntu · /home/ubuntu/.config/opencode/opencode.json',
  )
  expect(find(remoteRow, (node) => node.type === 'dragItem')?.props.data).toBe(JSON.stringify(['ssh-ubuntu', 'alpha']))
  expect(find(localRow, (node) => node.type === 'dragItem')?.props.data).toBe(JSON.stringify(['local', 'alpha']))
  expect(
    find(page, (node) => node.type === 'text' && node.props.content === 'WSL' && node.props.key === 'name'),
  ).toBeDefined()

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: { alpha: 'Legacy' } }
  const legacy = renderSettingsPage(view, runtime, ui)

  expect(find(legacy, (node) => node.props.key === 'group-block-Legacy')).toBeUndefined()
  for (const server of ['local', 'ssh-ubuntu']) {
    const block = find(legacy, (node) => node.props.key === `server-group-block-${server}`)!

    expect(find(block, (node) => node.props.id === `mcp-deck-group-${server}-alpha`)).toBeDefined()
  }
})

test('MCP groups render nested paths as filesystem-like group trees', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: {
      [JSON.stringify(['local', 'alpha'])]: 'Work/Core/Deep',
      [JSON.stringify(['local', 'beta'])]: 'Work/Core',
    },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const work = find(page, (node) => node.props.key === 'group-block-Work')!
  const core = find(page, (node) => node.props.key === 'group-block-Work/Core')!
  const deep = find(page, (node) => node.props.key === 'group-block-Work/Core/Deep')!
  const alphaRow = find(page, (node) => node.props.id === 'mcp-deck-group-local-alpha')!
  const alphaDrag = find(alphaRow, (node) => node.type === 'dragItem')!
  const serverBlock = find(page, (node) => node.props.key === 'server-group-block-local')!

  expect(find(work, (node) => node.props.content === 'Work')).toBeDefined()
  expect(find(core, (node) => node.props.content === 'Core')).toBeDefined()
  expect(find(deep, (node) => node.props.content === 'Deep')).toBeDefined()
  for (const block of [work, core, deep, serverBlock]) {
    const title = find(block, (node) => node.props.key === 'title')!
    const count = find(title, (node) => node.props.key === 'count')!

    expect(title.children.slice(0, 2).map((node) => node.props.key)).toEqual(['name', 'count'])
    expect(count.type).toBe('box')
    expect(count.props).toMatchObject({
      px: 5,
      py: 1,
      border: 'border-weak',
      borderWidth: 1,
      radius: 5,
      center: true,
      shrink: false,
    })
    expect(find(count, (node) => node.type === 'text')?.props).toMatchObject({
      content: block === work || block === core ? '2' : '1',
      tabular: true,
    })
  }
  expect(core.props.pl).toBe(28)
  expect(deep.props.pl).toBe(28)
  expect(find(deep, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()
  expect(find(core, (node) => node.props.id === 'mcp-deck-group-local-beta')).toBeDefined()
  expect(find(serverBlock, (node) => node.props.id === 'mcp-deck-group-local-gamma')).toBeDefined()
  expect(alphaDrag.props).toMatchObject({
    group: 'mcp-rows',
    data: JSON.stringify(['local', 'alpha']),
    label: 'alpha',
  })
  expect(find(alphaRow, (node) => node.type === 'select')).toBeUndefined()
})

test('duplicate server display names stay distinct in server blocks and filter labels', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const server = (key: string, label: string, isLocal: boolean, name: string) => ({
    key,
    name: 'Same',
    label,
    isLocal,
    error: '',
    warnings: [],
    servers: [
      {
        name,
        type: isLocal ? 'local' : 'remote',
        source: `/tmp/${key}/opencode.json`,
        editable: true,
        fields: {},
      },
    ],
  })

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: {}, mcpGroupPaths: [] }
  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      server('local', 'Local', true, 'alpha'),
      server('ssh:a', 'SSH', false, 'remote-a'),
      server('ssh:b', 'SSH', false, 'remote-b'),
    ],
  }
  runtime.groupFilter = () => 'all'

  const page = renderSettingsPage(view, runtime, ui)
  const filter = find(page, (node) => node.type === 'select' && node.props.key === 'mcp-group-server-filter')!

  expect(filter.props.options).toEqual([
    { value: 'all', label: 'All servers' },
    { value: 'local', label: 'Same · Local (current)' },
    { value: 'ssh:a', label: 'Same · SSH (ssh:a)' },
    { value: 'ssh:b', label: 'Same · SSH (ssh:b)' },
  ])
  expect(find(page, (node) => node.props.key === 'server-group-block-local')).toBeDefined()
  expect(find(page, (node) => node.props.key === 'server-group-block-ssh:a')).toBeDefined()
  expect(find(page, (node) => node.props.key === 'server-group-block-ssh:b')).toBeDefined()
})

test('the return hint only appears during row drags and the drop target keeps its height', () => {
  const runtime = baseRuntime()
  const ui = createUi()
  const page = () => renderSettingsPage(view, runtime, ui)
  const group = find(page(), (node) => node.type === 'dragItem' && node.props.group === 'mcp-groups')!
  const row = find(page(), (node) => node.type === 'dragItem' && node.props.group === 'mcp-rows')!
  const check = (visible: boolean) => {
    for (const tree of [page(), renderPanel(view, runtime, ui)]) {
      const zone = find(tree, (node) => node.props.key === 'drop-mcp-root')!

      expect(zone.props.h).toBe(32)
      expect(Boolean(find(zone, (node) => node.props.content === 'Drop here to return to the server group'))).toBe(
        visible,
      )
    }
  }

  check(false)
  group.props.onDragStart()
  check(false)
  group.props.onDragEnd()
  row.props.onDragStart()
  check(true)
  row.props.onDragEnd()
  check(false)
})

test('name-only records add no settings, groups or phantom MCPs on Home or in a session', () => {
  const runtime = baseRuntime()
  const ui = createUi()

  runtime.state.prefs.mcpServerGroups = { offline: 'Tools', alpha: 'Legacy' }
  runtime.state.prefs.mcpGroupPaths = ['Explicit']
  for (const target of [runtime.state.target, undefined]) {
    runtime.state.target = target
    const root = renderSettingsPage(view, runtime, ui)

    expect(find(root, (node) => node.props.id === 'mcp-deck-group-local-offline')).toBeUndefined()
    expect(find(root, (node) => node.props.id === 'mcp-deck-group-defaults')).toBeUndefined()
    expect(find(root, (node) => node.props.key === 'edit-defaults')).toBeUndefined()
    expect(find(root, (node) => node.props.key === 'group-block-Tools')).toBeUndefined()
    expect(find(root, (node) => node.props.key === 'group-block-Legacy')).toBeUndefined()
    expect(find(root, (node) => node.props.key === 'group-block-Explicit')).toBeDefined()
  }
})

test('MCP settings rows keep the hover grip and show only Edit', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: {} }
  const page = renderSettingsPage(view, runtime, ui)
  const row = find(page, (node) => node.props.id === 'mcp-deck-group-local-alpha')!
  const control = find(row, (node) => node.props.key === 'control')!
  const drag = find(row, (node) => node.type === 'dragItem')!

  expect(control.children.map((child) => child.props.key)).toEqual(['edit'])
  expect(find(row, (node) => node.type === 'select')).toBeUndefined()
  expect(row.props.hoverGroup).toBe(true)
  expect(drag.props).toMatchObject({
    group: 'mcp-rows',
    data: JSON.stringify(['local', 'alpha']),
    label: 'alpha',
    cursor: 'pointer',
    w: 14,
    ml: -8,
    h: 24,
  })

  const handle = find(drag, (node) => node.props.key === 'handle')!

  expect(handle.props).toMatchObject({ revealOnHover: true, cursor: 'pointer' })
  expect(find(handle, (node) => node.props.key === 'grip')).toBeDefined()
  expect(findAll(handle, (node) => node.type === 'box' && node.props.radius === 1)).toHaveLength(6)
})

test('MCP group plus buttons create groups at the section and hovered subgroup levels', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const created: string[] = []

  runtime.promptNewGroup = async (parent: string) => {
    created.push(parent)

    return true
  }

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: { [JSON.stringify(['local', 'alpha'])]: 'Work/Core' },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const sectionAdd = find(page, (node) => node.type === 'iconButton' && node.props.label === 'New MCP group')!

  expect(sectionAdd).toBeDefined()
  await sectionAdd.props.onPress()
  expect(created).toEqual([''])

  const hiddenAdd = find(page, (node) => node.type === 'iconButton' && node.props.label === 'New group in Work')!
  const hiddenRename = find(page, (node) => node.type === 'button' && node.props.label === 'Rename Work')!
  const hiddenDelete = find(page, (node) => node.type === 'button' && node.props.label === 'Delete Work')!

  expect(hiddenAdd.props.disabled).toBe(true)
  expect(hiddenRename.props.disabled).toBe(true)
  expect(hiddenDelete.props.disabled).toBe(true)
  expect(find(page, (node) => node.props.key === 'add-slot')?.props.opacity).toBe(0)

  runtime.state.hoveredGroup = 'Work/Core'
  const hovered = renderSettingsPage(view, runtime, ui)
  const workAdd = find(hovered, (node) => node.type === 'iconButton' && node.props.label === 'New group in Work')!
  const coreAdd = find(hovered, (node) => node.type === 'iconButton' && node.props.label === 'New group in Work/Core')!

  expect(workAdd.props.disabled).toBe(false)
  expect(coreAdd.props.disabled).toBe(false)
  expect(find(hovered, (node) => node.props.key === 'add-slot')?.props.opacity).toBeUndefined()
  await coreAdd.props.onPress()
  expect(created).toEqual(['', 'Work/Core'])
})

test('a remote-only inventory identifies its scope until Desktop exposes the local server again', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const local = runtime.state.nativeConfig.groups[0]
  const remote = { ...local, key: 'ssh-a', name: 'Remote A', isLocal: false, label: 'SSH' }
  const page = () => renderSettingsPage(view, runtime, ui)
  const filter = (root: Node) => find(root, (node) => node.props.key === 'mcp-group-server-filter')!.props

  runtime.state.target = undefined
  runtime.state.nativeConfig.groups = [remote]
  const home = page()

  expect(filter(home)).toMatchObject({
    disabled: true,
    value: 'ssh-a',
    help: 'Remote A',
    options: [{ value: 'ssh-a', label: 'Remote A' }],
  })
  expect(find(home, (node) => node.props.key === 'remote-inventory')?.props.content).toContain('Remote A')
  expect(find(home, (node) => node.props.id === 'mcp-deck-group-ssh-a-alpha')).toBeDefined()

  runtime.state.target = { serverId: 'ssh-a', sessionID: 'ses_other', directory: '/other', isLocal: false }
  expect(filter(page()).options).toEqual([{ value: 'ssh-a', label: 'Remote A (current)' }])
  runtime.state.target = undefined
  runtime.state.nativeConfig.groups = [local, remote]
  const restored = page()

  expect(filter(restored)).toMatchObject({ value: 'all', disabled: false })
  expect(filter(restored).options).toHaveLength(3)
  expect(find(restored, (node) => node.props.key === 'remote-inventory')).toBeUndefined()
  runtime.state.nativeConfig.groups = [local]
  expect(find(page(), (node) => node.props.key === 'remote-inventory')).toBeUndefined()
})

test('MCP groups filter by server with current-session annotation and search rows', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const localSource = '/synthetic/work/opencode.jsonc'
  const remoteSource = '/home/ubuntu/.config/opencode/opencode.json'

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: {} }
  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      {
        key: 'local',
        name: 'WSL',
        label: 'Local',
        isLocal: true,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'local',
            source: localSource,
            editable: true,
            fields: {},
            runtime: { name: 'alpha', status: 'connected' },
          },
        ],
      },
      {
        key: 'ssh-ubuntu',
        name: 'ubuntu',
        label: 'SSH',
        isLocal: false,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'beta',
            type: 'remote',
            source: remoteSource,
            editable: true,
            fields: {},
            runtime: { name: 'beta', status: 'connected' },
          },
        ],
      },
    ],
  }

  const page = renderSettingsPage(view, runtime, ui)
  const filter = find(page, (node) => node.type === 'select' && node.props.key === 'mcp-group-server-filter')!

  expect(filter.props.value).toBe('local')
  expect(filter.props).toMatchObject({ w: 172, help: 'WSL (current)' })
  expect(filter.props.options).toEqual([
    { value: 'all', label: 'All servers' },
    { value: 'local', label: 'WSL (current)' },
    { value: 'ssh-ubuntu', label: 'ubuntu' },
  ])
  expect(find(page, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()
  expect(find(page, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-beta')).toBeUndefined()

  filter.props.onChange({ value: 'all' })
  const allPage = renderSettingsPage(view, runtime, ui)

  expect(
    find(allPage, (node) => node.type === 'select' && node.props.key === 'mcp-group-server-filter')?.props.value,
  ).toBe('all')
  expect(find(allPage, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()
  expect(find(allPage, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-beta')).toBeDefined()

  runtime.editors.groupSearch = { Text: () => 'ubuntu', Version: () => 0 }
  const searched = renderSettingsPage(view, runtime, ui)

  expect(find(searched, (node) => node.props.key === 'mcp-group-search')).toBeDefined()
  expect(find(searched, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-beta')).toBeDefined()
  expect(find(searched, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeUndefined()

  runtime.editors.groupSearch = { Text: () => 'no-such-mcp', Version: () => 0 }
  const empty = renderSettingsPage(view, runtime, ui)

  expect(
    find(empty, (node) => node.type === 'settingsRow' && node.props.title === 'No matching MCP servers.'),
  ).toBeDefined()

  const home = baseRuntime()

  home.state.target = undefined
  home.state.prefs = { ...home.state.prefs, mcpServerGroups: {} }
  home.state.nativeConfig = runtime.state.nativeConfig
  const homePage = renderSettingsPage(view, home, ui)
  const homeFilter = find(homePage, (node) => node.type === 'select' && node.props.key === 'mcp-group-server-filter')!

  expect(homeFilter.props.value).toBe('all')
  for (const surface of [page, allPage, homePage]) {
    expect(find(surface, (node) => node.props.key === 'group-owner')).toBeUndefined()
  }
  expect(homeFilter.props.options).toContainEqual({ value: 'local', label: 'WSL' })
  const selections: unknown[] = []
  const syncPage = renderSettingsPage(
    view,
    {
      ...home,
      groupSync: {
        enabled: (key: string) => key === 'ssh-ubuntu',
        ready: { Get: () => ['ssh-ubuntu'] },
        setEnabled: (...args: unknown[]) => selections.push(args),
      },
    },
    ui,
  )
  const switches = findAll(
    syncPage,
    (node) => node.type === 'switch' && String(node.props.label).startsWith('Sync groups with'),
  )

  expect(switches).toHaveLength(1)
  expect(switches[0].props.checked).toBe(true)
  switches[0].props.onChange({ checked: false })
  expect(selections).toEqual([['ssh-ubuntu', false]])
})

test('server groups show a Server badge, hide when empty and host scoped custom subgroups', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const created: string[] = []

  runtime.promptNewGroup = async (parent: string) => {
    created.push(parent)

    return true
  }
  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      ...runtime.state.nativeConfig.groups,
      {
        key: 'ssh-empty',
        name: 'Empty remote',
        label: 'SSH',
        isLocal: false,
        error: '',
        warnings: [],
        servers: [],
      },
    ],
  }
  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: { [JSON.stringify(['local', 'alpha'])]: '@server/local/Tools' },
    mcpGroupPaths: ['@server/local/Tools'],
  }
  runtime.groupFilter = () => 'all'

  const page = renderSettingsPage(view, runtime, ui)
  const serverBlock = find(page, (node) => node.props.key === 'server-group-block-local')!
  const scopedBlock = find(page, (node) => node.props.key === 'group-block-@server/local/Tools')!
  const scopedRow = find(scopedBlock, (node) => node.props.id === 'mcp-deck-group-local-alpha')!

  expect(find(page, (node) => node.props.key === 'server-group-block-ssh-empty')).toBeUndefined()
  expect(find(serverBlock, (node) => node.props.key === 'server-badge')).toBeDefined()
  expect(find(serverBlock, (node) => node.props.content === 'Server')).toBeDefined()
  expect(find(scopedBlock, (node) => node.props.key === 'server-badge')).toBeUndefined()
  expect(scopedBlock.props.pl).toBe(28)
  expect(find(scopedBlock, (node) => node.props.content === 'Tools')).toBeDefined()
  expect(find(scopedBlock, (node) => node.type === 'text' && node.props.content === '1')).toBeDefined()
  expect(scopedRow).toBeDefined()
  const serverHeading = find(serverBlock, (child) => child.props.key === 'heading')!

  expect(find(serverHeading, (node) => node.props.key === 'delete-group')).toBeUndefined()

  Object.assign(runtime.state, {
    groupUndo: 'token',
    dragSource: JSON.stringify(['other', 'alpha']),
    dragging: 'mcp-rows',
  })
  const blocked = renderSettingsPage(view, runtime, ui)

  expect(find(blocked, (node) => node.props.key === 'undo-group')?.props.text).toBe('Undo group change')
  expect(find(blocked, (node) => node.props.key === 'rename-group')?.props.text).toBe('Rename')

  expect(find(blocked, (node) => node.props.content === 'Different server · Cannot drop')).toBeDefined()
  expect(find(blocked, (node) => node.props.key === 'drop-mcp-group-block-@server/local/Tools')?.props.disabled).toBe(
    true,
  )
  const scopedDrop = find(
    page,
    (node) =>
      node.type === 'dropZone' &&
      node.props.group === 'mcp-rows' &&
      node.props.key !== 'drop-mcp-root' &&
      node.props.key === 'drop-mcp-group-block-@server/local/Tools',
  )!
  const dropCalls: unknown[][] = []

  runtime.dropMcpIntoGroup = async (...args: unknown[]) => {
    dropCalls.push(args)

    return true
  }
  scopedDrop.props.onDrop({ data: JSON.stringify(['local', 'alpha']) })
  expect(dropCalls).toEqual([[JSON.stringify(['local', 'alpha']), 'local', '@server/local/Tools']])
  expect(find(scopedBlock, (node) => node.type === 'button' && node.props.key === 'delete-group')?.props.label).toBe(
    'Delete WSL/Tools',
  )

  runtime.state.hoveredGroup = '@server/local'
  const hovered = renderSettingsPage(view, runtime, ui)
  const add = find(hovered, (node) => node.type === 'iconButton' && node.props.label === 'New group in WSL')!

  expect(add.props.disabled).toBe(false)
  await add.props.onPress()
  expect(created).toEqual(['@server/local'])
})

test('custom top-level groups can share a server name without merging with the server group', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: {}, mcpGroupPaths: ['WSL/Tools'] }

  const page = renderSettingsPage(view, runtime, ui)
  const customBlock = find(page, (node) => node.props.key === 'group-block-WSL')!
  const nested = find(page, (node) => node.props.key === 'group-block-WSL/Tools')!
  const serverBlock = find(page, (node) => node.props.key === 'server-group-block-local')!

  expect(customBlock).toBeDefined()
  expect(serverBlock).toBeDefined()
  expect(nested).toBeDefined()
  expect(find(nested, (node) => node.props.content === 'Tools')).toBeDefined()
  expect(find(customBlock, (node) => node.props.key === 'server-badge')).toBeUndefined()
  expect(find(serverBlock, (node) => node.props.key === 'server-badge')).toBeDefined()
  expect(find(customBlock, (node) => node.props.key === 'delete-group')).toBeDefined()
  expect(find(serverBlock, (node) => node.props.key === 'delete-group')).toBeUndefined()
  expect(find(serverBlock, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: Object.fromEntries(
      ['alpha', 'beta', 'gamma'].map((name) => [JSON.stringify(['local', name]), 'Tools']),
    ),
    mcpGroupPaths: [],
  }
  const assigned = renderSettingsPage(view, runtime, ui)

  expect(find(assigned, (node) => node.props.key === 'server-group-block-local')).toBeUndefined()
  expect(find(assigned, (node) => node.props.key === 'group-block-Tools')).toBeDefined()
})

test('dropping an MCP row onto a group assigns it and server defaults clear overrides', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const calls: unknown[][] = []

  runtime.dropMcpIntoGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }
  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: {
      [JSON.stringify(['local', 'alpha'])]: 'Tools',
      [JSON.stringify(['local', 'beta'])]: 'Core',
    },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const payload = JSON.stringify(['local', 'alpha'])
  const coreDrop = find(
    page,
    (node) =>
      node.type === 'dropZone' && node.props.group === 'mcp-rows' && node.props.key === 'drop-mcp-group-block-Core',
  )!
  const serverDrop = find(
    page,
    (node) =>
      node.type === 'dropZone' &&
      node.props.group === 'mcp-rows' &&
      node.props.key === 'drop-mcp-server-group-block-local',
  )!

  const rootDrop = find(
    page,
    (node) => node.type === 'dropZone' && node.props.key === 'drop-mcp-root' && node.props.group === 'mcp-rows',
  )!

  const serverGap = find(page, (node) => node.props.key === 'gap-server-server-group-block-local')!

  expect(serverGap.props.disabled).toBe(true)
  serverGap.props.onDrop({ data: payload })
  coreDrop.props.onDrop({ data: payload, placement: 'inside' })
  serverDrop.props.onDrop({ data: payload })
  expect(find(rootDrop, (node) => node.props.key === 'MCP groups')).toBeUndefined()
  expect(rootDrop.props.h).toBe(32)
  expect(find(page, (node) => node.props.key === 'group-blocks')?.children.at(-1)).toBe(rootDrop)
  expect(
    find(serverDrop, (node) => node.type === 'dragItem' && node.props.data === '@server/local')?.props.pin,
  ).toBeUndefined()
  expect(find(serverDrop, (node) => node.type === 'dragItem' && node.props.data === '@server/local')?.props.h).toBe(24)
  rootDrop.props.onDrop({ data: payload })
  expect(calls).toEqual([
    [payload, '', 'Core'],
    [payload, 'local', ''],
    [payload, '', ''],
  ])
})

test('a drop on a row preserves placement, and saved row and root order survive rendering', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const calls: unknown[][] = []
  const a = JSON.stringify(['local', 'alpha'])
  const b = JSON.stringify(['local', 'beta'])
  const c = JSON.stringify(['local', 'gamma'])

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: { [a]: 'Work', [b]: 'Work' },
    mcpGroupOrder: { '': ['@server/local', 'Work'] },
    mcpRowOrder: [b, a, c],
  }
  runtime.dropMcpIntoGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }
  const page = renderSettingsPage(view, runtime, ui)
  const rows = findAll(page, (node) => node.type === 'dragItem' && node.props.group === 'mcp-rows')

  expect(rows.map((node) => node.props.data)).toEqual([c, b, a])
  Object.assign(runtime.state, { dragging: 'mcp-rows', dragSource: a })
  const dragging = renderSettingsPage(view, runtime, ui)

  expect(find(dragging, (node) => node.props.key === `drop-row-before-${a}`)).toBeUndefined()
  for (const edge of ['before', 'after']) {
    const zone = find(dragging, (node) => node.props.key === `drop-row-${edge}-${b}`)!

    expect(zone.props.h).toBe('500%')
    expect(zone.props.pin).toHaveProperty(edge === 'before' ? 'top' : 'bottom', 0)
    zone.props.onDrop({ data: a, placement: 'inside' })
  }
  expect(calls).toEqual([
    [a, '', 'Work', b, 'before'],
    [a, '', 'Work', b, 'after'],
  ])
})

test('groups collapse and expand their rows and nested children', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: {
      [JSON.stringify(['local', 'alpha'])]: 'Work/Core/Deep',
      [JSON.stringify(['local', 'beta'])]: 'Work/Core',
    },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const core = find(page, (node) => node.props.key === 'group-block-Work/Core')!
  const collapse = find(core, (node) => node.type === 'iconButton' && node.props.key === 'collapse')!

  expect(collapse.props.label).toBe('Collapse Work/Core')
  collapse.props.onPress()

  const collapsed = renderSettingsPage(view, runtime, ui)
  const collapsedCore = find(collapsed, (node) => node.props.key === 'group-block-Work/Core')!

  expect(runtime.state.collapsedGroups).toEqual(['Work/Core'])
  expect(find(collapsedCore, (node) => node.props.content === 'Core')).toBeDefined()
  expect(find(collapsedCore, (node) => node.props.content === '2')).toBeDefined()
  expect(find(collapsedCore, (node) => node.props.id === 'mcp-deck-group-local-beta')).toBeUndefined()
  expect(find(collapsed, (node) => node.props.key === 'group-block-Work/Core/Deep')).toBeUndefined()
  expect(find(collapsed, (node) => node.props.key === 'server-group-block-local')).toBeDefined()

  const expand = find(collapsedCore, (node) => node.type === 'iconButton' && node.props.key === 'collapse')!

  expect(expand.props.label).toBe('Expand Work/Core')
  expand.props.onPress()

  const expanded = renderSettingsPage(view, runtime, ui)

  expect(runtime.state.collapsedGroups).toEqual([])
  expect(find(expanded, (node) => node.props.key === 'group-block-Work/Core/Deep')).toBeDefined()
  expect(find(expanded, (node) => node.props.id === 'mcp-deck-group-local-beta')).toBeDefined()
})

test('custom groups expose a delete action but server default groups do not', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const deleted: string[] = []

  runtime.deleteGroup = async (path: string) => {
    deleted.push(path)

    return true
  }
  runtime.state.hoveredGroup = 'Work/Core'
  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: {
      [JSON.stringify(['local', 'alpha'])]: 'Work/Core',
      [JSON.stringify(['local', 'beta'])]: 'Other',
    },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const deleteButton = find(
    page,
    (node) => node.type === 'button' && node.props.key === 'delete-group' && node.props.label === 'Delete Work/Core',
  )!
  const serverBlock = find(page, (node) => node.props.key === 'server-group-block-local')!

  expect(deleteButton.props.text).toBe('Delete')
  expect(deleteButton.props.disabled).toBe(false)
  expect(find(serverBlock, (node) => node.props.key === 'delete-group')).toBeUndefined()
  await deleteButton.props.onPress()
  expect(deleted).toEqual(['Work/Core'])
})

test('custom MCP groups expose drag and drop handlers wired to reordering', async () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const calls: unknown[][] = []

  runtime.reorderGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }

  runtime.state.prefs = {
    ...runtime.state.prefs,
    mcpServerGroups: {
      [JSON.stringify(['local', 'alpha'])]: 'Tools',
      [JSON.stringify(['local', 'beta'])]: 'Core',
    },
    mcpGroupOrder: { '': ['Tools', 'Core'] },
  }

  const page = renderSettingsPage(view, runtime, ui)
  const blockKeys = findAll(
    page,
    (node) =>
      node.type === 'col' &&
      (String(node.props.key).startsWith('group-block-') || String(node.props.key).startsWith('server-group-block-')),
  ).map((node) => node.props.key)

  expect(blockKeys).toEqual(['group-block-Tools', 'group-block-Core', 'server-group-block-local'])

  const toolDrag = find(page, (node) => node.type === 'dragItem' && node.props.data === 'Tools')!
  const coreDrop = find(
    page,
    (node) =>
      node.type === 'dropZone' && node.props.group === 'mcp-groups' && node.props.key === 'drop-group-group-block-Core',
  )!

  expect(find(page, (node) => node.props.key === 'move-group')).toBeUndefined()
  expect(toolDrag.props).toMatchObject({ group: 'mcp-groups', data: 'Tools', label: 'Tools' })
  coreDrop.props.onDrop({ data: 'Tools', placement: 'after' })
  coreDrop.props.onDrop({ data: 'Tools', placement: 'before' })
  expect(calls).toEqual([
    ['Tools', 'Core', 'inside', '@start'],
    ['Tools', 'Core', 'before'],
  ])
  expect(find(page, (node) => node.props.content === 'Work')).toBeUndefined()
})

for (const locale of desktopLocales()) {
  const catalog = require(`../../gui/locales/${locale}.json`) as Record<string, string>
  const t = (key: string, args?: Record<string, unknown>) => {
    expect(Object.hasOwn(catalog, key), `${locale}: ${key}`).toBe(true)
    const result = formatMessage(catalog[key], args)

    expect(result).not.toContain('{{')

    return result
  }

  test(`${locale}: the sidebar shortens only the folder in the visible search prompt`, () => {
    const runtime = baseRuntime({ t, isCjk: () => locale === 'zh' })
    const folder = `工程-${'LongName'.repeat(6)}`

    runtime.state.target.directory = `/work/${folder}`
    const field = (width: number) =>
      find(
        renderPanel(view, runtime, createUi(), width),
        (node) => node.type === 'field' && node.props.key === 'filter',
      )!.props
    const narrow = field(280)

    expect(narrow.help).toBe(runtime.state.target.directory)
    expect(narrow.placeholder).toContain('工程-')
    expect(narrow.placeholder).toContain('…')
    expect(narrow.placeholder).not.toContain(folder)
    expect(String(narrow.placeholder).endsWith(locale === 'zh' ? '… 中搜索' : '…')).toBe(true)
    expect(field(980).placeholder).toBe(t('Search in {{folder}}', { folder }))
  })

  test(`${locale}: connection rows share the host typography, spacing and controls in both scopes`, () => {
    const runtime = baseRuntime({ t, isCjk: () => locale === 'zh' })
    const ui = createUi()
    const page = () => renderSettingsPage(view, runtime, ui)
    const row = (root: Node, id: string) => find(root, (node) => node.props.id === `mcp-deck-${id}`)!
    const longFolder = 'project-with-a-long-name-'.repeat(3)

    runtime.state.target.directory = `/work/${longFolder}`
    runtime.state.preferenceScope = 'worktree'

    for (const override of [false, true]) {
      runtime.state.prefs.folderOverrides.persistMcp = override
      const root = page()
      const scope = row(root, 'scope')
      const list = find(root, (node) => node.type === 'settingsList' && node.children.includes(scope))!

      expect(list.children.map((child) => child.type)).toEqual(['settingsRow', 'settingsRow', 'settingsRow'])
      expect(list.children.map((child) => child.props.title)).toEqual(
        ['Remembered settings scope', 'Remember MCP states', 'Remembered MCP states'].map((key) => t(key)),
      )
      expect(String(scope.props.description).replaceAll('\u{200B}', '')).toContain(
        t('Folder: {{folder}}', { folder: runtime.state.target.directory }),
      )
      expect(scope.props.description).toContain('\u{200B}')
      const picker = find(scope, (node) => node.type === 'select')!

      expect(picker.props).toMatchObject({ value: 'worktree', maxW: 172, help: runtime.state.target.directory })
      expect(picker.props.options).toContainEqual({
        value: 'worktree',
        label: t('This folder — {{name}}', { name: longFolder }),
      })
      expect(row(root, 'persist').props.description).toContain(
        t(override ? 'Overrides All folders.' : 'Uses the All folders value.'),
      )
      expect(find(row(root, 'persist'), (node) => node.type === 'switch')).toBeDefined()
      expect(find(row(root, 'clear'), (node) => node.type === 'button')).toBeDefined()
      expect(row(root, 'save-preset').children.at(0)?.props.wrap).toBe(true)
    }

    runtime.state.prefsLoading = true
    const loading = row(page(), 'scope')

    expect(find(loading, (node) => node.type === 'loader')?.props.label).toBe(t('Loading settings…'))
    expect(find(loading, (node) => node.type === 'select')?.props.disabled).toBe(true)
  })

  test(`${locale}: section titles agree and the matched preset stays visible in Settings`, () => {
    const runtime = baseRuntime({ t, isCjk: () => locale === 'zh' })
    const ui = createUi()
    const page = () => renderSettingsPage(view, runtime, ui)
    const match = t('Current connections match {{name}}.', { name: 'Daily' })

    runtime.state.prefs.mcpPresets = { Daily: { alpha: 'enabled', beta: 'disabled', gamma: 'disabled' } }
    const root = page()

    for (const key of ['MCP groups', 'Connection settings', 'MCP presets', 'About']) {
      const heading = find(root, (node) => node.type === 'text' && node.props.content === t(key))

      expect(heading?.props).toMatchObject({
        size: locale === 'zh' ? 12 : 13,
        weight: 'semibold',
        color: 'text-strong',
      })
    }
    expect(find(root, (node) => node.props.id === 'mcp-deck-browse-presets')?.props.description).toContain(match)
    const panelPresetsButton = find(renderPanel(view, runtime, ui), (node) => node.props.key === 'presets')

    expect(panelPresetsButton?.props.text).toBe(t('Presets'))
    expect(panelPresetsButton?.props.help).toContain(match)
    runtime.state.mcp.loading = true
    expect(JSON.stringify(page())).not.toContain(match)
    runtime.state.mcp.loading = false
    runtime.state.mcp.items[0].status = 'disabled'
    expect(JSON.stringify(page())).not.toContain(match)
    runtime.state.mcp.items[0].status = 'connected'
    runtime.state.target = undefined
    expect(JSON.stringify(page())).not.toContain(match)
  })

  test(`${locale}: long notices wrap and the server filter recovers when local inventory returns`, () => {
    const runtime = baseRuntime({ t, isCjk: () => locale === 'zh' })
    const ui = createUi()
    const local = runtime.state.nativeConfig.groups[0]
    const remote = {
      ...local,
      key: 'wsl',
      isLocal: false,
      name: 'wsl-'.repeat(15),
      warnings: ['This configuration file could not be read.'],
    }

    runtime.state.target = undefined
    runtime.state.nativeConfig.groups = [remote]
    const home = renderSettingsPage(view, runtime, ui)
    const message = find(home, (node) => node.props.key === 'remote-inventory')!

    expect(message.props.wrap).toBe(true)
    expect(message.props.content).toContain(remote.name)
    expect(JSON.stringify(home)).toContain(t('This configuration file could not be read.'))
    runtime.state.nativeConfig.groups = [local, remote]
    const restored = renderSettingsPage(view, runtime, ui)

    expect(find(restored, (node) => node.props.key === 'remote-inventory')).toBeUndefined()
    expect(find(restored, (node) => node.props.key === 'mcp-group-server-filter')?.props.options).toContainEqual({
      value: 'all',
      label: t('All servers'),
    })
    for (const server of ['local', 'wsl']) {
      const row = find(restored, (node) => node.props.id === `mcp-deck-group-${server}-alpha`)!
      const text = { size: 13, lineHeight: 18, wrap: true }

      expect(find(row, (node) => node.props.key === 'name')?.props).toMatchObject({
        ...text,
        weight: 'medium',
        color: 'text-strong',
      })
      const description = find(row, (node) => node.props.key === 'description')!
      const parts = findAll(description, (node) => node.type === 'text')

      expect(parts.length).toBeGreaterThan(0)
      for (const part of parts) expect(part.props).toMatchObject({ ...text, color: 'text-base' })
      expect(find(row, (node) => node.props.key === 'control')?.props.shrink).toBe(false)
      expect(find(row, (node) => node.type === 'dragItem')).toBeDefined()
      expect(find(row, (node) => node.props.key === 'edit')?.props.text).toBe(t('Edit'))
    }

    runtime.state.dialog.nativeConfig.mode = 'edit'
    runtime.state.dialog.nativeConfig.error = 'The configuration file changed. Try again.'
    const edit = renderNativeConfigDialog(view, runtime, ui)
    const error = find(edit, (node) => node.props.content === t('The configuration file changed. Try again.'))

    expect(error?.props.wrap).toBe(true)
  })
}

test('Chinese locale translates settings, panel scope hints and dialogs', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const t = createTranslator({
    Locale: () => ({ id: 'zh', tag: 'zh-CN', name: '简体中文', direction: 'ltr' }),
    Has: (key: string) => Object.hasOwn(zh, key),
    T: (key: string, args?: Record<string, unknown>) => formatMessage(zh[key] ?? key, args),
  })

  runtime.t = t
  runtime.isCjk = () => true
  runtime.scopeLabel = (scope: string = runtime.state.preferenceScope) =>
    scope === 'worktree' && runtime.state.target
      ? t('This folder — {{name}}', { name: runtime.folderName() })
      : t('All folders')

  const panel = renderPanel(view, runtime, ui)
  const panelJson = JSON.stringify(panel)

  expect(panelJson).not.toContain('文件夹：work')
  expect(find(panel, (node) => node.props.key === 'scope-hint')).toBeUndefined()
  expect(panelJson).toContain('在 work 中搜索')
  expect(panelJson).toContain('刷新 MCP')
  expect(find(panel, (node) => String(node.props.key).startsWith('gap-'))?.props.h).toBe(16)
  expect(panelJson).toContain('预设')
  const page = renderSettingsPage(view, runtime, ui)
  const pageJson = JSON.stringify(page)

  expect(pageJson).toContain('记住 MCP 状态')
  expect(pageJson).toContain('保存每台服务器的开关选择。记住为开启的会自动连接，记住为关闭的会自动断开。')
  expect(find(page, (node) => node.type === 'text' && node.props.content === 'MCP 分组')?.props.size).toBe(12)
  expect(find(page, (node) => node.type === 'text' && node.props.content === '连接设置')?.props.size).toBe(12)
  expect(pageJson).toContain('连接设置')
  expect(pageJson).toContain('记忆设置作用域')
  expect(pageJson).toContain('应用于所有文件夹。')
  expect(pageJson).toContain('应用预设会立即改变当前的连接状态。')
  expect(pageJson).not.toContain('立即保存。')
  expect(pageJson).not.toContain('不会复制或移动')
  expect(pageJson).not.toContain('在所有文件夹间共享。为每台 MCP 服务器选择分组。')
  expect(pageJson).not.toContain('在所有文件夹间共享。应用预设会改变当前会话的连接。')
  expect(pageJson).toContain('清除记住的状态')
  expect(pageJson).toContain('所有文件夹')
  expect(
    find(page, (node) => node.props.key === 'server-badge' && find(node, (child) => child.props.content === '服务器')),
  ).toBeDefined()

  const home = baseRuntime()

  home.t = t
  home.isCjk = () => true
  home.state.target = undefined
  home.state.prefs = { ...runtime.state.prefs, canUseWorktreeScope: false }
  const homePage = renderSettingsPage(view, home, ui)
  const homeScopeRow = find(homePage, (node) => node.props.id === 'mcp-deck-scope')
  const homeScopeJson = JSON.stringify(homeScopeRow)

  expect(find(homeScopeRow!, (node) => node.type === 'select')).toBeUndefined()
  expect(homeScopeJson).toContain(
    '应用于所有文件夹。在会话内点击 MCP Deck 侧边栏右上角的设置按钮，可在下拉框中选择“此文件夹”来覆盖该文件夹的设置。',
  )
  expect(find(homeScopeRow!, (node) => node.type === 'text' && node.props.content === '所有文件夹')).toBeDefined()
  expect(JSON.stringify(homePage)).toContain('应用预设会立即改变当前的连接状态。')

  const info = renderInfoDialog(view, runtime, ui)
  const infoJson = JSON.stringify(info)

  expect(infoJson).toContain('MCP · beta')
  expect(infoJson).toContain('状态：已关闭')
  expect(infoJson).toContain('关闭')
})

test('translator falls back to English when the host catalog lacks a key', () => {
  const t = createTranslator({
    Locale: () => ({ id: 'fr', tag: 'fr-FR', name: 'Français', direction: 'ltr' }),
    Has: () => false,
    T: () => 'unexpected',
  })

  expect(t('All folders')).toBe('All folders')
  expect(t('Applied {{name}}', { name: 'Daily' })).toBe('Applied Daily')
  expect(t('Untranslated key')).toBe('Untranslated key')
})

test('long preset titles wrap without altering the name used for filtering or preview', () => {
  const name = `Daily 团队-演示-${'LongName'.repeat(6)}`
  const seen: string[] = []
  const runtime = baseRuntime({ previewPreset: (value: string) => seen.push(value) })
  const ui = createUi()

  Object.assign(runtime.state.prefs.mcpPresets, { [name]: { alpha: 'enabled' } })
  runtime.editors.presetFilter.Text = () => name
  const menu = renderPresetDialog(view, runtime, ui)
  const settings = renderSettingsPage(view, runtime, ui)

  for (const [tree, prefix] of [
    [menu, 'mcp-deck-preset-option-'],
    [settings, 'mcp-deck-preset-'],
  ] as const) {
    const row = find(tree, (node) => node.props.id === prefix + name)!

    expect(row.props.title).toContain('\u{200B}')
    expect(String(row.props.title).replaceAll('\u{200B}', '')).toBe(name)
  }
  const preview = find(menu, (node) => node.props.label === `Preview ${name}`)!.props.onPress as () => void

  preview()
  expect(seen).toEqual([name])
})

test('info and preset dialogs present full errors, changes, skipped rows and explicit apply controls', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  const info = renderInfoDialog(view, runtime, ui)

  expect(find(info, (node) => node.type === 'dialogHeader')?.props.title).toBe('MCP · beta')
  expect(find(info, (node) => node.type === 'text' && node.props.content === 'transport failed')).toBeDefined()
  expect(find(info, (node) => node.type === 'button' && node.props.key === 'close')?.props.text).toBe('Close')
  expect(find(info, (node) => node.props.key === 'content')?.props.px).toBe(16)
  expect(find(info, (node) => node.props.key === 'content')?.props.pb).toBe(16)

  const menu = renderPresetDialog(view, runtime, ui)

  expect(find(menu, (node) => node.type === 'dialogHeader')?.props.title).toBe('MCP presets')
  expect(
    find(menu, (node) => node.type === 'settingsRow' && node.props.id === 'mcp-deck-preset-option-Daily')?.props.title,
  ).toBe('Daily')
  expect(find(menu, (node) => node.type === 'button' && node.props.label === 'Preview Daily')?.props.text).toBe(
    'Preview',
  )
  expect(find(menu, (node) => node.type === 'field' && node.props.key === 'filter')?.props.w).toBe('full')
  expect(find(menu, (node) => node.props.key === 'content')?.props.px).toBe(16)

  runtime.state.dialog.preset = { mode: 'preview', name: 'Daily', error: '', busy: false, targetKey: 'target' }
  const preview = renderPresetDialog(view, runtime, ui)
  const rows = findAll(preview, (node) => node.type === 'settingsRow')

  expect(find(preview, (node) => node.type === 'dialogHeader')?.props.title).toBe('MCP preview: Daily')
  expect(rows.map((row) => row.props.id)).toEqual([
    'mcp-deck-preview-alpha',
    'mcp-deck-preview-beta',
    'mcp-deck-preview-gamma',
  ])
  expect(find(preview, (node) => node.type === 'button' && node.props.key === 'apply')?.props.disabled).toBe(false)
  expect(find(preview, (node) => node.type === 'text' && node.props.content === 'Changes')).toBeDefined()
  expect(find(preview, (node) => node.type === 'text' && node.props.content === 'Skipped')).toBeDefined()
  expect(find(preview, (node) => node.type === 'col' && node.props.key === 'notice')).toBeDefined()
  expect(find(preview, (node) => node.props.key === 'content')?.props.px).toBe(16)
  expect(
    find(
      preview,
      (node) =>
        node.type === 'text' &&
        node.props.content === 'Applied states will be remembered for this folder: /synthetic/work',
    ),
  ).toBeDefined()
  expect(JSON.stringify(preview)).not.toContain('this scope')
  expect(JSON.stringify(preview)).not.toContain('worktree')

  runtime.state.dialog.preset.error = 'stale preview'
  const blocked = renderPresetDialog(view, runtime, ui)

  expect(find(blocked, (node) => node.type === 'button' && node.props.key === 'apply')?.props.disabled).toBe(true)
  expect(find(blocked, (node) => node.props.key === 'blocked')?.type).toBe('col')
  expect(find(blocked, (node) => node.type === 'text' && node.props.content === 'stale preview')).toBeDefined()

  const filteredRuntime = baseRuntime()

  filteredRuntime.editors.presetFilter = { Text: () => 'nomatch', Version: () => 0 }
  const filteredMenu = renderPresetDialog(view, filteredRuntime, ui)

  expect(
    find(filteredMenu, (node) => node.type === 'text' && node.props.content === 'No presets match this filter.'),
  ).toBeDefined()

  const hinted = baseRuntime()

  hinted.state.dialog.info = { name: 'beta', status: 'needs_auth', error: '' }
  expect(
    find(
      renderInfoDialog(view, hinted, ui),
      (node) =>
        node.type === 'text' && node.props.content === 'Authenticate this MCP server in OpenCode before connecting.',
    ),
  ).toBeDefined()
})

test('MCP settings list every server group once with paths, status, badges and edit actions', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: {} }
  runtime.groupFilter = () => 'all'
  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      {
        key: 'local',
        name: 'WSL',
        label: 'Local',
        isLocal: true,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'local',
            scope: 'global',
            source: '/synthetic/work/opencode.jsonc',
            editable: true,
            fields: { codemode: true },
          },
          {
            name: 'beta',
            type: 'remote',
            source: '/synthetic/work/opencode.json',
            editable: true,
            fields: { disabled: true },
          },
          {
            name: 'gamma',
            type: 'remote',
            editable: false,
            reason: 'No editable configuration file defines this server.',
            fields: {},
          },
        ],
      },
      {
        key: 'ssh-ubuntu',
        name: 'ubuntu',
        label: 'SSH',
        isLocal: false,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'remote',
            source: '/home/ubuntu/.config/opencode/opencode.json',
            editable: true,
            runtime: { status: 'connected' },
            fields: { disabled: true },
          },
        ],
      },
    ],
  }
  const page = renderSettingsPage(view, runtime, ui)
  const alphaRow = find(page, (node) => node.props.id === 'mcp-deck-group-local-alpha')!
  const betaRow = find(page, (node) => node.props.id === 'mcp-deck-group-local-beta')!
  const gammaRow = find(page, (node) => node.props.id === 'mcp-deck-group-local-gamma')!
  const remoteRow = find(page, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-alpha')!
  const localBlock = find(page, (node) => node.props.key === 'server-group-block-local')!
  const remoteBlock = find(page, (node) => node.props.key === 'server-group-block-ssh-ubuntu')!

  expect(find(localBlock, (node) => node.props.content === 'WSL')).toBeDefined()
  expect(find(localBlock, (node) => node.props.content === 'Local')).toBeDefined()
  expect(find(remoteBlock, (node) => node.props.content === 'ubuntu')).toBeDefined()
  expect(find(remoteBlock, (node) => node.props.content === 'SSH')).toBeDefined()
  expect(find(page, (node) => node.props.content === 'Native MCP configuration')).toBeUndefined()
  expect(find(alphaRow, (node) => node.props.content === 'alpha')).toBeDefined()
  expect(find(alphaRow, (node) => node.props.content === '/synthetic/work/opencode.jsonc')).toBeDefined()
  expect(find(page, (node) => node.props.key === 'connection-status')).toBeUndefined()
  expect(find(alphaRow, (node) => node.type === 'button' && node.props.key === 'edit')?.props.text).toBe('Edit')
  expect(find(alphaRow, (node) => node.type === 'button' && node.props.key === 'edit')?.props.label).toBe(
    'Edit alpha native MCP settings',
  )
  expect(find(alphaRow, (node) => node.type === 'button' && node.props.key === 'edit')?.props.disabled).toBe(false)
  expect(find(alphaRow, (node) => node.type === 'select')).toBeUndefined()
  expect(find(alphaRow, (node) => node.type === 'dragItem')?.props.data).toBe(JSON.stringify(['local', 'alpha']))
  expect(find(betaRow, (node) => node.props.content === '/synthetic/work/opencode.json')).toBeDefined()
  expect(find(betaRow, (node) => node.props.content === 'Off by default in config')).toBeDefined()
  expect(find(betaRow, (node) => node.props.key === 'disabled-badge')?.props).toMatchObject({
    border: 'border-weak',
    borderWidth: 1,
  })
  expect(
    find(gammaRow, (node) => node.props.content === 'No editable configuration file defines this server.'),
  ).toBeDefined()
  expect(find(gammaRow, (node) => node.type === 'button' && node.props.key === 'edit')?.props.disabled).toBe(true)
  for (const row of [alphaRow, betaRow, gammaRow, remoteRow]) {
    expect(findAll(row, (node) => node.type === 'button').map((button) => button.props.key)).toEqual(['edit'])
  }
  expect(textContent(find(remoteRow, (node) => node.props.key === 'description')!)).toBe(
    '/home/ubuntu/.config/opencode/opencode.json',
  )
  expect(find(remoteRow, (node) => node.type === 'button' && node.props.key === 'edit')?.props.disabled).toBe(false)

  const home = baseRuntime()

  home.state.target = undefined
  home.state.prefs = { ...home.state.prefs, mcpServerGroups: {} }
  home.state.nativeConfig = runtime.state.nativeConfig
  const homePage = renderSettingsPage(view, home, ui)

  expect(find(homePage, (node) => node.props.id === 'mcp-deck-group-local-alpha')).toBeDefined()
  expect(find(homePage, (node) => node.props.id === 'mcp-deck-group-ssh-ubuntu-alpha')).toBeDefined()
  expect(find(homePage, (node) => node.props.key === 'connection-status')).toBeUndefined()
  expect(find(remoteRow, (node) => node.props.key === 'connection-status')).toBeUndefined()
  expect(find(remoteRow, (node) => node.props.key === 'disabled-badge')).toBeDefined()
  expect(
    find(homePage, (node) => node.props.content === 'Open a session to edit native MCP configuration.'),
  ).toBeUndefined()

  runtime.state.nativeConfig.groups[0].warnings = ['A shared server is defined in multiple files.']
  const warned = renderSettingsPage(view, runtime, ui)

  expect(find(warned, (node) => node.props.content === 'Configuration warnings')).toBeDefined()
  expect(find(warned, (node) => node.props.content === 'A shared server is defined in multiple files.')).toBeDefined()
})

test('native MCP configuration dialog shows all fields directly and applies changes without a review step', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  runtime.state.nativeConfig = {
    loading: false,
    error: '',
    groups: [
      {
        key: 'local',
        name: 'WSL',
        label: 'Local',
        isLocal: true,
        error: '',
        warnings: [],
        servers: [
          {
            name: 'alpha',
            type: 'local',
            source: '/synthetic/work/opencode.jsonc',
            editable: true,
            fields: { codemode: true },
          },
        ],
      },
    ],
  }
  runtime.state.dialog.nativeConfig = {
    mode: 'edit',
    serverKey: 'local',
    server: 'alpha',
    serverName: 'WSL',
    serverLabel: 'Local',
    serverIsLocal: true,
    source: '/synthetic/work/opencode.jsonc',
    scope: 'global',
    type: 'local',
    original: { disabled: false, codemode: true },
    explicit: { disabled: false, codemode: true },
    draft: { disabled: false, codemode: 'on', pool: 'default', protocol: 'legacy' },
    error: '',
    targetKey: 'target',
  }
  runtime.nativeConfigDialogState = () => ({
    dialog: runtime.state.dialog.nativeConfig,
    blocked: '',
    validation: {
      patch: { protocol: 'auto' },
      changes: [{ field: 'protocol', before: 'legacy', after: 'auto' }],
      errors: [],
    },
  })

  const edit = renderNativeConfigDialog(view, runtime, ui)
  const nativeRows = [
    find(edit, (node) => node.props.id === 'mcp-deck-native-disabled')!,
    find(edit, (node) => node.props.id === 'mcp-deck-native-codemode')!,
    find(edit, (node) => node.props.id === 'mcp-deck-native-pool')!,
    find(edit, (node) => node.props.id === 'mcp-deck-native-protocol')!,
    find(edit, (node) => node.props.id === 'mcp-deck-native-timeouts')!,
  ]

  expect(find(edit, (node) => node.type === 'dialogHeader')?.props.description).toBeUndefined()
  expect(find(edit, (node) => node.type === 'dialogHeader')?.props.title).toBe('Configure alpha')
  expect(find(edit, (node) => node.props.content === 'WSL')).toBeDefined()
  expect(find(edit, (node) => node.props.content === 'Global config')).toBeDefined()
  expect(find(edit, (node) => node.props.content === 'Configuration file')).toBeUndefined()
  expect(find(edit, (node) => node.type === 'button' && node.props.key === 'toggle')).toBeUndefined()
  expect(find(edit, (node) => node.type === 'button' && node.props.key === 'back')).toBeUndefined()
  expect(find(edit, (node) => node.props.content === 'Edit a field to review changes.')).toBeUndefined()
  for (const row of nativeRows) {
    expect(row).toBeDefined()
    expect(row.props.help).toBeUndefined()
  }
  expect(find(edit, (node) => node.type === 'button')).toBeUndefined()
  expect(find(edit, (node) => node.props.content === 'Review changes')).toBeUndefined()

  let changed: unknown[] | undefined

  runtime.updateNativeDraft = (field: string, value: unknown) => {
    changed = [field, value]
  }
  find(edit, (node) => node.type === 'switch')?.props.onChange?.({ checked: false })
  expect(changed).toEqual(['disabled', true])
})

test('long configuration paths wrap and copy verbatim, including separators and Unicode', () => {
  const copied: string[] = []
  const runtime = baseRuntime({ copyPath: (path: string) => copied.push(path) })
  const ui = createUi()
  const paths = [
    String.raw`C:\Users\文件夹\long component with spaces and 🛠️\config\opencode.jsonc`,
    `//server/folder/${'a'.repeat(90)}/opencode.json`,
    '/short/path.json',
  ]

  for (const source of paths) {
    Object.assign(runtime.state.dialog.nativeConfig, { mode: 'edit', source })
    const edit = renderNativeConfigDialog(view, runtime, ui)
    const path = find(edit, (node) => node.props.key === 'path')!

    expect(textContent(path)).toBe(source)
    expect(path.props.wrap).toBe(true)

    if (source.length > 32) {
      expect(path.props.label).toBe(source)
      expect(path.children.length).toBeGreaterThan(1)
    }

    const parts = findAll(path, (node) => node.type === 'text')

    for (const part of parts) expect(part.props.selectable).toBe(true)
    find(edit, (node) => node.props.key === 'copy-path')!.props.onPress()
  }
  expect(copied).toEqual(paths)
})

test('MCP rows show insertion edges, with destination labels confined to headings and gaps', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const payload = JSON.stringify(['local', 'alpha'])
  const key = JSON.stringify(['local', 'beta'])
  const calls: unknown[][] = []

  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: { [key]: 'Work/Core' } }
  runtime.dropMcpIntoGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }
  runtime.reorderGroup = async (...args: unknown[]) => {
    calls.push(args)

    return true
  }
  const bucket = {
    name: 'Work/Core',
    visibleItems: [{ name: 'beta', status: 'disabled' }],
    allItems: [{ name: 'beta', status: 'disabled' }],
  }

  runtime.panelView = () => ({
    showKey: 'show',
    expanded: false,
    buckets: [bucket],
    groupTree: [
      {
        name: 'Work',
        path: 'Work',
        custom: true,
        bucket: null,
        count: 1,
        children: [{ name: 'Core', path: 'Work/Core', custom: true, bucket, count: 1, children: [] }],
      },
    ],
  })
  for (const render of [() => renderPanel(view, runtime, ui), () => renderSettingsPage(view, runtime, ui)]) {
    Object.assign(runtime.state, { dragging: 'mcp-rows', dragSource: payload })
    const tree = render()
    const zone = (page: Node, prefix: string, suffix: string) =>
      find(
        page,
        (node) =>
          node.type === 'dropZone' &&
          String(node.props.key).startsWith(prefix) &&
          String(node.props.key).endsWith(suffix),
      )!
    const heading = zone(tree, 'drop-mcp-', 'Work/Core')

    expect(find(heading, (node) => node.props.key === `drop-row-before-${key}`)).toBeUndefined()
    for (const placement of ['before', 'inside', 'after']) heading.props.onDrop({ data: payload, placement })
    const outer = zone(tree, 'gap-', 'Work')

    expect(find(outer, (node) => node.props.content === 'Move into Work')).toBeUndefined()
    outer.props.onDragOver({ placement: 'inside' })
    expect(find(zone(render(), 'gap-', 'Work'), (node) => node.props.content === 'Move into Work')).toBeDefined()
    const row = zone(tree, 'drop-row-after-', key)

    for (const target of [heading, zone(tree, 'gap-', 'Work/Core')]) {
      target.props.onDragOver({ placement: 'before' })
      const updated = render()

      expect(find(zone(updated, 'drop-mcp-', 'Work/Core'), (node) => node.props.key === 'heading')?.props.fill).toBe(
        'surface-selected',
      )
      expect(find(updated, (node) => node.props.content === 'Move into Core')).toBeDefined()
      expect(find(updated, (node) => node.props.content === 'Move into Work')).toBeUndefined()
    }
    row.props.onDragOver({ placement: 'after' })
    expect(find(render(), (node) => node.props.content === 'Move into Core')).toBeUndefined()
    expect(
      find(zone(render(), 'drop-mcp-', 'Work/Core'), (node) => node.props.key === 'heading')?.props.fill,
    ).toBeUndefined()
    outer.props.onDrop({ data: payload, placement: 'inside' })
    zone(tree, 'gap-', 'Work/Core').props.onDrop({ data: payload, placement: 'inside' })
    expect(calls).toEqual([
      [payload, '', 'Work/Core', key, 'before'],
      [payload, '', 'Work/Core'],
      [payload, '', 'Work/Core', key, 'before'],
      [payload, '', 'Work'],
      [payload, '', 'Work/Core', key, 'before'],
    ])
    calls.length = 0
    Object.assign(runtime.state, { dragging: 'mcp-groups', dragSource: 'Tools' })
    const groupGap = zone(render(), 'gap-', 'Work')

    expect(groupGap.props.group).toBe('mcp-groups')
    groupGap.props.onDrop({ data: 'Tools', placement: 'inside' })
    const head = zone(render(), 'drop-group-', 'Work/Core')

    head.props.onDragOver({ placement: 'after' })
    expect(find(render(), (n) => n.props.content === 'Subgroup of Core')).toBeDefined()
    head.props.onDrop({ data: 'Tools', placement: 'after' })
    const start = zone(render(), 'nest-first-', 'Work/Core')

    start.props.onDrop({ data: 'Tools', placement: 'inside' })
    const nest = zone(render(), 'nest-after-', key)

    nest.props.onDragOver({ placement: 'after' })
    expect(find(render(), (n) => n.props.content === 'Subgroup of Core')).toBeDefined()
    nest.props.onDrop({ data: 'Tools', placement: 'after' })
    expect(calls).toEqual([
      ['Tools', 'Work', 'before'],
      ['Tools', 'Work/Core', 'inside', '@start'],
      ['Tools', 'Work/Core', 'inside', '@start'],
      ['Tools', 'Work/Core', 'inside', key],
    ])
    for (const source of ['Work', 'Work/Core', '@server/local', '@server/local/Tools']) {
      Object.assign(runtime.state, { dragSource: source })
      expect(zone(render(), 'nest-after-', key)).toBeUndefined()
    }
    calls.length = 0
  }
})

test('a subgroup follows the exact MCP row in both surfaces and falls back when its anchor is filtered', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const a = JSON.stringify(['local', 'alpha'])
  const b = JSON.stringify(['local', 'beta'])
  const g = JSON.stringify(['local', 'gamma'])
  const items = ['alpha', 'beta', 'gamma'].map((name) => ({ name, status: 'disabled' }))
  const bucket = (name: string, visibleItems: typeof items) => ({ name, visibleItems, allItems: visibleItems })
  const child = {
    name: 'Child',
    path: 'Work/Child',
    custom: true,
    count: 1,
    children: [],
    bucket: bucket('Work/Child', items.slice(2)),
  }
  const parent = {
    name: 'Work',
    path: 'Work',
    custom: true,
    count: 3,
    children: [child],
    bucket: bucket('Work', items.slice(0, 2)),
  }

  runtime.panelView = () => ({ buckets: [parent.bucket, child.bucket], groupTree: [parent] })
  runtime.state.prefs = { ...runtime.state.prefs, mcpServerGroups: { [a]: 'Work', [b]: 'Work', [g]: 'Work/Child' } }
  Object.assign(runtime.state.prefs, { mcpGroupAfterRow: { 'Work/Child': a } })
  const order = (page: Node) => findAll(page, (n) => n.type === 'dragItem').map((n) => n.props.data)

  expect(order(renderSettingsPage(view, runtime, ui))).toEqual(['Work', a, 'Work/Child', g, b])
  expect(order(renderPanel(view, runtime, ui))).toEqual(['Work', a, 'Work/Child', g, b])
  expect(find(renderSettingsPage(view, runtime, ui), (node) => node.props.key === 'list-1')?.props.mt).toBe(4)
  Object.assign(runtime.state.prefs, { mcpGroupAfterRow: { 'Work/Child': '@start' } })
  for (const page of [renderPanel(view, runtime, ui), renderSettingsPage(view, runtime, ui)]) {
    expect(order(page)).toEqual(['Work', 'Work/Child', g, a, b])
    expect(find(page, (node) => node.props.key === 'nest-first-Work')).toBeUndefined()
  }
  Object.assign(runtime.state.prefs, { mcpGroupAfterRow: { 'Work/Child': a } })
  parent.bucket.visibleItems = items.slice(1, 2)
  expect(order(renderPanel(view, runtime, ui))).toEqual(['Work', b, 'Work/Child', g])
})

for (const locale of desktopLocales()) {
  test(`${locale}: native Settings and panel never render external picker rows or controls`, () => {
    const catalog = require(`../../gui/locales/${locale}.json`) as Record<string, string>
    const t = (key: string, args?: Record<string, unknown>) => formatMessage(catalog[key] ?? key, args)
    const runtime = baseRuntime({ t, isCjk: () => locale === 'zh' })
    const ui = createUi()
    const settingsTree = renderSettingsPage(view, runtime, ui)
    const panelTree = renderPanel(view, runtime, ui)

    expect(find(settingsTree, (n) => String(n.props.id ?? '').startsWith('mcp-deck-external-'))).toBeUndefined()
    expect(textContent(settingsTree)).not.toMatch(/mcp-picker|mcp-target|Map preset|Session draft|External session/iu)
    expect(textContent(panelTree)).not.toMatch(/mcp-picker|mcp-target|Map preset|Session draft|External session/iu)
    expect(find(settingsTree, (n) => n.props.id === 'mcp-deck-browse-presets')).toBeDefined()
  })
}

test('Phase 3 Desktop UX: native Reload latest, remote no-gui command, empty server-scoped group, per-server loading and multi-step undo badge', () => {
  const ui = createUi()
  const runtime = baseRuntime()
  const copied: string[] = []
  let reloadedNative = 0
  let retriedServer = ''

  Object.assign(runtime, {
    copyPath: (value: string) => copied.push(value),
    reloadNativeConfig: async () => {
      reloadedNative += 1

      return true
    },
    retryNativeServer: async (key: string) => {
      retriedServer = key

      return true
    },
  })

  // 1) Native config dialog renders inline Reload latest action on conflict/error.
  runtime.state.dialog.nativeConfig = {
    mode: 'edit',
    serverKey: 'local',
    server: 'alpha',
    serverName: 'WSL',
    serverLabel: 'Local',
    serverIsLocal: true,
    source: '/synthetic/opencode.jsonc',
    scope: 'global',
    type: 'local',
    original: {},
    draft: { disabled: false, codemode: 'default', pool: 'default', protocol: 'default' },
    error: 'Native MCP configuration changed. Reload latest values or reopen this editor.',
    targetKey: 'local',
  }
  runtime.nativeConfigDialogState = () => ({
    dialog: runtime.state.dialog.nativeConfig,
    blocked: '',
    validation: { patch: {}, changes: [], errors: [] },
  })
  const editDialog = renderNativeConfigDialog(view, runtime, ui)
  const reloadBtn = find(editDialog, (node) => node.type === 'button' && node.props.key === 'reload-latest')!

  expect(reloadBtn.props.text).toBe('Reload latest')
  ;(reloadBtn.props.onPress as () => void)()
  expect(reloadedNative).toBe(1)

  // 2) Empty server-scoped custom subgroup stays visible and searchable even when server has 0 rows.
  runtime.state.nativeConfig.groups = [
    {
      key: 'local',
      name: 'WSL',
      label: 'Local',
      isLocal: true,
      loading: false,
      mcpApps: true,
      error: '',
      warnings: [],
      servers: [],
    },
    {
      key: 'peer',
      name: 'Peer',
      label: 'Remote',
      isLocal: false,
      loading: true,
      mcpApps: false,
      error: 'peer offline',
      warnings: [],
      servers: [],
    },
  ]
  runtime.state.mcp.items = []
  runtime.state.prefs.mcpServerGroups = {}
  runtime.state.prefs.mcpGroupPaths = ['@server/local/EmptyTools']
  runtime.state.groupFilter = 'all'
  runtime.state.settingsUndo = 'tok-2'
  runtime.state.undoDepth = 3
  runtime.state.nativeConfig.loading = true

  const settings = renderSettingsPage(view, runtime, ui)

  expect(find(settings, (node) => node.props.key === 'group-block-@server/local/EmptyTools')).toBeDefined()
  expect(find(settings, (node) => node.props.key === 'undo-group')?.props.text).toBe('Undo group change (3)')

  // Per-server loading isolates local MCP Apps switch from peer loading.
  const localAppsRow = find(settings, (node) => node.props.id === 'mcp-deck-apps-local')
  const peerAppsRow = find(settings, (node) => node.props.id === 'mcp-deck-apps-peer')

  expect(find(localAppsRow!, (node) => node.type === 'switch')?.props.disabled).toBe(false)
  expect(find(peerAppsRow!, (node) => node.type === 'switch')?.props.disabled).toBe(true)

  // Per-server error Retry calls retryNativeServer(serverKey).
  const peerErrorRow = find(settings, (node) => node.props.id === 'mcp-deck-group-peer-error')
  const peerRetryBtn = find(peerErrorRow!, (node) => node.type === 'button' && node.props.key === 'retry')!

  ;(peerRetryBtn.props.onPress as () => void)()
  expect(retriedServer).toBe('peer')

  // 3) Remote-only single-server notice exposes a copyable no-gui install command.
  runtime.state.target = undefined
  runtime.state.nativeConfig.groups = [
    {
      key: 'ssh:remote',
      name: 'Remote Box',
      label: 'Remote',
      isLocal: false,
      loading: false,
      error: '',
      warnings: [],
      servers: [],
    },
  ]
  const remotePage = renderSettingsPage(view, runtime, ui)
  const copyCmdBtn = find(remotePage, (node) => node.type === 'button' && node.props.key === 'copy-no-gui')!

  expect(copyCmdBtn.props.text).toBe('Copy command')
  ;(copyCmdBtn.props.onPress as () => void)()
  expect(copied).toEqual(['opencode plugin add "opencode-mcp-deck@^0.0.1-no-gui"'])
})

test('native config dialog disables controls while reloading and settings disables group controls during groupMutating', () => {
  const ui = createUi()
  const runtime = baseRuntime()

  Object.assign(runtime.state.dialog.nativeConfig, {
    mode: 'edit',
    serverKey: 'local',
    server: 'alpha',
    serverName: 'WSL',
    serverLabel: 'Local',
    serverIsLocal: true,
    source: '/synthetic/opencode.jsonc',
    scope: 'global',
    type: 'local',
    original: {},
    draft: { disabled: false, codemode: 'default', pool: 'default', protocol: 'default' },
    error: 'Native MCP configuration changed. Reload latest values or reopen this editor.',
    reloading: true,
    targetKey: 'local',
  })
  runtime.nativeConfigDialogState = () => ({
    dialog: runtime.state.dialog.nativeConfig,
    blocked: '',
    validation: { patch: {}, changes: [], errors: [] },
  })
  Object.assign(runtime, { reloadNativeConfig: async () => true })

  const dialog = renderNativeConfigDialog(view, runtime, ui)

  expect(find(dialog, (node) => node.type === 'switch')?.props.disabled).toBe(true)
  expect(findAll(dialog, (node) => node.type === 'select').every((node) => node.props.disabled === true)).toBe(true)
  expect(findAll(dialog, (node) => node.type === 'field').every((node) => node.props.disabled === true)).toBe(true)
  expect(find(dialog, (node) => node.type === 'button' && node.props.key === 'reload-latest')?.props.disabled).toBe(
    true,
  )

  // Settings group actions disable while groupMutating > 0 even when hovered.
  runtime.state.hoveredGroup = 'Core'
  Object.assign(runtime.state, { groupMutating: 1 })
  const page = renderSettingsPage(view, runtime, ui)

  expect(find(page, (node) => node.type === 'button' && node.props.key === 'rename-group')?.props.disabled).toBe(true)
  expect(find(page, (node) => node.type === 'button' && node.props.key === 'delete-group')?.props.disabled).toBe(true)
  expect(
    find(page, (node) => node.type === 'iconButton' && node.props.label === 'New group in Core')?.props.disabled,
  ).toBe(true)
  expect(find(page, (node) => node.type === 'iconButton' && node.props.label === 'New MCP group')?.props.disabled).toBe(
    true,
  )
})

test('two transports for one canonical server produce one settings block and one row per MCP', () => {
  const runtime = baseRuntime()
  const group = { ...runtime.state.nativeConfig.groups[0], serverId: 'srv:same' }

  runtime.state.nativeConfig.groups = [group, { ...group, key: 'ssh:alias', isLocal: false }]
  runtime.state.prefs.mcpServerGroups = {}
  runtime.groupFilter = () => 'all'
  const page = renderSettingsPage(view, runtime, createUi())
  const blocks = findAll(page, (node) => node.props.key === 'server-group-block-srv:same')

  expect(blocks).toHaveLength(1)
  const rows = findAll(blocks[0], (node) => node.type === 'dragItem' && node.props.group === 'mcp-rows')

  expect(rows.length).toBeGreaterThan(0)
  expect(new Set(rows.map((row) => row.props.data)).size).toBe(rows.length)
})
