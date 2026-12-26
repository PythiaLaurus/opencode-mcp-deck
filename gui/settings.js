const {
  dragDisabled,
  headingStyle,
  groupContents,
  groupDrop,
  groupGap,
  dropWarning,
  undoButton,
  groupGrip,
  rowDrop,
  rowGrip,
  serverBadge,
} = require('./group-controls')
const version = require('./version')
const { pathParts, searchField, sourceText } = require('./ui-helpers')
const {
  collectMcpGroupPaths,
  compareGroupChildren,
  matchingMcpPreset,
  matchesFilter,
  namedGroupDefaults,
  parseServerGroupIdentity,
  resolveMcpGroup,
  rowComparator,
  serverGroupScopeKey,
} = require('./mcp-logic')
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

function renderGroupControl(view, ui, runtime, row, showServer) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const disabledEdit = !row.editable || !runtime.canWrite() || runtime.state.nativeConfig.loading
  const path = row.editable && row.source
  const source = path || nativeErrorMessage(row.reason, t) || t('Read only')
  const description = showServer ? `${row.serverTitle} · ${source}` : source
  const details = { key: 'description', size: 13, lineHeight: 18, color: 'text-base', wrap: true }

  return ui.row(
    {
      key: `${row.serverKey}:${row.name}`,
      id: mcpGroupRowId(row.serverKey, row.name),
      w: 'full',
      py: 19,
      gap: 4,
      align: 'center',
      hoverGroup: true,
    },
    [
      rowGrip(view, ui, runtime, row.serverKey, row.name),
      ui.col({ key: 'info', gap: 4, grow: 1, minW: 0, shrink: true }, [
        ui.row(
          { key: 'name-row', gap: 8, align: 'center', wrap: true },
          [
            ui.text(row.name, {
              key: 'name',
              minW: 0,
              wrap: true,
              size: 13,
              lineHeight: 18,
              weight: 'medium',
              color: 'text-strong',
            }),
            row.fields?.disabled === true ? nativeDisabledBadge(ui, t, cjk) : null,
          ].filter(Boolean),
        ),
        path ? sourceText(ui, description, details) : ui.text(description, details),
      ]),
      ui.row({ key: 'control', gap: 8, align: 'center', justify: 'end', shrink: false, wrap: true }, [
        ui.button({
          key: 'assign',
          size: 'small',
          text: t('Group…'),
          label: t('Choose a group for {{name}}', { name: row.name }),
          disabled: !runtime.state.prefs || dragDisabled(runtime) || !runtime.canWrite(),
          onPress: view.Handler(() => void runtime.chooseMcpGroup(row.serverKey, row.name)),
        }),
        ui.button({
          key: 'edit',
          size: 'small',
          text: t('Edit'),
          label: t('Edit {{name}} native MCP settings', { name: row.name }),
          disabled: disabledEdit,
          onPress: view.Handler(() => runtime.openNativeConfig(row.serverKey, row.name)),
        }),
      ]),
    ].filter(Boolean),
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
      }),
    )
}

function buildServerEntry(group, context) {
  const groupWarnings = Array.isArray(group.warnings) ? group.warnings : []

  for (const warning of groupWarnings) context.warnings.add(nativeErrorMessage(String(warning), context.t))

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
    }),
  )
  const activeForServer = context.activeTarget?.serverId === serverKey ? context.activeItems : []
  const allRows = [...rows, ...runtimeOnlyRows(rows, activeForServer, base)].sort((left, right) =>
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
      }),
    )

  return { serverKey, title: base.serverTitle, meta: base.serverMeta, error: '', empty: rows.length === 0, rows }
}

function ensureCustomGroupNode(root, segments, explicit = false) {
  let node = root

  for (const segment of segments) {
    const key = segment
    let child = node.children.get(key)

    if (!child) {
      child = {
        name: segment,
        path: [node.path, segment].filter(Boolean).join('/'),
        relative: [node.relative, segment].filter(Boolean).join('/'),
        rows: [],
        children: new Map(),
        explicit: false,
      }
      node.children.set(key, child)
    }

    node = child
  }

  if (explicit) node.explicit = true

  return node
}

