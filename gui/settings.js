const version = require('./version')

function section(ui, title, rows, description) {
  return ui.col({ key: title, gap: 6, w: 'full' }, [
    ui.col({ key: 'heading', gap: 2 }, [
      ui.text(title, { size: 13, weight: 'semibold', color: 'text-strong' }),
      description ? ui.text(description, { size: 11, color: 'text-weak', wrap: true }) : null,
    ]),
    ui.settingsList({ key: 'list', w: 'full' }, rows),
  ])
}

function busy(runtime) {
  return Boolean(runtime.state.settings.busy || runtime.state.prefsLoading)
}

function overrideNote(runtime, prefs, key) {
  if (runtime.state.preferenceScope !== 'worktree') return ''

  return prefs.folderOverrides?.[key] ? ' Overrides All folders.' : ' Uses the All folders value.'
}

function groupSelect(view, ui, runtime, server, groups, current, disabled) {
  return ui.select({
    key: `group-${server}`,
    label: `${server} group`,
    value: groups.includes(current) ? current : '',
    options: [
      { value: '', label: 'Ungrouped' },
      ...groups.map((value) => ({ value, label: value })),
      { value: '__new__', label: 'New group…' },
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
  return ui.col({ key: `group-block-${group}`, gap: 4, w: 'full' }, [
    ui.row({ key: 'heading', gap: 6, align: 'center', px: 2 }, [
      ui.text(group, { size: 12, weight: 'semibold', color: 'text-strong' }),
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

  return ui.col({ key: 'MCP groups', gap: 10, w: 'full' }, [
    ui.col({ key: 'heading', gap: 2 }, [
      ui.text('MCP groups', { size: 13, weight: 'semibold', color: 'text-strong' }),
      ui.text('Shared across all folders. Choose a group for each MCP server.', {
        size: 11,
        color: 'text-weak',
        wrap: true,
      }),
    ]),
    servers.length > 0
      ? ui.col(
          { key: 'group-blocks', gap: 12, w: 'full' },
          ordered.map((group) => renderGroupBlock(view, ui, runtime, prefs, group, grouped.get(group) ?? [], groups)),
        )
      : ui.settingsList({ key: 'empty-list', w: 'full' }, [
          ui.settingsRow({ key: 'empty', id: 'mcp-deck-groups-empty', title: 'No MCP servers' }),
        ]),
  ])
}

function renderScopeCard(view, ui, runtime, prefs) {
  const at = runtime.state
  const folder = runtime.folderPath()
  const name = runtime.folderName() || 'current folder'
  const canUseFolder = Boolean(prefs.canUseWorktreeScope && folder)
  const scope = canUseFolder && at.preferenceScope === 'worktree' ? 'worktree' : 'global'
  let description = 'Applies to every folder.'

  if (canUseFolder)
    description =
      scope === 'worktree'
        ? `Applies only to this folder (${name}) and overrides All folders.`
        : 'Applies to all folders unless a folder has its own saved settings.'

  const hasFolderOverride = Boolean(prefs.folderOverrides?.persistMcp)

  return ui.col(
    {
      key: 'scope-card',
      w: 'full',
      gap: 10,
      pad: 14,
      fill: 'surface-1',
      border: 'border-weak',
      borderWidth: 1,
      radius: 10,
    },
    [
      ui.row({ key: 'scope-row', gap: 12, align: 'center', justify: 'between', wrap: true }, [
        ui.col({ key: 'scope-copy', gap: 2, grow: 1, minW: 0 }, [
          ui.text('Settings scope', { size: 13, weight: 'semibold', color: 'text-strong' }),
          ui.text(description, { size: 12, color: 'text-weak', wrap: true }),
        ]),
        canUseFolder
          ? ui.select({
              key: 'scope',
              label: 'Settings scope',
              value: scope,
              options: [
                { value: 'global', label: 'All folders' },
                { value: 'worktree', label: `This folder — ${name}` },
              ],
              disabled: busy(runtime),
              onChange: view.Handler((event) => runtime.setPreferenceScope(event?.value ?? 'global')),
            })
          : ui.text('All folders', { size: 12, weight: 'semibold', color: 'text-strong' }),
      ]),
      canUseFolder
        ? null
        : ui.text('Open a folder or session to configure settings for one folder.', {
            size: 11,
            color: 'text-weak',
            wrap: true,
          }),
      scope === 'worktree' ? ui.text(`Folder: ${folder}`, { size: 11, color: 'text-weak', wrap: true }) : null,
      canUseFolder && scope === 'global' && hasFolderOverride
        ? ui.text('Current folder has saved connection settings. Switch to This folder to edit them.', {
            size: 11,
            color: 'text-weak',
            wrap: true,
          })
        : null,
      ui.text(
        'Changes save immediately for the selected scope. Switching scope only changes what you edit; it does not copy or move settings.',
        { size: 11, color: 'text-weak', wrap: true },
      ),
      at.prefsLoading
        ? ui.row({ key: 'scope-loading', gap: 6, align: 'center' }, [
            ui.loader({ key: 'loader', size: 12 }),
            ui.text('Loading settings…', { size: 11, color: 'text-weak' }),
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
  const scope = runtime.scopeLabel()
  const clearDescription =
    runtime.state.preferenceScope === 'worktree'
      ? 'Forget remembered choices for this folder without changing current connections.'
      : 'Forget remembered choices for all folders without changing current connections.'

  return section(
    ui,
    'Connection settings',
    [
      ui.settingsRow(
        {
          key: 'persist',
          id: 'mcp-deck-persist',
          title: 'Remember MCP states',
          description: `Reconnect remembered servers automatically.${overrideNote(runtime, prefs, 'persistMcp')}`,
        },
        ui.switch({
          key: 'switch',
          label: 'Remember MCP states',
          checked: prefs.selectedPersistMcp,
          disabled,
          onChange: view.Handler((event) => void runtime.setPersistMcp(Boolean(event.checked))),
        }),
      ),
      ui.settingsRow(
        {
          key: 'clear',
          id: 'mcp-deck-clear',
          title: 'Remembered MCP states',
          description: clearDescription,
        },
        ui.button({
          key: 'clear',
          size: 'small',
          text: 'Clear remembered states',
          disabled,
          onPress: view.Handler(() => void runtime.clearMcpStates()),
        }),
      ),
    ],
    `Saved immediately for ${scope}.`,
  )
}

function renderPresets(view, ui, runtime, prefs) {
  const at = runtime.state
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
        title: 'Save current MCP states',
        description: canSave
          ? "Save this session's server states as a shared preset."
          : 'Open a session and wait for MCP states to finish loading.',
      },
      ui.row({ gap: 8, align: 'center', justify: 'end' }, [
        ui.field({
          key: 'name',
          editor: runtime.editors.presetName,
          label: 'Preset name',
          placeholder: 'Preset name',
          size: 'small',
          w: 160,
          disabled,
        }),
        ui.button({
          key: 'save',
          size: 'small',
          text: 'Save preset',
          label: 'Save MCP preset',
          disabled: disabled || !name.trim() || !canSave,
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
    ...names.map((preset) => {
      const states = prefs.mcpPresets?.[preset] ?? {}
      const total = Object.keys(states).length
      const enabled = Object.values(states).filter((state) => state === 'enabled').length

      return ui.settingsRow(
        {
          key: `preset-${preset}`,
          id: `mcp-deck-preset-${preset}`,
          title: preset,
          ...(total > 0 && { description: `${enabled} of ${total} servers enabled` }),
        },
        ui.row({ gap: 8, wrap: true, align: 'center', justify: 'end' }, [
          ui.button({
            key: 'rename',
            size: 'small',
            text: 'Rename',
            label: `Rename preset ${preset}`,
            disabled,
            onPress: view.Handler(() => void runtime.renamePreset(preset)),
          }),
          ui.button({
            key: 'update',
            size: 'small',
            text: 'Update',
            label: `Update preset ${preset}`,
            disabled: disabled || !canSave,
            onPress: view.Handler(() => void runtime.updatePreset(preset)),
          }),
          ui.button({
            key: 'delete',
            size: 'small',
            text: 'Delete',
            label: `Delete preset ${preset}`,
            disabled,
            onPress: view.Handler(() => void runtime.deletePreset(preset)),
          }),
        ]),
      )
    }),
  ]

  return section(
    ui,
    'MCP presets',
    rows,
    'Shared across all folders. Applying a preset changes connections in the current session.',
  )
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

    return ui.col({ key: 'settings', gap: 20, w: 'full', minW: 0 }, [
      renderScopeCard(view, ui, runtime, prefs),
      renderStatus(ui, at),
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
  return view.Memo('mcp-settings-actions', runtime.version(), () =>
    ui.row({ key: 'actions', gap: 8, align: 'center', wrap: true }, [
      ui.iconButton({
        key: 'reload',
        icon: 'refresh',
        label: 'Reload preferences',
        help: 'Reload preferences',
        size: 'small',
        variant: 'ghost-muted',
        disabled: busy(runtime),
        onPress: view.Handler(() => void runtime.reloadFromFile()),
      }),
    ]),
  )
}

module.exports = { renderSettingsActions, renderSettingsPage }
