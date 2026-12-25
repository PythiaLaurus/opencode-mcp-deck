const { mcpGroupPreferenceKey, parseServerGroupIdentity } = require('./mcp-logic')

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
    text: runtime.t(compact ? 'Undo' : 'Undo group change'),
    label: runtime.t('Undo group change'),
    help: runtime.t('Undo group change'),
    size: 'small',
    variant: 'ghost-muted',
    disabled: dragDisabled(runtime),
    onPress: view.Handler(() => void runtime.undoGroup()),
  })
}

function groupMcpDropWrapper(view, ui, runtime, block, node) {
  if (typeof ui.dropZone !== 'function') return node

  const targetServerKey = block.serverKey || ''
  const targetGroup = block.kind === 'server' ? '' : block.path || ''

  return ui.dropZone(
    {
      key: ['drop-mcp', block.key || block.path || block.serverKey].join('-'),
      group: 'mcp-rows',
      disabled: dragDisabled(runtime) || blocked(runtime, targetServerKey),
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, targetServerKey, targetGroup)
      }),
    },
    [node],
  )
}

function groupDropWrapper(view, ui, runtime, block, node) {
  if (!block.path || typeof ui.dropZone !== 'function') return node

  return ui.dropZone(
    {
      key: ['drop-group', block.key || block.path].join('-'),
      group: 'mcp-groups',
      disabled: dragDisabled(runtime),
      onDrop: view.Handler((event) => {
        void runtime.reorderGroup(event?.data, block.path, event?.placement ?? 'after')
      }),
    },
    [node],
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
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, '', path, anchor, event?.placement ?? 'inside')
      }),
    },
    [node],
  )
}

function groupDrop(view, ui, runtime, block, node) {
  return groupMcpDropWrapper(view, ui, runtime, block, node)
}

// Keep the outer drop indicator local to the gap under the pointer, including the last row.
function rootDrop(view, ui, runtime, key = 'drop-mcp-root', height = 32) {
  if (typeof ui.dropZone !== 'function') return null

  const showHint = key === 'drop-mcp-root' && runtime.state.dragging === 'mcp-rows'

  return ui.dropZone(
    {
      key,
      group: 'mcp-rows',
      w: 'full',
      h: height,
      disabled: dragDisabled(runtime),
      onDrop: view.Handler((event) => {
        void runtime.dropMcpIntoGroup(event?.data, '', '')
      }),
    },
    [
      ui.box(
        { key: 'target', center: true, w: 'full', h: height },
        showHint
          ? [ui.text(runtime.t('Drop here to return to the server group'), { size: 11, color: 'text-weak' })]
          : [],
      ),
    ],
  )
}

module.exports = {
  groupDrop,
  groupDropWrapper,
  dropWarning,
  undoButton,
  groupGrip,
  rootDrop,
  rowDrop,
  rowGrip,
  serverBadge,
}