function addCustomGroupRow(root, segments, row) {
  ensureCustomGroupNode(root, segments).rows.push(row)
}

function customGroupBlocks(node, depth, orderMap, query, context = {}) {
  const children = [...node.children.values()].sort((left, right) =>
    compareGroupChildren(left.name, right.name, node.path, orderMap),
  )

  return children.flatMap((child) => {
    const nested = customGroupBlocks(child, depth + 1, orderMap, query, context)
    const rows = child.rows.sort(context.compare)
    const displayPath = context.serverTitle
      ? [context.serverTitle, child.relative].filter(Boolean).join('/')
      : child.path
    const pathMatches =
      !query || child.path.toLocaleLowerCase().includes(query) || displayPath.toLocaleLowerCase().includes(query)

    if (rows.length === 0 && nested.length === 0 && !(child.explicit && pathMatches)) return []

    const count = rows.length + nested.reduce((sum, item) => sum + item.count, 0)

    return [
      {
        key: ['group-block', child.path].join('-'),
        kind: 'custom',
        path: child.path,
        relativePath: child.relative,
        displayPath,
        parentPath: node.path,
        serverKey: context.serverKey || '',
        title: child.name,
        meta: '',
        depth,
        rows,
        children: nested,
        count,
      },
    ]
  })
}

function rowMatchesQuery(row, query) {
  if (!query) return true

  return matchesFilter(query, row.name, row.serverTitle, row.source, row.reason, row.override)
}

function filteredServerEntries(runtime, prefs, options, context) {
  const native = runtime.state.nativeConfig ?? { loading: false, error: '', groups: [] }
  const nativeGroups = Array.isArray(native.groups) ? native.groups : []
  const query = String(options.query ?? '')
    .trim()
    .toLocaleLowerCase()
  const serverFilter = String(options.serverFilter ?? '')
  const serverEntries = []
  const seenServers = new Set()

  for (const group of nativeGroups) {
    if (serverFilter && group.key !== serverFilter) continue

    const entry = buildServerEntry(group, context)

    if (!entry) continue

    seenServers.add(entry.serverKey)

    if (entry.error) {
      if (!query || matchesFilter(query, entry.title, entry.meta)) serverEntries.push(entry)

      continue
    }

    if (query && entry.rows.length === 0 && !matchesFilter(query, entry.title, entry.meta)) continue

    const rows = entry.rows.filter((row) => rowMatchesQuery(row, query))

    serverEntries.push({ ...entry, rows, empty: rows.length === 0 })
  }

  const activeTarget = context.activeTarget
  const activeItems = context.activeItems

  if (
    activeTarget &&
    activeItems.length > 0 &&
    !seenServers.has(activeTarget.serverId) &&
    (!serverFilter || activeTarget.serverId === serverFilter)
  ) {
    const entry = buildFallbackEntry(activeTarget, activeItems, context.assignments, runtime.t)
    const rows = entry.rows.filter((row) => rowMatchesQuery(row, query))

    if (!query || rows.length > 0 || matchesFilter(query, entry.title, entry.meta))
      serverEntries.push({ ...entry, rows, empty: rows.length === 0 })
  }

  return serverEntries
}

function groupRoot(path = '') {
  return { path, relative: '', rows: [], children: new Map() }
}

function seedExplicitGroupPath(path, customRoot, serverStates) {
  const parsed = parseServerGroupIdentity(path)

  if (parsed) {
    if (parsed.segments.length === 0) return

    const state = serverStates.get(parsed.serverKey)

    if (state) ensureCustomGroupNode(state.root, parsed.segments, true)

    return
  }

  const segments = path.split('/').filter(Boolean)

  if (segments.length > 0) ensureCustomGroupNode(customRoot, segments, true)
}

