const {
  matchingMcpPreset,
  mcpBucketLabel,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpStatusLabel,
  mcpToggleAction,
} = require('./mcp-logic')
const { bookmarkAction, iconAction, pendingSwitch } = require('./ui-helpers')

function presetTrigger(view, ui, runtime, label) {
  return ui.box(
    {
      key: 'preset',
      role: 'button',
      label,
      focusable: true,
      cursor: 'pointer',
      px: 6,
      py: 3,
      radius: 6,
      hover: 'surface-hover',
      press: 'surface-press',
      onPress: view.Handler(() => runtime.openPresets()),
    },
    [
      ui.text(label, {
        size: runtime.isCjk?.() ? 11 : 12,
        color: 'text-base',
        noWrap: true,
      }),
    ],
  )
}

function renderRow(view, ui, runtime, item) {
  const at = runtime.state
  const t = runtime.t
  const pending = at.mcp.pending.has(item.name)
  const error = item.error || at.mcp.actionErrors[item.name] || ''
  const action = mcpToggleAction(item.status)
  const switchDisabled =
    !runtime.canWrite() || !at.prefs || at.prefsLoading || !action || at.mcp.mutating > 0 || pending
  const favorites = at.prefs?.favoriteMcpServers ?? []
  const favorite = favorites.includes(item.name)
  const favoritePending = at.mcp.favoritePending?.has(item.name) ?? false
  const exceptional = !['connected', 'disabled'].includes(item.status)
  const showInfo = Boolean(error) || exceptional
  const statusText = exceptional ? mcpStatusLabel(item.status, t) : ''

  return ui.row({ key: item.name, hoverGroup: true, gap: 4, align: 'start', py: 2 }, [
    ui.box({ key: 'bookmark', w: 24, shrink: false, ...(!favorite && { revealOnHover: true }) }, [
      bookmarkAction(view, ui, {
        key: 'favorite',
        name: item.name,
        favorite,
        loading: favoritePending,
        disabled: !at.prefs || at.prefsLoading || favoritePending,
        t,
        onPress: () => void runtime.toggleFavorite(item.name),
      }),
    ]),
    ui.row({ key: 'line', grow: 1, shrink: true, minW: 0, gap: 8, align: 'center', justify: 'between' }, [
      ui.col({ key: 'copy', gap: 1, grow: 1, shrink: true, minW: 0 }, [
        ui.text(item.name, { size: 12, color: 'text-base' }),
        item.title && item.title !== item.name ? ui.text(item.title, { size: 11, color: 'text-muted' }) : null,
        statusText
          ? ui.text(statusText, {
              size: 11,
              color: item.status === 'pending' ? 'text-weak' : 'status-danger-strong',
            })
          : null,
      ]),
      ui.box({ key: 'info-slot', w: 24, shrink: false, opacity: showInfo ? 1 : 0 }, [
        iconAction(view, ui, {
          key: 'info',
          icon: 'info',
          label: t('Information about {{name}}', { name: item.name }),
          disabled: !showInfo,
          onPress: () => runtime.openInfo({ ...item, error }),
        }),
      ]),
      pendingSwitch(view, ui, {
        key: 'switch',
        label: item.name,
        checked: item.status === 'connected',
        busy: pending,
        disabled: switchDisabled,
        t,
        onChange: () => void runtime.toggleServer(item),
      }),
    ]),
  ])
}

function panelGroupTitle(group, depth, t) {
  if (depth > 0 && group.includes('/')) return group.split('/').at(-1) ?? group

  return mcpBucketLabel(group, t)
}

function panelNodeDraggable(runtime) {
  const at = runtime.state

  return !at.prefsLoading && at.mcp.mutating === 0 && at.mcp.bulk?.status !== 'running'
}

function panelServerBadge(ui, t, cjk) {
  return ui.box(
    {
      key: 'server-badge',
      px: 5,
      py: 1,
      border: 'border-weak',
      borderWidth: 1,
      radius: 5,
      center: true,
      shrink: false,
    },
    [
      ui.text(t('Server'), {
        key: 'text',
        size: cjk ? 9 : 10,
        color: 'text-weak',
      }),
    ],
  )
}

