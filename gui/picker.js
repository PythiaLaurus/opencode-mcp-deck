const { buildPanelView } = require('./mcp-logic')
const { prepareTarget } = require('./runtime-target')
const { presetPlan, presetCatalog } = require('./picker-presets')

function sessionInventory(snapshot, query, defaultGroup) {
  return buildPanelView({
    items: snapshot.services,
    itemGroups: true,
    defaultGroup,
    serverKey: 'picker',
    query,
  })
}

function conflicts(services) {
  const names = services.map(({ name }) => name.trim().toLowerCase())

  return new Set(names).size !== names.length
}

function difference({ snapshot, desired }) {
  return snapshot.services.map(({ ref, name, kind }) => {
    const requested = desired.includes(ref)
    const active = snapshot.active.includes(ref)
    const effect = requested ? 'add' : 'remove'
    const change = requested === active ? 'same' : effect

    return { ref, name, kind, requested, change }
  })
}

function createPicker(contracts, changed, allowed, clock = Date.now, source) {
  let state
  let binding

  function update(next) {
    state = next
    changed()
  }

  function reset(snapshot) {
    update({ provider: binding.id, snapshot, desired: [...snapshot.selected], collapsed: [], mode: 'choose' })
  }

  function dismiss() {
    binding = undefined
    state = undefined
  }

  function open(id, defer, ready) {
    const bind = prepareTarget(contracts, id)

    if (!bind || binding) return false

    binding = bind
    // Rune cannot re-enter the caller's VM from its own open() call.
    defer(() => {
      if (binding !== bind) return

      const next = bind()

      if (binding !== bind) return

      binding = next

      if (next) reset(next.first)

      ready(Boolean(next))
    })

    return true
  }

  function check(expected, refresh = false) {
    if (!binding || expected !== state) return false

    if (!refresh && expected.mode === 'review') {
      if (clock() >= expected.expires) {
        update({ mode: 'expired' })

        return false
      }

      if (expected.authorized && !canStage(expected)) {
        update({ mode: 'revoked' })

        return false
      }
    }

    const snapshot = binding.read()
    const same = snapshot && JSON.stringify(snapshot) === JSON.stringify(expected.snapshot)

    if (expected !== state) return false

    if (
      !snapshot ||
      (!refresh &&
        (!same || (expected.catalog && JSON.stringify(expected.catalog) !== JSON.stringify(presetCatalog(source())))))
    ) {
      if (state.snapshot) update({ mode: 'stale' })

      return false
    }

    if (refresh) reset(snapshot)

    return true
  }

  function choose(expected, refs, checked) {
    if (expected.mode !== 'choose' || !check(expected)) return

    const desired = new Set(expected.desired)

    for (const ref of refs) {
      if (expected.snapshot.services.every((item) => item.ref !== ref)) return

      if (checked) desired.add(ref)
      else desired.delete(ref)
    }
    update({ ...expected, desired: [...desired].sort() })
  }

  function collapse(expected, path) {
    if (!check(expected)) return

    const paths = expected.collapsed

    update({ ...expected, collapsed: paths.includes(path) ? paths.filter((key) => key !== path) : [...paths, path] })
  }

  function presets(expected) {
    if (expected.mode !== 'choose' || !check(expected)) return

    update({ ...expected, mode: 'map', catalog: presetCatalog(source()) })
  }

  function selectPreset(expected, preset) {
    if (expected.mode !== 'map' || !expected.catalog?.presets.includes(preset) || !check(expected)) return

    update({ ...expected, mapping: { ...preset, refs: preset.members.map(() => '') } })
  }

  function assign(expected, index, ref) {
    if (expected.mode !== 'map' || !expected.mapping?.members[index] || !check(expected)) return

    if (ref !== '' && expected.snapshot.services.every((item) => item.ref !== ref)) return

    const refs = [...expected.mapping.refs]

    refs[index] = ref
    update({ ...expected, mapping: { ...expected.mapping, refs } })
  }

  function review(expected) {
    if (!['choose', 'map'].includes(expected.mode) || !check(expected)) return

    const desired = expected.mode === 'choose' ? expected.desired : expected.mapping && presetPlan(expected).desired

    if (!desired) return

    const preview = { ...expected, desired, mode: 'review', expires: clock() + 60_000 }

    update({ ...preview, authorized: canStage(preview) })
  }

  function back(expected) {
    if (!check(expected)) return

    if (expected.mode === 'map' && expected.mapping) update({ ...expected, mapping: undefined })
    else if (['map', 'review'].includes(expected.mode))
      update({ ...expected, mode: 'choose', mapping: undefined, catalog: undefined })
  }

  function canStage(expected) {
    try {
      return expected.mode === 'review' && !conflicts(expected.snapshot.services) && allowed() === true
    } catch {
      return false
    }
  }

  function confirm(expected) {
    if (state !== expected || !expected.authorized || !check(expected)) return

    if (!canStage(expected)) {
      update({ mode: 'revoked' })

      return
    }

    const { snapshot, desired } = expected
    const pending = { ...expected, mode: 'sending' }

    state = pending
    const target = binding
    // The provider exposes only a synchronous draft operation. Even true
    // requires readback; an ambiguous outcome must never trigger a retry.
    const accepted = JSON.stringify(desired) === JSON.stringify(snapshot.selected) || target.stage(desired)
    const fresh = target.read()

    if (state !== pending || target !== binding) return

    if (!accepted || JSON.stringify(fresh) !== JSON.stringify({ ...snapshot, selected: desired })) {
      update({ mode: 'unknown' })

      return
    }

    update({ ...expected, snapshot: fresh, mode: 'staged' })
  }

  return {
    open,
    dismiss,
    check,
    choose,
    collapse,
    presets,
    selectPreset,
    assign,
    review,
    back,
    canStage,
    confirm,
    state: () => state,
  }
}

module.exports = { createPicker, sessionInventory, conflicts, difference }
