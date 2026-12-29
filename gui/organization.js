const {
  groupChildComparator,
  mcpGroupPreferenceKey,
  parseServerGroupIdentity,
  resolveMcpGroup,
  serverGroupScopeKey,
} = require('./mcp-logic')

const WINDOW_NONCE_STATE = { count: 0 }

// Window-instance namespace to prevent cross-window token collisions (not authentication).
function createWindowNonce() {
  WINDOW_NONCE_STATE.count += 1
  const prefix = `w${WINDOW_NONCE_STATE.count.toString(36)}`
  const time = Date.now().toString(36)
  // oxlint-disable-next-line sonarjs/pseudo-random -- window-instance collision avoidance only, not authentication
  const randA = Math.floor(Math.random() * 4_294_967_296).toString(36)
  // oxlint-disable-next-line sonarjs/pseudo-random -- window-instance collision avoidance only, not authentication
  const randB = Math.floor(Math.random() * 4_294_967_296).toString(36)

  return `${prefix}-${time}-${randA}${randB}`
}

function parseServerAssignmentKey(key, serverId) {
  if (typeof key !== 'string' || !key.startsWith('[')) return ''

  try {
    const pair = JSON.parse(key)

    if (!Array.isArray(pair) || pair.length !== 2) return ''

    const [pairServer, name] = pair

    if (typeof pairServer !== 'string' || pairServer !== serverId || typeof name !== 'string' || !name) return ''

    if (mcpGroupPreferenceKey(pairServer, name) !== key) return ''

    return name
  } catch {
    return ''
  }
}

function buildRowRanks(rowOrder) {
  const ranks = new Map()

  if (!Array.isArray(rowOrder)) return ranks

  for (const key of rowOrder) {
    if (typeof key === 'string' && !ranks.has(key)) ranks.set(key, ranks.size)
  }

  return ranks
}

function ensureChild(parent, key, name, path, kind) {
  let child = parent.children.get(key)

  if (!child) {
    child = { key, name, path, kind, children: new Map(), direct: undefined, displayName: '', displayPath: '' }
    parent.children.set(key, child)
  }

  return child
}

function insertPath(start, segments, kind, memberName) {
  let node = start

  for (const segment of segments) {
    const nextPath = node.path ? `${node.path}/${segment}` : segment

    node = ensureChild(node, segment, segment, nextPath, kind)
  }

  node.direct ??= new Set()
  node.direct.add(memberName)
}

function disambiguateServerRoots(serverNode, sharedRoots, orderMap, qualifier) {
  const usedRoots = new Set(sharedRoots)
  const compare = groupChildComparator(serverNode.path, orderMap)
  const roots = [...serverNode.children.values()].sort((left, right) => compare(left.name, right.name))

  for (const child of roots) {
    let displayRoot = child.name

    if (usedRoots.has(displayRoot)) {
      let candidate = `${child.name} (${qualifier})`
      let suffix = 2

      while (usedRoots.has(candidate)) {
        candidate = `${child.name} (${qualifier} ${suffix})`
        suffix += 1
      }

      displayRoot = candidate
    }

    usedRoots.add(displayRoot)
    child.displayName = displayRoot
  }
}

function sortedNodeChildren(node, orderMap) {
  const compare = groupChildComparator(node.path, orderMap)
  const keyOf = (child) => (node.kind === 'root' && child.kind === 'server' ? child.path : child.name)

  return [...node.children.values()].sort((left, right) => compare(keyOf(left), keyOf(right)))
}

function childDisplayPath(parent, child) {
  if (parent.kind === 'root') return child.kind === 'server' ? '' : child.name

  if (parent.kind === 'server') return child.displayName || child.name

  return `${parent.displayPath}/${child.name}`
}

