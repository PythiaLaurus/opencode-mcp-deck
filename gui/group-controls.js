const { mcpGroupParent, mcpGroupPreferenceKey, parseServerGroupIdentity } = require('./mcp-logic')

// Matches GROUP_START in the shared group layout. No MCP identity is needed.
const GROUP_START = '@start'

function dragDisabled(runtime) {
  const at = runtime.state

  return Boolean(
    at.settings?.busy ||
    at.groupMutating > 0 ||
    at.prefsLoading ||
    at.mcp?.mutating ||
    at.mcp?.bulk?.status === 'running',
  )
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

function countBadge(ui, count, cjk) {
  return ui.box(
    {
      key: 'count',
      px: 5,
      py: 1,
      border: 'border-weak',
      borderWidth: 1,
      radius: 5,
      center: true,
      shrink: false,
    },
    [
      ui.text(String(count), {
        key: 'text',
        size: cjk ? 10 : 11,
        color: 'text-weak',
        tabular: true,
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

  const width = 14

  return ui.dragItem(
    {
      key: options.key ?? 'drag',
      group: options.group,
      data: options.data,
      label: options.label,
      disabled: options.disabled,
      cursor: 'pointer',
      shrink: false,
      w: width,
      h: 24,
      ml: -8,
      onDragStart: view.Handler(() => runtime.setDragging(options.group, options.data)),
      onDragEnd: view.Handler(() => runtime.setDragging('')),
    },
    [
      ui.box(
        {
          key: 'handle',
          w: width,
          h: 24,
          center: true,
          shrink: false,
          revealOnHover: true,
          cursor: 'pointer',
        },
        [gripDots(ui)],
      ),
    ],
  )
}

function blocked(runtime, serverKey) {
  const { dragging, dragSource } = runtime.state

  if (!serverKey || !dragSource || dragging !== 'mcp-rows') return false

  return JSON.parse(dragSource)[0] !== serverKey
}

function dropWarning(ui, runtime, path) {
  if (!blocked(runtime, parseServerGroupIdentity(path)?.serverKey)) return null

  return ui.text(runtime.t('Different server · Cannot drop'), {
    key: 'blocked',
    size: 11,
    color: 'status-danger-strong',
    noWrap: true,
  })
}

function undoButton(view, ui, runtime, compact = false) {
  const token = compact ? runtime.state.groupUndo : runtime.state.settingsUndo || runtime.state.groupUndo

  if (!token) return null

  const depth = !compact && runtime.state.undoDepth > 1 ? runtime.state.undoDepth : 0
  const fallbackLabel = compact ? 'Undo' : 'Undo group change'
  const label = depth ? runtime.t('Undo group change ({{count}})', { count: depth }) : runtime.t(fallbackLabel)
  const fadeOpacity = view.reducedMotion ? 1 : (runtime.state.undoOpacity ?? 1)
  const opacity = compact ? fadeOpacity : 1

  return ui.button({
    key: 'undo-group',
    shrink: false,
    opacity,
    text: label,
    label: runtime.t('Undo group change'),
    help: runtime.t('Undo group change'),
    size: 'small',
    variant: 'ghost-muted',
    disabled: dragDisabled(runtime),
    onPress: view.Handler(() => void runtime.undoGroup(compact ? undefined : token)),
  })
}

function gapKey(block) {
  return `gap-${block.kind}-${block.key || block.path}`
}

function headingStyle(runtime, block) {
  return runtime.state.dragging === 'mcp-rows' && runtime.state.dropTarget === block.path
    ? { fill: 'surface-selected', radius: 5 }
    : {}
}

function groupServer(block) {
  return block.serverKey || parseServerGroupIdentity(block.path)?.serverKey || ''
}

function targetServerKey(runtime) {
  const raw = runtime.state.target?.serverId

  return runtime.canonicalServerId ? runtime.canonicalServerId(raw) : raw
}

function dropOnHeading(runtime, block, data, placement) {
  const server = groupServer(block)
  const group = block.kind === 'server' ? '' : block.path
  const first = firstRow(block)

  if (placement !== 'inside' && first && !runtime.state.collapsedGroups?.includes(block.path)) {
    const anchor = mcpGroupPreferenceKey(first.serverKey || targetServerKey(runtime), first.name)

    if (anchor === data) return

    void runtime.dropMcpIntoGroup(data, server, group, anchor, 'before')

    return
  }

  void runtime.dropMcpIntoGroup(data, server, group)
}

function firstRow(block) {
  return block.rows?.[0] ?? block.bucket?.visibleItems?.[0]
}

function firstSlot(block) {
  return `nest-first-${block.path}`
}

function groupDrop(view, ui, runtime, block, heading) {
  if (!block.path || typeof ui.dropZone !== 'function') return heading

  const path = block.path
  const key = block.key || path
  const canPrepend = (placement, source) =>
    placement === 'after' &&
    firstRow(block) &&
    !runtime.state.collapsedGroups?.includes(path) &&
    canNestInGroup(source, path)
  const rows = ui.dropZone(
    {
      key: `drop-mcp-${key}`,
      group: 'mcp-rows',
      w: 'full',
      disabled: dragDisabled(runtime) || blocked(runtime, groupServer(block)),
      onDragOver: view.Handler(() => runtime.setDropTarget(path)),
      onDrop: view.Handler((event) => dropOnHeading(runtime, block, event?.data, event?.placement ?? 'inside')),
    },
    [heading],
  )

  const dragSource = runtime.state.dragSource
  const draggingGroup = runtime.state.dragging === 'mcp-groups'
  const targetParent = mcpGroupParent(path)
  const sourceIsServerRoot = Boolean(dragSource && parseServerGroupIdentity(dragSource)?.root === dragSource)
  const canReorderBefore =
    !dragSource ||
    (dragSource !== path &&
      !path.startsWith(`${dragSource}/`) &&
      (!sourceIsServerRoot || targetParent === '') &&
      parseServerGroupIdentity(mcpGroupParent(dragSource))?.root === parseServerGroupIdentity(targetParent)?.root)
  const groupDropDisabled =
    dragDisabled(runtime) ||
    (draggingGroup && Boolean(dragSource) && !canNestInGroup(dragSource, path) && !canReorderBefore)

  return ui.dropZone(
    {
      key: `drop-group-${key}`,
      group: 'mcp-groups',
      w: 'full',
      disabled: groupDropDisabled,
      onDragOver: view.Handler((event) => {
        const placement = event?.placement

        if (canPrepend(placement, runtime.state.dragSource)) runtime.setDropTarget(firstSlot(block))
        else runtime.setDropTarget(placement === 'before' ? gapKey(block) : '')
      }),
      onDrop: view.Handler((event) => {
        if (canPrepend(event?.placement, event?.data))
          void runtime.reorderGroup(event.data, path, 'inside', GROUP_START)
        else void runtime.reorderGroup(event?.data, path, event?.placement ?? 'inside')
      }),
    },
    [rows],
  )
}

function groupGrip(view, ui, runtime, node) {
  return dragHandle(view, ui, runtime, {
    group: 'mcp-groups',
    data: node.path,
    label: node.title ?? node.name,
    disabled: dragDisabled(runtime),
  })
}

function rowGrip(view, ui, runtime, serverKey, name) {
  return dragHandle(view, ui, runtime, {
    group: 'mcp-rows',
    data: mcpGroupPreferenceKey(serverKey, name),
    label: name,
    disabled: dragDisabled(runtime),
  })
}

// Desktop paints a rectangle in the middle half of a drop zone. Clip each
// target to its outer fifth so a row always shows the actual insertion edge.
function insertionEdge(ui, placement, props, grow = 1) {
  const edge = placement === 'before' ? 'top' : 'bottom'

  return ui.box({ key: placement, clip: true, w: 'full', grow, minH: 0 }, [
    ui.dropZone({ ...props, pin: { [edge]: 0, left: 0, right: 0 }, h: '500%' }, [ui.box({ w: 'full', h: 'full' })]),
  ])
}

// Split only where an anchor is visible. Preserve children when search or
// server selection hides the corresponding row, and group adjacent rows into
// the same native settings list.
function groupContents(runtime, block, renderRows, renderChild) {
  const rows = block.rows ?? block.bucket?.visibleItems ?? []
  const anchors = runtime.state.prefs?.mcpGroupAfterRow ?? {}
  const result = []
  const children = block.children ?? []
  const byRow = new Map()

  for (const child of children) {
    const key = Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined

    if (key === GROUP_START) {
      result.push(...renderChild(child))
      continue
    }

    if (!key) continue

    if (!byRow.has(key)) byRow.set(key, [])

    byRow.get(key).push(child)
  }
  const pending = new Set(
    children.filter((child) => (Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined) !== GROUP_START),
  )
  let start = 0

  for (const [index, row] of rows.entries()) {
    if (byRow.size === 0) break

    const key = mcpGroupPreferenceKey(row.serverKey || targetServerKey(runtime), row.name)
    const nested = byRow.get(key)

    if (!nested) continue

    result.push(renderRows(rows.slice(start, index + 1), start, result.length > 0))
    start = index + 1
    for (const child of nested) {
      result.push(...renderChild(child))
      pending.delete(child)
    }
    byRow.delete(key)
  }

  if (start < rows.length) result.push(renderRows(rows.slice(start), start, result.length > 0))

  for (const child of pending) result.push(...renderChild(child))

  return result
}

function canNestInGroup(source, parent) {
  const scope = parseServerGroupIdentity(source)

  return (
    source &&
    scope?.root !== source &&
    source !== parent &&
    !parent.startsWith(`${source}/`) &&
    scope?.root === parseServerGroupIdentity(parent)?.root
  )
}

function dropBeforeFirstRow(runtime, block, source) {
  // The line above the first MCP may already follow one or more subgroups.
  const anchors = runtime.state.prefs?.mcpGroupAfterRow
  const previous = block.children?.findLast(
    (child) => !child.notice && anchors && Object.hasOwn(anchors, child.path) && anchors[child.path] === GROUP_START,
  )

  if (previous) void runtime.reorderGroup(source, previous.path, 'after')
  else void runtime.reorderGroup(source, block.path, 'inside', GROUP_START)
}

function groupRowDrop(view, ui, runtime, block, anchor, node) {
  const { dragSource, dropTarget } = runtime.state
  const path = block.path

  if (!canNestInGroup(dragSource, path)) return node

  const key = `nest-after-${anchor}`
  const first = firstRow(block)
  const leading = first && anchor === mcpGroupPreferenceKey(first.serverKey || targetServerKey(runtime), first.name)
  const active = dropTarget === key || (leading && dropTarget === firstSlot(block))
  const hint = runtime.t('Subgroup of {{group}}', { group: block.title ?? block.name })

  return ui.col({ key: `row-${anchor}`, w: 'full', gap: 0, ...(active && { fill: 'surface-selected', radius: 5 }) }, [
    node,
    active
      ? ui.box(
          { key: 'nest-label', pin: { right: 2, bottom: 3 }, maxW: 180, fill: 'surface-1', px: 6, py: 2, radius: 4 },
          [ui.text(hint, { size: 11, color: 'text-interactive', truncate: true, noWrap: true })],
        )
      : null,
    ui.col({ key: 'targets', pin: { left: 0, right: 0, top: 0, bottom: 0 }, gap: 0 }, [
      leading
        ? insertionEdge(ui, 'before', {
            key: firstSlot(block),
            group: 'mcp-groups',
            onDragOver: view.Handler(() => runtime.setDropTarget(firstSlot(block))),
            onDrop: view.Handler((event) => dropBeforeFirstRow(runtime, block, event?.data)),
          })
        : null,
      insertionEdge(
        ui,
        'after',
        {
          key,
          group: 'mcp-groups',
          onDragOver: view.Handler(() => runtime.setDropTarget(key)),
          onDrop: view.Handler((event) => void runtime.reorderGroup(event?.data, path, 'inside', anchor)),
        },
        3,
      ),
    ]),
  ])
}

function rowDrop(view, ui, runtime, serverKey, name, block, node) {
  if (typeof ui.dropZone !== 'function') return node

  const anchor = mcpGroupPreferenceKey(serverKey, name)
  const path = block.path
  const { dragging, dragSource } = runtime.state

  if (dragging === 'mcp-groups' && !dragDisabled(runtime)) return groupRowDrop(view, ui, runtime, block, anchor, node)

  const active =
    dragging === 'mcp-rows' &&
    dragSource !== anchor &&
    !dragDisabled(runtime) &&
    !blocked(runtime, parseServerGroupIdentity(path)?.serverKey)
  const edges = active
    ? ['before', 'after'].map((placement) =>
        insertionEdge(ui, placement, {
          key: `drop-row-${placement}-${anchor}`,
          group: 'mcp-rows',
          onDragOver: view.Handler(() => runtime.setDropTarget('')),
          onDrop: view.Handler((event) => void runtime.dropMcpIntoGroup(event?.data, '', path, anchor, placement)),
        }),
      )
    : []

  return ui.box({ key: `row-${anchor}`, w: 'full' }, [
    node,
    active ? ui.col({ key: 'targets', pin: { left: 0, right: 0, top: 0, bottom: 0 }, gap: 0 }, edges) : null,
  ])
}

// A gap belongs to the custom group below it. Only the labeled footer can
// clear an assignment without aiming directly at the MCP's own server group.
function groupGap(view, ui, runtime, block, height, end = false) {
  if (typeof ui.dropZone !== 'function') return null

  const { dragging, dragSource, dropTarget } = runtime.state
  const movingGroup = dragging === 'mcp-groups'
  const path = block.path
  const parent = mcpGroupParent(path)
  const key = end ? 'drop-mcp-root' : gapKey(block)
  const target = movingGroup || end ? key : path
  const active = dropTarget === target
  const sourceIsServerRoot = Boolean(dragSource && parseServerGroupIdentity(dragSource)?.root === dragSource)
  const disabled =
    dragDisabled(runtime) ||
    (movingGroup
      ? path === dragSource ||
        parent === dragSource ||
        parent.startsWith(`${dragSource}/`) ||
        (sourceIsServerRoot && parent !== '') ||
        parseServerGroupIdentity(mcpGroupParent(dragSource))?.root !== parseServerGroupIdentity(parent)?.root
      : !end && (block.kind === 'server' || blocked(runtime, groupServer(block))))

  let hint = ''

  if (!disabled && active && movingGroup) hint = runtime.t(end ? 'Move to end' : 'Move here')

  if (dragging === 'mcp-rows') {
    if (end) hint = runtime.t('Drop here to return to the server group')
    else if (active) hint = runtime.t('Move into {{group}}', { group: block.title ?? block.name })
  }

  return ui.dropZone(
    {
      key,
      group: movingGroup ? 'mcp-groups' : 'mcp-rows',
      w: 'full',
      h: height,
      shrink: false,
      disabled,
      onDragOver: view.Handler(() => runtime.setDropTarget(target)),
      onDrop: view.Handler((event) => {
        if (disabled) return

        if (movingGroup) void runtime.reorderGroup(event?.data, path, end ? 'after' : 'before')
        else if (end) void runtime.dropMcpIntoGroup(event?.data, '', '')
        else dropOnHeading(runtime, block, event?.data, 'before')
      }),
    },
    [
      ui.box(
        {
          key: 'target',
          center: true,
          w: 'full',
          h: Math.max(height, 12),
          ...(height < 12 && { pin: { bottom: 0, left: 0, right: 0 } }),
        },
        hint
          ? [
              ui.text(hint, {
                size: end ? 11 : 10,
                lineHeight: end ? 16 : 12,
                color: active ? 'text-interactive' : 'text-weak',
                truncate: true,
                noWrap: true,
              }),
            ]
          : [],
      ),
    ],
  )
}

module.exports = {
  countBadge,
  groupContents,
  headingStyle,
  groupDrop,
  groupGap,
  dropWarning,
  undoButton,
  groupGrip,
  rowDrop,
  rowGrip,
  serverBadge,
}
