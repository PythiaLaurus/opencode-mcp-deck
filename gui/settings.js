const version = require('./version')
const { mcpStatusLabel, normalizeMcpGroupPath, resolveMcpGroup } = require('./mcp-logic')
const { nativeErrorMessage } = require('./native-config')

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

function safeSegment(value) {
  return String(value || 'server').replaceAll(/[^a-zA-Z0-9_-]+/gu, '-')
}

function mcpGroupRowId(serverKey, name) {
  return ['mcp-deck-group', safeSegment(serverKey), safeSegment(name)].join('-')
}

function uniqueGroupNames(assignments) {
  const paths = Object.values(assignments || {})
    .map((value) => (typeof value === 'string' ? normalizeMcpGroupPath(value) : ''))
    .filter(Boolean)

  return [...new Set(paths)].sort((a, b) => a.localeCompare(b))
}

function nativeDisabledBadge(ui, t, cjk) {
  return ui.box(
    {
      key: 'disabled-badge',
      px: 6,
      py: 1,
      border: 'border-weak',
      borderWidth: 1,
      radius: 5,
      center: true,
      shrink: false,
    },
    [
      ui.text(t('Off by default in config'), {
        key: 'text',
        size: cjk ? 10 : 11,
        color: 'text-weak',
      }),
    ],
  )
}

function groupSelect(view, ui, runtime, row, groups, disabled) {
  const t = runtime.t
  const current = row.override || ''
  const options = [
    { value: '', label: t('Default ({{server}})', { server: row.serverTitle }) },
    ...groups.map((value) => ({ value, label: value })),
    ...(current && !groups.includes(current) ? [{ value: current, label: current }] : []),
    { value: '__new__', label: t('New group…') },
  ]

  return ui.select({
    key: `group-${safeSegment(row.serverKey)}-${safeSegment(row.name)}`,
    label: t('{{server}} group', { server: row.name }),
    value: current,
    options,
    disabled,
    onChange: view.Handler((event) => {
      void runtime.selectGroup(row.serverKey, row.name, event?.value ?? '')
    }),
  })
}

function renderGroupControl(view, ui, runtime, row, groups, showServer) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const disabledEdit = !row.editable || !runtime.canWrite() || runtime.state.nativeConfig.loading
  const source = row.editable && row.source ? row.source : t(row.reason || 'Read only')
  const description = showServer ? `${row.serverTitle} · ${source}` : source
  const status = row.runtime?.status ? mcpStatusLabel(row.runtime.status, t) : ''

  return ui.row(
    {
      key: `${row.serverKey}:${row.name}`,
      id: mcpGroupRowId(row.serverKey, row.name),
      w: 'full',
      px: 16,
      py: 12,
      gap: 12,
      align: 'center',
    },
    [
      ui.col({ key: 'info', gap: 2, grow: 1, minW: 0 }, [
        ui.row(
          { key: 'name-row', gap: 8, align: 'center', wrap: true },
          [
            ui.text(row.name, { key: 'name', size: cjk ? 12 : 13, color: 'text-strong' }),
            row.fields?.disabled === true ? nativeDisabledBadge(ui, t, cjk) : null,
            status
              ? ui.text(status, {
                  key: 'connection-status',
                  size: 11,
                  color: 'text-weak',
                })
              : null,
          ].filter(Boolean),
        ),
        ui.text(description, {
          key: 'description',
          size: 11,
          color: 'text-weak',
          wrap: true,
        }),
      ]),
      ui.row({ key: 'control', gap: 8, align: 'center', justify: 'end', wrap: true }, [
        groupSelect(view, ui, runtime, row, groups, busy(runtime)),
        ui.button({
          key: 'edit',
          size: 'small',
          text: t('Edit'),
          label: t('Edit {{name}} native MCP settings', { name: row.name }),
          disabled: disabledEdit,
          onPress: view.Handler(() => runtime.openNativeConfig(row.serverKey, row.name)),
        }),
      ]),
    ],
  )
}

function createGroupRow(options) {
  return {
    kind: 'server',
    serverKey: options.serverKey,
    serverTitle: options.serverTitle,
    serverMeta: options.serverMeta,
    name: options.name,
    editable: Boolean(options.editable),
    source: options.source || '',
    scope: options.scope || '',
    type: options.type || 'unknown',
    reason: options.reason || '',
    fields: options.fields ?? {},
    runtime: options.runtime,
    override: resolveMcpGroup(options.assignments, options.serverKey, options.name),
  }
}

function runtimeOnlyRows(rows, activeItems, base) {
  const names = new Set(rows.map((row) => row.name))

  return activeItems
    .filter((item) => !names.has(item.name))
    .map((item) =>
      createGroupRow({
        ...base,
        name: item.name,
        editable: false,
        reason: 'No editable configuration file defines this server.',
        fields: {},
        runtime: item,
      }),
    )
}

