const { translate } = require('./i18n')

function mcpGroupPreferenceKey(serverKey, name) {
  return JSON.stringify([String(serverKey || ''), String(name || '')])
}

// Only server-qualified assignments contribute paths to the Desktop layout.
function isMcpGroupKey(key) {
  if (!key.startsWith('[')) return false

  try {
    const pair = JSON.parse(key)

    return (
      Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every((part) => typeof part === 'string' && part) &&
      mcpGroupPreferenceKey(pair[0], pair[1]) === key
    )
  } catch {
    return false
  }
}

function normalizeMcpGroupPath(value) {
  const raw = String(value ?? '')

  if (!raw) return ''

  if (!raw.includes('/')) return raw.trim()

  let result = ''

  for (const segment of raw.split('/')) {
    const trimmed = segment.trim()

    if (trimmed) result = result ? `${result}/${trimmed}` : trimmed
  }

  return result
}

const SERVER_GROUP_PREFIX = '@server/'

function serverGroupScopeKey(serverKey) {
  return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey ?? ''))
}

function parseServerGroupIdentity(value) {
  const normalized = normalizeMcpGroupPath(value)

  if (!normalized || normalized[0] !== '@') return

  const segments = normalized.split('/')

  if (segments.length < 2 || segments[0].toLocaleLowerCase() !== '@server' || !segments[1]) return

  let serverKey

  try {
    serverKey = decodeURIComponent(segments[1])
  } catch {
    return
  }

  if (!serverKey) return

  return {
    serverKey,
    relative: segments.slice(2).join('/'),
    root: serverGroupScopeKey(serverKey),
    segments: segments.slice(2),
  }
}

function canonicalGroupStoragePath(value) {
  const normalized = normalizeMcpGroupPath(value)

  if (!normalized) return ''

  const parsed = parseServerGroupIdentity(normalized)

  if (!parsed) return normalized

  return [parsed.root, ...parsed.segments].join('/')
}

function groupPathKey(value) {
  return canonicalGroupStoragePath(value)
}

function normalizeGroupStorageValue(value, allowScopeRoot = false) {
  const normalized = normalizeMcpGroupPath(value)

  if (!normalized) return ''

  const parsed = parseServerGroupIdentity(normalized)

  if (parsed) {
    if (parsed.segments.length === 0) return allowScopeRoot ? parsed.root : ''

    return [parsed.root, ...parsed.segments].join('/')
  }

  const lower = normalized.toLocaleLowerCase()

  if (lower === '@server' || lower.startsWith(SERVER_GROUP_PREFIX)) return ''

  return normalized
}

function resolveMcpGroup(assignments, serverKey, name) {
  if (!serverKey || !name) return ''

  const group = normalizeGroupStorageValue(assignments?.[mcpGroupPreferenceKey(serverKey, name)])

  if (!group) return ''

  const parsed = parseServerGroupIdentity(group)

  if (parsed && parsed.serverKey !== String(serverKey)) return ''

  return group
}

function mcpGroupParent(path) {
  const normalized = normalizeMcpGroupPath(path)

  if (parseServerGroupIdentity(normalized)?.root === normalized) return ''

  const index = normalized.lastIndexOf('/')

  return index === -1 ? '' : normalized.slice(0, index)
}

function mcpGroupSegment(path) {
  const normalized = normalizeMcpGroupPath(path)

  if (parseServerGroupIdentity(normalized)?.root === normalized) return normalized

  const index = normalized.lastIndexOf('/')

  return index === -1 ? normalized : normalized.slice(index + 1)
}

