const version = require('./version')

function section(ui, t, titleKey, rows, description, cjk = false) {
  return ui.col({ key: titleKey, gap: cjk ? 8 : 6, w: 'full' }, [
    ui.col({ key: 'heading', gap: cjk ? 4 : 2 }, [
      ui.text(t(titleKey), { size: cjk ? 12 : 13, weight: 'semibold', color: 'text-strong' }),
      description
        ? ui.text(description, {
            size: 11,
            color: 'text-weak',
            wrap: true,
            ...(cjk && { lineHeight: 16 }),
          })
        : null,
    ]),
    ui.settingsList({ key: 'list', w: 'full' }, rows),
  ])
}

function busy(runtime) {
  return Boolean(runtime.state.settings.busy || runtime.state.prefsLoading)
}

function overrideNote(runtime, prefs, key, t) {
  if (runtime.state.preferenceScope !== 'worktree') return ''

  return t(prefs.folderOverrides?.[key] ? 'Overrides All folders.' : 'Uses the All folders value.')
}

function withNote(description, note) {
  return note ? `${description} ${note}` : description
}

function groupSelect(view, ui, runtime, server, groups, current, disabled) {
  const t = runtime.t

  return ui.select({
    key: `group-${server}`,
    label: t('{{server}} group', { server }),
    value: groups.includes(current) ? current : '',
    options: [
      { value: '', label: t('Ungrouped') },
      ...groups.map((value) => ({ value, label: value })),
      { value: '__new__', label: t('New group…') },
    ],
    disabled,
    onChange: view.Handler((event) => {
      void runtime.selectGroup(server, event?.value ?? '')
    }),
  })
}

function renderGroupControl(view, ui, runtime, server, prefs, groups) {
  const current = prefs.mcpServerGroups?.[server] ?? ''

  return ui.settingsRow(
    { key: server, id: `mcp-deck-group-${server}`, title: server },
    ui.row({ key: 'control', gap: 8, align: 'center', justify: 'end' }, [
      groupSelect(view, ui, runtime, server, groups, current, busy(runtime)),
    ]),
  )
}

function renderGroupBlock(view, ui, runtime, prefs, group, servers, groups) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())

  return ui.col({ key: `group-block-${group}`, gap: cjk ? 6 : 4, w: 'full' }, [
    ui.row({ key: 'heading', gap: 6, align: 'center', px: 2 }, [
      ui.text(group === 'Ungrouped' ? t('Ungrouped') : group, {
        size: cjk ? 11 : 12,
        weight: 'semibold',
        color: 'text-strong',
      }),
      ui.text(String(servers.length), { size: 11, color: 'text-weak' }),
    ]),
    ui.settingsList(
      { key: `list-${group}`, w: 'full' },
      servers.map((server) => renderGroupControl(view, ui, runtime, server, prefs, groups)),
    ),
  ])
}

function renderGroups(view, ui, runtime, prefs) {
  const assignments = prefs.mcpServerGroups ?? {}
  const servers = [...new Set([...runtime.state.mcp.items.map((item) => item.name), ...Object.keys(assignments)])].sort(
    (a, b) => a.localeCompare(b),
  )
  const groups = [...new Set(Object.values(assignments))].sort((a, b) => a.localeCompare(b))
  const grouped = new Map()

  for (const server of servers) {
    const group = assignments[server] || 'Ungrouped'
    const list = grouped.get(group) ?? []

    list.push(server)
    grouped.set(group, list)
  }

  const ordered = [...grouped.keys()].sort((left, right) => {
    if (left === right) return 0

    if (left === 'Ungrouped') return 1

    if (right === 'Ungrouped') return -1

    return left.localeCompare(right)
  })

  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())

  return ui.col({ key: 'MCP groups', gap: cjk ? 12 : 10, w: 'full' }, [
    ui.col({ key: 'heading', gap: cjk ? 4 : 2 }, [
      ui.text(t('MCP groups'), { size: cjk ? 12 : 13, weight: 'semibold', color: 'text-strong' }),
    ]),
    servers.length > 0
      ? ui.col(
          { key: 'group-blocks', gap: cjk ? 14 : 12, w: 'full' },
          ordered.map((group) => renderGroupBlock(view, ui, runtime, prefs, group, grouped.get(group) ?? [], groups)),
        )
      : ui.settingsList({ key: 'empty-list', w: 'full' }, [
          ui.settingsRow({ key: 'empty', id: 'mcp-deck-groups-empty', title: t('No MCP servers') }),
        ]),
  ])
}

