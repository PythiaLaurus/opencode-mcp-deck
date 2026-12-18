const labels = {
  connect: 'Connect',
  disconnect: 'Disconnect',
  missing: 'Server absent',
  unavailable: 'Unavailable',
  unchanged: 'Unchanged',
}

function previewGroup(change) {
  if (change === 'connect' || change === 'disconnect') return 'Changes'

  return change === 'missing' || change === 'unavailable' ? 'Skipped' : 'Unchanged'
}

function deskNotice(ui, key, title, text, error = false) {
  return ui.box(
    {
      key,
      pad: 10,
      gap: 4,
      fill: error ? 'status-danger-bg' : 'surface-1',
      border: error ? 'status-danger' : 'border-weak',
      borderWidth: 1,
      radius: 8,
    },
    [
      ui.text(title, { size: 12, weight: 'semibold', color: error ? 'status-danger-strong' : 'text-strong' }),
      ui.text(text, { size: 12, color: error ? 'status-danger-strong' : 'text-weak' }),
    ],
  )
}

function renderReviewRows(ui, preview) {
  const sections = []

  for (const title of ['Changes', 'Skipped', 'Unchanged']) {
    const rows = preview.rows.filter((row) => previewGroup(row.change) === title)

    if (rows.length === 0) continue

    sections.push(ui.text(title, { key: `title-${title}`, size: 12, weight: 'semibold', color: 'text-strong' }))
    for (const row of rows) {
      let description

      if (row.change === 'missing') description = 'Not present on this server. No connection action will run.'
      else if (row.change === 'unavailable') description = 'The current host state does not allow this action.'

      const control = ui.text(labels[row.change] ?? row.change, {
        size: 12,
        color: row.change === 'connect' || row.change === 'disconnect' ? 'text-base' : 'text-muted',
      })

      sections.push(
        ui.settingsRow(
          { key: row.name, id: `mcp-deck-preview-${row.name}`, title: row.name, ...(description && { description }) },
          control,
        ),
      )
    }
  }

  return sections
}

function renderInfoDialog(view, runtime, ui) {
  return view.Memo('mcp-info-dialog', runtime.version(), () => {
    const info = runtime.state.dialog.info

    return ui.col({ key: 'info', gap: 12, w: 'full', h: 'full', minH: 0 }, [
      ui.dialogHeader({ key: 'header', title: `MCP · ${info.name}`, description: `Status: ${info.status}` }),
      ui.col({ key: 'body', grow: 1, minH: 0, scrollY: true, gap: 8 }, [
        ui.text(info.error || 'The server supplied no additional error details.', {
          size: 12,
          color: 'text-base',
        }),
      ]),
      ui.row({ key: 'actions', justify: 'end' }, [
        ui.button({
          key: 'close',
          size: 'small',
          text: 'Close',
          onPress: view.Handler(() => runtime.closeDialog()),
        }),
      ]),
    ])
  })
}

function renderPresetMenu(view, runtime, ui) {
  const query = runtime.editors.presetFilter.Text().toLocaleLowerCase()
  const names = Object.keys(runtime.state.prefs?.mcpPresets ?? {})
    .sort((a, b) => a.localeCompare(b))
    .filter((name) => name.toLocaleLowerCase().includes(query))

  return ui.col({ key: 'menu', gap: 12, w: 'full', h: 'full', minH: 0 }, [
    ui.dialogHeader({
      key: 'header',
      title: 'MCP presets',
      description: 'Preview a preset before applying it to the current server and scope.',
    }),
    ui.field({
      key: 'filter',
      editor: runtime.editors.presetFilter,
      label: 'Filter MCP presets',
      placeholder: 'Filter presets',
      size: 'small',
      icon: 'magnifying-glass',
      clearable: query.length > 0,
    }),
    ui.col(
      { key: 'names', grow: 1, minH: 0, gap: 4, scrollY: true },
      names.length > 0
        ? names.map((name) =>
            ui.button({
              key: name,
              variant: 'ghost',
              size: 'small',
              text: name,
              onPress: view.Handler(() => runtime.previewPreset(name)),
            }),
          )
        : [ui.text('No matching saved presets.', { size: 12, color: 'text-weak' })],
    ),
    ui.row({ key: 'actions', justify: 'end' }, [
      ui.button({
        key: 'cancel',
        size: 'small',
        text: 'Cancel',
        onPress: view.Handler(() => runtime.closeDialog()),
      }),
    ]),
  ])
}

function renderPresetPreview(view, runtime, ui) {
  const info = runtime.presetDialogState()
  const dialog = info.dialog
  const persistent = Boolean(runtime.state.prefs?.persistMcp)
  const blocked = info.blocked || dialog.error
  const preview = info.preview

  return ui.col({ key: 'preview', gap: 12, w: 'full', h: 'full', minH: 0 }, [
    ui.dialogHeader({
      key: 'header',
      title: `MCP preview: ${dialog.name}`,
      description: `Scope: ${runtime.state.target?.scopeKey ?? 'global'}`,
    }),
    deskNotice(
      ui,
      'notice',
      persistent ? 'Connection states will be remembered' : 'Connection states are temporary',
      persistent
        ? 'Desired states will be remembered for this scope, including unavailable servers.'
        : 'MCP persistence is off; desired states will not be saved.',
    ),
    blocked ? deskNotice(ui, 'blocked', 'Review required', blocked, true) : null,
    ui.col({ key: 'body', grow: 1, minH: 0, scrollY: true, gap: 8 }, preview ? renderReviewRows(ui, preview) : []),
    ui.row({ key: 'actions', justify: 'end', gap: 8 }, [
      ui.button({
        key: 'back',
        size: 'small',
        text: 'Back',
        onPress: view.Handler(() => runtime.presetBackToMenu()),
      }),
      ui.button({
        key: 'refresh',
        size: 'small',
        text: 'Refresh',
        onPress: view.Handler(() => runtime.refreshAll()),
      }),
      ui.button({
        key: 'apply',
        size: 'small',
        variant: 'contrast',
        text: 'Apply',
        loading: dialog.busy,
        disabled: Boolean(blocked) || dialog.busy || !preview,
        onPress: view.Handler(() => runtime.applyPresetPreview()),
      }),
    ]),
  ])
}

function renderPresetDialog(view, runtime, ui) {
  return view.Memo('mcp-preset-dialog', runtime.version(), () =>
    runtime.state.dialog.preset.mode === 'preview'
      ? renderPresetPreview(view, runtime, ui)
      : renderPresetMenu(view, runtime, ui),
  )
}

module.exports = { renderInfoDialog, renderPresetDialog }