function panelGripDots(ui) {
  const dot = (key) =>
    ui.box({
      key,
      w: 2,
      h: 2,
      radius: 1,
      fill: 'text-weak',
    })

  return ui.col({ key: 'grip', gap: 2, align: 'center' }, [
    ui.row({ key: 'row-0', gap: 2, align: 'center' }, [dot('a'), dot('b')]),
    ui.row({ key: 'row-1', gap: 2, align: 'center' }, [dot('c'), dot('d')]),
    ui.row({ key: 'row-2', gap: 2, align: 'center' }, [dot('e'), dot('f')]),
  ])
}

function panelDragGrip(view, ui, runtime, node) {
  if (!node.custom || typeof ui.dragItem !== 'function') return null

  return ui.dragItem(
    {
      key: 'drag',
      group: 'mcp-groups',
      data: node.path,
      label: node.bucket?.name ?? node.path,
      disabled: !panelNodeDraggable(runtime),
      cursor: 'grab',
      shrink: false,
      pin: { left: -14, top: 0 },
      onDragStart: view.Handler(() => runtime.setDragging?.(true)),
      onDragEnd: view.Handler(() => runtime.setDragging?.(false)),
    },
    [
      ui.box({ key: 'handle', w: 18, h: 24, center: true, shrink: false, revealOnHover: true, cursor: 'grab' }, [
        panelGripDots(ui),
      ]),
    ],
  )
}

function panelCollapseButton(view, ui, runtime, collapseKey, label) {
  const t = runtime.t
  const collapsed = Array.isArray(runtime.state.collapsedGroups) && runtime.state.collapsedGroups.includes(collapseKey)
  const text = t(collapsed ? 'Expand {{group}}' : 'Collapse {{group}}', { group: label })

  return ui.iconButton({
    key: 'collapse',
    icon: collapsed ? 'chevron-right' : 'chevron-down',
    label: text,
    help: text,
    size: 'small',
    variant: 'ghost-muted',
    onPress: view.Handler(() => runtime.toggleGroupCollapsed(collapseKey)),
  })
}

function wrapPanelDropZone(view, ui, runtime, node, content) {
  if (!node.custom || typeof ui.dropZone !== 'function') return content

  return ui.dropZone(
    {
      key: ['drop-group', node.path].join('-'),
      group: 'mcp-groups',
      disabled: !panelNodeDraggable(runtime),
      onDrop: view.Handler((event) => {
        void runtime.reorderGroup(event?.data, node.path, event?.placement ?? 'after')
      }),
    },
    [content],
  )
}

function panelCollapseKey(node, group) {
  if (node.kind === 'server') return ['server', node.path].join(':')

  if (node.custom) return node.path

  return ['bucket', group].join(':')
}

function renderGroupNode(view, ui, runtime, node, depth = 0) {
  if (!node.bucket) {
    const cjk = runtime.isCjk?.()
    const t = runtime.t
    const collapseKey = panelCollapseKey(node, node.name)
    const collapsed =
      Array.isArray(runtime.state.collapsedGroups) && runtime.state.collapsedGroups.includes(collapseKey)
    const heading = ui.row(
      { key: 'heading', gap: 6, align: 'center', hoverGroup: true },
      [
        panelDragGrip(view, ui, runtime, node),
        panelCollapseButton(view, ui, runtime, collapseKey, node.name),
        ui.row(
          { key: 'title-row', gap: 6, align: 'center', grow: 1, minW: 0 },
          [
            ui.text(`${node.name} ${node.count}`, {
              key: 'title',
              size: cjk ? 11 : 12,
              weight: 'semibold',
              color: 'text-weak',
              minW: 0,
            }),
            node.kind === 'server' ? panelServerBadge(ui, t, cjk) : null,
          ].filter(Boolean),
        ),
      ].filter(Boolean),
    )
    const content = ui.col({ key: `group-folder-${node.path}`, gap: 2, ...(depth > 0 && { pl: 12 }) }, [
      heading,
      ...(collapsed ? [] : node.children.map((child) => renderGroupNode(view, ui, runtime, child, depth + 1))),
    ])

    return wrapPanelDropZone(view, ui, runtime, node, content)
  }

  return renderGroup(view, ui, runtime, node, depth)
}

