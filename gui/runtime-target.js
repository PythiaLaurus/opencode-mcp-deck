const targetId = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.mcp-target-v1$/u

function publicText(value) {
  return (
    typeof value === 'string' &&
    value.length <= 512 &&
    value.trim() &&
    !/[\p{Cc}\u{202A}-\u{202E}\u{2066}-\u{2069}]/u.test(value)
  )
}

// Window contracts are synchronous. Never keep a provider-owned list, an
// exception message, or transport configuration in the picker model.
function snapshot(value) {
  if (value?.version !== 1 || value.canStage === false || !publicText(value.generation) || !publicText(value.host))
    return

  if (!Array.isArray(value.services) || value.services.length > 512) return

  const refs = new Set()
  const services = []

  for (const item of value.services) {
    const { ref, name, group = '', kind = '' } = item

    if (item.eligible === false || !publicText(ref) || !publicText(name) || refs.has(ref)) return

    if (group !== '' && !publicText(group)) return

    if (kind !== '' && !publicText(kind)) return

    refs.add(ref)
    services.push({ ref, name, group, kind })
  }

  const { active, selected } = value

  for (const set of [active, selected]) {
    if (!Array.isArray(set) || set.length > services.length || new Set(set).size !== set.length) return

    for (const ref of set) if (!refs.has(ref)) return
  }

  return {
    generation: value.generation,
    host: value.host,
    services,
    active: [...active].sort(),
    selected: [...selected].sort(),
  }
}

// Use only the requesting window's handle. A new contribution under the
// same id must never inherit an earlier window's selection.
function prepareTarget(contracts, id) {
  try {
    if (typeof id !== 'string' || id.length > 192 || !targetId.test(id) || contracts.Summary()[id] !== 'active') return

    const live = contracts.Use(id)
    const revision = live.Generation?.()
    const initial = live.Get()

    function current() {
      if (contracts.Summary()[id] !== 'active') return

      const provider = live.Get()

      if (revision === undefined ? provider !== initial : live.Generation() !== revision) return

      if (typeof provider?.inspect === 'function' && typeof provider.stage === 'function') return provider
    }

    function inspect() {
      const provider = current()

      if (!provider) return

      const result = provider.inspect()

      if (typeof result?.then === 'function') {
        result.catch?.(() => {})

        return
      }

      return snapshot(result)
    }

    function bind() {
      const first = safeInspect()

      if (!first) return

      const { generation, host } = first

      function read() {
        const next = safeInspect()

        if (next?.generation === generation && next.host === host) return next
      }

      function stage(refs) {
        try {
          const result = current()?.stage(generation, [...refs])

          if (typeof result?.then === 'function') result.catch?.(() => {})

          return result === true
        } catch {
          return false
        }
      }

      return { id, first, read, stage }
    }

    function safeInspect() {
      try {
        return inspect()
      } catch {
        // A lost or revoked provider invalidates the view.
      }
    }

    return bind
  } catch {
    return
  }
}

function providers(contracts) {
  try {
    const entries = contracts.Summary()

    return Object.keys(entries)
      .filter((id) => targetId.test(id) && entries[id] === 'active')
      .sort()
  } catch {
    return []
  }
}

module.exports = { prepareTarget, providers }
