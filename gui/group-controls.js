const { mcpGroupParent, mcpGroupPreferenceKey, parseServerGroupIdentity } = require('./mcp-logic')

function dragDisabled(runtime) {
  const at = runtime.state

  return Boolean(at.settings?.busy || at.prefsLoading || at.mcp?.mutating || at.mcp?.bulk?.status === 'running')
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
      w: 18,
      h: 24,
      onDragStart: view.Handler(() => runtime.setDragging(options.group, options.data)),
      onDragEnd: view.Handler(() => runtime.setDragging('')),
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
  if (!runtime.state.groupUndo) return null

  return ui.button({
    key: 'undo-group',
    opacity: view.reducedMotion ? 1 : (runtime.state.undoOpacity ?? 1),
    text: runtime.t(compact ? 'Undo' : 'Undo group change'),
    label: runtime.t('Undo group change'),
    help: runtime.t('Undo group change'),
    size: 'small',
    variant: 'ghost-muted',
    disabled: dragDisabled(runtime),
    onPress: view.Handler(() => void runtime.undoGroup()),
  })
}

function gapKey(block) {
  return `gap-${block.kind}-${block.key || block.path}`
}

// The native indicator is computed from the zone's own height. Restrict the
// heading to its actual bounds so its edges never include the list below it.
function groupDrop(view, ui, runtime, block, heading) {
  if (!block.path || typeof ui.dropZone !== 'function') return heading

  const path = block.path
  const key = block.key || path
  const server = block.serverKey || parseServerGroupIdentity(path)?.serverKey || ''
  const group = block.kind === 'server' ? '' : path
  const first = block.rows?.[0] ?? block.bucket?.visibleItems?.[0]
  const headingOver = () =>
    view.Handler((event) => runtime.setDropGap(event?.placement === 'before' ? gapKey(block) : ''))
  const rows = ui.dropZone(
    {
      key: `drop-mcp-${key}`,
      group: 'mcp-rows',
      w: 'full',
      disabled: dragDisabled(runtime) || blocked(runtime, server),
      onDragOver: headingOver(),
      onDrop: view.Handler((event) => {
        if (event?.placement === 'before') {
          void runtime.dropMcpIntoGroup(event.data, server, mcpGroupParent(path))

          return
        }

        if (event?.placement === 'after' && first && !runtime.state.collapsedGroups?.includes(path)) {
          const anchor = mcpGroupPreferenceKey(first.serverKey || runtime.state.target?.serverId, first.name)

          void runtime.dropMcpIntoGroup(event.data, server, group, anchor, 'before')

          return
        }

        void runtime.dropMcpIntoGroup(event?.data, server, group)
      }),
    },
    [heading],
  )

  return ui.dropZone(
    {
      key: `drop-group-${key}`,
      group: 'mcp-groups',
      w: 'full',
      disabled: dragDisabled(runtime),
      onDragOver: headingOver(),
      onDrop: view.Handler((event) => void runtime.reorderGroup(event?.data, path, event?.placement ?? 'inside')),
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

function rowDrop(view, ui, runtime, serverKey, name, path, node) {
  if (typeof ui.dropZone !== 'function') return node

  const anchor = mcpGroupPreferenceKey(serverKey, name)

  return ui.dropZone(
    {
      key: `drop-row-${anchor}`,
      group: 'mcp-rows',
      w: 'full',
      disabled: dragDisabled(runtime) || blocked(runtime, parseServerGroupIdentity(path)?.serverKey),
      onDragOver: view.Handler(() => runtime.setDropGap('')),
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, '', path, anchor, event?.placement ?? 'inside')
      }),
    },
    [node],
  )
}

// Give the entire gap one explicit destination, including its middle (which
// Desktop always paints as a rectangle). Never infer nesting from a spacer.
function groupGap(view, ui, runtime, block, height, end = false) {
  if (typeof ui.dropZone !== 'function') return null

  const { dragging, dragSource } = runtime.state
  const movingGroup = dragging === 'mcp-groups'
  const path = block.path
  const parent = mcpGroupParent(path)
  const server = parseServerGroupIdentity(parent)?.serverKey || ''
  const key = end ? 'drop-mcp-root' : gapKey(block)
  const active = runtime.state.dropGap === key
  let hint = ''
  const disabled =
    dragDisabled(runtime) ||
    (movingGroup
      ? block.kind === 'favorites' ||
        path === dragSource ||
        parent === dragSource ||
        parent.startsWith(`${dragSource}/`) ||
        parseServerGroupIdentity(mcpGroupParent(dragSource))?.root !== parseServerGroupIdentity(parent)?.root
      : blocked(runtime, server))

  if (!disabled && active && movingGroup) hint = runtime.t(end ? 'Move to end' : 'Move here')

  if (!disabled && (active || end) && dragging === 'mcp-rows') {
    const rootLabel = end ? 'Drop here to return to the server group' : 'Return to server group'

    hint = runtime.t(parent ? 'Move to parent group' : rootLabel)
  }

  return ui.dropZone(
    {
      key,
      group: movingGroup ? 'mcp-groups' : 'mcp-rows',
      w: 'full',
      h: height,
      shrink: false,
      disabled,
      onDragOver: view.Handler(() => runtime.setDropGap(key)),
      onDrop: view.Handler((event) => {
        if (movingGroup) void runtime.reorderGroup(event?.data, path, end ? 'after' : 'before')
        else void runtime.dropMcpIntoGroup(event?.data, server, parent)
      }),
    },
    [
      ui.box(
        { key: 'target', center: true, w: 'full', h: height },
        hint
          ? [ui.text(hint, { size: end ? 11 : 10, lineHeight: end ? 16 : 12, color: 'text-weak', noWrap: true })]
          : [],
      ),
    ],
  )
}

module.exports = { groupDrop, groupGap, dropWarning, undoButton, groupGrip, rowDrop, rowGrip, serverBadge }
