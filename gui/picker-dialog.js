const { createPicker, sessionInventory } = require('./picker')
const { pendingSwitch, searchField, sourceText } = require('./ui-helpers')

const dialogId = 'mcp-deck-picker'

function renderPicker(view, ui, runtime, picker, editor, close) {
  const at = picker.state()
  const t = runtime.t
  const cjk = runtime.isCjk()
  const small = { size: cjk ? 11 : 12, wrap: true, color: 'text-weak', ...(cjk && { lineHeight: 16 }) }
  const strong = { size: 13, weight: 'semibold', color: 'text-strong', wrap: true }
  const button = (key, text, action, disabled = false) =>
    ui.button({
      key,
      text,
      size: 'small',
      disabled,
      onPress: view.Handler(() => {
        if (picker.state() === at && !disabled) action()
      }),
    })
  const snapshot = at?.snapshot
  const rows = []
  const actions = []
  const label = (key, text, props = small) => sourceText(ui, text, { key, ...props })

  function toggle(key, name, refs) {
    return pendingSwitch(view, ui, {
      key,
      label: name,
      t,
      checked: refs.every((ref) => at.desired.includes(ref)),
      onChange: (checked) => picker.choose(at, refs, checked),
    })
  }

  function group(node, depth) {
    const collapsed = at.collapsed.includes(node.path)
    const refs = node.members.map((item) => item.ref)
    const count = refs.filter((ref) => at.desired.includes(ref)).length
    const name = t('{{group}} · {{selected}} of {{total}} selected', {
      group: node.name,
      selected: count,
      total: refs.length,
    })
    const indent = Math.min(depth, 3) * 10

    rows.push(
      ui.row({ key: `group-${node.path}`, w: 'full', minW: 0, align: 'center', gap: 6, pl: indent }, [
        ui.iconButton({
          key: 'fold',
          size: 'small',
          icon: collapsed ? 'chevron-right' : 'chevron-down',
          label: t(collapsed ? 'Expand {{name}}' : 'Collapse {{name}}', { name: node.name }),
          onPress: view.Handler(() => picker.collapse(at, node.path)),
        }),
        ui.col({ key: 'title', grow: 1, minW: 0 }, [label('name', name, strong)]),
        toggle('all', name, refs),
      ]),
    )

    if (collapsed) return

    const visible = node.bucket?.visibleItems ?? []

    for (const item of visible) {
      const status = t(snapshot.active.includes(item.ref) ? 'Submitted' : 'Not submitted')

      rows.push(
        ui.row({ key: `service-${item.ref}`, w: 'full', align: 'center', gap: 6, pl: indent + 22, py: 3 }, [
          ui.col({ key: 'details', minW: 0, grow: 1, gap: 2 }, [
            label('name', item.name, strong),
            label('status', [item.kind, status].filter(Boolean).join(' · ')),
          ]),
          toggle('choice', item.name, [item.ref]),
        ]),
      )
    }
    for (const child of node.children) group(child, depth + 1)
  }

  if (snapshot) {
    const tree = sessionInventory(snapshot, editor.Text(), t('Ungrouped')).groupTree

    for (const node of tree) group(node, 0)

    if (rows.length === 0)
      rows.push(
        label(
          'empty',
          t(snapshot.services.length > 0 ? 'No matching services.' : 'No services available for this session.'),
        ),
      )

    actions.push(button('discard', t('Discard'), () => picker.check(at, true)))
  }

  if (at) actions.push(button('refresh', t('Refresh'), () => picker.check(at, true)))

  actions.push(button('close', t('Close'), close))

  return ui.col({ key: 'picker', w: 'full', shrink: true, minH: 0 }, [
    ui.dialogHeader({ key: 'title', title: t('External session · MCP') }),
    ui.col({ key: 'content', w: 'full', px: 16, pb: 16, gap: 10, minH: 0, shrink: true }, [
      ...(snapshot
        ? [
            label(
              'target',
              t('{{runtime}} · {{host}} · Current session only', {
                runtime: at.provider.split('.mcp-target-v1', 1)[0],
                host: snapshot.host,
              }),
              strong,
            ),
            label(
              'hint',
              t('Draft only. Submitted tools may load on demand. Built-in tools and connection status are unknown.'),
            ),
            searchField(ui, runtime, 'filter', editor),
            ui.col({ key: 'services', gap: 6, w: 'full', maxH: 314, shrink: true, minH: 0, scrollY: true }, rows),
            label(
              'pending',
              t('{{count}} pending changes', {
                count: snapshot.services.filter(({ ref }) => snapshot.active.includes(ref) !== at.desired.includes(ref))
                  .length,
              }),
            ),
          ]
        : [
            label('stale', t('The session changed or is unavailable. Refresh or reopen from the current tab.'), {
              ...small,
              role: 'alert',
              color: 'status-warning',
            }),
          ]),
      ui.row({ key: 'actions', gap: 6, wrap: true, justify: 'end' }, actions),
    ]),
  ])
}

function registerPicker(ctx, runtime, ui) {
  if (ctx.options?.sessionPicker === false) return

  try {
    const contracts = ctx.GetService('Contracts')

    if (!contracts?.Provide || !contracts.Use || !contracts.Summary) return

    const dialog = ctx.GetService('Dialog')
    const editor = ctx.CreateEditor('')
    const changed = ctx.CreateSignal()
    const picker = createPicker(contracts, () => changed.Fire())
    let timer

    function dismiss() {
      clearInterval(timer)
      picker.dismiss()
      editor.SetText('')
    }

    function close() {
      dismiss()

      if (dialog.IsOpen(dialogId)) dialog.Close()
    }

    function unavailable() {
      ctx
        .GetService('Toast')
        .Show({ title: runtime.t('Open the MCP panel in the current tab and try again.'), variant: 'error' })
    }

    function show(ready) {
      if (!ready || dialog.AnyOpen?.()) {
        dismiss()
        unavailable()

        return
      }

      editor.SetText('')
      dialog.Open(dialogId)
      timer = setInterval(() => {
        if (!dialog.IsOpen(dialogId)) dismiss()
        else if (picker.state()?.snapshot) picker.check(picker.state())
      }, 750)
    }
    function open(id) {
      if (dialog.AnyOpen?.() || !picker.open(id, (fn) => setTimeout(fn, 0), show)) unavailable()
    }

    ctx.AddDialog({
      id: dialogId,
      title: runtime.t('External session · MCP'),
      size: 'tall',
      onDismiss: dismiss,
      render: (view) =>
        view.Memo(dialogId, `${runtime.version()}:${changed.Version()}:${editor.Version()}`, () =>
          renderPicker(view, ui, runtime, picker, editor, close),
        ),
    })
    contracts.Provide(`${ctx.id}.mcp-picker-v1`, { open })
  } catch {
    // Older or restricted hosts can still mount all native surfaces.
  }
}

module.exports = { registerPicker, renderPicker }
