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

function noticeBox(ui, key, title, text, { error = false, tone = 'surface-1', cjk = false } = {}) {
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
        size: cjk ? 11 : 12,
        weight: 'semibold',
        color: error ? 'status-danger-strong' : 'text-strong',
      }),
      ui.text(text, {
        size: cjk ? 11 : 12,
        color: error ? 'status-danger-strong' : 'text-weak',
        ...(cjk && { lineHeight: 16 }),
      }),
    ],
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

const nativeFieldLabels = {
  disabled: 'Disabled in configuration',
  codemode: 'Code Mode',
  pool: 'Connection pool',
  protocol: 'Protocol',
  'timeout.startup': 'Startup timeout (ms)',
  'timeout.catalog': 'Catalog timeout (ms)',
  'timeout.execution': 'Execution timeout (ms)',
}

function nativeFieldLabel(field, t) {
  return nativeFieldLabels[field] ? t(nativeFieldLabels[field]) : field
}

function nativeFieldValue(field, value, t) {
  if (value === null || value === undefined) return t('Default (inherit)')

  if (field === 'disabled') return t(value ? 'Disabled' : 'Enabled')

  if (field === 'protocol') return String(value)

  if (field.startsWith('timeout.')) return `${value} ms`

  if (value) return t('On')

  return t('Off')
}

function nativeErrorText(errors, t) {
  return [...new Set(errors.map((error) => t(error.message)))].join(' ')
}

function renderNativeConfigEdit(view, runtime, ui, info) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const dialog = info.dialog
  const draft = dialog.draft ?? { disabled: false, codemode: 'default', pool: 'default', protocol: 'default' }
  const validation = info.validation
  const errors = validation.errors.length > 0 ? nativeErrorText(validation.errors, t) : ''
  const errorText = dialog.error ? t(dialog.error) : info.blocked || errors
  const errorTitle = t(info.blocked || dialog.error ? 'Cannot save yet' : 'Invalid settings')
  const noChanges = validation.errors.length === 0 && validation.changes.length === 0
  const timeoutField = (key, editor, label, description) =>
    ui.settingsRow(
      { key, id: `mcp-deck-native-${key}`, title: label, description },
      ui.field({
        key: 'field',
        editor,
        label,
        placeholder: t('Default'),
        size: 'small',
        w: 170,
        disabled: dialog.busy,
      }),
    )

  return ui.col({ key: 'native-edit', gap: 0, w: 'full', minH: 0, shrink: true }, [
    ui.dialogHeader({
      key: 'header',
      title: t('Native MCP · {{name}}', { name: dialog.server }),
      description: t('Review changes before saving.'),
    }),
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: cjk ? 14 : 12, minH: 0, shrink: true, w: 'full' }, [
      noticeBox(ui, 'file', t('Configuration file'), dialog.source, { tone: 'surface-1', cjk }),
      ui.text(
        t(
          'Edit native fields for this server. Only changed fields are written to its source entry; comments, formatting, credentials and other servers stay unchanged.',
        ),
        { size: 11, color: 'text-weak', wrap: true, ...(cjk && { lineHeight: 16 }) },
      ),
      errorText ? noticeBox(ui, 'error', errorTitle, errorText, { error: true, cjk }) : null,
      ui.col({ key: 'fields', maxH: 340, scrollY: true, w: 'full' }, [
        ui.settingsList({ key: 'list', w: 'full' }, [
          ui.settingsRow(
            {
              key: 'disabled',
              id: 'mcp-deck-native-disabled',
              title: t('Disabled in configuration'),
              description: t('Disable this MCP server in OpenCode configuration. Defaults to enabled.'),
            },
            ui.switch({
              key: 'switch',
              label: t('Disabled in configuration'),
              checked: Boolean(draft.disabled),
              disabled: dialog.busy,
              onChange: view.Handler((event) => runtime.updateNativeDraft('disabled', Boolean(event?.checked))),
            }),
          ),
          ui.settingsRow(
            {
              key: 'codemode',
              id: 'mcp-deck-native-codemode',
              title: t('Code Mode'),
              description: t("Expose this server's tools through Code Mode. OpenCode default: on."),
            },
            ui.select({
              key: 'select',
              label: t('Code Mode'),
              value: draft.codemode,
              options: [
                { value: 'default', label: t('Default (inherit)') },
                { value: 'on', label: t('On') },
                { value: 'off', label: t('Off') },
              ],
              disabled: dialog.busy,
              onChange: view.Handler((event) => runtime.updateNativeDraft('codemode', event?.value ?? 'default')),
            }),
          ),
          ui.settingsRow(
            {
              key: 'pool',
              id: 'mcp-deck-native-pool',
              title: t('Connection pool'),
              description: t(
                'Share pooled connections where supported. Local servers default off; remote servers default on.',
              ),
            },
            ui.select({
              key: 'select',
              label: t('Connection pool'),
              value: draft.pool,
              options: [
                { value: 'default', label: t('Default (inherit)') },
                { value: 'on', label: t('On') },
                { value: 'off', label: t('Off') },
              ],
              disabled: dialog.busy,
              onChange: view.Handler((event) => runtime.updateNativeDraft('pool', event?.value ?? 'default')),
            }),
          ),
          ui.settingsRow(
            {
              key: 'protocol',
              id: 'mcp-deck-native-protocol',
              title: t('Protocol'),
              description: t('MCP protocol negotiation. Auto probes the newer revision and falls back to legacy.'),
            },
            ui.select({
              key: 'select',
              label: t('Protocol'),
              value: draft.protocol,
              options: [
                { value: 'default', label: t('Default (inherit)') },
                { value: 'auto', label: 'auto' },
                { value: 'legacy', label: 'legacy' },
                { value: '2026-07-28', label: '2026-07-28' },
              ],
              disabled: dialog.busy,
              onChange: view.Handler((event) => runtime.updateNativeDraft('protocol', event?.value ?? 'default')),
            }),
          ),
          timeoutField(
            'timeout-startup',
            runtime.editors.nativeStartup,
            t('Startup timeout (ms)'),
            t('Maximum time to establish and initialize the MCP server.'),
          ),
          timeoutField(
            'timeout-catalog',
            runtime.editors.nativeCatalog,
            t('Catalog timeout (ms)'),
            t('Maximum time to wait for MCP discovery requests such as tools/list.'),
          ),
          timeoutField(
            'timeout-execution',
            runtime.editors.nativeExecution,
            t('Execution timeout (ms)'),
            t('Maximum time to wait for MCP tool and prompt execution.'),
          ),
        ]),
      ]),
      !errors && noChanges
        ? ui.text(t('Change at least one setting to continue.'), {
            size: 11,
            color: 'text-weak',
            wrap: true,
            ...(cjk && { lineHeight: 16 }),
          })
        : null,
      ui.row({ key: 'actions', justify: 'end', gap: 8 }, [
        ui.button({
          key: 'cancel',
          size: 'small',
          text: t('Cancel'),
          disabled: dialog.busy,
          onPress: view.Handler(() => runtime.closeNativeConfig()),
        }),
        ui.button({
          key: 'review',
          size: 'small',
          variant: 'contrast',
          text: t('Review changes'),
          loading: dialog.busy,
          disabled: dialog.busy || Boolean(info.blocked) || validation.errors.length > 0 || noChanges,
          onPress: view.Handler(() => runtime.previewNativeConfig()),
        }),
      ]),
    ]),
  ])
}

