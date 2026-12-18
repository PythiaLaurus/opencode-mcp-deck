const {
  matchingMcpPreset,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpStatusLabel,
  mcpToggleAction,
} = require('./mcp-logic')
const { bookmarkAction, iconAction, pendingSwitch } = require('./ui-helpers')

function renderRow(view, ui, runtime, item) {
  const at = runtime.state
  const pending = at.mcp.pending.has(item.name)
  const error = item.error || at.mcp.actionErrors[item.name] || ''
  const action = mcpToggleAction(item.status)
  const switchDisabled = !runtime.canWrite() || !action || at.mcp.mutating > 0 || pending
  const favorites = at.prefs?.favoriteMcpServers ?? []
  const favorite = favorites.includes(item.name)
  const favoritePending = at.mcp.favoritePending?.has(item.name) ?? false
  const exceptional = !['connected', 'disabled'].includes(item.status)
  const showInfo = Boolean(error) || exceptional
  const statusText = exceptional ? mcpStatusLabel(item.status) : ''

  return ui.row({ key: item.name, hoverGroup: true, gap: 4, align: 'start', py: 3 }, [
    ui.box({ key: 'bookmark', w: 24, shrink: false, ...(!favorite && { revealOnHover: true }) }, [
      bookmarkAction(view, ui, {
        key: 'favorite',
        name: item.name,
        favorite,
        loading: favoritePending,
        disabled: !at.prefs || at.prefsLoading || favoritePending,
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
          label: `Information about ${item.name}`,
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
        onChange: () => void runtime.toggleServer(item),
      }),
    ]),
  ])
}

function renderGroup(view, ui, runtime, group, buckets) {
  const at = runtime.state
  const full = buckets.allItems
  const action = mcpGroupToggleAction(full)
  const bulkBusy = at.mcp.bulk?.status === 'running' && at.mcp.bulk.group === group
  const busy = bulkBusy || full.some((item) => at.mcp.pending.has(item.name))
  const disabled = busy || at.mcp.mutating > 0 || !action || !runtime.canWrite()
  const checked = mcpGroupStatus(full, busy) === 'connected'

  return ui.col({ key: group, gap: 4 }, [
    ui.row({ key: 'heading', gap: 6, align: 'center', justify: 'between' }, [
      ui.text(`${group} ${full.length}`, {
        key: 'title',
        size: 12,
        weight: 'semibold',
        color: 'text-strong',
        grow: 1,
        minW: 0,
      }),
      pendingSwitch(view, ui, {
        key: 'switch',
        label: `${group} MCP group`,
        checked,
        busy,
        disabled: disabled || !action,
        onChange: () => void runtime.toggleGroup(group, full),
      }),
    ]),
    ui.col(
      { key: 'rows', gap: 2, pl: 10 },
      buckets.visibleItems.map((item) => renderRow(view, ui, runtime, item)),
    ),
  ])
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
  const mcp = at.mcp
  const panel = runtime.panelView()
  const hasFilter = runtime.editors.filter.Text().trim().length > 0

  return ui.col({ key: 'body', gap: 12, w: 'full' }, [
    runtime.canWrite()
      ? null
      : ui.text('Some MCP actions are unavailable on this server.', {
          role: 'status',
          color: 'text-weak',
          size: 12,
        }),
    ui.field({
      key: 'filter',
      editor: runtime.editors.filter,
      label: 'Filter MCP',
      placeholder: 'Filter servers and groups',
      size: 'small',
      icon: 'magnifying-glass',
      clearable: runtime.editors.filter.Text().length > 0,
      w: 'full',
    }),
    mcp.error ? errorNotice(view, ui, 'error', mcp.error, 'Retry', () => void runtime.refreshAll()) : null,
    mcp.bulk?.status === 'error'
      ? errorNotice(
          view,
          ui,
          'bulk-error',
          `${mcp.bulk.completed} of ${mcp.bulk.total} servers updated`,
          'Retry failed servers',
          () => void runtime.retryBulk(),
        )
      : null,
    panel.buckets.length === 0
      ? ui.col({ key: 'empty', py: 8 }, [
          ui.text(hasFilter ? 'No matching MCP servers.' : 'No MCP servers configured.', {
            color: 'text-weak',
            size: 12,
          }),
        ])
      : ui.col(
          { key: 'groups', gap: 12 },
          panel.buckets.map((group) => renderGroup(view, ui, runtime, group.name, group)),
        ),
    panel.canToggle
      ? ui.button({
          key: 'show-more',
          size: 'small',
          variant: 'ghost',
          text: panel.expanded ? 'Show less' : `Show ${panel.hiddenCount} more`,
          onPress: view.Handler(() => runtime.toggleShowAll(panel.showKey)),
        })
      : null,
  ])
}

function renderPanel(view, runtime, ui) {
  return view.Memo('mcp-panel', runtime.version(), () => {
    const at = runtime.state
    const mcp = at.mcp
    const prefs = at.prefs
    let body

    if (!at.target) body = ui.text('Open a session to manage MCP servers.', { role: 'status', color: 'text-weak' })
    else if (mcp.loading && !mcp.loadedKey)
      body = ui.row({ key: 'loading', gap: 8, align: 'center' }, [
        ui.loader({ key: 'loader', size: 14 }),
        ui.text('Loading MCP…', { role: 'status', color: 'text-weak' }),
      ])
    else body = renderBody(view, ui, runtime)

    return ui.col({ key: 'panel', w: 'full', h: 'full', fill: 'bg-base' }, [
      ui.row({ key: 'header', px: 12, pt: 8, pb: 4, gap: 4, align: 'center', justify: 'between' }, [
        ui.text('MCP', { weight: 'semibold', size: 13 }),
        ui.row({ key: 'actions', gap: 4, align: 'center' }, [
          prefs
            ? ui.button({
                key: 'preset',
                size: 'small',
                variant: 'ghost',
                text: matchingMcpPreset(mcp.items, prefs.mcpPresets) ?? 'Preset',
                onPress: view.Handler(() => runtime.openPresets()),
              })
            : null,
          iconAction(view, ui, {
            key: 'refresh',
            icon: 'refresh',
            label: 'Refresh MCP',
            loading: mcp.loading,
            onPress: () => void runtime.refreshAll(),
          }),
          iconAction(view, ui, {
            key: 'settings',
            icon: 'settings-gear',
            label: 'MCP settings',
            onPress: () => runtime.openSettings(),
          }),
        ]),
      ]),
      ui.col({ key: 'content', grow: 1, minH: 0, scrollY: true, px: 12, pb: 12 }, [body]),
    ])
  })
}

module.exports = { renderPanel }