function renderGroup(view, ui, runtime, node, depth = 0) {
  const at = runtime.state
  const t = runtime.t
  const group = node.bucket.name
  const buckets = node.bucket
  const full = buckets.allItems
  const action = mcpGroupToggleAction(full)
  const bulkBusy = at.mcp.bulk?.status === 'running' && at.mcp.bulk.group === group
  const busy = bulkBusy || full.some((item) => at.mcp.pending.has(item.name))
  const disabled = busy || !at.prefs || at.prefsLoading || at.mcp.mutating > 0 || !action || !runtime.canWrite()
  const checked = mcpGroupStatus(full, busy) === 'connected'
  const title = panelGroupTitle(group, depth, t)
  const collapseKey = panelCollapseKey(node, group)
  const collapsed = Array.isArray(runtime.state.collapsedGroups) && runtime.state.collapsedGroups.includes(collapseKey)
  const heading = ui.row(
    { key: 'heading', gap: 6, align: 'center', justify: 'between', hoverGroup: true },
    [
      panelDragGrip(view, ui, runtime, node),
      panelCollapseButton(view, ui, runtime, collapseKey, title),
      ui.row(
        { key: 'title-row', gap: 6, align: 'center', grow: 1, minW: 0 },
        [
          ui.text(`${title} ${full.length}`, {
            key: 'title',
            size: runtime.isCjk?.() ? 11 : 12,
            weight: 'semibold',
            color: 'text-strong',
            minW: 0,
          }),
          node.kind === 'server' ? panelServerBadge(ui, t, runtime.isCjk?.()) : null,
        ].filter(Boolean),
      ),
      pendingSwitch(view, ui, {
        key: 'switch',
        label: t('{{group}} MCP group', { group: mcpBucketLabel(group, t) }),
        checked,
        busy,
        disabled: disabled || !action,
        t,
        onChange: () => void runtime.toggleGroup(group, full),
      }),
    ].filter(Boolean),
  )
  const content = ui.col(
    { key: group, gap: 2, ...(depth > 0 && { pl: 12 }) },
    [
      heading,
      collapsed
        ? null
        : ui.col(
            { key: 'rows', gap: 1, pl: 10 },
            buckets.visibleItems.map((item) => renderRow(view, ui, runtime, item)),
          ),
      ...(collapsed ? [] : node.children.map((child) => renderGroupNode(view, ui, runtime, child, depth + 1))),
    ].filter(Boolean),
  )

  return wrapPanelDropZone(view, ui, runtime, node, content)
}

function errorNotice(view, ui, key, message, label, onAction) {
  return ui.col(
    {
      key,
      w: 'full',
      pad: 8,
      gap: 6,
      fill: 'status-danger-bg',
      border: 'status-danger',
      borderWidth: 1,
      radius: 8,
    },
    [
      ui.text(message, { role: 'alert', color: 'status-danger-strong', size: 12 }),
      ui.row({ key: 'actions', justify: 'start' }, [
        ui.button({
          key: 'retry',
          size: 'small',
          text: label,
          onPress: view.Handler(onAction),
        }),
      ]),
    ],
  )
}

