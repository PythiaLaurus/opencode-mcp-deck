const version = require('./version')
const {
  collectMcpGroupPaths,
  compareGroupChildren,
  matchesFilter,
  mcpStatusLabel,
  parseServerGroupIdentity,
  resolveMcpGroup,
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

function serverBadge(ui, t, cjk) {
  return ui.box(
    {
      key: 'server-badge',
      px: 6,
      py: 1,
      border: 'border-weak',
      borderWidth: 1,
      radius: 5,
      center: true,
      shrink: false,
    },
    [
      ui.text(t('Server'), {
        key: 'text',
        size: cjk ? 10 : 11,
        color: 'text-weak',
      }),
    ],
  )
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

function gripDots(ui) {
  const dot = (key) =>
    ui.box({
      key,
      w: 2,
      h: 2,
      radius: 1,
      fill: 'text-weak',
    })

  return ui.col({ key: 'grip', gap: 2, align: 'center' }, [
    ui.row({ key: 'row-0', gap: 2, align: 'center' }, [dot('a'), dot('b')]),
    ui.row({ key: 'row-1', gap: 2, align: 'center' }, [dot('c'), dot('d')]),
    ui.row({ key: 'row-2', gap: 2, align: 'center' }, [dot('e'), dot('f')]),
  ])
}

function dragHandle(view, ui, runtime, options) {
  if (typeof ui.dragItem !== 'function') return null

  return ui.dragItem(
    {
      key: options.key ?? 'drag',
      group: options.group,
      data: options.data,
      label: options.label,
      disabled: options.disabled,
      cursor: 'grab',
      shrink: false,
      ...(options.pin && { pin: options.pin }),
      onDragStart: view.Handler(() => runtime.setDragging?.(true)),
      onDragEnd: view.Handler(() => runtime.setDragging?.(false)),
    },
    [
      ui.box(
        {
          key: 'handle',
          w: 18,
          h: 24,
          center: true,
          shrink: false,
          revealOnHover: true,
          cursor: 'grab',
        },
        [gripDots(ui)],
      ),
    ],
  )
}

function renderGroupControl(view, ui, runtime, row, showServer) {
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
      hoverGroup: true,
    },
    [
      dragHandle(view, ui, runtime, {
        key: 'drag',
        group: 'mcp-rows',
        data: JSON.stringify([row.serverKey, row.name]),
        label: row.name,
        disabled: busy(runtime),
        pin: { left: 0, top: 10 },
      }),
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

function ensureCustomGroupNode(root, segments, explicit = false) {
  let node = root

  for (const segment of segments) {
    const key = segment.toLocaleLowerCase()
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
    const rows = child.rows.sort(
      (left, right) => left.serverTitle.localeCompare(right.serverTitle) || left.name.localeCompare(right.name),
    )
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

function rowMatchesQuery(row, query, t) {
  if (!query) return true

  const status = row.runtime?.status ? mcpStatusLabel(row.runtime.status, t) : ''

  return matchesFilter(query, row.name, row.serverTitle, row.source, row.reason, row.override, status)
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

    const rows = entry.rows.filter((row) => rowMatchesQuery(row, query, runtime.t))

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
    const rows = entry.rows.filter((row) => rowMatchesQuery(row, query, runtime.t))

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

function serverGroupBlock(entry, state, defaults, orderMap, query) {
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

  const rows = [...(defaults.get(entry.serverKey) ?? [])].sort((left, right) => left.name.localeCompare(right.name))
  const children = state
    ? customGroupBlocks(state.root, 1, orderMap, query, {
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

  const explicitPaths = collectMcpGroupPaths(undefined, prefs?.mcpGroupPaths)

  for (const path of explicitPaths) seedExplicitGroupPath(path, customRoot, serverStates)

  const defaults = new Map()

  for (const entry of serverEntries) {
    for (const row of entry.rows) placeServerRow(entry, row, customRoot, serverStates, defaults)
  }

  const customBlocks = customGroupBlocks(customRoot, 0, orderMap, query)
  const serverBlocks = serverEntries
    .map((entry) => serverGroupBlock(entry, serverStates.get(entry.serverKey), defaults, orderMap, query))
    .filter(Boolean)

  return { blocks: [...customBlocks, ...serverBlocks], warnings: [...warnings] }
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

function groupMcpDropWrapper(view, ui, runtime, block, node) {
  if (typeof ui.dropZone !== 'function') return node

  const targetServerKey = block.kind === 'server' ? block.serverKey : block.serverKey || ''
  const targetGroup = block.kind === 'server' ? '' : block.path || ''

  return ui.dropZone(
    {
      key: ['drop-mcp', block.key || block.path || block.serverKey].join('-'),
      group: 'mcp-rows',
      disabled: busy(runtime),
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, targetServerKey, targetGroup)
      }),
    },
    [node],
  )
}

function groupDropWrapper(view, ui, runtime, block, node) {
  if (block.kind !== 'custom' || !block.path || typeof ui.dropZone !== 'function') return node

  return ui.dropZone(
    {
      key: ['drop-group', block.key || block.path].join('-'),
      group: 'mcp-groups',
      disabled: busy(runtime),
      onDrop: view.Handler((event) => {
        void runtime.reorderGroup(event?.data, block.path, event?.placement ?? 'after')
      }),
    },
    [node],
  )
}

function renderGroupBlock(view, ui, runtime, block, depth = block.depth ?? 0) {
  const t = runtime.t
  const cjk = Boolean(runtime.isCjk?.())
  const hoverPath = block.path || ''
  const displayPath = block.displayPath || (block.kind === 'server' ? block.title : block.path)
  const hoverVisible = hoverPath ? groupHoverVisible(runtime, hoverPath) : false
  const collapseKey = block.kind === 'server' ? ['server', block.serverKey].join(':') : block.path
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
  else if (block.rows.length > 0)
    rows = block.rows.map((row) => renderGroupControl(view, ui, runtime, row, block.kind === 'custom'))

  const children = collapsed
    ? []
    : (block.children ?? []).map((child) => renderGroupBlock(view, ui, runtime, child, child.depth ?? depth + 1))
  const count = block.kind === 'custom' ? block.count : block.rows.length
  const grip =
    block.kind === 'custom' && block.path
      ? dragHandle(view, ui, runtime, {
          key: 'drag',
          group: 'mcp-groups',
          data: block.path,
          label: block.title,
          disabled: busy(runtime),
          pin: { left: -18, top: 6 },
        })
      : null
  const heading = ui.row(
    { key: 'heading', gap: 6, align: 'center', justify: 'between', w: 'full', px: 2, hoverGroup: true },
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
        { key: 'title', gap: 6, align: 'center', grow: 1, minW: 0, wrap: true },
        [
          ui.text(block.title, {
            key: 'name',
            size: cjk ? 12 : 13,
            weight: 'semibold',
            color: 'text-strong',
            wrap: true,
          }),
          block.kind === 'server' ? serverBadge(ui, t, cjk) : null,
        ].filter(Boolean),
      ),
      block.kind === 'server'
        ? ui.text(block.meta, { key: 'meta', size: 11, color: 'text-weak' })
        : ui.text(String(count), { key: 'count', size: 11, color: 'text-weak' }),
      block.kind === 'custom' && block.path
        ? ui.box(
            { key: 'delete-slot', w: 24, h: 24, center: true, shrink: false, ...(!hoverVisible && { opacity: 0 }) },
            [
              ui.iconButton({
                key: 'delete-group',
                icon: 'trash-2',
                label: t('Delete {{group}}', { group: displayPath }),
                help: t('Delete {{group}}', { group: displayPath }),
                size: 'small',
                variant: 'ghost-muted',
                disabled: !hoverVisible || busy(runtime),
                onPress: view.Handler(() => void runtime.deleteGroup(block.path)),
              }),
            ],
          )
        : null,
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
  const node = ui.col(
    {
      key: block.key,
      gap: cjk ? 8 : 6,
      w: 'full',
      ...(depth > 0 && { pl: 16 }),
      ...(hoverPath && {
        onHover: groupHoverHandler(view, runtime, hoverPath, block.parentPath || ''),
      }),
    },
    [heading, !collapsed && rows ? ui.settingsList({ key: 'list', w: 'full' }, rows) : null, ...children].filter(
      Boolean,
    ),
  )

  return groupDropWrapper(view, ui, runtime, block, groupMcpDropWrapper(view, ui, runtime, block, node))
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
  const filterValue = runtime.groupFilter ? runtime.groupFilter() : (at.groupFilter ?? activeServerKey) || 'all'
  const optionCounts = serverOptionCounts(nativeGroups, t)
  const serverOptions = [
    { value: 'all', label: t('All servers') },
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

  const built = buildMcpGroups(runtime, prefs, {
    serverFilter: filterValue === 'all' ? '' : filterValue,
    query,
  })
  const heading = ui.row({ key: 'heading', gap: 8, align: 'center', justify: 'between', w: 'full' }, [
    ui.text(t('MCP groups'), {
      key: 'title',
      size: cjk ? 12 : 13,
      weight: 'semibold',
      color: 'text-strong',
      grow: 1,
    }),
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
  ])
  const controls = ui.row({ key: 'controls', gap: 8, align: 'center', w: 'full' }, [
    ui.field({
      key: 'mcp-group-search',
      editor: runtime.editors.groupSearch,
      label: t('Search MCP'),
      placeholder: t('Search MCP servers or groups'),
      size: 'small',
      icon: 'magnifying-glass',
      clearable: query.length > 0,
      grow: 1,
      minW: 0,
    }),
    ui.select({
      key: 'mcp-group-server-filter',
      label: t('Server filter'),
      value: filterValue,
      options: serverOptions,
      disabled: busy(runtime),
      w: 140,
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
    const blocks = ui.col(
      { key: 'group-blocks', gap: cjk ? 12 : 10, w: 'full' },
      built.blocks.map((block) => renderGroupBlock(view, ui, runtime, block)),
    )

    content = [blocks]
  }

  const warnings = built.warnings
  const groupsSection = ui.col(
    { key: 'MCP groups', gap: cjk ? 12 : 10, w: 'full' },
    [
      heading,
      controls,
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

  if (native.error || built.blocks.length === 0 || typeof ui.dropZone !== 'function') return groupsSection

  return ui.dropZone(
    {
      key: 'drop-mcp-root',
      group: 'mcp-rows',
      disabled: busy(runtime),
      w: 'full',
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, '', '')
      }),
    },
    [groupsSection],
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

// Drop zones must be rebuilt on every surface render: Rune prunes registrations that sit behind
// a cached view.Memo subtree, which would silently disable live drag-and-drop.
function renderSettingsPage(view, runtime, ui) {
  return (() => {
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
