const { mcpStatusHint, mcpStatusLabel } = require('./mcp-logic')
const { nativeErrorMessage, nativeFieldExplicit, nativeFieldHasValue } = require('./native-config')
const { iconAction, presetTitle, sourceText } = require('./ui-helpers')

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

function noticeBox(ui, key, title, text, { error = false, tone = 'surface-1', cjk = false, action = null } = {}) {
  return ui.col(
    {
      key,
      w: 'full',
      pad: 10,
      gap: cjk ? 6 : 4,
      fill: error ? 'status-danger-bg' : tone,
      border: error ? 'status-danger' : 'border-weak',
      borderWidth: 1,
      radius: 8,
    },
    [
      ui.text(title, {
        wrap: true,
        size: cjk ? 11 : 12,
        weight: 'semibold',
        color: error ? 'status-danger-strong' : 'text-strong',
      }),
      ui.text(text, {
        wrap: true,
        size: cjk ? 11 : 12,
        color: error ? 'status-danger-strong' : 'text-weak',
        ...(cjk && { lineHeight: 16 }),
      }),
      action,
    ].filter(Boolean),
  )
}

function renderReviewRow(ui, row, t, cjk = false) {
  let description

  if (row.change === 'missing') description = t('Not configured on this server.')
  else if (row.change === 'unavailable') description = t('This server does not support this action.')

  const control = ui.text(changeLabels[row.change] ? t(changeLabels[row.change]) : row.change, {
    size: cjk ? 11 : 12,
    color: row.change === 'connect' || row.change === 'disconnect' ? 'text-base' : 'text-muted',
  })

  return ui.settingsRow(
    { key: row.name, id: `mcp-deck-preview-${row.name}`, title: row.name, ...(description && { description }) },
    control,
  )
}