function renderBody(view, ui, runtime) {
  const at = runtime.state
  const t = runtime.t
  const mcp = at.mcp
  const panel = runtime.panelView()
  const hasFilter = runtime.editors.filter.Text().trim().length > 0
  const groupNodes =
    panel.groupTree ??
    panel.buckets.map((bucket) => ({
      name: bucket.name,
      path: bucket.path ?? bucket.name,
      bucket,
      children: [],
      count: bucket.allItems.length,
      custom: bucket.kind === 'custom',
      kind: bucket.kind,
      parentPath: '',
    }))

  return ui.col({ key: 'body', gap: runtime.isCjk?.() ? 14 : 12, w: 'full' }, [
    runtime.canWrite()
      ? null
      : ui.text(t('Some MCP actions are unavailable on this server.'), {
          role: 'status',
          color: 'text-weak',
          size: 12,
        }),
    ui.field({
      key: 'filter',
      editor: runtime.editors.filter,
      label: t('Search MCP'),
      placeholder: t('Search MCP servers or groups'),
      size: 'small',
      icon: 'magnifying-glass',
      clearable: runtime.editors.filter.Text().length > 0,
      w: 'full',
    }),
    runtime.folderPath()
      ? ui.text(t('Applies to this folder only.'), {
          key: 'scope-hint',
          size: 11,
          color: 'text-weak',
          wrap: true,
          ...(runtime.isCjk?.() && { lineHeight: 16 }),
        })
      : null,
    mcp.error ? errorNotice(view, ui, 'error', mcp.error, t('Retry'), () => void runtime.refreshAll()) : null,
    mcp.bulk?.status === 'error'
      ? errorNotice(
          view,
          ui,
          'bulk-error',
          t('{{completed}} of {{total}} servers updated', {
            completed: mcp.bulk.completed,
            total: mcp.bulk.total,
          }),
          t('Retry failed servers'),
          () => void runtime.retryBulk(),
        )
      : null,
    panel.buckets.length === 0
      ? ui.col({ key: 'empty', py: 8 }, [
          ui.text(t(hasFilter ? 'No matching MCP servers.' : 'No MCP servers configured.'), {
            color: 'text-weak',
            size: 12,
          }),
        ])
      : ui.col(
          { key: 'groups', gap: runtime.isCjk?.() ? 16 : 14 },
          groupNodes.map((node) => renderGroupNode(view, ui, runtime, node)),
        ),
  ])
}

// Drop zones must be rebuilt on every surface render: Rune prunes registrations that sit behind
// a cached view.Memo subtree, which would silently disable live drag-and-drop.
function renderPanel(view, runtime, ui) {
  return (() => {
    const at = runtime.state
    const t = runtime.t
    const mcp = at.mcp
    const prefs = at.prefs
    let body

    if (!at.target) body = ui.text(t('Open a session to manage MCP servers.'), { role: 'status', color: 'text-weak' })
    else if (at.prefsError)
      body = errorNotice(view, ui, 'prefs-error', at.prefsError, t('Retry'), () => void runtime.refreshAll())
    else if ((mcp.loading && !mcp.loadedKey) || (at.prefsLoading && !prefs))
      body = ui.row({ key: 'loading', gap: 8, align: 'center' }, [
        ui.loader({ key: 'loader', size: 14 }),
        ui.text(t('Loading MCP…'), { role: 'status', color: 'text-weak' }),
      ])
    else body = renderBody(view, ui, runtime)

    return ui.col({ key: 'panel', w: 'full', h: 'full', fill: 'bg-base' }, [
      ui.col({ key: 'header', px: 12, pt: 8, pb: 4, gap: runtime.isCjk?.() ? 6 : 4, w: 'full' }, [
        ui.row({ key: 'top', gap: 4, align: 'center', justify: 'between' }, [
          ui.text(t('MCP'), { weight: 'semibold', size: runtime.isCjk?.() ? 12 : 13 }),
          ui.row({ key: 'actions', gap: 4, align: 'center' }, [
            prefs
              ? presetTrigger(view, ui, runtime, matchingMcpPreset(mcp.items, prefs.mcpPresets) ?? t('Preset'))
              : null,
            iconAction(view, ui, {
              key: 'refresh',
              icon: 'refresh',
              label: t('Refresh MCP'),
              loading: mcp.loading,
              onPress: () => void runtime.refreshAll(),
            }),
            iconAction(view, ui, {
              key: 'settings',
              icon: 'settings-gear',
              label: t('MCP settings'),
              onPress: () => runtime.openSettings(),
            }),
          ]),
        ]),
      ]),
      ui.col({ key: 'content', grow: 1, minH: 0, scrollY: true, px: 12, pb: 12 }, [body]),
    ])
  })()
}

module.exports = { renderPanel }