function renderScopeCard(view, ui, runtime, prefs) {
  const at = runtime.state
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const folder = runtime.folderPath()
  const name = runtime.folderName() || t('current folder')
  const canUseFolder = Boolean(prefs.canUseWorktreeScope && folder)
  const scope = canUseFolder && at.preferenceScope === 'worktree' ? 'worktree' : 'global'
  let description = t(
    "Applies to every folder. Click the settings button at the top right of the MCP Deck sidebar in a session, then choose This folder in the dropdown to override that folder's settings.",
  )

  if (canUseFolder) description = t(scope === 'worktree' ? 'Applies only to this folder.' : 'Applies to every folder.')

  const hasFolderOverride = Boolean(prefs.folderOverrides?.persistMcp)

  return ui.col(
    {
      key: 'scope-card',
      w: 'full',
      gap: cjk ? 12 : 10,
      pad: cjk ? 16 : 14,
      fill: 'surface-1',
      border: 'border-weak',
      borderWidth: 1,
      radius: 10,
    },
    [
      ui.row({ key: 'scope-row', gap: 12, align: 'center', justify: 'between', wrap: true }, [
        ui.col({ key: 'scope-copy', gap: 2, grow: 1, minW: 0 }, [
          ui.text(t('Remembered settings scope'), {
            size: cjk ? 12 : 13,
            weight: 'semibold',
            color: 'text-strong',
          }),
          ui.text(description, {
            size: 12,
            color: 'text-weak',
            wrap: true,
            ...(cjk && { lineHeight: 17 }),
          }),
        ]),
        canUseFolder
          ? ui.select({
              key: 'scope',
              label: t('Remembered settings scope'),
              value: scope,
              options: [
                { value: 'global', label: t('All folders') },
                { value: 'worktree', label: t('This folder — {{name}}', { name }) },
              ],
              disabled: busy(runtime),
              onChange: view.Handler((event) => runtime.setPreferenceScope(event?.value ?? 'global')),
            })
          : ui.row({ key: 'scope-static', align: 'center', justify: 'end', pr: 24 }, [
              ui.text(t('All folders'), {
                size: 13,
                color: 'text-strong',
              }),
            ]),
      ]),
      scope === 'worktree'
        ? ui.text(t('Folder: {{folder}}', { folder }), { size: 11, color: 'text-weak', wrap: true })
        : null,
      canUseFolder && scope === 'global' && hasFolderOverride
        ? ui.text(t('This folder has its own remembered settings.'), {
            size: 11,
            color: 'text-weak',
            wrap: true,
          })
        : null,
      at.prefsLoading
        ? ui.row({ key: 'scope-loading', gap: 6, align: 'center' }, [
            ui.loader({ key: 'loader', size: 12 }),
            ui.text(t('Loading settings…'), { size: 11, color: 'text-weak' }),
          ])
        : null,
    ],
  )
}

function renderStatus(ui, at) {
  if (!at.settings.statusError || !at.settings.status) return null

  return ui.col(
    {
      key: 'status',
      w: 'full',
      pad: 10,
      fill: 'status-danger-bg',
      border: 'status-danger',
      borderWidth: 1,
      radius: 8,
    },
    [
      ui.text(at.settings.status, {
        role: 'alert',
        size: 12,
        color: 'status-danger-strong',
        wrap: true,
      }),
    ],
  )
}