function buildGroupTree(assignments, serverId) {
  const root = { key: '', name: '', path: '', kind: 'root', children: new Map(), direct: undefined, displayPath: '' }
  const serverRoot = serverGroupScopeKey(serverId)
  const sharedRoots = new Set()
  const assignmentKeys = Object.keys(assignments ?? {})

  for (const key of assignmentKeys) {
    if (typeof assignments[key] !== 'string') continue

    const name = parseServerAssignmentKey(key, serverId)

    if (!name) continue

    const canonicalPath = resolveMcpGroup(assignments, serverId, name)

    if (!canonicalPath) continue

    const parsed = parseServerGroupIdentity(canonicalPath)

    if (parsed) {
      if (parsed.serverKey !== serverId || parsed.segments.length === 0) continue

      const serverNode = ensureChild(root, serverRoot, serverRoot, serverRoot, 'server')

      insertPath(serverNode, parsed.segments, 'server-group', name)
      continue
    }

    const segments = canonicalPath.includes('/') ? canonicalPath.split('/') : [canonicalPath]

    if (segments.length === 0) continue

    sharedRoots.add(segments[0])
    insertPath(root, segments, 'custom', name)
  }

  return { root, serverRoot, sharedRoots }
}

function flattenGroupTree(root, orderMap, compareMembers) {
  // Iterative pre-order walk avoids stack overflow on deeply nested trees.
  const preOrder = []
  const stack = [root]

  while (stack.length > 0) {
    const node = stack.pop()
    const children = sortedNodeChildren(node, orderMap)

    node.orderedChildren = children

    if (node.displayPath) preOrder.push(node)

    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index]

      child.displayPath = childDisplayPath(node, child)
      stack.push(child)
    }
  }

  // Every node in preOrder belongs to a nonempty subtree; emit direct assignments only.
  return preOrder.map((node) => ({
    path: node.displayPath,
    members: node.direct ? [...node.direct].sort(compareMembers) : [],
  }))
}

function extractGroups(prefs, serverId, label, fallbackQualifier) {
  const assignments = prefs?.mcpServerGroups

  if (assignments !== undefined && (typeof assignments !== 'object' || !assignments || Array.isArray(assignments)))
    return

  const { root, serverRoot, sharedRoots } = buildGroupTree(assignments, serverId)

  if (root.children.size === 0) return []

  const orderMap =
    prefs?.mcpGroupOrder && typeof prefs.mcpGroupOrder === 'object' && !Array.isArray(prefs.mcpGroupOrder)
      ? prefs.mcpGroupOrder
      : {}
  const serverNode = root.children.get(serverRoot)

  if (serverNode) {
    const qualifier =
      String(label || fallbackQualifier || 'Server')
        .replaceAll('/', '-')
        .trim() || 'Server'

    disambiguateServerRoots(serverNode, sharedRoots, orderMap, qualifier)
  }

  const rowRanks = buildRowRanks(prefs?.mcpRowOrder)
  const fallbackRank = rowRanks.size
  const memberRank = (name) => rowRanks.get(mcpGroupPreferenceKey(serverId, name)) ?? fallbackRank
  const compareMembers = (left, right) => memberRank(left) - memberRank(right) || left.localeCompare(right)

  return flattenGroupTree(root, orderMap, compareMembers)
}

function extractPresets(prefs) {
  const raw = prefs?.mcpPresets

  if (raw === undefined || raw === null) return []

  if (typeof raw !== 'object' || Array.isArray(raw)) return

  const presets = []

  for (const [name, states] of Object.entries(raw)) {
    if (!name || typeof states !== 'object' || !states || Array.isArray(states)) return

    const members = []

    for (const [memberName, value] of Object.entries(states)) {
      if (!memberName || (value !== 'enabled' && value !== 'disabled')) return

      members.push({ name: memberName, enabled: value === 'enabled' })
    }

    presets.push({ name, members })
  }

  return presets
}

