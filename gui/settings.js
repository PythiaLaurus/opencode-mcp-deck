const version = require('./version')

function section(ui, title, rows) {
  return ui.col({ key: title, gap: 6 }, [
    ui.text(title, { size: 13, weight: 'semibold', color: 'text-strong' }),
    ui.settingsList({ key: 'list' }, rows),
  ])
}

function groupSelect(view, ui, runtime, server, groups, current, busy) {
  return ui.select({
    key: `group-${server}`,
    label: `${server} group`,
    value: groups.includes(current) ? current : '',
    options: [
      { value: '', label: 'Ungrouped' },
      ...groups.map((value) => ({ value, label: value })),
      { value: '__new__', label: 'New group…' },
    ],
    disabled: busy,
    onChange: view.Handler((event) => {
      void runtime.selectGroup(server, event?.value ?? '')
    }),
  })
}

function renderGroupControl(view, ui, runtime, server, prefs, groups) {
  const busy = Boolean(runtime.state.settings.busy)
  const current = prefs.mcpServerGroups?.[server] ?? ''

  return ui.settingsRow(
    { key: server, id: `mcp-deck-group-${server}`, title: server },
    ui.row({ key: 'control', gap: 8, align: 'center', justify: 'end' }, [
      groupSelect(view, ui, runtime, server, groups, current, busy),
    ]),
  )
}

function renderGroups(view, ui, runtime, prefs) {
  const merged = [
    ...new Set([...runtime.state.mcp.items.map((item) => item.name), ...Object.keys(prefs.mcpServerGroups ?? {})]),
  ].sort((a, b) => a.localeCompare(b))
  const groups = [...new Set(Object.values(prefs.mcpServerGroups ?? {}))].sort((a, b) => a.localeCompare(b))
  const rows =
    merged.length > 0
      ? merged.map((server) => renderGroupControl(view, ui, runtime, server, prefs, groups))
      : [ui.settingsRow({ key: 'empty', id: 'mcp-deck-groups-empty', title: 'No MCP servers' })]

  return section(ui, 'MCP groups', rows)
}

function renderConnectionPreferences(view, ui, runtime, prefs) {
  const busy = runtime.state.settings.busy

  return section(ui, 'Connection preferences', [
    ui.settingsRow(
      {
        key: 'persist',
        id: 'mcp-deck-persist',
        title: 'Remember MCP states',
        description: 'Reconnect remembered servers automatically.',
      },
      ui.switch({
        key: 'switch',
        label: 'Remember MCP states',
        checked: prefs.selectedPersistMcp,
        disabled: busy,
        onChange: view.Handler((event) => void runtime.setPersistMcp(Boolean(event.checked))),
      }),
    ),
    ui.settingsRow(
      {
        key: 'limit',
        id: 'mcp-deck-limit',
        title: 'MCP item limit',
        description: 'Set to 0 to show all servers.',
      },
      ui.button({
        key: 'limit',
        size: 'small',
        text: prefs.selectedItemLimit ? String(prefs.selectedItemLimit) : 'All',
        onPress: view.Handler(() => void runtime.promptItemLimit()),
        disabled: busy,
      }),
    ),
    ui.settingsRow(
      {
        key: 'clear',
        id: 'mcp-deck-clear',
        title: 'Remembered MCP states',
        description: 'Forget saved choices without changing current connections.',
      },
      ui.button({
        key: 'clear',
        size: 'small',
        text: 'Clear remembered states',
        disabled: busy,
        onPress: view.Handler(() => void runtime.clearMcpStates()),
      }),
    ),
  ])
}