function renderConnectionPreferences(view, ui, runtime, prefs) {
  const disabled = busy(runtime)
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const clearDescription = t(
    runtime.state.preferenceScope === 'worktree'
      ? 'Forget remembered choices for this folder without changing current connections.'
      : 'Forget remembered choices for all folders without changing current connections.',
  )
  const persistDescription = withNote(
    t(
      "Save each server's on/off choice. Remembered on servers reconnect automatically; servers saved as off are disconnected automatically.",
    ),
    overrideNote(runtime, prefs, 'persistMcp', t),
  )

  return ui.col({ key: 'Connection settings', gap: cjk ? 8 : 6, w: 'full' }, [
    ui.col({ key: 'heading', gap: cjk ? 4 : 2 }, [
      ui.text(t('Connection settings'), { size: cjk ? 12 : 13, weight: 'semibold', color: 'text-strong' }),
    ]),
    renderScopeCard(view, ui, runtime, prefs),
    ui.settingsList({ key: 'list', w: 'full' }, [
      ui.settingsRow(
        {
          key: 'persist',
          id: 'mcp-deck-persist',
          title: t('Remember MCP states'),
          description: persistDescription,
        },
        ui.switch({
          key: 'switch',
          label: t('Remember MCP states'),
          checked: prefs.selectedPersistMcp,
          disabled,
          onChange: view.Handler((event) => void runtime.setPersistMcp(Boolean(event.checked))),
        }),
      ),
      ui.settingsRow(
        {
          key: 'clear',
          id: 'mcp-deck-clear',
          title: t('Remembered MCP states'),
          description: clearDescription,
        },
        ui.button({
          key: 'clear',
          size: 'small',
          text: t('Clear remembered states'),
          disabled,
          onPress: view.Handler(() => void runtime.clearMcpStates()),
        }),
      ),
    ]),
  ])
}

function nativeNotice(ui, key, title, text, { error = false, cjk = false } = {}) {
  return ui.col(
    {
      key,
      w: 'full',
      pad: 10,
      gap: cjk ? 6 : 4,
      fill: error ? 'status-danger-bg' : 'surface-1',
      border: error ? 'status-danger' : 'border-weak',
      borderWidth: 1,
      radius: 8,
    },
    [
      title
        ? ui.text(title, {
            size: cjk ? 11 : 12,
            weight: 'semibold',
            color: error ? 'status-danger-strong' : 'text-strong',
          })
        : null,
      ui.text(text, {
        size: cjk ? 11 : 12,
        color: error ? 'status-danger-strong' : 'text-weak',
        wrap: true,
        ...(cjk && { lineHeight: 16 }),
      }),
    ].filter(Boolean),
  )
}

function nativeServerTypeLabel(type, t) {
  if (type === 'local') return t('Local')

  if (type === 'remote') return t('Remote')

  return t('Unknown')
}

function renderNativeServerRow(view, ui, runtime, server) {
  const t = runtime.t
  const typeLabel = nativeServerTypeLabel(server.type, t)
  const disabled = !server.editable || !runtime.canWrite() || runtime.state.nativeConfig.loading
  const description = server.editable
    ? t('{{type}} server · {{file}}', { type: typeLabel, file: server.source })
    : t('{{type}} server · {{reason}}', {
        type: typeLabel,
        reason: t(server.reason || 'Read only'),
      })

  return ui.settingsRow(
    { key: `native-${server.name}`, id: `mcp-deck-native-${server.name}`, title: server.name, description },
    ui.button({
      key: 'configure',
      size: 'small',
      text: t('Configure'),
      label: t('Configure {{name}} native MCP settings', { name: server.name }),
      disabled,
      onPress: view.Handler(() => runtime.openNativeConfig(server.name)),
    }),
  )
}