function collectMcpGroupPaths(assignments, explicitPaths = []) {
  const paths = new Set()
  const add = (raw) => {
    if (typeof raw !== 'string') return

    const stored = normalizeGroupStorageValue(raw)
    const parsed = parseServerGroupIdentity(stored)

    if (!stored) return

    if (parsed) {
      for (let index = 1; index <= parsed.segments.length; index += 1) {
        paths.add([parsed.root, ...parsed.segments.slice(0, index)].join('/'))
      }

      return
    }

    const segments = normalizeMcpGroupPath(stored).split('/').filter(Boolean)

    for (let index = 1; index <= segments.length; index += 1) paths.add(segments.slice(0, index).join('/'))
  }

  const entries = Object.entries(assignments ?? {})
  const savedPaths = explicitPaths ?? []

  for (const [key, path] of entries) {
    if (isMcpGroupKey(key)) add(path)
  }
  for (const path of savedPaths) add(path)

  return paths
}

function groupChildComparator(parentPath, orderMap = {}) {
  const order = Array.isArray(orderMap?.[parentPath]) ? orderMap[parentPath] : []
  const ranks = order.length > 0 ? new Map() : undefined

  if (ranks) {
    for (const [index, name] of order.entries()) {
      if (!ranks.has(name)) ranks.set(name, index)
    }
  }

  return (left, right) => {
    if (ranks) {
      const leftIndex = ranks.get(left)
      const rightIndex = ranks.get(right)

      if (leftIndex !== undefined || rightIndex !== undefined) {
        if (leftIndex === undefined) return 1

        if (rightIndex === undefined) return -1

        return leftIndex - rightIndex
      }
    }

    // Unordered server roots follow custom groups. A saved position takes precedence.
    if (!parentPath) {
      const rank = Number(left.startsWith(SERVER_GROUP_PREFIX)) - Number(right.startsWith(SERVER_GROUP_PREFIX))

      if (rank) return rank
    }

    return left.localeCompare(right)
  }
}

function compareGroupChildren(left, right, parentPath, orderMap = {}) {
  const order = Array.isArray(orderMap?.[parentPath]) ? orderMap[parentPath] : []
  const leftIndex = order.indexOf(left)
  const rightIndex = order.indexOf(right)

  if (leftIndex !== -1 || rightIndex !== -1) {
    if (leftIndex === -1) return 1

    if (rightIndex === -1) return -1

    return leftIndex - rightIndex
  }

  // Unordered server roots follow custom groups. A saved position takes precedence.
  if (!parentPath) {
    const rank = Number(left.startsWith(SERVER_GROUP_PREFIX)) - Number(right.startsWith(SERVER_GROUP_PREFIX))

    if (rank) return rank
  }

  return left.localeCompare(right)
}

function rowComparator(order = [], serverKey = '') {
  if (!order || order.length === 0) {
    return (a, b) => String(a.serverTitle || '').localeCompare(b.serverTitle || '') || a.name.localeCompare(b.name)
  }

  const ranks = new Map(order.map((key, index) => [key, index]))
  const rank = (row) => ranks.get(mcpGroupPreferenceKey(row.serverKey || serverKey, row.name)) ?? ranks.size

  return (a, b) =>
    rank(a) - rank(b) || String(a.serverTitle || '').localeCompare(b.serverTitle || '') || a.name.localeCompare(b.name)
}

function moveRelative(keys, source, anchor, placement) {
  if (anchor === source || !keys.includes(anchor)) return

  const next = keys.filter((key) => key !== source)
  const index = next.indexOf(anchor)
  const before = placement === 'before' || (placement === 'inside' && keys.indexOf(source) > keys.indexOf(anchor))

  next.splice(before ? index : index + 1, 0, source)

  return next
}

function sortedChildSegments(paths, parentPath, orderMap = {}) {
  const children = new Set()

  for (const path of paths) {
    if (mcpGroupParent(path) === parentPath) children.add(mcpGroupSegment(path))
  }

  return [...children].sort(groupChildComparator(parentPath, orderMap))
}

const STATUS_LABELS = {
  connected: 'Connected',
  disabled: 'Disabled',
  failed: 'Failed',
  needs_auth: 'Needs authentication',
  needs_client_registration: 'Needs setup',
  pending: 'Connecting',
  disconnect_failed: 'Disconnect failed',
}

