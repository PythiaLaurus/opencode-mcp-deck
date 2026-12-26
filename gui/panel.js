const {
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
const { mcpBucketLabel, mcpGroupStatus, mcpGroupToggleAction, mcpStatusLabel, mcpToggleAction } = require('./mcp-logic')
const { iconAction, pendingSwitch, searchField, sourceText, touchTarget, groupIndent } = require('./ui-helpers')

function rowText(ui, narrow, key, text, size, color) {
  const props = { wrap: true, size, color }

  return narrow ? sourceText(ui, text, { key, ...props }) : ui.text(text, props)
}

function renderRow(view, ui, runtime, item, node) {
  const at = runtime.state
  const t = runtime.t
  const narrow = runtime.isNarrow?.()
  const pending = at.mcp.pending.has(item.name)
  const error = item.error || at.mcp.actionErrors[item.name] || ''
  const action = mcpToggleAction(item.status)
  const switchDisabled =
    !runtime.canWrite() || !at.prefs || at.prefsLoading || !action || at.mcp.mutating > 0 || pending
  const exceptional = !['connected', 'disabled'].includes(item.status)
  const showInfo = Boolean(error) || exceptional
  const statusText = exceptional ? mcpStatusLabel(item.status, t) : ''

  const serverKey = at.target?.serverId
  const row = ui.row(
    { key: item.name, w: 'full', hoverGroup: true, gap: 4, align: 'center', py: 2, pl: narrow ? 4 : 18 },
    [
      serverKey ? rowGrip(view, ui, runtime, serverKey, item.name) : null,
      ui.row({ key: 'line', grow: 1, shrink: true, minW: 0, gap: 8, align: 'center', justify: 'between' }, [
        ui.col({ key: 'copy', gap: 1, grow: 1, shrink: true, minW: 0 }, [
          rowText(ui, narrow, 'name', item.name, narrow ? 14 : 12, 'text-base'),
          item.title && item.title !== item.name ? rowText(ui, narrow, 'title', item.title, 11, 'text-muted') : null,
          statusText
            ? ui.text(statusText, {
                wrap: true,
                size: 11,
                color: item.status === 'pending' ? 'text-weak' : 'status-danger-strong',
              })
            : null,
        ]),
        narrow && !showInfo
          ? null
          : ui.box({ key: 'info-slot', w: narrow ? 44 : 24, shrink: false, opacity: showInfo ? 1 : 0 }, [
              iconAction(view, ui, {
                narrow: runtime.isNarrow?.(),
                key: 'info',
                icon: 'info',
                label: t('Information about {{name}}', { name: item.name }),
                disabled: !showInfo,
                onPress: () => runtime.openInfo({ ...item, error }),
              }),
            ]),
        pendingSwitch(view, ui, {
          narrow: runtime.isNarrow?.(),
          key: 'switch',
          label: item.name,
          checked: item.status === 'connected',
          busy: pending,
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
    ...touchTarget(runtime.isNarrow?.()),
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
  const groupText = runtime.isNarrow() ? (text, props) => sourceText(ui, text, props) : ui.text
  const group = node.bucket?.name ?? node.path
  const buckets = node.bucket
  const full = node.members ?? buckets?.allItems ?? []
  const action = mcpGroupToggleAction(full)
  const bulkBusy = at.mcp.bulk?.status === 'running' && at.mcp.bulk.group === group
  const busy = bulkBusy || full.some((item) => at.mcp.pending.has(item.name))
  const disabled = busy || !at.prefs || at.prefsLoading || at.mcp.mutating > 0 || !action || !runtime.canWrite()
  const checked = mcpGroupStatus(full, busy) === 'connected'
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
          groupText(`${title} ${node.count ?? full.length}`, {
            key: 'title',
            wrap: true,
            shrink: true,
            size: runtime.isCjk?.() ? 11 : 12,
            weight: 'semibold',
            color: 'text-strong',
            minW: 0,
          }),
          node.kind === 'server' ? serverBadge(ui, t, runtime.isCjk?.()) : null,
        ].filter(Boolean),
      ),
      dropWarning(ui, runtime, node.path),
      full.length > 0 &&
        pendingSwitch(view, ui, {
          narrow: runtime.isNarrow?.(),
          key: 'switch',
          label:
            node.children.length > 0
              ? t('{{group}} and all subgroups', { group: title })
              : t('{{group}} MCP group', { group: mcpBucketLabel(group, t) }),
          checked,
          busy,
          disabled: disabled || !action,
          t,
          onChange: () => void runtime.toggleGroup(group, full),
        }),
    ].filter(Boolean),
  )

  return ui.col(
    {
      key: buckets ? (node.path ?? group) : `group-folder-${node.path}`,
      gap: 0,
      w: 'full',
      ...groupIndent(depth, runtime.isNarrow?.()),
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

function errorNotice(view, ui, key, message, label, onAction) {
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
    searchField(ui, runtime, 'filter', runtime.editors.filter, runtime.folderName()),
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
function renderPanel(view, host, ui, props) {
  // A desktop side panel can be narrower than a phone. Only the drawer and composer menu use touch controls.
  const narrow = props?.placement === 'mobile'
  const runtime = { ...host, isNarrow: () => narrow }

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
        ui.row({ key: 'top', ...(narrow && { wrap: true }), gap: 4, align: 'center', justify: 'between' }, [
          ui.row(
            { key: 'title', gap: 5, align: 'center', h: 24, grow: 1, minW: 0, shrink: true },
            [
              ui.text(t('MCP'), { shrink: false, weight: 'semibold', size: runtime.isCjk?.() ? 12 : 13 }),
              undoButton(view, ui, runtime, true),
            ].filter(Boolean),
          ),
          ui.row({ key: 'actions', gap: 4, align: 'center', shrink: false }, [
            iconAction(view, ui, {
              narrow: runtime.isNarrow?.(),
              key: 'refresh',
              icon: 'refresh',
              label: t('Refresh MCP'),
              loading: mcp.loading,
              onPress: () => void runtime.refreshAll(),
            }),
            iconAction(view, ui, {
              narrow: runtime.isNarrow?.(),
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

function composerPill(runtime, ui) {
  const matches = ({ sessionId, directory }) => {
    const target = runtime.state.target

    return Boolean(runtime.isNarrow() && sessionId && target?.sessionID === sessionId && target.directory === directory)
  }

  return {
    id: 'mcp-deck',
    order: 50,
    show: (props) => (matches(props) ? { label: runtime.t('MCP Deck'), icon: 'mcp' } : null),
    renderMenu: (view, props) =>
      matches(props)
        ? ui.col({ key: 'mcp-menu', w: 'full', h: 320 }, [renderPanel(view, runtime, ui, { placement: 'mobile' })])
        : null,
  }
}

module.exports = { renderPanel, composerPill }