function buildServerEntry(group, context) {
  const groupWarnings = Array.isArray(group.warnings) ? group.warnings : []

  for (const warning of groupWarnings) context.warnings.add(String(warning))

  const serverKey = String(group.key || group.name || '')

  if (!serverKey) return

  const title = String(group.name || group.key)
  const meta = String(group.label || '').trim() || context.t(group.isLocal ? 'Local' : 'Remote')
  const base = {
    serverKey,
    serverTitle: title,
    serverMeta: meta,
    assignments: context.assignments,
  }
  const configured = Array.isArray(group.servers) ? group.servers : []
  const rows = configured.map((server) =>
    createGroupRow({
      ...base,
      name: server.name,
      editable: server.editable,
      source: server.source,
      scope: server.scope,
      type: server.type,
      reason: server.reason,
      fields: server.fields,
      runtime: server.runtime ?? undefined,
    }),
  )
  const activeForServer = context.activeTarget?.serverId === serverKey ? context.activeItems : []
  const activeByName = new Map(activeForServer.map((item) => [item.name, item]))
  const hydratedRows = rows.map((row) => ({
    ...row,
    runtime: row.runtime ?? activeByName.get(row.name),
  }))
  const allRows = [...hydratedRows, ...runtimeOnlyRows(hydratedRows, activeForServer, base)].sort((left, right) =>
    left.name.localeCompare(right.name),
  )

  return {
    serverKey,
    title,
    meta,
    error: group.error ? String(group.error) : '',
    empty: allRows.length === 0 && !group.error,
    rows: allRows,
  }
}

function buildFallbackEntry(activeTarget, activeItems, assignments, t) {
  const serverKey = String(activeTarget.serverId || '')
  const base = {
    serverKey,
    serverTitle: activeTarget.isLocal ? t('Local') : serverKey,
    serverMeta: t(activeTarget.isLocal ? 'Local' : 'Remote'),
    assignments,
  }
  const rows = [...activeItems]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((item) =>
      createGroupRow({
        ...base,
        name: item.name,
        editable: false,
        reason: 'No editable configuration file defines this server.',
        fields: {},
        runtime: item,
      }),
    )

  return { serverKey, title: base.serverTitle, meta: base.serverMeta, error: '', empty: rows.length === 0, rows }
}

function addCustomGroupRow(root, path, row) {
  const segments = path.split('/').filter(Boolean)
  let node = root
  let currentPath = ''

  for (const segment of segments) {
    currentPath = [currentPath, segment].filter(Boolean).join('/')

    let child = node.children.get(segment)

    if (!child) {
      child = { name: segment, path: currentPath, rows: [], children: new Map() }
      node.children.set(segment, child)
    }

    node = child
  }

  node.rows.push(row)
}

function customGroupBlocks(node, depth) {
  const children = [...node.children.values()].sort((left, right) => left.name.localeCompare(right.name))

  return children.map((child) => {
    const nested = customGroupBlocks(child, depth + 1)
    const rows = child.rows.sort(
      (left, right) => left.serverTitle.localeCompare(right.serverTitle) || left.name.localeCompare(right.name),
    )
    const count = rows.length + nested.reduce((sum, item) => sum + item.count, 0)

    return {
      key: ['group-block', child.path].join('-'),
      kind: 'custom',
      path: child.path,
      title: child.name,
      meta: '',
      depth,
      rows,
      children: nested,
      count,
    }
  })
}

function buildMcpGroups(runtime, prefs) {
  const assignments = prefs?.mcpServerGroups ?? {}
  const native = runtime.state.nativeConfig ?? { loading: false, error: '', groups: [] }
  const nativeGroups = Array.isArray(native.groups) ? native.groups : []
  const activeTarget = runtime.state.target
  const activeItems = Array.isArray(runtime.state.mcp?.items) ? runtime.state.mcp.items : []
  const warnings = new Set()
  const context = { activeTarget, activeItems, assignments, t: runtime.t, warnings }
  const serverEntries = []
  const seenServers = new Set()

  for (const group of nativeGroups) {
    const entry = buildServerEntry(group, context)

    if (entry) {
      seenServers.add(entry.serverKey)
      serverEntries.push(entry)
    }
  }

  if (activeTarget && activeItems.length > 0 && !seenServers.has(activeTarget.serverId))
    serverEntries.push(buildFallbackEntry(activeTarget, activeItems, assignments, runtime.t))

  const customRoot = { rows: [], children: new Map() }
  const defaults = new Map()

  for (const entry of serverEntries) {
    for (const row of entry.rows) {
      if (row.override) {
        addCustomGroupRow(customRoot, row.override, row)
      } else {
        const list = defaults.get(entry.serverKey) ?? []

        list.push(row)
        defaults.set(entry.serverKey, list)
      }
    }
  }

  const blocks = customGroupBlocks(customRoot, 0)

  for (const entry of serverEntries) {
    if (entry.error) {
      blocks.push({
        key: ['group-block-server', entry.serverKey].join('-'),
        kind: 'server',
        serverKey: entry.serverKey,
        title: entry.title,
        meta: entry.meta,
        error: entry.error,
        depth: 0,
        rows: [],
        children: [],
        count: 0,
      })
      continue
    }

    const rows = (defaults.get(entry.serverKey) ?? []).sort((left, right) => left.name.localeCompare(right.name))

    if (rows.length > 0 || entry.empty)
      blocks.push({
        key: ['group-block-server', entry.serverKey].join('-'),
        kind: 'server',
        serverKey: entry.serverKey,
        title: entry.title,
        meta: entry.meta,
        error: '',
        depth: 0,
        rows,
        children: [],
        count: rows.length,
      })
  }

  return { blocks, warnings: [...warnings] }
}