const STATUS_HINTS = {
  connected: 'This MCP server is connected.',
  disabled: 'This MCP server is turned off.',
  failed: 'The last connection attempt failed. Check the server configuration and retry.',
  disconnect_failed: 'The last disconnection attempt failed. Check the server state and retry.',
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
  return bucket === 'Ungrouped' ? t(bucket) : bucket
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

// A switch represents the latest choice. The host reports the outcome
// separately, and may still report the old state after a rejected request.
function mcpSwitchState(status, desired, busy = false) {
  const available = mcpToggleAction(status)
  const checked = desired === 'enabled' || (desired !== 'disabled' && available === 'disconnect')
  const action = available && (checked ? 'disconnect' : 'connect')
  let result

  if ((checked && busy) || status === 'pending') result = 'pending'
  else if (!busy && !checked && available === 'disconnect') result = 'disconnect_failed'
  else if (checked && status === 'disabled') result = 'failed'
  else if (!busy && status !== 'connected' && status !== 'disabled') result = status

  return { checked, action, result }
}

function panelSwitch(state, item) {
  const { mcp, prefs } = state
  const desired = prefs?.persistMcp ? prefs.desiredMcpStates?.[item.name] : mcp.transient?.get(item.name)

  return mcpSwitchState(item.status, desired, mcp.pending.has(item.name))
}

function panelGroupAction(state, items) {
  const actions = new Set(items.map((item) => panelSwitch(state, item).action))

  if (actions.has('connect')) return 'connect'

  if (actions.has('disconnect')) return 'disconnect'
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

function matchesNeedle(needle, value) {
  return value != null && String(value).toLocaleLowerCase().includes(needle)
}

function matchesFilter(query, ...values) {
  const needle = String(query ?? '')
    .trim()
    .toLocaleLowerCase()

  return !needle || values.some((value) => matchesNeedle(needle, value))
}

function mcpBucketRank(bucketPath, defaultPath) {
  return bucketPath === defaultPath ? 2 : 1
}

function panelBucketLabel(path, defaultPath, defaultGroup) {
  if (path === defaultPath) return defaultGroup

  const parsed = parseServerGroupIdentity(path)

  if (parsed && parsed.segments.length > 0) return parsed.segments.join('/')

  return normalizeMcpGroupPath(path)
}

function panelBucketKind(path, defaultPath) {
  if (path === defaultPath) return defaultPath.startsWith(SERVER_GROUP_PREFIX) ? 'server' : 'default'

  return 'custom'
}

function buildMcpGroupedView(items, assignments, options = {}) {
  const defaultGroup = options.defaultGroup || 'Ungrouped'
  const serverKey = options.serverKey || ''
  const defaultPath = options.defaultPath || (serverKey ? serverGroupScopeKey(serverKey) : defaultGroup)
  const order = Array.isArray(options.rowOrder) ? options.rowOrder : []
  const rowRanks = order.length > 0 ? new Map(order.map((key, index) => [key, index])) : undefined
  const itemRanks = rowRanks ? new Map() : undefined
  const labelCache = new Map()

  const view = items.map((item) => {
    const assigned = options.itemGroups
      ? normalizeMcpGroupPath(item.group) || undefined
      : resolveMcpGroup(assignments, serverKey, item.name) || undefined
    const bucketPath = assigned ?? defaultPath
    let bucket = labelCache.get(bucketPath)

    if (bucket === undefined) {
      bucket = panelBucketLabel(bucketPath, defaultPath, defaultGroup)
      labelCache.set(bucketPath, bucket)
    }

    const entry = {
      ...item,
      assignedGroup: assigned,
      bucket,
      bucketPath,
    }

    if (itemRanks && rowRanks) {
      itemRanks.set(
        entry,
        rowRanks.get(mcpGroupPreferenceKey(entry.serverKey || serverKey, entry.name)) ?? rowRanks.size,
      )
    }

    return entry
  })

  return view.sort((left, right) => {
    const leftRank = mcpBucketRank(left.bucketPath, defaultPath)
    const rightRank = mcpBucketRank(right.bucketPath, defaultPath)

    return (
      leftRank - rightRank ||
      left.bucket.localeCompare(right.bucket) ||
      left.bucketPath.localeCompare(right.bucketPath) ||
      (itemRanks ? itemRanks.get(left) - itemRanks.get(right) : 0) ||
      String(left.serverTitle || '').localeCompare(right.serverTitle || '') ||
      left.name.localeCompare(right.name)
    )
  })
}

function panelTreeNodes(node, parentPath, orderMap) {
  const compare = groupChildComparator(parentPath, orderMap)
  const children = [...node.children.values()].sort((left, right) =>
    compare(left.kind === 'server' ? left.path : left.name, right.kind === 'server' ? right.path : right.name),
  )

  return children.map((child) => {
    const nested = panelTreeNodes(child, child.path, orderMap)
    const count = (child.bucket?.allItems?.length ?? 0) + nested.reduce((sum, item) => sum + item.count, 0)

    return {
      name: child.name,
      path: child.path,
      bucket: child.bucket,
      children: nested,
      count,
      custom: child.custom,
      parentPath: child.parentPath,
      kind: child.kind,
      special: child.special,
    }
  })
}

function buildPanelGroupTree(buckets, defaultGroup, orderMap = {}, defaultPath = defaultGroup) {
  const root = { children: new Map(), path: '', name: '' }
  const ensurePath = (start, basePath, segments, custom = true) => {
    let node = start
    let currentPath = basePath

    for (const segment of segments) {
      const key = segment
      let child = node.children.get(key)

      if (child) {
        currentPath = child.path
      } else {
        currentPath = currentPath ? [currentPath, segment].join('/') : segment
        child = {
          name: segment,
          path: currentPath,
          bucket: null,
          children: new Map(),
          custom,
          parentPath: node.path ?? '',
          kind: 'custom',
        }
        node.children.set(key, child)
      }

      node = child
    }

    return node
  }
  const serverNode = () => {
    const key = ['@internal/server', defaultPath].join('/')
    let node = root.children.get(key)

    if (!node) {
      node = {
        name: defaultGroup,
        path: defaultPath,
        bucket: null,
        children: new Map(),
        custom: false,
        parentPath: '',
        kind: 'server',
        special: 'default',
      }
      root.children.set(key, node)
    }

    return node
  }

  for (const bucket of buckets) {
    const bucketPath = bucket.path || bucket.name
    const kind = bucket.kind

    if (bucketPath === defaultPath || kind === 'server' || kind === 'default') {
      const node = serverNode()

      node.bucket = bucket
      continue
    }

    const parsed = parseServerGroupIdentity(bucketPath)

    if (parsed && parsed.segments.length > 0 && parsed.root === defaultPath) {
      const leaf = ensurePath(serverNode(), serverNode().path, parsed.segments, true)

      leaf.bucket = bucket
      continue
    }

    const normalized = normalizeMcpGroupPath(bucketPath)
    let segments = []

    if (normalized) segments = normalized.includes('/') ? normalized.split('/') : [normalized]

    const leaf = ensurePath(root, '', segments, true)

    leaf.bucket = bucket
  }

  return panelTreeNodes(root, '', orderMap)
}

function buildPanelView(options) {
  const {
    items = [],
    groups = {},
    query = '',
    serverKey = '',
    defaultGroup = 'Ungrouped',
    groupOrder = {},
    rowOrder = [],
  } = options
  const defaultPath = serverKey ? serverGroupScopeKey(serverKey) : defaultGroup
  const all = buildMcpGroupedView(items, groups, {
    serverKey,
    defaultGroup,
    defaultPath,
    rowOrder,
    itemGroups: options.itemGroups,
  })
  const needle = String(query ?? '')
    .trim()
    .toLocaleLowerCase()
  const displayPathOf = (path) => {
    const parsed = parseServerGroupIdentity(path)

    if (!parsed) return path

    return parsed.relative ? `${defaultGroup}/${parsed.relative}` : defaultGroup
  }
  const filtered = needle
    ? all.filter(
        (item) =>
          matchesNeedle(needle, item.name) ||
          matchesNeedle(needle, item.title) ||
          matchesNeedle(needle, displayPathOf(item.assignedGroup)) ||
          matchesNeedle(needle, item.bucket) ||
          matchesNeedle(needle, displayPathOf(item.bucketPath)),
      )
    : [...all]

  // Index bucket membership and ancestor switch membership in a single pass
  // before filtering so collapsed or hidden children contribute once.
  const allByPath = new Map()
  const members = new Map()
  const parentCache = new Map()

  for (const item of all) {
    const bucketPath = item.bucketPath
    let bucketItems = allByPath.get(bucketPath)

    if (!bucketItems) {
      bucketItems = []
      allByPath.set(bucketPath, bucketItems)
    }

    bucketItems.push(item)

    let path = bucketPath

    while (path) {
      let groupMembers = members.get(path)

      if (!groupMembers) {
        groupMembers = []
        members.set(path, groupMembers)
      }

      groupMembers.push(item)

      let parent = parentCache.get(path)

      if (parent === undefined) {
        parent = mcpGroupParent(path)
        parentCache.set(path, parent)
      }

      path = parent
    }
  }

  const visibleByPath = new Map()

  for (const item of filtered) {
    const bucketPath = item.bucketPath
    let bucketItems = visibleByPath.get(bucketPath)

    if (!bucketItems) {
      bucketItems = []
      visibleByPath.set(bucketPath, bucketItems)
    }

    bucketItems.push(item)
  }

  const buckets = []

  for (const [path, visibleItems] of visibleByPath) {
    buckets.push({
      name: visibleItems[0].bucket,
      path,
      kind: panelBucketKind(path, defaultPath),
      allItems: allByPath.get(path) ?? [],
      visibleItems,
    })
  }

  // Keep a transient placeholder in the same ordered tree, outside the
  // real buckets and switch memberships. Empty ancestors share one notice.
  const hidden = options.hiddenGroup
  const showHidden = hidden && hidden.query === query && !members.has(hidden.path)
  const treeBuckets = showHidden
    ? [...buckets, { path: hidden.path, name: hidden.name, allItems: [], visibleItems: [] }]
    : buckets

  function attachMembers(nodes) {
    for (const node of nodes) {
      node.members = members.get(node.path) ?? []
      node.count = node.members.length

      if (showHidden && !node.count) node.notice = hidden.name

      attachMembers(node.children)
    }

    return nodes
  }

  return {
    all,
    filtered,
    visible: filtered,
    buckets,
    groupTree: attachMembers(buildPanelGroupTree(treeBuckets, defaultGroup, groupOrder, defaultPath)),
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
  SERVER_GROUP_PREFIX,
  buildPanelView,
  canonicalGroupStoragePath,
  captureMcpPreset,
  collectMcpGroupPaths,
  compareGroupChildren,
  groupChildComparator,
  groupPathKey,
  matchesFilter,
  matchingMcpPreset,
  mcpBucketLabel,
  moveRelative,
  rowComparator,
  mcpGroupParent,
  mcpGroupPreferenceKey,
  mcpGroupSegment,
  mcpGroupStatus,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpStatusHint,
  mcpStatusLabel,
  mcpToggleAction,
  mcpSwitchState,
  panelSwitch,
  panelGroupAction,
  normalizeGroupStorageValue,
  normalizeMcpGroupPath,
  normalizeMcpItems,
  parseServerGroupIdentity,
  resolveMcpGroup,
  isMcpGroupKey,
  serverGroupScopeKey,
  sortedChildSegments,
}
