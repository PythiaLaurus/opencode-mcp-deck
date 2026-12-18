const BUCKET_RANK = { Favorites: 0, Ungrouped: 2 }

const STATUS_LABELS = {
  connected: 'Connected',
  disabled: 'Disabled',
  failed: 'Failed',
  needs_auth: 'Needs authentication',
  needs_client_registration: 'Needs setup',
  pending: 'Pending',
}

const STATUS_HINTS = {
  connected: 'This MCP server is connected.',
  disabled: 'This MCP server is turned off.',
  failed: 'The last connection attempt failed. Check the server configuration and retry.',
  needs_auth: 'Authenticate this MCP server in OpenCode before connecting.',
  needs_client_registration: 'Finish OAuth setup for this MCP server before connecting.',
  pending: 'A connection change is in progress.',
}

function mcpStatusLabel(status) {
  return STATUS_LABELS[status] ?? (status || 'Unknown')
}

function mcpStatusHint(status) {
  return STATUS_HINTS[status] ?? ''
}

function statusOf(item) {
  return typeof item?.status === 'string' ? item.status : item?.status?.status
}

function mcpToggleAction(status) {
  if (status === 'disabled') return 'connect'

  if (
    status === 'connected' ||
    status === 'failed' ||
    status === 'needs_auth' ||
    status === 'needs_client_registration' ||
    status === 'pending'
  )
    return 'disconnect'
}

function mcpRestoreAction(status, desired) {
  if (desired === 'disabled') return mcpToggleAction(status) === 'disconnect' ? 'disconnect' : undefined

  if (desired !== 'enabled' || status === 'connected' || status === 'pending') return

  return mcpToggleAction(status) === 'connect' ||
    status === 'failed' ||
    status === 'needs_auth' ||
    status === 'needs_client_registration'
    ? 'connect'
    : undefined
}

function mcpGroupToggleAction(items) {
  if (items.some((item) => mcpToggleAction(statusOf(item)) === 'connect')) return 'connect'

  return items.some((item) => mcpToggleAction(statusOf(item)) === 'disconnect') ? 'disconnect' : undefined
}

function mcpGroupStatus(items, busy = false) {
  if (busy || items.some((item) => statusOf(item) === 'pending')) return 'pending'

  if (items.length > 0 && items.every((item) => statusOf(item) === 'connected')) return 'connected'

  return items.find((item) => statusOf(item) !== 'connected' && statusOf(item) !== 'disabled')?.status ?? 'disabled'
}

function normalizeMcpItems(items) {
  if (!Array.isArray(items)) return []

  return items
    .filter((item) => item && typeof item.name === 'string')
    .map((item) => {
      const status = statusOf(item)
      const error = typeof item.error === 'string' ? item.error : item.status?.error

      return {
        name: item.name,
        status: typeof status === 'string' ? status : 'disabled',
        ...(typeof item.title === 'string' && { title: item.title }),
        ...(typeof error === 'string' && error && { error }),
      }
    })
}

function matchesFilter(query, ...values) {
  const needle = String(query ?? '')
    .trim()
    .toLocaleLowerCase()

  return (
    !needle ||
    values.some((value) =>
      String(value ?? '')
        .toLocaleLowerCase()
        .includes(needle),
    )
  )
}

function buildMcpGroupedView(items, favorites, assignments) {
  return items
    .map((item) => ({
      ...item,
      assignedGroup: assignments?.[item.name],
      bucket: favorites.has(item.name) ? 'Favorites' : (assignments?.[item.name] ?? 'Ungrouped'),
    }))
    .sort((left, right) => {
      const leftRank = BUCKET_RANK[left.bucket] ?? 1
      const rightRank = BUCKET_RANK[right.bucket] ?? 1

      return leftRank - rightRank || left.bucket.localeCompare(right.bucket) || left.name.localeCompare(right.name)
    })
}

function buildPanelView(options) {
  const { items = [], favorites = [], groups = {}, query = '', limit = 0, expanded = false } = options
  const all = buildMcpGroupedView(items, new Set(favorites), groups)
  const filtered = all.filter((item) => matchesFilter(query, item.name, item.title, item.assignedGroup))
  const canToggle = limit > 0 && filtered.length > limit
  const showAll = !canToggle || expanded
  const visible = showAll ? filtered : filtered.slice(0, limit)
  const buckets = [...new Set(visible.map((item) => item.bucket))].map((name) => {
    const bucketItems = all.filter((item) => item.bucket === name)

    return {
      name,
      allItems: bucketItems,
      visibleItems: visible.filter((item) => item.bucket === name),
    }
  })

  return {
    all,
    filtered,
    visible,
    buckets,
    canToggle,
    expanded: canToggle && expanded,
    hiddenCount: filtered.length - visible.length,
  }
}

function matchingMcpPreset(items, presets) {
  if (!items || items.length === 0) return

  return Object.keys(presets ?? {})
    .sort((left, right) => left.localeCompare(right))
    .find((name) => {
      const states = presets[name]

      return (
        Object.keys(states).length === items.length &&
        items.every(
          (item) =>
            (statusOf(item) === 'connected' && states[item.name] === 'enabled') ||
            (statusOf(item) === 'disabled' && states[item.name] === 'disabled'),
        )
      )
    })
}

function mcpPresetPreview(items, states) {
  const byName = new Map((items ?? []).map((item) => [item.name, item]))
  const names = [...new Set([...Object.keys(states ?? {}), ...byName.keys()])].sort((a, b) => a.localeCompare(b))
  const rows = names.map((name) => {
    const item = byName.get(name)
    const desired = Object.hasOwn(states ?? {}, name) ? states[name] : undefined
    const action = item && mcpToggleAction(statusOf(item))
    let change = 'unchanged'

    if (desired && !item) change = 'missing'
    else if (desired && !action) change = 'unavailable'
    else if ((desired === 'enabled' && action === 'connect') || (desired === 'disabled' && action === 'disconnect')) {
      change = action
    }

    return { name, status: statusOf(item), desired, change }
  })
  const changes = rows
    .filter((row) => row.change === 'connect' || row.change === 'disconnect')
    .map((row) => ({ name: row.name, action: row.change }))

  return { rows, changes }
}

function captureMcpPreset(items) {
  return Object.fromEntries(
    (items ?? []).map((item) => [item.name, statusOf(item) === 'connected' ? 'enabled' : 'disabled']),
  )
}

module.exports = {
  buildPanelView,
  captureMcpPreset,
  matchesFilter,
  matchingMcpPreset,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpStatusHint,
  mcpStatusLabel,
  mcpToggleAction,
  normalizeMcpItems,
}
