const {
  countBadge,
  headingStyle,
  groupContents,
  groupDrop,
  groupGap,
  dropWarning,
  undoButton,
  groupGrip,
  rowDrop,
  rowGrip,
  serverBadge,
} = require('./group-controls')
const { matchingMcpPreset, mcpBucketLabel, mcpStatusLabel, panelSwitch, panelGroupAction } = require('./mcp-logic')
const { iconAction, pendingSwitch, searchField } = require('./ui-helpers')

function rowStatus(view, ui, runtime, item, result, error, disabled) {
  const { state, t } = runtime
  const target = state.target
  const showInfo = result !== 'pending' && Boolean(error || result)
  const danger = 'status-danger-strong'
  const retry = result === 'failed' || result === 'disconnect_failed'

  return ui.row({ key: 'status', gap: 2, align: 'center', shrink: false }, [
    ui.box({ key: 'info-slot', w: 24, h: 24, center: true, shrink: false, opacity: showInfo ? 1 : 0 }, [
      iconAction(view, ui, {
        key: 'info',
        icon: 'info',
        color: danger,
        label: t('Information about {{name}}', { name: item.name }),
        disabled: !showInfo,
        onPress: () => runtime.openInfo({ ...item, status: result || item.status, error }),
      }),
    ]),
    result
      ? ui.text(mcpStatusLabel(result, t), {
          key: 'message',
          wrap: true,
          maxW: 100,
          size: 11,
          lineHeight: 16,
          color: result === 'pending' ? 'text-weak' : danger,
        })
      : null,
    retry
      ? ui.box(
          {
            key: 'retry-slot',
            w: 24,
            h: 24,
            center: true,
            onHover: view.Handler((event) => runtime.hoverRetry(item.name, event.entered)),
          },
          [
            ui.iconButton({
              key: 'retry',
              icon: 'refresh',
              size: 'small',
              variant: 'ghost-muted',
              color: danger,
              disabled,
              label: t('Retry {{name}}', { name: item.name }),
              help: t('Click to retry'),
              helpOpen: !disabled && state.mcp.hoveredRetry === item.name,
              onPress: view.Handler(() => void runtime.retryServer(target, item.name, result)),
            }),
          ],
        )
      : null,
  ])
}

function renderRow(view, ui, runtime, item, node) {
  const at = runtime.state
  const t = runtime.t
  const pending = at.mcp.pending.has(item.name)
  const actionError = Object.hasOwn(at.mcp.actionErrors, item.name) ? at.mcp.actionErrors[item.name] : ''
  const error = item.error || actionError || ''
  const { action, checked, result } = panelSwitch(at, item)
  const switchDisabled =
    !runtime.canWrite() || !at.prefs || at.prefsLoading || !action || at.mcp.saving || at.mcp.mutating > 0 || pending
  const serverKey = runtime.canonicalServerId ? runtime.canonicalServerId(at.target?.serverId) : at.target?.serverId
  const row = ui.row(
    { key: item.name, w: 'full', hoverGroup: true, gap: 4, align: 'center', py: 2, pl: 18 },
    [
      serverKey ? rowGrip(view, ui, runtime, serverKey, item.name) : null,
      ui.row({ key: 'line', grow: 1, shrink: true, minW: 0, gap: 8, align: 'center', justify: 'between' }, [
        ui.col({ key: 'copy', gap: 1, grow: 1, shrink: true, minW: 0 }, [
          ui.text(item.name, { wrap: true, size: 12, color: 'text-base' }),
          item.title && item.title !== item.name
            ? ui.text(item.title, { wrap: true, size: 11, color: 'text-muted' })
            : null,
        ]),
        rowStatus(view, ui, runtime, item, result, error, switchDisabled),
        pendingSwitch(view, ui, {
          key: 'switch',
          label: item.name,
          checked,
          disabled: switchDisabled,
          t,
          onChange: () => void runtime.toggleServer(item),
        }),
      ]),
    ].filter(Boolean),
  )

  return serverKey ? rowDrop(view, ui, runtime, serverKey, item.name, node, row) : row
}

function panelGroupTitle(group, depth, t) {
  if (depth > 0 && group.includes('/')) return group.split('/').at(-1) ?? group

  return mcpBucketLabel(group, t)
}

