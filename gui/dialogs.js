const { mcpStatusHint, mcpStatusLabel } = require('./mcp-logic')

const changeLabels = {
  connect: 'Connect',
  disconnect: 'Disconnect',
  missing: 'Not on server',
  unavailable: 'Unsupported',
  unchanged: 'Unchanged',
}

function previewGroup(change) {
  if (change === 'connect' || change === 'disconnect') return 'Changes'

  return change === 'missing' || change === 'unavailable' ? 'Skipped' : 'Unchanged'
}

function noticeBox(ui, key, title, text, { error = false, tone = 'surface-1' } = {}) {
  return ui.col(
    {
      key,
      w: 'full',
      pad: 10,
      gap: 4,
      fill: error ? 'status-danger-bg' : tone,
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

function renderReviewRow(ui, row, t) {
  let description

  if (row.change === 'missing') description = t('Not configured on this server.')
  else if (row.change === 'unavailable') description = t('This server does not support this action.')

  const control = ui.text(changeLabels[row.change] ? t(changeLabels[row.change]) : row.change, {
    size: 12,
    color: row.change === 'connect' || row.change === 'disconnect' ? 'text-base' : 'text-muted',
  })

  return ui.settingsRow(
    { key: row.name, id: `mcp-deck-preview-${row.name}`, title: row.name, ...(description && { description }) },
    control,
  )
}

function renderReviewRows(ui, preview, t) {
  const sections = []

  for (const title of ['Changes', 'Skipped', 'Unchanged']) {
    const rows = preview.rows.filter((row) => previewGroup(row.change) === title)

    if (rows.length === 0) continue

    sections.push(
      ui.col({ key: `section-${title}`, gap: 6, w: 'full' }, [
        ui.text(t(title), { size: 12, weight: 'semibold', color: 'text-strong' }),
        ui.settingsList(
          { key: 'list', w: 'full' },
          rows.map((row) => renderReviewRow(ui, row, t)),
        ),
      ]),
    )
  }

  return sections
}

function renderInfoDialog(view, runtime, ui) {
  return view.Memo('mcp-info-dialog', runtime.version(), () => {
    const info = runtime.state.dialog.info
    const t = runtime.t

    return ui.col({ key: 'info', gap: 0, w: 'full', minH: 0, shrink: true }, [
      ui.dialogHeader({
        key: 'header',
        title: t('MCP · {{name}}', { name: info.name }),
        description: t('Status: {{status}}', { status: mcpStatusLabel(info.status, t) }),
      }),
      ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: 12, minH: 0, shrink: true, w: 'full' }, [
        ui.col({ key: 'body', maxH: 380, scrollY: true, w: 'full' }, [
          ui.col(
            {
              key: 'details',
              w: 'full',
              pad: 12,
              fill: 'surface-1',
              border: 'border-weak',
              borderWidth: 1,
              radius: 8,
            },
            [
              ui.text(info.error || mcpStatusHint(info.status, t) || t('No additional details were provided.'), {
                size: 12,
                color: info.error ? 'text-base' : 'text-weak',
                mono: Boolean(info.error),
                selectable: Boolean(info.error),
                wrap: true,
              }),
            ],
          ),
        ]),
        ui.row({ key: 'actions', justify: 'end' }, [
          ui.button({
            key: 'close',
            size: 'small',
            text: t('Close'),
            onPress: view.Handler(() => runtime.closeDialog()),
          }),
        ]),
      ]),
    ])
  })
}

function renderPresetMenu(view, runtime, ui) {
  const t = runtime.t
  const rawQuery = runtime.editors.presetFilter.Text()
  const query = rawQuery.toLocaleLowerCase()
  const names = Object.keys(runtime.state.prefs?.mcpPresets ?? {})
    .sort((a, b) => a.localeCompare(b))
    .filter((name) => name.toLocaleLowerCase().includes(query))

  return ui.col({ key: 'menu', gap: 0, w: 'full', minH: 0, shrink: true }, [
    ui.dialogHeader({
      key: 'header',
      title: t('MCP presets'),
      description: t('Shared across all folders. Choose a saved preset to preview.'),
    }),
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: 12, minH: 0, shrink: true, w: 'full' }, [
      ui.field({
        key: 'filter',
        editor: runtime.editors.presetFilter,
        label: t('Filter presets'),
        placeholder: t('Filter presets'),
        size: 'small',
        icon: 'magnifying-glass',
        clearable: query.length > 0,
        w: 'full',
      }),
      ui.col(
        { key: 'names', maxH: 320, scrollY: true, gap: 8, w: 'full' },
        names.length > 0
          ? [
              ui.settingsList(
                { key: 'list', w: 'full' },
                names.map((name) =>
                  ui.settingsRow(
                    { key: name, id: `mcp-deck-preset-option-${name}`, title: name },
                    ui.button({
                      key: 'preview',
                      size: 'small',
                      text: t('Preview'),
                      label: t('Preview {{name}}', { name }),
                      onPress: view.Handler(() => runtime.previewPreset(name)),
                    }),
                  ),
                ),
              ),
            ]
          : [
              ui.col(
                {
                  key: 'empty',
                  w: 'full',
                  pad: 12,
                  fill: 'surface-1',
                  border: 'border-weak',
                  borderWidth: 1,
                  radius: 8,
                },
                [
                  ui.text(t(rawQuery.trim() ? 'No presets match this filter.' : 'No saved presets yet.'), {
                    size: 12,
                    color: 'text-weak',
                  }),
                ],
              ),
            ],
      ),
      ui.row({ key: 'actions', justify: 'end' }, [
        ui.button({
          key: 'cancel',
          size: 'small',
          text: t('Cancel'),
          onPress: view.Handler(() => runtime.closeDialog()),
        }),
      ]),
    ]),
  ])
}