function renderReviewRows(ui, preview, t, cjk = false) {
  const sections = []

  for (const title of ['Changes', 'Skipped', 'Unchanged']) {
    const rows = preview.rows.filter((row) => previewGroup(row.change) === title)

    if (rows.length === 0) continue

    sections.push(
      ui.col({ key: `section-${title}`, gap: cjk ? 8 : 6, w: 'full' }, [
        ui.text(t(title), { size: cjk ? 11 : 12, weight: 'semibold', color: 'text-strong' }),
        ui.settingsList(
          { key: 'list', w: 'full' },
          rows.map((row) => renderReviewRow(ui, row, t, cjk)),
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
    const cjk = Boolean(runtime.isCjk?.())

    return ui.col({ key: 'info', gap: 0, w: 'full', minH: 0, shrink: true }, [
      ui.dialogHeader({
        key: 'header',
        title: t('MCP · {{name}}', { name: info.name }),
        description: t('Status: {{status}}', { status: mcpStatusLabel(info.status, t) }),
      }),
      ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: cjk ? 14 : 12, minH: 0, shrink: true, w: 'full' }, [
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
                size: cjk ? 11 : 12,
                color: info.error ? 'text-base' : 'text-weak',
                mono: Boolean(info.error),
                selectable: Boolean(info.error),
                wrap: true,
                ...(cjk && !info.error && { lineHeight: 16 }),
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
  const cjk = Boolean(runtime.isCjk?.())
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
                    { key: name, id: `mcp-deck-preset-option-${name}`, title: presetTitle(name) },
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
                    size: cjk ? 11 : 12,
                    color: 'text-weak',
                    ...(cjk && { lineHeight: 16 }),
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
  const cjk = Boolean(runtime.isCjk?.())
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
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: cjk ? 14 : 12, minH: 0, shrink: true, w: 'full' }, [
      noticeBox(
        ui,
        'notice',
        t(persistent ? 'Connection states will be remembered' : 'Connection states will not be saved'),
        noticeText,
        { cjk },
      ),
      blocked ? noticeBox(ui, 'blocked', t('Cannot apply yet'), blocked, { error: true, cjk }) : null,
      ui.col(
        { key: 'body', maxH: 340, scrollY: true, gap: cjk ? 12 : 10, w: 'full' },
        preview ? renderReviewRows(ui, preview, t, cjk) : [],
      ),
      ui.row({ key: 'actions', justify: 'end', gap: 8, wrap: true }, [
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
          onPress: view.Handler(() =>
            runtime.refreshPresetPreview ? runtime.refreshPresetPreview() : runtime.refreshAll(false),
          ),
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

function nativeScopeLabel(scope, t) {
  if (scope === 'global') return t('Global config')

  if (scope === 'project') return t('Project config')

  if (scope === 'shared') return t('Shared config')

  return ''
}

function nativeSourceRow(view, ui, runtime, dialog) {
  const t = runtime.t
  const path = dialog.source
  const scopeLabel = nativeScopeLabel(dialog.scope, t)
  const serverName = dialog.serverName || dialog.serverKey || ''
  const text = { size: 12, lineHeight: 17, color: 'text-base', wrap: true }

  return ui.col({ key: 'source', gap: 2, w: 'full' }, [
    ui.row(
      { key: 'meta', gap: 6, align: 'center', w: 'full', wrap: true },
      [
        serverName ? ui.text(serverName, { ...text, key: 'server', weight: 'semibold' }) : null,
        serverName && scopeLabel ? ui.text('·', { ...text, key: 'separator' }) : null,
        scopeLabel ? ui.text(scopeLabel, { ...text, key: 'scope' }) : null,
        path
          ? iconAction(view, ui, {
              key: 'copy-path',
              icon: 'copy',
              label: t('Copy configuration path'),
              onPress: () => runtime.copyPath(path),
            })
          : null,
      ].filter(Boolean),
    ),
    sourceText(ui, path, { ...text, key: 'path', selectable: true }),
  ])
}

function nativeErrorText(errors, t) {
  return [...new Set(errors.map((error) => t(error.message)))].join(' ')
}

function nativeAllowsDefault(field, dialog) {
  const explicit = nativeFieldExplicit(dialog.explicit ?? dialog.original ?? {}, field)

  return explicit || !nativeFieldHasValue(dialog.original ?? {}, field)
}

function renderNativeConfigEdit(view, runtime, ui, info) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const dialog = info.dialog
  const draft = dialog.draft ?? { disabled: false, codemode: 'default', pool: 'default', protocol: 'default' }
  const validation = info.validation
  const errors = validation.errors.length > 0 ? nativeErrorText(validation.errors, t) : ''
  const errorText = dialog.error ? nativeErrorMessage(dialog.error, t) : info.blocked || errors
  const errorTitle = t(info.blocked || dialog.error ? 'Cannot save yet' : 'Invalid settings')
  const blocked = Boolean(info.blocked)
  const controlsDisabled = Boolean(blocked || dialog.reloading)
  const poolDefault = t(dialog.type === 'remote' ? 'Default (OpenCode: On)' : 'Default (OpenCode: Off)')
  const timeoutField = (key, editor, label, placeholder) =>
    ui.field({
      key,
      editor,
      label,
      placeholder,
      size: 'small',
      w: 90,
      disabled: controlsDisabled,
    })

  return ui.col({ key: 'native-edit', gap: 0, w: 'full', minH: 0, shrink: true }, [
    ui.dialogHeader({
      key: 'header',
      title: t('Configure {{name}}', { name: dialog.server }),
    }),
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: cjk ? 10 : 8, minH: 0, shrink: true, w: 'full' }, [
      nativeSourceRow(view, ui, runtime, dialog),
      errorText
        ? noticeBox(ui, 'error', errorTitle, errorText, {
            error: true,
            cjk,
            action:
              !blocked && dialog.error && runtime.reloadNativeConfig
                ? ui.row({ key: 'actions', justify: 'start', pt: 4 }, [
                    ui.button({
                      key: 'reload-latest',
                      size: 'small',
                      text: t('Reload latest'),
                      loading: Boolean(dialog.reloading),
                      disabled: Boolean(blocked || dialog.reloading),
                      onPress: view.Handler(() => void runtime.reloadNativeConfig()),
                    }),
                  ])
                : null,
          })
        : null,
      ui.col({ key: 'fields', gap: 0, minH: 0, shrink: true, scrollY: true, w: 'full' }, [
        ui.settingsList({ key: 'list', w: 'full' }, [
          ui.settingsRow(
            {
              key: 'disabled',
              id: 'mcp-deck-native-disabled',
              title: t('Enable this server'),
            },
            ui.switch({
              key: 'switch',
              label: t('Enable this server'),
              checked: !draft.disabled,
              disabled: controlsDisabled,
              onChange: view.Handler((event) => runtime.updateNativeDraft('disabled', !event?.checked)),
            }),
          ),
          ui.settingsRow(
            {
              key: 'codemode',
              id: 'mcp-deck-native-codemode',
              title: t('Code Mode'),
            },
            ui.select({
              key: 'select',
              label: t('Code Mode'),
              value: draft.codemode,
              options: [
                ...(nativeAllowsDefault('codemode', dialog)
                  ? [{ value: 'default', label: t('Default (OpenCode: On)') }]
                  : []),
                { value: 'on', label: t('On') },
                { value: 'off', label: t('Off') },
              ],
              disabled: controlsDisabled,
              onChange: view.Handler((event) => runtime.updateNativeDraft('codemode', event?.value ?? 'default')),
            }),
          ),
          ui.settingsRow(
            {
              key: 'pool',
              id: 'mcp-deck-native-pool',
              title: t('Connection pool'),
            },
            ui.select({
              key: 'select',
              label: t('Connection pool'),
              value: draft.pool,
              options: [
                ...(nativeAllowsDefault('pool', dialog) ? [{ value: 'default', label: poolDefault }] : []),
                { value: 'on', label: t('On') },
                { value: 'off', label: t('Off') },
              ],
              disabled: controlsDisabled,
              onChange: view.Handler((event) => runtime.updateNativeDraft('pool', event?.value ?? 'default')),
            }),
          ),
          ui.settingsRow(
            {
              key: 'protocol',
              id: 'mcp-deck-native-protocol',
              title: t('Protocol'),
            },
            ui.select({
              key: 'select',
              label: t('Protocol'),
              value: draft.protocol,
              options: [
                ...(nativeAllowsDefault('protocol', dialog)
                  ? [{ value: 'default', label: t('Default (OpenCode: auto)') }]
                  : []),
                { value: 'auto', label: t('Auto (recommended)') },
                { value: 'legacy', label: t('Legacy') },
                { value: '2026-07-28', label: '2026-07-28' },
              ],
              disabled: controlsDisabled,
              onChange: view.Handler((event) => runtime.updateNativeDraft('protocol', event?.value ?? 'default')),
            }),
          ),
          ui.settingsRow(
            {
              key: 'timeouts',
              id: 'mcp-deck-native-timeouts',
              title: t('Timeouts (ms)'),
            },
            ui.row({ key: 'control', gap: 6, align: 'center', justify: 'end', wrap: true }, [
              timeoutField('startup', runtime.editors.nativeStartup, t('Startup timeout (ms)'), t('Startup')),
              timeoutField('catalog', runtime.editors.nativeCatalog, t('Catalog timeout (ms)'), t('Discovery')),
              timeoutField('execution', runtime.editors.nativeExecution, t('Execution timeout (ms)'), t('Execution')),
            ]),
          ),
        ]),
      ]),
    ]),
  ])
}

function renderNativeConfigDialog(view, runtime, ui) {
  return view.Memo('mcp-native-config-dialog', runtime.version(), () => {
    const info = runtime.nativeConfigDialogState()
    const t = runtime.t

    if (info.dialog.mode === 'closed')
      return ui.col({ key: 'native-closed', gap: 12, w: 'full' }, [
        noticeBox(ui, 'notice', t('MCP settings'), info.blocked, {
          cjk: Boolean(runtime.isCjk?.()),
        }),
      ])

    return renderNativeConfigEdit(view, runtime, ui, info)
  })
}

module.exports = { renderInfoDialog, renderNativeConfigDialog, renderPresetDialog }