function createOrganization(source, isAuthorized = () => true) {
  const windowNonce = createWindowNonce()
  let nextSourceSeq = 0
  let nextRevisionSeq = 0
  let current
  let issued

  function clearState() {
    current = undefined
    issued = undefined
  }

  function authorized() {
    try {
      return isAuthorized() === true
    } catch {
      return false
    }
  }

  function resolve() {
    if (!authorized()) {
      clearState()

      return { status: 'denied' }
    }

    let raw

    try {
      raw = source()
    } catch {
      clearState()

      return { status: 'unavailable' }
    }

    if (!raw || raw.status === 'unavailable') {
      clearState()

      return { status: 'unavailable' }
    }

    if (raw.status === 'loading') {
      if (raw.identityKey && current?.identityKey === raw.identityKey) {
        // Stale-while-revalidate: keep serving the last committed snapshot for the
        // same target and scope during background preference refreshes to prevent flicker.
        return { status: 'ready', current }
      }

      clearState()

      return { status: 'loading' }
    }

    if (raw.status !== 'ready' || !raw.identityKey || !raw.serverId || !raw.label || !raw.prefs) {
      clearState()

      return { status: 'unavailable' }
    }

    // Fast path: unchanged target/scope, same committed prefs reference, and same safe label.
    if (
      current &&
      current.identityKey === raw.identityKey &&
      current.prefsRef === raw.prefs &&
      current.label === raw.label
    ) {
      return { status: 'ready', current }
    }

    const groups = extractGroups(raw.prefs, raw.serverId, raw.label, raw.fallbackQualifier)
    const presets = extractPresets(raw.prefs)

    if (!groups || !presets) {
      clearState()

      return { status: 'unavailable' }
    }

    const signature = JSON.stringify({ label: raw.label, groups, presets })

    if (current && current.identityKey === raw.identityKey) {
      if (current.signature === signature) {
        current = { ...current, prefsRef: raw.prefs }

        return { status: 'ready', current }
      }

      current = {
        identityKey: raw.identityKey,
        prefsRef: raw.prefs,
        id: current.id,
        revision: `${windowNonce}:r${++nextRevisionSeq}`,
        signature,
        label: raw.label,
        groups,
        presets,
      }

      return { status: 'ready', current }
    }

    current = {
      identityKey: raw.identityKey,
      prefsRef: raw.prefs,
      id: `${windowNonce}:s${++nextSourceSeq}`,
      revision: `${windowNonce}:r${++nextRevisionSeq}`,
      signature,
      label: raw.label,
      groups,
      presets,
    }

    return { status: 'ready', current }
  }

  function sources() {
    const state = resolve()

    if (state.status !== 'ready') {
      issued = undefined

      return { version: 1, status: state.status, sources: [] }
    }

    issued = { id: state.current.id, revision: state.current.revision }

    return {
      version: 1,
      status: 'ready',
      sources: [{ id: state.current.id, label: state.current.label, revision: state.current.revision }],
    }
  }

  function read(id, revision) {
    if (typeof id !== 'string' || !id || typeof revision !== 'string' || !revision) return null

    const state = resolve()

    if (state.status !== 'ready' || !issued) return null

    if (issued.id !== id || issued.revision !== revision) return null

    if (state.current.id !== id || state.current.revision !== revision) return null

    return {
      version: 1,
      id: state.current.id,
      revision: state.current.revision,
      groups: state.current.groups.map((group) => ({ path: group.path, members: [...group.members] })),
      presets: state.current.presets.map((preset) => ({
        name: preset.name,
        members: preset.members.map((member) => ({ name: member.name, enabled: member.enabled })),
      })),
    }
  }

  return { sources, read }
}

function registerOrganization(ctx, runtime) {
  if (ctx?.options?.sessionPicker === false) return

  try {
    if (typeof ctx?.id !== 'string' || !ctx.id) return

    const contracts = ctx.GetService?.('Contracts')

    if (typeof contracts?.Provide !== 'function') return

    const organization = createOrganization(
      () => runtime.organizationSource(),
      () => Boolean(ctx.GetService?.('Server')),
    )

    contracts.Provide(`${ctx.id}.mcp-organization-v1`, {
      sources: organization.sources,
      read: organization.read,
    })
  } catch {
    // Older or restricted hosts can still mount all native surfaces.
  }
}

module.exports = { createOrganization, registerOrganization }