function renderGroupBlock(view, ui, runtime, block, groups, depth = block.depth ?? 0) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  let rows = null

  if (block.error)
    rows = [
      ui.settingsRow(
        {
          key: 'error',
          id: mcpGroupRowId(block.serverKey, 'error'),
          title: t('Could not load MCP configuration'),
          description: nativeErrorMessage(block.error, t),
        },
        ui.button({
          key: 'retry',
          size: 'small',
          text: t('Retry'),
          onPress: view.Handler(() => void runtime.refreshNativeConfig()),
        }),
      ),
    ]
  else if (block.kind === 'server' && block.rows.length === 0)
    rows = [
      ui.settingsRow({
        key: 'empty',
        id: mcpGroupRowId(block.serverKey, 'empty'),
        title: t('No MCP servers'),
      }),
    ]
  else if (block.rows.length > 0)
    rows = block.rows.map((row) => renderGroupControl(view, ui, runtime, row, groups, block.kind === 'custom'))

  const children = (block.children ?? []).map((child) =>
    renderGroupBlock(view, ui, runtime, child, groups, child.depth ?? depth + 1),
  )
  const count = block.kind === 'custom' ? block.count : block.rows.length

  return ui.col(
    { key: block.key, gap: cjk ? 8 : 6, w: 'full', ...(depth > 0 && { pl: 16 }) },
    [
      ui.row({ key: 'heading', gap: 8, align: 'center', justify: 'between', w: 'full', px: 2 }, [
        ui.text(block.title, {
          key: 'name',
          size: cjk ? 12 : 13,
          weight: 'semibold',
          color: 'text-strong',
          wrap: true,
          grow: 1,
        }),
        block.kind === 'server'
          ? ui.text(block.meta, { key: 'meta', size: 11, color: 'text-weak' })
          : ui.text(String(count), { key: 'count', size: 11, color: 'text-weak' }),
      ]),
      rows ? ui.settingsList({ key: 'list', w: 'full' }, rows) : null,
      ...children,
    ].filter(Boolean),
  )
}

function renderGroups(view, ui, runtime, prefs) {
  const at = runtime.state
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const native = at.nativeConfig ?? { loading: false, error: '', groups: [] }
  const built = buildMcpGroups(runtime, prefs)
  const groups = uniqueGroupNames(prefs.mcpServerGroups)
  const heading = ui.col({ key: 'heading', gap: cjk ? 4 : 2 }, [
    ui.text(t('MCP groups'), { size: cjk ? 12 : 13, weight: 'semibold', color: 'text-strong' }),
  ])
  let content

  if (native.error)
    content = [
      ui.settingsList({ key: 'groups-error-list', w: 'full' }, [
        ui.settingsRow(
          {
            key: 'groups-error',
            id: 'mcp-deck-groups-error',
            title: t('Could not load MCP configuration'),
            description: nativeErrorMessage(native.error, t),
          },
          ui.button({
            key: 'retry',
            size: 'small',
            text: t('Retry'),
            onPress: view.Handler(() => void runtime.refreshNativeConfig()),
          }),
        ),
      ]),
    ]
  else if (native.loading && built.blocks.length === 0)
    content = [
      ui.settingsList({ key: 'groups-loading-list', w: 'full' }, [
        ui.settingsRow({
          key: 'groups-loading',
          id: 'mcp-deck-groups-loading',
          title: t('Loading MCP configuration…'),
        }),
      ]),
    ]
  else if (built.blocks.length === 0)
    content = [
      ui.settingsList({ key: 'groups-empty-list', w: 'full' }, [
        ui.settingsRow({ key: 'groups-empty', id: 'mcp-deck-groups-empty', title: t('No MCP servers') }),
      ]),
    ]
  else content = built.blocks.map((block) => renderGroupBlock(view, ui, runtime, block, groups))

  const warnings = built.warnings

  return ui.col(
    { key: 'MCP groups', gap: cjk ? 12 : 10, w: 'full' },
    [
      heading,
      ...content,
      warnings.length > 0
        ? ui.col({ key: 'configuration-warnings', gap: cjk ? 4 : 2, w: 'full' }, [
            ui.text(t('Configuration warnings'), {
              size: cjk ? 11 : 12,
              weight: 'semibold',
              color: 'text-strong',
            }),
            ui.text(warnings.join(' '), {
              size: 11,
              color: 'text-weak',
              wrap: true,
              ...(cjk && { lineHeight: 16 }),
            }),
          ])
        : null,
    ].filter(Boolean),
  )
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
