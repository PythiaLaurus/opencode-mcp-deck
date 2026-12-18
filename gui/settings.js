const version = require('./version')

function section(ui, title, description, rows) {
  return ui.col({ key: title, gap: 6 }, [
    ui.text(title, { size: 13, weight: 'semibold', color: 'text-strong' }),
    description ? ui.text(description, { size: 12, color: 'text-weak' }) : null,
    ui.settingsList({ key: 'list' }, rows),
  ])
}

function renderGroupControl(view, ui, runtime, server, prefs, groups) {
  const at = runtime.state
  const busy = Boolean(at.settings.groupBusy[server] || at.settings.busy)
  const current = prefs.mcpServerGroups?.[server]
  const draft = runtime.groupDraft(server)
  const creating = at.settings.newGroupFor === server
  const newText = runtime.editors.newGroup.Text()
  const text = creating ? newText : draft
  const controls = [
    ui.select({
      key: 'select',
      label: `${server} existing group`,
      value: groups.includes(draft) ? draft : '',
      options: [{ value: '', label: 'Ungrouped' }, ...groups.map((value) => ({ value, label: value }))],
      disabled: busy,
      onChange: view.Handler((event) => runtime.setGroupDraft(server, event.value ?? '')),
    }),
    ui.button({
      key: 'new',
      size: 'small',
      variant: 'ghost',
      text: 'New group',
      disabled: busy,
      onPress: view.Handler(() => runtime.startNewGroup(server)),
    }),
  ]

  if (creating)
    controls.push(
      ui.field({
        key: 'new-name',
        editor: runtime.editors.newGroup,
        label: `${server} new group`,
        size: 'small',
        invalid: newText.length > 64,
        disabled: busy,
      }),
    )

  if (creating || draft !== (current ?? ''))
    controls.push(
      ui.button({
        key: 'save',
        size: 'small',
        text: 'Save group',
        disabled: busy || text.length > 64 || (creating && !text.trim()),
        onPress: view.Handler(() => void runtime.saveGroup(server)),
      }),
      ui.button({
        key: 'cancel',
        size: 'small',
        variant: 'ghost',
        text: 'Cancel',
        disabled: busy,
        onPress: view.Handler(() => runtime.cancelGroupEdit(server)),
      }),
    )

  return ui.settingsRow(
    { key: server, id: `mcp-deck-group-${server}`, title: server },
    ui.row({ gap: 8, wrap: true, align: 'center', justify: 'end' }, controls),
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
      : [ui.settingsRow({ key: 'empty', id: 'mcp-deck-groups-empty', title: 'No MCP servers loaded' })]

  return section(ui, 'MCP groups', 'Assignments are user-wide and retained when servers are absent.', rows)
}

function renderConnectionPreferences(view, ui, runtime, prefs) {
  const busy = runtime.state.settings.busy

  return section(ui, 'Connection preferences', undefined, [
    ui.settingsRow(
      {
        key: 'persist',
        id: 'mcp-deck-persist',
        title: 'Remember MCP states',
        description: 'Remember desired connections for this scope.',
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
      { key: 'limit', id: 'mcp-deck-limit', title: 'MCP item limit', description: '0 shows every matching server.' },
      ui.button({
        key: 'limit',
        size: 'small',
        text: prefs.selectedItemLimit ? String(prefs.selectedItemLimit) : 'All',
        disabled: busy,
        onPress: view.Handler(() => void runtime.promptItemLimit()),
      }),
    ),
    ui.settingsRow(
      { key: 'clear', id: 'mcp-deck-clear', title: 'Remembered MCP states' },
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
      ui.row({ gap: 8, wrap: true, align: 'center', justify: 'end' }, [
        ui.field({
          key: 'name',
          editor: runtime.editors.presetName,
          label: 'Preset name',
          size: 'small',
          disabled: busy,
        }),
        ui.button({
          key: 'save',
          size: 'small',
          text: 'Save MCP preset',
          disabled: busy || !name.trim(),
          onPress: view.Handler(() => void runtime.savePresetFromCurrent()),
        }),
      ]),
    ),
    ui.settingsRow(
      { key: 'browse', id: 'mcp-deck-browse-presets', title: 'Preview and apply MCP presets' },
      ui.button({
        key: 'browse',
        size: 'small',
        text: 'Browse MCP presets',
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
            disabled: busy,
            onPress: view.Handler(() => void runtime.renamePreset(preset)),
          }),
          ui.button({
            key: 'update',
            size: 'small',
            text: 'Update',
            disabled: busy,
            onPress: view.Handler(() => void runtime.updatePreset(preset)),
          }),
          ui.button({
            key: 'delete',
            size: 'small',
            text: 'Delete',
            disabled: busy,
            onPress: view.Handler(() => void runtime.deletePreset(preset)),
          }),
        ]),
      ),
    ),
  ]

  return section(ui, 'MCP presets', undefined, rows)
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
      section(ui, 'About', undefined, [
        ui.settingsRow({
          key: 'about',
          id: 'mcp-deck-about',
          title: `MCP Deck ${version}`,
          description: 'MCP-only fork; installed revision is pinned.',
        }),
      ]),
    ])
  })
}

function renderSettingsActions(view, runtime, ui) {
  return view.Memo('mcp-settings-actions', runtime.version(), () => {
    const at = runtime.state
    const prefs = at.prefs

    return ui.row({ key: 'actions', gap: 8, align: 'center', wrap: true }, [
      ui.select({
        key: 'scope',
        label: 'MCP Deck preference scope',
        value: at.preferenceScope,
        options: [
          { value: 'global', label: 'Global' },
          ...(prefs?.canUseWorktreeScope ? [{ value: 'worktree', label: 'Worktree' }] : []),
        ],
        disabled: !prefs?.canUseWorktreeScope,
        onChange: view.Handler((event) => runtime.setPreferenceScope(event.value ?? 'global')),
      }),
      ui.iconButton({
        key: 'reload',
        icon: 'refresh',
        label: 'Reload preferences',
        help: 'Reload private preferences',
        size: 'small',
        variant: 'ghost-muted',
        disabled: at.settings.busy,
        onPress: view.Handler(() => void runtime.reloadFromFile()),
      }),
    ])
  })
}

module.exports = { renderSettingsActions, renderSettingsPage }