function renderPresets(view, ui, runtime, prefs) {
  const busy = runtime.state.settings.busy
  const name = runtime.editors.presetName.Text()
  const names = Object.keys(prefs.mcpPresets ?? {}).sort((a, b) => a.localeCompare(b))
  const rows = [
    ui.settingsRow(
      { key: 'save', id: 'mcp-deck-save-preset', title: 'Save current MCP states' },
      ui.row({ gap: 8, align: 'center', justify: 'end' }, [
        ui.field({
          key: 'name',
          editor: runtime.editors.presetName,
          label: 'Preset name',
          placeholder: 'Preset name',
          size: 'small',
          w: 160,
          disabled: busy,
        }),
        ui.button({
          key: 'save',
          size: 'small',
          text: 'Save preset',
          label: 'Save MCP preset',
          disabled: busy || !name.trim(),
          onPress: view.Handler(() => void runtime.savePresetFromCurrent()),
        }),
      ]),
    ),
    ui.settingsRow(
      { key: 'browse', id: 'mcp-deck-browse-presets', title: 'Apply a saved preset' },
      ui.button({
        key: 'browse',
        size: 'small',
        text: 'Browse presets',
        label: 'Browse MCP presets',
        onPress: view.Handler(() => runtime.openPresets()),
      }),
    ),
    ...names.map((preset) =>
      ui.settingsRow(
        { key: `preset-${preset}`, id: `mcp-deck-preset-${preset}`, title: preset },
        ui.row({ gap: 8, wrap: true, align: 'center', justify: 'end' }, [
          ui.button({
            key: 'rename',
            size: 'small',
            text: 'Rename',
            label: `Rename preset ${preset}`,
            disabled: busy,
            onPress: view.Handler(() => void runtime.renamePreset(preset)),
          }),
          ui.button({
            key: 'update',
            size: 'small',
            text: 'Update',
            label: `Update preset ${preset}`,
            disabled: busy,
            onPress: view.Handler(() => void runtime.updatePreset(preset)),
          }),
          ui.button({
            key: 'delete',
            size: 'small',
            text: 'Delete',
            label: `Delete preset ${preset}`,
            disabled: busy,
            onPress: view.Handler(() => void runtime.deletePreset(preset)),
          }),
        ]),
      ),
    ),
  ]

  return section(ui, 'MCP presets', rows)
}

function renderSettingsPage(view, runtime, ui) {
  return view.Memo('mcp-settings', runtime.version(), () => {
    const at = runtime.state

    if (at.prefsError)
      return ui.col({ key: 'error', gap: 12 }, [
        ui.text(at.prefsError, { role: 'alert', color: 'status-danger' }),
        ui.row({ key: 'retry' }, [
          ui.button({
            key: 'retry',
            size: 'small',
            text: 'Retry',
            onPress: view.Handler(() => void runtime.reloadFromFile()),
          }),
        ]),
      ])

    const prefs = at.prefs

    if (!prefs)
      return ui.row({ key: 'loading', gap: 8, align: 'center' }, [
        ui.loader({ key: 'loader', size: 14 }),
        ui.text('Loading MCP preferences…', { role: 'status', color: 'text-weak' }),
      ])

    return ui.col({ key: 'settings', gap: 24, w: 'full', minW: 0 }, [
      at.settings.status ? ui.text(at.settings.status, { role: 'status', size: 12, color: 'text-weak' }) : null,
      renderGroups(view, ui, runtime, prefs),
      renderConnectionPreferences(view, ui, runtime, prefs),
      renderPresets(view, ui, runtime, prefs),
      section(ui, 'About', [
        ui.settingsRow(
          { key: 'about', id: 'mcp-deck-about', title: 'MCP Deck' },
          ui.text(version, {
            size: 12,
            color: 'text-weak',
          }),
        ),
      ]),
    ])
  })
}

function renderSettingsActions(view, runtime, ui) {
  return view.Memo('mcp-settings-actions', runtime.version(), () => {
    const at = runtime.state
    const prefs = at.prefs

    return ui.row({ key: 'actions', gap: 8, align: 'center', wrap: true }, [
      ui.text('Preferences scope', { size: 12, color: 'text-weak' }),
      ui.select({
        key: 'scope',
        label: 'Preferences scope',
        value: at.preferenceScope,
        options: [
          { value: 'global', label: 'Global' },
          ...(prefs?.canUseWorktreeScope ? [{ value: 'worktree', label: 'This folder' }] : []),
        ],
        disabled: !prefs?.canUseWorktreeScope,
        onChange: view.Handler((event) => runtime.setPreferenceScope(event.value ?? 'global')),
      }),
      ui.iconButton({
        key: 'reload',
        icon: 'refresh',
        label: 'Reload preferences',
        help: 'Reload preferences',
        size: 'small',
        variant: 'ghost-muted',
        disabled: at.settings.busy,
        onPress: view.Handler(() => void runtime.reloadFromFile()),
      }),
    ])
  })
}

module.exports = { renderSettingsActions, renderSettingsPage }