function renderNativeConfigPreview(view, runtime, ui, info) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const dialog = info.dialog
  const preview = dialog.preview
  const errorText = dialog.error ? t(dialog.error) : info.blocked

  return ui.col({ key: 'native-preview', gap: 0, w: 'full', minH: 0, shrink: true }, [
    ui.dialogHeader({
      key: 'header',
      title: t('Review native MCP change · {{name}}', { name: dialog.server }),
      description: t('Review changes before saving.'),
    }),
    ui.col({ key: 'content', px: 16, pb: 16, pt: 4, gap: cjk ? 14 : 12, minH: 0, shrink: true, w: 'full' }, [
      errorText ? noticeBox(ui, 'error', t('Cannot save yet'), errorText, { error: true, cjk }) : null,
      noticeBox(ui, 'file', t('Configuration file'), preview?.path ?? dialog.source, { tone: 'surface-1', cjk }),
      noticeBox(
        ui,
        'impact',
        t('Changes'),
        t(
          'Only the listed fields will change in this source file. Comments, formatting, credentials and other servers are preserved. OpenCode reloads configuration files automatically after a successful save.',
        ),
        { cjk },
      ),
      ui.col({ key: 'changes', maxH: 300, scrollY: true, w: 'full' }, [
        ui.settingsList(
          { key: 'list', w: 'full' },
          (preview?.changes ?? []).map((change) =>
            ui.settingsRow(
              {
                key: change.field,
                id: `mcp-deck-native-change-${change.field}`,
                title: nativeFieldLabel(change.field, t),
              },
              ui.text(
                `${nativeFieldValue(change.field, change.before, t)} → ${nativeFieldValue(change.field, change.after, t)}`,
                { size: cjk ? 11 : 12, color: 'text-base', noWrap: true },
              ),
            ),
          ),
        ),
      ]),
      ui.row({ key: 'actions', justify: 'end', gap: 8 }, [
        ui.button({
          key: 'cancel',
          size: 'small',
          text: t('Cancel'),
          disabled: dialog.busy,
          onPress: view.Handler(() => runtime.closeNativeConfig()),
        }),
        ui.button({
          key: 'back',
          size: 'small',
          text: t('Back'),
          disabled: dialog.busy,
          onPress: view.Handler(() => runtime.nativeConfigBack()),
        }),
        ui.button({
          key: 'save',
          size: 'small',
          variant: 'contrast',
          text: t('Save changes'),
          loading: dialog.busy,
          disabled: dialog.busy || Boolean(info.blocked) || !preview,
          onPress: view.Handler(() => runtime.applyNativeConfigPreview()),
        }),
      ]),
    ]),
  ])
}

function renderNativeConfigDialog(view, runtime, ui) {
  return view.Memo('mcp-native-config-dialog', runtime.version(), () => {
    const info = runtime.nativeConfigDialogState()

    if (info.dialog.mode === 'closed')
      return ui.col({ key: 'native-closed', gap: 12, w: 'full' }, [
        noticeBox(ui, 'notice', t('Native MCP configuration'), info.blocked, { cjk: Boolean(runtime.isCjk?.()) }),
      ])

    return info.dialog.mode === 'preview'
      ? renderNativeConfigPreview(view, runtime, ui, info)
      : renderNativeConfigEdit(view, runtime, ui, info)
  })
}

module.exports = { renderInfoDialog, renderNativeConfigDialog, renderPresetDialog }