function renderNativeConfig(view, ui, runtime) {
  const at = runtime.state
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const native = at.nativeConfig
  const servers = native.servers ?? []
  const loading = native.loading
  let content

  if (!at.target)
    content = nativeNotice(ui, 'native-no-session', '', t('Open a session to edit native MCP configuration.'), { cjk })
  else if (native.error) {
    content = ui.col({ key: 'native-error', gap: cjk ? 8 : 6, w: 'full' }, [
      nativeNotice(ui, 'native-error-notice', t('Could not load native MCP configuration'), t(native.error), {
        error: true,
        cjk,
      }),
      ui.row({ key: 'native-error-action', justify: 'start' }, [
        ui.button({
          key: 'native-retry',
          size: 'small',
          text: t('Retry'),
          onPress: view.Handler(() => void runtime.refreshNativeConfig()),
        }),
      ]),
    ])
  } else if (loading && servers.length === 0)
    content = ui.row({ key: 'native-loading', gap: 8, align: 'center' }, [
      ui.loader({ key: 'loader', size: 14 }),
      ui.text(t('Loading native MCP configuration…'), { role: 'status', color: 'text-weak' }),
    ])
  else if (servers.length === 0)
    content = nativeNotice(
      ui,
      'native-empty',
      '',
      t('No native MCP servers were found in OpenCode configuration files.'),
      { cjk },
    )
  else
    content = ui.settingsList(
      { key: 'native-list', w: 'full' },
      servers.map((server) => renderNativeServerRow(view, ui, runtime, server)),
    )

  return ui.col({ key: 'Native MCP configuration', gap: cjk ? 12 : 10, w: 'full' }, [
    ui.col({ key: 'heading', gap: cjk ? 4 : 2 }, [
      ui.text(t('Native MCP configuration'), {
        size: cjk ? 12 : 13,
        weight: 'semibold',
        color: 'text-strong',
      }),
      ui.text(
        t(
          'Edit native OpenCode MCP fields in the source JSON/JSONC files. Saving preserves comments, formatting and unrelated settings. MCP Deck connection states and remembered settings remain separate.',
        ),
        { size: 11, color: 'text-weak', wrap: true, ...(cjk && { lineHeight: 16 }) },
      ),
    ]),
    content,
    ...(native.warnings?.length
      ? [nativeNotice(ui, 'native-warnings', t('Configuration warnings'), native.warnings.join(' '), { cjk })]
      : []),
  ])
}

function renderPresets(view, ui, runtime, prefs) {
  const at = runtime.state
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const disabled = busy(runtime)
  const name = runtime.editors.presetName.Text()
  const canSave = Boolean(
    at.target &&
    at.mcp.loadedKey &&
    !at.mcp.loading &&
    !at.mcp.error &&
    at.mcp.mutating === 0 &&
    at.mcp.bulk?.status !== 'running',
  )
  const names = Object.keys(prefs.mcpPresets ?? {}).sort((a, b) => a.localeCompare(b))
  const rows = [
    ui.settingsRow(
      {
        key: 'save',
        id: 'mcp-deck-save-preset',
        title: t('Save current MCP states'),
        description: t(
          canSave
            ? "Save this session's server states as a shared preset."
            : 'Open a session and wait for MCP states to finish loading.',
        ),
      },
      ui.row({ gap: 8, align: 'center', justify: 'end' }, [
        ui.field({
          key: 'name',
          editor: runtime.editors.presetName,
          label: t('Preset name'),
          placeholder: t('Preset name'),
          size: 'small',
          w: 160,
          disabled,
        }),
        ui.button({
          key: 'save',
          size: 'small',
          text: t('Save preset'),
          label: t('Save MCP preset'),
          disabled: disabled || !name.trim() || !canSave,
          onPress: view.Handler(() => void runtime.savePresetFromCurrent()),
        }),
      ]),
    ),
    ui.settingsRow(
      {
        key: 'browse',
        id: 'mcp-deck-browse-presets',
        title: t('Apply a saved preset'),
        description: t('Applying a preset immediately changes the current connection states.'),
      },
      ui.button({
        key: 'browse',
        size: 'small',
        text: t('Browse presets'),
        label: t('Browse MCP presets'),
        onPress: view.Handler(() => runtime.openPresets()),
      }),
    ),
    ...names.map((preset) => {
      const states = prefs.mcpPresets?.[preset] ?? {}
      const total = Object.keys(states).length
      const enabled = Object.values(states).filter((state) => state === 'enabled').length

      return ui.settingsRow(
        {
          key: `preset-${preset}`,
          id: `mcp-deck-preset-${preset}`,
          title: preset,
          ...(total > 0 && {
            description: t('{{enabled}} of {{total}} servers enabled', { enabled, total }),
          }),
        },
        ui.row({ gap: 8, wrap: true, align: 'center', justify: 'end' }, [
          ui.button({
            key: 'rename',
            size: 'small',
            text: t('Rename'),
            label: t('Rename preset {{name}}', { name: preset }),
            disabled,
            onPress: view.Handler(() => void runtime.renamePreset(preset)),
          }),
          ui.button({
            key: 'update',
            size: 'small',
            text: t('Update'),
            label: t('Update preset {{name}}', { name: preset }),
            disabled: disabled || !canSave,
            onPress: view.Handler(() => void runtime.updatePreset(preset)),
          }),
          ui.button({
            key: 'delete',
            size: 'small',
            text: t('Delete'),
            label: t('Delete preset {{name}}', { name: preset }),
            disabled,
            onPress: view.Handler(() => void runtime.deletePreset(preset)),
          }),
        ]),
      )
    }),
  ]

  return section(ui, t, 'MCP presets', rows, undefined, cjk)
}

