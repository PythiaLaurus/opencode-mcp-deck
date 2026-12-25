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

const SERVER_GROUP_PREFIX = '@server/'
const FAVORITES_BUCKET_PATH = '@internal/favorites/'
const MAX_GROUP_NAME_LENGTH = 64
const MAX_GROUP_STORED_LENGTH = 512

function serverGroupScopeKey(serverKey) {
  return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey ?? ''))
}

function parseServerGroupIdentity(value) {
  const normalized = normalizeMcpGroupPath(value)
  const segments = normalized.split('/').filter(Boolean)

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
    if (parsed.segments.length === 0) return allowScopeRoot ? parsed.root.slice(0, MAX_GROUP_STORED_LENGTH) : ''

    const relative = parsed.segments.join('/')

    if (relative.length > MAX_GROUP_NAME_LENGTH) return ''

    const stored = [parsed.root, ...parsed.segments].join('/')

    return stored.length <= MAX_GROUP_STORED_LENGTH ? stored : ''
  }

  const lower = normalized.toLocaleLowerCase()

  if (lower === '@server' || lower.startsWith(SERVER_GROUP_PREFIX)) return ''

  return normalized.slice(0, MAX_GROUP_NAME_LENGTH)
}

function resolveMcpGroup(assignments, serverKey, name) {
  const map = assignments || {}
  const scoped = serverKey ? map[mcpGroupPreferenceKey(serverKey, name)] : undefined
  const raw = typeof scoped === 'string' && scoped ? scoped : map[name]
  const group = normalizeGroupStorageValue(raw)

  if (!group) return ''

  const parsed = parseServerGroupIdentity(group)

  if (parsed && serverKey && parsed.serverKey !== String(serverKey)) return ''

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

  const groups = Object.values(assignments || {})
  const savedPaths = explicitPaths || []

  for (const group of groups) add(group)
  for (const path of savedPaths) add(path)

  return paths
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

  return [...children].sort((left, right) => compareGroupChildren(left, right, parentPath, orderMap))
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

function mcpBucketRank(bucketPath, defaultPath) {
  if (bucketPath === FAVORITES_BUCKET_PATH) return 0

  return bucketPath === defaultPath ? 2 : 1
}

function panelBucketLabel(path, defaultPath, defaultGroup) {
  if (path === FAVORITES_BUCKET_PATH) return 'Favorites'

  if (path === defaultPath) return defaultGroup

  const parsed = parseServerGroupIdentity(path)

  if (parsed && parsed.segments.length > 0) return parsed.segments.join('/')

  return normalizeMcpGroupPath(path)
}

function panelBucketKind(path, defaultPath) {
  if (path === FAVORITES_BUCKET_PATH) return 'favorites'

  if (path === defaultPath) return defaultPath.startsWith(SERVER_GROUP_PREFIX) ? 'server' : 'default'

  return 'custom'
}

function buildMcpGroupedView(items, favorites, assignments, options = {}) {
  const defaultGroup = options.defaultGroup || 'Ungrouped'
  const serverKey = options.serverKey || ''
  const defaultPath = options.defaultPath || (serverKey ? serverGroupScopeKey(serverKey) : defaultGroup)

  const compare = rowComparator(options.rowOrder, serverKey)

  return items
    .map((item) => {
      const assigned = resolveMcpGroup(assignments, serverKey, item.name) || undefined
      const favorite = favorites.has(item.name)
      const bucketPath = favorite ? FAVORITES_BUCKET_PATH : (assigned ?? defaultPath)
      const bucket = panelBucketLabel(bucketPath, defaultPath, defaultGroup)

      return {
        ...item,
        assignedGroup: assigned,
        bucket,
        bucketPath,
      }
    })
    .sort((left, right) => {
      const leftRank = mcpBucketRank(left.bucketPath, defaultPath)
      const rightRank = mcpBucketRank(right.bucketPath, defaultPath)

      return (
        leftRank - rightRank ||
        left.bucket.localeCompare(right.bucket) ||
        left.bucketPath.localeCompare(right.bucketPath) ||
        compare(left, right)
      )
    })
}

function panelTreeNodes(node, parentPath, orderMap) {
  const children = [...node.children.values()].sort((left, right) => {
    if (left.kind === 'favorites') return -1

    if (right.kind === 'favorites') return 1

    return compareGroupChildren(
      left.kind === 'server' ? left.path : left.name,
      right.kind === 'server' ? right.path : right.name,
      parentPath,
      orderMap,
    )
  })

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

function buildPanelGroupTree(buckets, defaultGroup, orderMap = {}, defaultPath = defaultGroup, paths = []) {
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
    const kind = bucket.kind || (bucket.name === 'Favorites' ? 'favorites' : 'custom')

    if (kind === 'favorites') {
      const key = '@internal/favorites'
      let node = root.children.get(key)

      if (node) {
        node.bucket = bucket
      } else {
        node = {
          name: 'Favorites',
          path: 'Favorites',
          bucket,
          children: new Map(),
          custom: false,
          parentPath: '',
          kind: 'favorites',
          special: 'favorites',
        }
        root.children.set(key, node)
      }

      continue
    }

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

    const segments = normalizeMcpGroupPath(bucketPath).split('/').filter(Boolean)
    const leaf = ensurePath(root, '', segments, true)

    leaf.bucket = bucket
  }

  for (const path of paths) {
    const parsed = parseServerGroupIdentity(path)

    if (!parsed) ensurePath(root, '', path.split('/'))
    else if (parsed.root === defaultPath && root.children.has(['@internal/server', defaultPath].join('/')))
      ensurePath(serverNode(), defaultPath, parsed.segments)
  }

  return panelTreeNodes(root, '', orderMap)
}

function buildPanelView(options) {
  const {
    items = [],
    favorites = [],
    groups = {},
    query = '',
    serverKey = '',
    defaultGroup = 'Ungrouped',
    groupOrder = {},
    groupPaths = [],
    rowOrder = [],
  } = options
  const defaultPath = serverKey ? serverGroupScopeKey(serverKey) : defaultGroup
  const all = buildMcpGroupedView(items, new Set(favorites), groups, { serverKey, defaultGroup, defaultPath, rowOrder })
  const filtered = all.filter((item) =>
    matchesFilter(query, item.name, item.title, item.assignedGroup, item.bucket, item.bucketPath),
  )
  const paths = [...collectMcpGroupPaths(groups, groupPaths)].filter(
    (path) => !query.trim() || matchesFilter(query, path),
  )
  const bucketPaths = new Set(filtered.map((item) => item.bucketPath))
  const buckets = [...bucketPaths].map((path) => ({
    name: panelBucketLabel(path, defaultPath, defaultGroup),
    path,
    kind: panelBucketKind(path, defaultPath),
    allItems: all.filter((item) => item.bucketPath === path),
    visibleItems: filtered.filter((item) => item.bucketPath === path),
  }))

  // Build switch membership before filtering. A collapsed or hidden child
  // contributes exactly once; bookmarked rows belong to Favorites.
  const members = new Map()

  for (const item of all) {
    let path = item.bucketPath

    while (path) {
      if (!members.has(path)) members.set(path, [])

      members.get(path).push(item)

      path = path === FAVORITES_BUCKET_PATH ? '' : mcpGroupParent(path)
    }
  }
  function attachMembers(nodes) {
    for (const node of nodes) {
      node.members = members.get(node.kind === 'favorites' ? FAVORITES_BUCKET_PATH : node.path) ?? []
      node.count = node.members.length
      attachMembers(node.children)
    }

    return nodes
  }

  return {
    all,
    filtered,
    visible: filtered,
    buckets,
    groupTree: attachMembers(buildPanelGroupTree(buckets, defaultGroup, groupOrder, defaultPath, paths)),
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
  MAX_GROUP_NAME_LENGTH,
  MAX_GROUP_STORED_LENGTH,
  SERVER_GROUP_PREFIX,
  buildPanelView,
  canonicalGroupStoragePath,
  captureMcpPreset,
  collectMcpGroupPaths,
  compareGroupChildren,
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
  normalizeGroupStorageValue,
  normalizeMcpGroupPath,
  normalizeMcpItems,
  parseServerGroupIdentity,
  resolveMcpGroup,
  serverGroupScopeKey,
  sortedChildSegments,
}
