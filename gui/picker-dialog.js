const { createPicker, sessionInventory, conflicts, difference } = require('./picker')
const { pendingSwitch, searchField, sourceText } = require('./ui-helpers')
const { renderMapping } = require('./picker-presets')
const { providers } = require('./runtime-target')

const dialogId = 'mcp-deck-picker'

function recoveryMessage(t, mode) {
  if (mode === 'expired') return t('Review expired. Refresh and review the draft again.')

  if (mode === 'revoked') return t('Write access was lost. Refresh and review again when access returns.')

  if (mode === 'unknown') return t('Could not verify the draft. Refresh before trying again.')

  return t('The session changed or is unavailable. Refresh or reopen from the current tab.')
}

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
  const label = (key, text, props = small) =>
    /\S{32}/u.test(text) ? sourceText(ui, text, { key, ...props }) : ui.text(text, { key, ...props })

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

  const choosing = at?.mode === 'choose'
  let hint = t('Draft only. Submitted tools may load on demand. Built-in tools and connection status are unknown.')

  if (choosing) {
    const tree = sessionInventory(snapshot, editor.Text(), t('Ungrouped')).groupTree

    for (const node of tree) group(node, 0)

    if (rows.length === 0)
      rows.push(
        label(
          'empty',
          t(snapshot.services.length > 0 ? 'No matching services.' : 'No services available for this session.'),
        ),
      )

    actions.push(
      button('presets', t('Presets'), () => picker.presets(at)),
      button('discard', t('Discard'), () => picker.check(at, true)),
      button('review', t('Review'), () => picker.review(at)),
    )
  } else if (at?.mode === 'map') {
    hint = renderMapping({ at, ui, view, button, label, t, picker, rows, actions, strong })
  } else if (snapshot) {
    renderReview()
  }

  function renderReview() {
    const conflict = conflicts(snapshot.services)
    const blocked = !at.authorized || !picker.canStage(at)
    const done = at.mode === 'staged'

    if (done)
      hint = t('Draft verified. Return to the tab for final preview and confirmation. No connection has been verified.')
    else if (conflict) hint = t('Duplicate service names. Resolve the conflict in the current tab before continuing.')
    else if (blocked) hint = t('Permission to stage this selection is unavailable.')
    else hint = t('Replace the tab’s draft only. Review and confirm any idle reload in that tab.')

    if (at.mapping)
      rows.push(
        label(
          'source',
          `${t('OpenCode presets · {{server}}', { server: at.catalog.server })} · ${at.mapping.name}`,
          strong,
        ),
      )

    for (const row of difference(at)) {
      const change = t(row.change === 'remove' ? 'Remove' : 'Unchanged')
      const action = row.change === 'add' ? t('Add') : change
      const member = t(row.requested ? 'Selected' : 'Not selected')
      const from = at.mapping?.members[at.mapping.refs.indexOf(row.ref)]

      rows.push(
        ui.col({ key: row.ref, gap: 3, w: 'full', py: 3 }, [
          label(
            'name',
            from ? t('{{source}} → {{target}}', { source: from.name, target: row.name }) : row.name,
            strong,
          ),
          label('effect', [row.kind, action, member].filter(Boolean).join(' · ')),
        ]),
      )
    }

    if (!done) {
      actions.push(
        button('back', t('Back'), () => picker.back(at)),
        button('stage', t('Confirm draft'), () => picker.confirm(at), blocked),
      )
    }
  }

  if (at && at.mode !== 'staged') actions.push(button('refresh', t('Refresh'), () => picker.check(at, true)))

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
            label('hint', hint),
            choosing ? searchField(ui, runtime, 'filter', editor) : null,
            ui.col({ key: 'services', gap: 6, w: 'full', maxH: 314, shrink: true, minH: 0, scrollY: true }, rows),
            at.mode === 'map'
              ? null
              : label(
                  'pending',
                  t('{{count}} pending changes', {
                    count: snapshot.services.filter(
                      ({ ref }) => snapshot.active.includes(ref) !== at.desired.includes(ref),
                    ).length,
                  }),
                ),
          ]
        : [
            label('stale', recoveryMessage(t, at?.mode), {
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
    const picker = createPicker(
      contracts,
      () => changed.Fire(),
      () => dialog.IsOpen(dialogId) && ctx.GetService('Server').CanWrite() === true,
      Date.now,
      runtime.presetSource,
    )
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
    function open(id, fromSettings = false) {
      if (
        dialog.AnyOpen?.() ||
        !picker.open(
          id,
          (fn) => setTimeout(fn, 0),
          (ready) => {
            if (ready && fromSettings) picker.presets(picker.state())

            show(ready)
          },
        )
      )
        unavailable()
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
    contracts.Provide(`${ctx.id}.mcp-picker-v1`, { open: (id) => open(id) })
    runtime.sessionPicker = { providers: () => providers(contracts), openPresets: (id) => open(id, true) }
  } catch {
    // Older or restricted hosts can still mount all native surfaces.
  }
}

module.exports = { registerPicker, renderPicker }