function pushDefaultRow(defaults, serverKey, row) {
  const list = defaults.get(serverKey) ?? []

  list.push(row)
  defaults.set(serverKey, list)
}

function placeServerRow(entry, row, customRoot, serverStates, defaults) {
  if (!row.override) {
    pushDefaultRow(defaults, entry.serverKey, row)

    return
  }

  const parsed = parseServerGroupIdentity(row.override)

  if (parsed) {
    const state =
      parsed.serverKey === entry.serverKey && parsed.segments.length > 0 ? serverStates.get(entry.serverKey) : undefined

    if (state) {
      addCustomGroupRow(state.root, parsed.segments, row)

      return
    }

    pushDefaultRow(defaults, entry.serverKey, row)

    return
  }

  const segments = row.override.split('/').filter(Boolean)

  if (segments.length > 0) addCustomGroupRow(customRoot, segments, row)
  else pushDefaultRow(defaults, entry.serverKey, row)
}

function serverGroupBlock(entry, state, defaults, orderMap, query, compare) {
  const scopeRoot = state?.scopeRoot ?? serverGroupScopeKey(entry.serverKey)

  if (entry.error) {
    return {
      key: ['server-group-block', entry.serverKey].join('-'),
      kind: 'server',
      serverKey: entry.serverKey,
      path: scopeRoot,
      displayPath: entry.title,
      title: entry.title,
      meta: entry.meta,
      error: entry.error,
      empty: false,
      depth: 0,
      rows: [],
      children: [],
      count: 0,
    }
  }

  const rows = [...(defaults.get(entry.serverKey) ?? [])].sort(compare)
  const children = state
    ? customGroupBlocks(state.root, 1, orderMap, query, {
        compare,
        serverKey: entry.serverKey,
        serverTitle: entry.title,
      })
    : []
  const count = rows.length + children.reduce((sum, item) => sum + item.count, 0)

  if (count === 0) return

  return {
    key: ['server-group-block', entry.serverKey].join('-'),
    kind: 'server',
    serverKey: entry.serverKey,
    path: scopeRoot,
    displayPath: entry.title,
    title: entry.title,
    meta: entry.meta,
    error: '',
    empty: false,
    depth: 0,
    rows,
    children,
    count,
  }
}

function buildMcpGroups(runtime, prefs, options = {}) {
  const assignments = prefs?.mcpServerGroups ?? {}
  const orderMap = prefs?.mcpGroupOrder ?? {}
  const query = String(options.query ?? '')
    .trim()
    .toLocaleLowerCase()
  const activeItems = Array.isArray(runtime.state.mcp?.items) ? runtime.state.mcp.items : []
  const warnings = new Set()
  const context = { activeTarget: runtime.state.target, activeItems, assignments, t: runtime.t, warnings }
  const serverEntries = filteredServerEntries(runtime, prefs, options, context)
  const customRoot = groupRoot()
  const serverStates = new Map()

  for (const entry of serverEntries) {
    const scopeRoot = serverGroupScopeKey(entry.serverKey)

    serverStates.set(entry.serverKey, {
      entry,
      scopeRoot,
      root: groupRoot(scopeRoot),
    })
  }

  const explicitPaths = collectMcpGroupPaths(assignments, prefs?.mcpGroupPaths)

  for (const path of explicitPaths) seedExplicitGroupPath(path, customRoot, serverStates)

  const defaults = new Map()

  for (const entry of serverEntries) {
    for (const row of entry.rows) placeServerRow(entry, row, customRoot, serverStates, defaults)
  }

  const compare = rowComparator(prefs?.mcpRowOrder)
  const customBlocks = customGroupBlocks(customRoot, 0, orderMap, query, { compare })
  const serverBlocks = serverEntries
    .map((entry) => serverGroupBlock(entry, serverStates.get(entry.serverKey), defaults, orderMap, query, compare))
    .filter(Boolean)

  const blocks = [...customBlocks, ...serverBlocks].sort((a, b) => compareGroupChildren(a.path, b.path, '', orderMap))

  return { blocks, warnings: [...warnings] }
}