function renderSettingsPage(view, runtime, ui) {
  return view.Memo('mcp-settings', runtime.version(), () => {
    const at = runtime.state
    const t = runtime.t

    if (at.prefsError)
      return ui.col({ key: 'error', gap: 12 }, [
        ui.text(at.prefsError, { role: 'alert', color: 'status-danger' }),
        ui.row({ key: 'retry' }, [
          ui.button({
            key: 'retry',
            size: 'small',
            text: t('Retry'),
            onPress: view.Handler(() => void runtime.reloadFromFile()),
          }),
        ]),
      ])

    const prefs = at.prefs

    if (!prefs)
      return ui.row({ key: 'loading', gap: 8, align: 'center' }, [
        ui.loader({ key: 'loader', size: 14 }),
        ui.text(t('Loading MCP preferences…'), { role: 'status', color: 'text-weak' }),
      ])

    const cjk = Boolean(runtime.isCjk?.())

    return ui.col({ key: 'settings', gap: cjk ? 24 : 20, w: 'full', minW: 0 }, [
      renderStatus(ui, at),
      renderGroups(view, ui, runtime, prefs),
      renderConnectionPreferences(view, ui, runtime, prefs),
      renderNativeConfig(view, ui, runtime),
      renderPresets(view, ui, runtime, prefs),
      section(
        ui,
        t,
        'About',
        [
          ui.settingsRow(
            { key: 'about', id: 'mcp-deck-about', title: t('MCP Deck') },
            ui.text(version, {
              size: cjk ? 11 : 12,
              color: 'text-weak',
            }),
          ),
        ],
        undefined,
        cjk,
      ),
    ])
  })
}

function renderSettingsActions(view, runtime, ui) {
  const t = runtime.t

  return view.Memo('mcp-settings-actions', runtime.version(), () =>
    ui.row({ key: 'actions', gap: 8, align: 'center', wrap: true }, [
      ui.iconButton({
        key: 'reload',
        icon: 'refresh',
        label: t('Reload preferences'),
        help: t('Reload preferences'),
        size: 'small',
        variant: 'ghost-muted',
        disabled: busy(runtime),
        onPress: view.Handler(() => void runtime.reloadFromFile()),
      }),
    ]),
  )
}

module.exports = { renderSettingsActions, renderSettingsPage }