function panelDragGrip(view, ui, runtime, node) {
  return node.custom || node.kind === 'server' ? groupGrip(view, ui, runtime, node) : null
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

function panelCollapseKey(node, group) {
  if (node.custom || node.kind === 'server') return node.path

  return ['bucket', group].join(':')
}

function groupSlot(view, ui, runtime, node, depth, gap) {
  if (node.notice) {
    const label = runtime.t('{{group}} hidden from sidebar', { group: node.notice })

    return [
      ui.box({ key: `hidden-${node.path}`, mt: gap, pl: depth ? 36 : 8, py: 5, w: 'full' }, [
        ui.text(label, {
          key: 'hidden-group',
          size: 11,
          color: 'text-weak',
          minW: 0,
          shrink: true,
          truncate: true,
          noWrap: true,
          role: 'status',
        }),
      ]),
    ]
  }

  return [groupGap(view, ui, runtime, node, gap), renderGroupNode(view, ui, runtime, node, depth)]
}

function renderGroupNode(view, ui, runtime, node, depth) {
  const at = runtime.state
  const t = runtime.t
  const group = node.bucket?.name ?? node.path
  const buckets = node.bucket
  const full = node.members ?? buckets?.allItems ?? []
  const action = panelGroupAction(at, full)
  const bulkBusy = at.mcp.bulk?.status === 'running' && at.mcp.bulk.group === group
  const busy = bulkBusy || full.some((item) => at.mcp.pending.has(item.name))
  const disabled =
    busy || !at.prefs || at.prefsLoading || at.mcp.saving || at.mcp.mutating > 0 || !action || !runtime.canWrite()
  const checked = action === 'disconnect'
  const title = !node.bucket || node.custom || node.kind === 'server' ? node.name : panelGroupTitle(group, depth, t)
  const collapseKey = panelCollapseKey(node, group)
  const collapsed = Array.isArray(runtime.state.collapsedGroups) && runtime.state.collapsedGroups.includes(collapseKey)
  const heading = ui.row(
    {
      key: 'heading',
      ...headingStyle(runtime, node),
      w: 'full',
      pb: 2,
      gap: 2,
      align: 'center',
      justify: 'between',
      hoverGroup: true,
    },
    [
      panelDragGrip(view, ui, runtime, node),
      panelCollapseButton(view, ui, runtime, collapseKey, title),
      ui.row(
        { key: 'title-row', gap: 6, align: 'center', grow: 1, minW: 0 },
        [
          ui.text(title, {
            key: 'title',
            wrap: true,
            shrink: true,
            size: runtime.isCjk?.() ? 11 : 12,
            weight: 'semibold',
            color: 'text-strong',
            minW: 0,
          }),
          countBadge(ui, node.count ?? full.length, runtime.isCjk?.()),
          node.kind === 'server' ? serverBadge(ui, t, runtime.isCjk?.()) : null,
        ].filter(Boolean),
      ),
      dropWarning(ui, runtime, node.path),
      full.length > 0 &&
        pendingSwitch(view, ui, {
          key: 'switch',
          label:
            node.children.length > 0
              ? t('{{group}} and all subgroups', { group: title })
              : t('{{group}} MCP group', { group: mcpBucketLabel(group, t) }),
          checked,
          disabled: disabled || !action,
          t,
          onChange: () => void runtime.toggleGroup(group, full, title),
        }),
    ].filter(Boolean),
  )

  return ui.col(
    {
      key: buckets ? (node.path ?? group) : `group-folder-${node.path}`,
      gap: 0,
      w: 'full',
      ...(depth > 0 && { pl: 28 }),
    },
    [
      node.custom || node.kind === 'server' ? groupDrop(view, ui, runtime, node, heading) : heading,
      ...(collapsed
        ? []
        : groupContents(
            runtime,
            node,
            (items, start) =>
              ui.col(
                { key: start ? `rows-${start}` : 'rows', gap: 0, w: 'full' },
                items.map((item) => renderRow(view, ui, runtime, item, node)),
              ),
            (child) => groupSlot(view, ui, runtime, child, depth + 1, 6),
          )),
    ].filter(Boolean),
  )
}

function errorNotice(view, ui, key, message, label, onAction, disabled = false) {
  return ui.col(
    {
      key,
      w: 'full',
      mt: 10,
      pad: 8,
      gap: 6,
      fill: 'status-danger-bg',
      border: 'status-danger',
      borderWidth: 1,
      radius: 8,
    },
    [
      ui.text(message, { wrap: true, role: 'alert', color: 'status-danger-strong', size: 12 }),
      ui.row({ key: 'actions', justify: 'start' }, [
        ui.button({
          key: 'retry',
          size: 'small',
          text: label,
          disabled,
          onPress: view.Handler(onAction),
        }),
      ]),
    ],
  )
}

function renderBody(view, ui, runtime, width) {
  const at = runtime.state
  const t = runtime.t
  const mcp = at.mcp
  const panel = runtime.panelView()
  const hasFilter = runtime.editors.filter.Text().trim().length > 0
  const gap = runtime.isCjk?.() ? 16 : 14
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

  const lastGroup = groupNodes.findLast((node) => !node.notice)

  return ui.col({ key: 'body', gap: 0, w: 'full' }, [
    runtime.canWrite()
      ? null
      : ui.text(t('Some MCP actions are unavailable on this server.'), {
          role: 'status',
          color: 'text-weak',
          size: 12,
        }),
    searchField(ui, runtime, 'filter', runtime.editors.filter, runtime.folderName(), width),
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
          !runtime.canWrite() || !at.prefs || at.prefsLoading || mcp.saving || mcp.mutating > 0,
        )
      : null,
    groupNodes.length === 0
      ? ui.col({ key: 'empty', py: 8, mt: 8 }, [
          ui.text(t(hasFilter ? 'No matching MCP servers.' : 'No MCP servers configured.'), {
            color: 'text-weak',
            size: 12,
          }),
        ])
      : ui.col(
          { key: 'groups', w: 'full', gap: 0 },
          [
            ...groupNodes.flatMap((node) => groupSlot(view, ui, runtime, node, 0, gap)),
            lastGroup ? groupGap(view, ui, runtime, lastGroup, 32, true) : null,
          ].filter(Boolean),
        ),
  ])
}