function groupHoverVisible(runtime, path) {
  const hovered = runtime.state.hoveredGroup || ''

  if (!path || !hovered) return false

  if (hovered === path) return true

  return hovered.startsWith(path) && hovered.charAt(path.length) === '/'
}

function groupHoverHandler(view, runtime, path, parentPath) {
  return view.Handler((event) => {
    if (event?.entered) {
      runtime.setHoveredGroup(path)

      return
    }

    if ((runtime.state.hoveredGroup || '') === path) runtime.setHoveredGroup(parentPath || '')
  })
}

function renderGroupBlock(view, ui, runtime, block, depth = block.depth ?? 0) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const hoverPath = block.path || ''
  const displayPath = block.displayPath || (block.kind === 'server' ? block.title : block.path)
  const hoverVisible = hoverPath ? groupHoverVisible(runtime, hoverPath) : false
  const collapseKey = block.path
  const collapsed = Array.isArray(runtime.state.collapsedGroups) && runtime.state.collapsedGroups.includes(collapseKey)
  const groupName = displayPath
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
  else if (block.kind === 'server' && block.empty)
    rows = [
      ui.settingsRow({
        key: 'empty',
        id: mcpGroupRowId(block.serverKey, 'empty'),
        title: t('No MCP servers'),
      }),
    ]

  const contents = collapsed
    ? []
    : groupContents(
        runtime,
        block,
        (items, start, followsChild) =>
          ui.settingsList(
            { key: start ? `list-${start}` : 'list', w: 'full', ...(followsChild && { mt: 4 }) },
            items.map((row) =>
              rowDrop(
                view,
                ui,
                runtime,
                row.serverKey,
                row.name,
                block,
                renderGroupControl(view, ui, runtime, row, block.kind === 'custom'),
              ),
            ),
          ),
        (child) => [
          groupGap(view, ui, runtime, child, 6),
          renderGroupBlock(view, ui, runtime, child, child.depth ?? depth + 1),
        ],
      )
  const count = block.count
  const grip = groupGrip(view, ui, runtime, block)
  const heading = ui.row(
    {
      key: 'heading',
      ...headingStyle(runtime, block),
      gap: 2,
      align: 'center',
      justify: 'between',
      w: 'full',
      px: 2,
      pb: (rows || block.rows.length > 0) && !collapsed ? 4 : 0,
      hoverGroup: true,
    },
    [
      grip,
      ui.iconButton({
        key: 'collapse',
        icon: collapsed ? 'chevron-right' : 'chevron-down',
        label: t(collapsed ? 'Expand {{group}}' : 'Collapse {{group}}', { group: groupName }),
        help: t(collapsed ? 'Expand {{group}}' : 'Collapse {{group}}', { group: groupName }),
        size: 'small',
        variant: 'ghost-muted',
        onPress: view.Handler(() => runtime.toggleGroupCollapsed(collapseKey)),
      }),
      ui.row(
        { key: 'title', gap: 6, align: 'center', grow: 1, minW: 0 },
        [
          ui.text(block.title, {
            key: 'name',
            size: cjk ? 12 : 13,
            weight: 'semibold',
            color: 'text-strong',
            minW: 0,
            shrink: true,
            wrap: true,
          }),
          ui.text(String(count), { key: 'count', size: 11, color: 'text-weak', shrink: false }),
          block.kind === 'server' ? serverBadge(ui, t, cjk) : null,
        ].filter(Boolean),
      ),
      block.kind === 'server' ? ui.text(block.meta, { key: 'meta', size: 11, color: 'text-weak' }) : null,
      dropWarning(ui, runtime, block.path),
      ...(block.kind === 'custom' && block.path
        ? [
            ['rename-group', t('Rename'), t('Rename {{group}}', { group: displayPath }), runtime.renameGroup],
            ['delete-group', t('Delete'), t('Delete {{group}}', { group: displayPath }), runtime.deleteGroup],
          ].map(([key, text, label, action]) =>
            ui.box({ key: `${key}-slot`, h: 24, center: true, shrink: false, ...(!hoverVisible && { opacity: 0 }) }, [
              ui.button({
                key,
                text,
                label,
                help: label,
                size: 'small',
                variant: 'ghost-muted',
                disabled: !hoverVisible || busy(runtime),
                onPress: view.Handler(() => void action(block.path)),
              }),
            ]),
          )
        : []),
      hoverPath
        ? ui.box({ key: 'add-slot', w: 24, h: 24, center: true, shrink: false, ...(!hoverVisible && { opacity: 0 }) }, [
            ui.iconButton({
              key: 'add-group',
              icon: 'plus',
              label: t('New group in {{group}}', { group: displayPath }),
              help: t('New group in {{group}}', { group: displayPath }),
              size: 'small',
              variant: 'ghost-muted',
              disabled: !hoverVisible || busy(runtime),
              onPress: view.Handler(() => void runtime.promptNewGroup(hoverPath)),
            }),
          ])
        : null,
    ].filter(Boolean),
  )

  return ui.col(
    {
      key: block.key,
      gap: 0,
      w: 'full',
      ...(depth > 0 && { pl: 28 }),
      ...(hoverPath && {
        onHover: groupHoverHandler(view, runtime, hoverPath, block.parentPath || ''),
      }),
    },
    [
      groupDrop(view, ui, runtime, block, heading),
      !collapsed && rows ? ui.settingsList({ key: 'list', w: 'full' }, rows) : null,
      ...contents,
    ].filter(Boolean),
  )
}

