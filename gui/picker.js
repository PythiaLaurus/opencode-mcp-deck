const { buildPanelView } = require('./mcp-logic')
const { bindTarget } = require('./runtime-target')

function sessionInventory(snapshot, query, defaultGroup) {
  return buildPanelView({
    items: snapshot.services,
    itemGroups: true,
    defaultGroup,
    serverKey: 'picker',
    query,
  })
}

function createPicker(contracts, changed) {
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

  function open(id) {
    const next = bindTarget(contracts, id)

    if (!next) return false

    binding = next
    reset(next.first)

    return true
  }

  function check(expected, refresh = false) {
    if (!binding || expected !== state) return false

    const snapshot = binding.read()
    const same = snapshot && JSON.stringify(snapshot) === JSON.stringify(expected.snapshot)

    if (expected !== state) return false

    if (!snapshot || (!refresh && !same)) {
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

  return { open, dismiss, check, choose, collapse, state: () => state }
}

module.exports = { createPicker, sessionInventory }