// Drop zones must be rebuilt on every surface render: Rune prunes registrations that sit behind
// a cached view.Memo subtree, which would silently disable live drag-and-drop.
function renderPanel(view, runtime, ui, width) {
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
    else body = renderBody(view, ui, runtime, width)

    const canMatchPreset = Boolean(
      at.target &&
      prefs &&
      !at.prefsLoading &&
      mcp.loadedKey &&
      !mcp.loading &&
      !mcp.error &&
      mcp.mutating === 0 &&
      mcp.bulk?.status !== 'running',
    )
    const matchedPreset = canMatchPreset ? matchingMcpPreset(mcp.items, prefs.mcpPresets) : undefined

    return ui.col({ key: 'panel', w: 'full', h: 'full', fill: 'bg-base' }, [
      ui.col({ key: 'header', px: 12, pt: 8, pb: 4, gap: runtime.isCjk?.() ? 6 : 4, w: 'full' }, [
        ui.row({ key: 'top', gap: 4, align: 'center', justify: 'between' }, [
          ui.row(
            { key: 'title', gap: 5, align: 'center', h: 24, grow: 1, minW: 0, shrink: true },
            [
              ui.text(t('MCP'), { shrink: false, weight: 'semibold', size: runtime.isCjk?.() ? 12 : 13 }),
              undoButton(view, ui, runtime, true),
            ].filter(Boolean),
          ),
          ui.row(
            { key: 'actions', gap: 4, align: 'center', shrink: false },
            [
              at.target && prefs
                ? ui.button({
                    key: 'presets',
                    size: 'small',
                    variant: 'ghost-muted',
                    shrink: false,
                    text: t('Presets'),
                    label: t('Browse MCP presets'),
                    help: matchedPreset
                      ? t('Current connections match {{name}}.', { name: matchedPreset })
                      : t('Browse MCP presets'),
                    disabled: at.prefsLoading,
                    onPress: view.Handler(() => runtime.openPresets()),
                  })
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
            ].filter(Boolean),
          ),
        ]),
      ]),
      ui.col({ key: 'content', grow: 1, minH: 0, scrollY: true, px: 12, pb: 12 }, [body]),
    ])
  })()
}

module.exports = { renderPanel }