function serverMetaLabel(group, t) {
  const fallback = t(group.isLocal ? 'Local' : 'Remote')

  return String(group.label || fallback)
}

function serverOptionCounts(nativeGroups, t) {
  const names = new Map()
  const combos = new Map()

  for (const group of nativeGroups) {
    const name = String(group.name || group.key)
    const nameKey = name.toLocaleLowerCase()
    const comboKey = JSON.stringify([nameKey, serverMetaLabel(group, t).toLocaleLowerCase()])

    names.set(nameKey, (names.get(nameKey) ?? 0) + 1)
    combos.set(comboKey, (combos.get(comboKey) ?? 0) + 1)
  }

  return { names, combos }
}

function serverOptionLabel(group, activeServerKey, counts, t) {
  const name = String(group.name || group.key)
  const nameKey = name.toLocaleLowerCase()
  const meta = serverMetaLabel(group, t)
  const comboKey = JSON.stringify([nameKey, meta.toLocaleLowerCase()])
  let label = name

  if ((counts.names.get(nameKey) ?? 0) > 1) {
    const keySuffix = (counts.combos.get(comboKey) ?? 0) > 1 ? ` (${group.key})` : ''

    label = `${[name, meta].join(' · ')}${keySuffix}`
  }

  return group.key === activeServerKey ? t('{{server}} (current)', { server: label }) : label
}

