const { translate } = require('./i18n')

function mcpGroupPreferenceKey(serverKey, name) {
  return JSON.stringify([String(serverKey || ''), String(name || '')])
}

function normalizeMcpGroupPath(value) {
  return String(value ?? '')
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join('/')
}

function resolveMcpGroup(assignments, serverKey, name) {
  const map = assignments || {}
  const scoped = serverKey ? map[mcpGroupPreferenceKey(serverKey, name)] : undefined

  if (typeof scoped === 'string' && scoped) return normalizeMcpGroupPath(scoped)

  return typeof map[name] === 'string' ? normalizeMcpGroupPath(map[name]) : ''
}

function mcpBucketRank(bucket, defaultGroup) {
  if (bucket === 'Favorites') return 0

  return bucket === defaultGroup ? 2 : 1
}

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

function mcpStatusLabel(status, t = translate) {
  return STATUS_LABELS[status] ? t(STATUS_LABELS[status]) : status || t('Unknown')
}

function mcpStatusHint(status, t = translate) {
  return STATUS_HINTS[status] ? t(STATUS_HINTS[status]) : ''
}

function mcpBucketLabel(bucket, t = translate) {
  return bucket === 'Favorites' || bucket === 'Ungrouped' ? t(bucket) : bucket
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

function buildMcpGroupedView(items, favorites, assignments, options = {}) {
  const defaultGroup = options.defaultGroup || 'Ungrouped'
  const serverKey = options.serverKey || ''

  return items
    .map((item) => {
      const assigned = resolveMcpGroup(assignments, serverKey, item.name) || undefined

      return {
        ...item,
        assignedGroup: assigned,
        bucket: favorites.has(item.name) ? 'Favorites' : (assigned ?? defaultGroup),
      }
    })
    .sort((left, right) => {
      const leftRank = mcpBucketRank(left.bucket, defaultGroup)
      const rightRank = mcpBucketRank(right.bucket, defaultGroup)

      return leftRank - rightRank || left.bucket.localeCompare(right.bucket) || left.name.localeCompare(right.name)
    })
}

function panelTreeNodes(node) {
  return [...node.children.values()].map((child) => {
    const children = panelTreeNodes(child)
    const count = (child.bucket?.allItems?.length ?? 0) + children.reduce((sum, item) => sum + item.count, 0)

    return { name: child.name, path: child.path, bucket: child.bucket, children, count }
  })
}

function buildPanelGroupTree(buckets, defaultGroup) {
  const root = { children: new Map() }

  for (const bucket of buckets) {
    if (bucket.name === 'Favorites' || bucket.name === defaultGroup) {
      root.children.set(bucket.name, {
        name: bucket.name,
        path: bucket.name,
        bucket,
        children: new Map(),
      })
      continue
    }

    const segments = String(bucket.name).split('/').filter(Boolean)
    let node = root
    let path = ''

    for (const segment of segments) {
      path = [path, segment].filter(Boolean).join('/')

      let child = node.children.get(segment)

      if (!child) {
        child = { name: segment, path, bucket: null, children: new Map() }
        node.children.set(segment, child)
      }

      node = child
    }

    node.bucket = bucket
  }

  return panelTreeNodes(root)
}

function buildPanelView(options) {
  const { items = [], favorites = [], groups = {}, query = '', serverKey = '', defaultGroup = 'Ungrouped' } = options
  const all = buildMcpGroupedView(items, new Set(favorites), groups, { serverKey, defaultGroup })
  const filtered = all.filter((item) => matchesFilter(query, item.name, item.title, item.assignedGroup, item.bucket))
  const buckets = [...new Set(filtered.map((item) => item.bucket))].map((name) => {
    const bucketItems = all.filter((item) => item.bucket === name)

    return {
      name,
      allItems: bucketItems,
      visibleItems: filtered.filter((item) => item.bucket === name),
    }
  })

  return {
    all,
    filtered,
    visible: filtered,
    buckets,
    groupTree: buildPanelGroupTree(buckets, defaultGroup),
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
  mcpBucketLabel,
  mcpGroupPreferenceKey,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpStatusHint,
  mcpStatusLabel,
  mcpToggleAction,
  normalizeMcpGroupPath,
  normalizeMcpItems,
  resolveMcpGroup,
}