function previewNoticeText(persistent, folder, t) {
  if (!persistent) return t('Changes apply now. Turn on Remember MCP states in Settings to save them for later.')

  return folder
    ? t('Applied states will be remembered for this folder: {{folder}}', { folder })
    : t('Applied states will be remembered for later.')
}

function renderPresetPreview(view, runtime, ui) {
  const t = runtime.t
  const info = runtime.presetDialogState()
  const dialog = info.dialog
  const persistent = Boolean(runtime.state.prefs?.persistMcp)
  const blocked = info.blocked || dialog.error
  const preview = info.preview
  const folder = runtime.folderPath?.() || runtime.state.target?.directory || ''
  const noticeText = previewNoticeText(persistent, folder, t)

  return ui.col({ key: 'preview', gap: 0, w: 'full', minH: 0, shrink: true }, [
    ui.dialogHeader({
      key: 'header',
      title: t('MCP preview: {{name}}', { name: dialog.name }),
      description: t('Review changes before applying.'),
    }),
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: 12, minH: 0, shrink: true, w: 'full' }, [
      noticeBox(
        ui,
        'notice',
        t(persistent ? 'Connection states will be remembered' : 'Connection states will not be saved'),
        noticeText,
      ),
      blocked ? noticeBox(ui, 'blocked', t('Cannot apply yet'), blocked, { error: true }) : null,
      ui.col(
        { key: 'body', maxH: 340, scrollY: true, gap: 10, w: 'full' },
        preview ? renderReviewRows(ui, preview, t) : [],
      ),
      ui.row({ key: 'actions', justify: 'end', gap: 8 }, [
        ui.button({
          key: 'back',
          size: 'small',
          text: t('Back'),
          onPress: view.Handler(() => runtime.presetBackToMenu()),
        }),
        ui.button({
          key: 'refresh',
          size: 'small',
          text: t('Refresh'),
          onPress: view.Handler(() => runtime.refreshAll()),
        }),
        ui.button({
          key: 'apply',
          size: 'small',
          variant: 'contrast',
          text: t('Apply'),
          loading: dialog.busy,
          disabled: Boolean(blocked) || dialog.busy || !preview,
          onPress: view.Handler(() => runtime.applyPresetPreview()),
        }),
      ]),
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