function renderGroups(view, ui, runtime, prefs) {
  const at = runtime.state
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const native = at.nativeConfig ?? { loading: false, error: '', groups: [] }
  const nativeGroups = Array.isArray(native.groups) ? native.groups : []
  const query = runtime.editors.groupSearch?.Text?.() ?? ''
  const activeServerKey = at.target?.serverId ?? ''
  const onlyServer = nativeGroups.length === 1 ? nativeGroups[0] : undefined
  const remoteOnly = onlyServer?.isLocal === false && (!activeServerKey || activeServerKey === onlyServer.key)
  const selected = runtime.groupFilter ? runtime.groupFilter() : (at.groupFilter ?? activeServerKey) || 'all'
  const optionCounts = serverOptionCounts(nativeGroups, t)
  const serverOptions = [
    ...(remoteOnly ? [] : [{ value: 'all', label: t('All servers') }]),
    ...nativeGroups.map((group) => ({
      value: group.key,
      label: serverOptionLabel(group, activeServerKey, optionCounts, t),
    })),
  ]

  const hasActiveServer = serverOptions.some((option) => option.value === activeServerKey)

  if (activeServerKey && !hasActiveServer) {
    serverOptions.push({
      value: activeServerKey,
      label: t('{{server}} (current)', { server: activeServerKey }),
    })
  }

  const filter = serverOptions.find((option) => option.value === selected) ?? serverOptions[0]
  const built = buildMcpGroups(runtime, prefs, {
    serverFilter: filter.value === 'all' ? '' : filter.value,
    query,
  })
  const heading = ui.row(
    { key: 'heading', gap: 8, align: 'center', justify: 'between', w: 'full' },
    [
      ui.text(t('MCP groups'), {
        key: 'title',
        size: cjk ? 12 : 13,
        weight: 'semibold',
        color: 'text-strong',
        grow: 1,
      }),
      undoButton(view, ui, runtime),
      ui.iconButton({
        key: 'add-group',
        icon: 'plus',
        label: t('New MCP group'),
        help: t('New MCP group'),
        size: 'small',
        variant: 'ghost-muted',
        disabled: busy(runtime),
        onPress: view.Handler(() => void runtime.promptNewGroup('')),
      }),
    ].filter(Boolean),
  )
  const controls = ui.row({ key: 'controls', gap: 8, align: 'center', w: 'full' }, [
    searchField(ui, runtime, 'mcp-group-search', runtime.editors.groupSearch),
    ui.select({
      key: 'mcp-group-server-filter',
      label: t('Server filter'),
      help: filter.label,
      value: filter.value,
      options: serverOptions,
      disabled: remoteOnly || busy(runtime),
      w: 172,
      h: 30,
      shrink: false,
      onChange: view.Handler((event) => runtime.setGroupFilter(event?.value ?? 'all')),
    }),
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
        ui.settingsRow({
          key: 'groups-empty',
          id: 'mcp-deck-groups-empty',
          title: t(query.trim() ? 'No matching MCP servers.' : 'No MCP servers'),
        }),
      ]),
    ]
  else {
    const blocks = built.blocks.flatMap((block) => [
      groupGap(view, ui, runtime, block, cjk ? 16 : 14),
      renderGroupBlock(view, ui, runtime, block),
    ])

    content = [
      ui.col(
        { key: 'group-blocks', w: 'full', gap: 0 },
        [...blocks, groupGap(view, ui, runtime, built.blocks.at(-1), 32, true)].filter(Boolean),
      ),
    ]
  }

  const warnings = built.warnings
  const groupsSection = ui.col(
    { key: 'MCP groups', gap: cjk ? 12 : 10, w: 'full' },
    [
      heading,
      controls,
      remoteOnly
        ? ui.text(
            t(
              'Desktop only lists {{server}} here. To see all servers, select a local project on Home and reopen MCP Deck settings.',
              {
                server: onlyServer.name || onlyServer.key,
              },
            ),
            { key: 'remote-inventory', size: cjk ? 11 : 12, color: 'text-weak', wrap: true },
          )
        : null,
      ...content,
      namedGroupDefaults(prefs.mcpServerGroups).length > 0
        ? ui.settingsList({ key: 'defaults', w: 'full' }, [
            ui.settingsRow(
              {
                key: 'group-defaults',
                id: 'mcp-deck-group-defaults',
                title: t('Saved group defaults'),
                description: t('These defaults apply by MCP name. Server-specific assignments take priority.'),
              },
              ui.button({
                key: 'edit-defaults',
                size: 'small',
                text: t('Edit'),
                label: t('Edit saved group defaults'),
                disabled: dragDisabled(runtime) || !runtime.canWrite(),
                onPress: view.Handler(() => void runtime.editGroupDefaults()),
              }),
            ),
          ])
        : null,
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

  return groupsSection
}

function renderGroupSync(view, ui, runtime, cjk) {
  const sync = runtime.groupSync
  const groups = runtime.state.nativeConfig?.groups ?? []

  if (!sync || groups.every((group) => !group.isLocal)) return null

  const t = runtime.t
  const counts = serverOptionCounts(groups, t)
  const peers = groups.filter((group) => !group.isLocal)

  if (peers.length === 0) return null

  return section(
    ui,
    t,
    'Group sync',
    peers.map((group) => {
      const name = serverOptionLabel(group, '', counts, t)
      const enabled = sync.peers.Get().includes(group.key)
      const synced = sync.ready.Get().includes(group.key)
      const last = sync.times?.Get()[group.key]
      const reason = sync.reasons?.Get()[group.key]
      const status = [
        t(synced ? 'Synced' : 'Pending sync'),
        reason && t(reason),
        last && t('Last synced: {{time}}', { time: runtime.formatSyncTime(last) }),
      ]
        .filter(Boolean)
        .join(' · ')

      return ui.settingsRow(
        {
          key: group.key,
          id: `mcp-group-sync-${safeSegment(group.key)}`,
          title: name,
          description: enabled ? status : undefined,
        },
        ui.switch({
          key: 'switch',
          label: t('Sync groups with {{server}}', { server: name }),
          checked: enabled,
          onChange: view.Handler((event) => sync.setEnabled(group.key, Boolean(event.checked))),
        }),
      )
    }),
    t(
      'Share custom groups, order and deletions. Each server syncs only its own MCPs. Select a local project on Home to resume sync.',
    ),
    cjk,
  )
}

function renderScopeRow(view, ui, runtime, prefs) {
  const at = runtime.state
  const t = runtime.t
  const folder = runtime.folderPath()
  const name = runtime.folderName() || t('current folder')
  const canUseFolder = Boolean(prefs.canUseWorktreeScope && folder)
  const scope = canUseFolder && at.preferenceScope === 'worktree' ? 'worktree' : 'global'
  const title = t('Remembered settings scope')
  let description = t(
    "Applies to every folder. Click the settings button at the top right of the MCP Deck sidebar in a session, then choose This folder in the dropdown to override that folder's settings.",
  )

  if (canUseFolder) {
    const note = prefs.folderOverrides?.persistMcp ? t('This folder has its own remembered settings.') : ''
    // Native descriptions only accept strings. Give the renderer soft breaks
    // while keeping the actual path in the tooltip and scope unchanged.
    const displayPath = folder.length > 32 ? pathParts(folder).join('\u{200B}') : folder

    description =
      scope === 'worktree'
        ? withNote(t('Applies only to this folder.'), t('Folder: {{folder}}', { folder: displayPath }))
        : withNote(t('Applies to every folder.'), note)
  }

  const control = canUseFolder
    ? ui.select({
        key: 'scope',
        label: title,
        maxW: 172,
        help: folder,
        value: scope,
        options: [
          { value: 'global', label: t('All folders') },
          { value: 'worktree', label: t('This folder — {{name}}', { name }) },
        ],
        disabled: busy(runtime),
        onChange: view.Handler((event) => runtime.setPreferenceScope(event?.value ?? 'global')),
      })
    : ui.row({ key: 'scope-static', align: 'center', justify: 'end', pr: 24 }, [
        ui.text(t('All folders'), { size: 13, color: 'text-strong' }),
      ])

  return ui.settingsRow(
    {
      key: 'scope',
      id: 'mcp-deck-scope',
      title,
      description: withNote(description, at.prefsLoading ? t('Loading settings…') : ''),
    },
    at.prefsLoading
      ? ui.row({ key: 'scope-loading', gap: 6, align: 'center', wrap: true }, [
          ui.loader({ key: 'loader', size: 12, label: t('Loading settings…') }),
          control,
        ])
      : control,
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

function renderMobileAccess(view, ui, runtime, cjk) {
  const groups = runtime.state.nativeConfig?.groups ?? []

  if (groups.length === 0) return null

  const t = runtime.t
  const counts = serverOptionCounts(groups, t)

  return section(
    ui,
    t,
    'Mobile access',
    groups.map((group) => {
      const name = serverOptionLabel(group, '', counts, t)
      const available = typeof group.mcpApps === 'boolean'
      const disabled = busy(runtime) || runtime.state.nativeConfig.loading || !runtime.canWrite()

      return ui.settingsRow(
        {
          key: group.key,
          id: `mcp-deck-apps-${safeSegment(group.key)}`,
          title: name,
          description: available ? undefined : t('MCP Apps status unavailable.'),
        },
        available
          ? ui.row({ key: 'controls', gap: 10, align: 'center' }, [
              ui.button({
                key: 'reload',
                size: 'small',
                text: t('Reload'),
                label: t('Reload configuration on {{server}}', { server: name }),
                disabled,
                onPress: view.Handler(() => void runtime.reloadMcpApps(group.key)),
              }),
              ui.switch({
                key: 'switch',
                label: t('MCP Apps on {{server}}', { server: name }),
                checked: group.mcpApps,
                disabled,
                onChange: view.Handler((event) => void runtime.setMcpApps(group.key, event.checked)),
              }),
            ])
          : undefined,
      )
    }),
    t(
      'MCP Apps is on by default for new installations. This switch affects all MCP Apps on the server. If an open project still uses the old setting, reload it and select /deck on your phone.',
    ),
    cjk,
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

  return section(
    ui,
    t,
    'Connection settings',
    [
      renderScopeRow(view, ui, runtime, prefs),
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
    ],
    undefined,
    cjk,
  )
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
  const match = canSave && !at.prefsLoading ? matchingMcpPreset(at.mcp.items, prefs.mcpPresets) : undefined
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
      ui.row({ gap: 8, align: 'center', justify: 'end', wrap: true }, [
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
        description: withNote(
          t('Applying a preset immediately changes the current connection states.'),
          match ? t('Current connections match {{name}}.', { name: match }) : '',
        ),
      },
      ui.button({
        key: 'browse',
        size: 'small',
        text: t('Browse presets'),
        label: t('Browse MCP presets'),
        onPress: view.Handler(() => runtime.openPresets()),
      }),
    ),
    ...(runtime.sessionPicker?.providers() ?? []).map((id) =>
      ui.settingsRow(
        {
          key: `external-${id}`,
          id: `mcp-deck-external-${id}`,
          title: t('Session draft · {{runtime}}', { runtime: id.split('.mcp-target-v1', 1)[0] }),
          description: t(
            'Open the MCP panel in the target tab first. Map a preset without changing OpenCode connections.',
          ),
        },
        ui.button({
          key: 'map',
          size: 'small',
          text: t('Map preset'),
          onPress: view.Handler(() => runtime.sessionPicker.openPresets(id)),
        }),
      ),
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

// Drop zones must be rebuilt on every surface render: Rune prunes registrations that sit behind
// a cached view.Memo subtree, which would silently disable live drag-and-drop.
function renderSettingsPage(view, runtime, ui) {
  return (() => {
    const at = runtime.state
    const t = runtime.t

    if (at.prefsError)
      return ui.col({ key: 'error', gap: 12 }, [
        ui.text(at.prefsError, { wrap: true, role: 'alert', color: 'status-danger' }),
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
      renderGroupSync(view, ui, runtime, cjk),
      renderConnectionPreferences(view, ui, runtime, prefs),
      renderMobileAccess(view, ui, runtime, cjk),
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
  })()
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
