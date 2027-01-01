const {
  buildPanelView,
  canonicalGroupStoragePath,
  captureMcpPreset,
  collectMcpGroupPaths,
  groupPathKey,
  mcpGroupParent,
  mcpGroupPreferenceKey,
  mcpGroupSegment,
  panelGroupAction,
  panelSwitch,
  mcpPresetPreview,
  mcpRestoreAction,
  normalizeGroupStorageValue,
  normalizeMcpGroupPath,
  normalizeMcpItems,
  parseServerGroupIdentity,
  isMcpGroupKey,
  sortedChildSegments,
  moveRelative,
  rowComparator,
  serverGroupScopeKey,
} = require('./mcp-logic')
const {
  buildNativeDraft,
  nativeConfigEntries: extractNativeConfigEntries,
  nativeConfigSignature,
  nativeConfigValidation,
  nativeTimeoutText,
} = require('./native-config')
const { groupSyncControls, watchGroupEvents, watchServerEvents } = require('./group-sync')
const { createTranslator } = require('./i18n')
const {
  errorMessage,
  isTransientRpcUnavailable,
  retryRead,
  diagnostic,
  mcpChange,
  mcpList,
  nativeConfigCall,
  nativeConfigEntries: requestNativeConfigEntries,
  preferencesCall,
} = require('./rpc')

const MAX_PREFERENCES_RETRIES = 4
const PREFERENCES_RETRY_BASE_SECONDS = 0.12
const MAX_NATIVE_RETRIES = 4
const NATIVE_RETRY_BASE_SECONDS = 0.12
const NATIVE_BOOT_RETRY_STATUSES = new Set([0, 404, 408, 429, 502, 503, 504])
const NATIVE_SAVE_POLL_ATTEMPTS = 15
const NATIVE_SAVE_POLL_INTERVAL_MS = 200

function ownValue(object, key) {
  return object && Object.hasOwn(object, key) ? object[key] : undefined
}

function targetKey(target) {
  return target ? JSON.stringify([target.sessionID, target.serverId, target.directory, target.scopeKey]) : 'none'
}

// Adapted from VS Code's Throttler (vs/base/common/async.ts): keep at most one
// flight per key, coalesce bursts before launch, and retain at most one trailing
// run while a flight is active. Idle entries remove themselves on settle.
function createKeyedThrottler(schedule = (fn) => task.spawn(fn)) {
  const entries = new Map()

  function scheduleRun(key, entry) {
    if (entry.scheduled) return

    entry.scheduled = true
    schedule(async () => {
      entry.scheduled = false

      if (entries.get(key) !== entry) return

      const run = entry.next

      if (!run) {
        if (!entry.running) entries.delete(key)

        return
      }

      entry.next = undefined
      entry.running = true
      try {
        await run()
      } catch {
        // Refresh factories publish their own state errors; never stall the queue.
      } finally {
        entry.running = false

        if (entries.get(key) === entry) {
          if (entry.next) scheduleRun(key, entry)
          else entries.delete(key)
        }
      }
    })
  }

  function queue(key, factory) {
    let entry = entries.get(key)

    if (!entry) {
      entry = { running: false, scheduled: false, next: undefined }
      entries.set(key, entry)
    }

    entry.next = factory

    if (!entry.running) scheduleRun(key, entry)
  }

  function cancelPending(key) {
    const entry = entries.get(key)

    if (!entry) return

    entry.next = undefined

    if (!entry.running && !entry.scheduled) entries.delete(key)
  }

  function cancelPendingPrefix(prefix) {
    for (const [key, entry] of entries) {
      if (!key.startsWith(prefix)) continue

      entry.next = undefined

      if (!entry.running && !entry.scheduled) entries.delete(key)
    }
  }

  return { queue, cancelPending, cancelPendingPrefix }
}

function isUnsafeServerLabel(value, serverId, info) {
  if (!value || /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(value)) return true

  if (value === serverId) return true

  if (typeof info?.label === 'string' && info.label.trim() && value === info.label.trim() && /[:/\\]/u.test(value))
    return true

  if (
    value.includes('/') ||
    value.includes('\\') ||
    /^[^\s@]+@[^\s@]+$/u.test(value) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(value)
  )
    return true

  if (/^\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?$/u.test(value)) return true

  if (/^\[?[0-9a-fA-F:]+\]?(?::\d{1,5})?$/u.test(value) && value.includes(':')) return true

  if (/^[^\s/:]+:\d{1,5}$/u.test(value)) return true

  if (/^localhost$/iu.test(value) || /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/u.test(value)) return true

  return false
}

function nativeServerInfo(info) {
  return {
    key: info.key,
    name: info.name || info.key,
    label: info.label || '',
    isLocal: Boolean(info.isLocal),
  }
}

function composeNativeServers(configured, runtimeItems) {
  const items = runtimeItems ?? []
  const runtimeByName = new Map(items.map((item) => [item.name, item]))
  const servers = (configured ?? []).map((server) => ({
    ...server,
    ...(runtimeByName.has(server.name) && { runtime: runtimeByName.get(server.name) }),
  }))
  const known = new Set(servers.map((server) => server.name))

  for (const item of items) {
    if (known.has(item.name)) continue

    servers.push({
      name: item.name,
      type: 'unknown',
      editable: false,
      reason: 'No editable configuration file defines this server.',
      fields: {},
      runtime: item,
    })
  }

  servers.sort((left, right) => left.name.localeCompare(right.name))

  return servers
}

function buildNativeGroup(entry, serverId = '') {
  const runtimeItems = entry.ownsDeck ? entry.runtimeItems.filter((item) => item.name !== 'deck') : entry.runtimeItems

  return {
    key: entry.info.key,
    ...(serverId && { serverId }),
    name: entry.info.name,
    label: entry.info.label,
    isLocal: entry.info.isLocal,
    loading: Boolean(entry.configPending),
    mcpApps: entry.mcpApps,
    error: entry.error,
    servers: entry.error ? [] : composeNativeServers(entry.configured, runtimeItems),
    warnings: entry.error ? [] : entry.warnings,
  }
}

function hasScopedKeyInPrefs(prefs, serverKey) {
  if (!prefs || !serverKey) return false

  const prefix = `[${JSON.stringify(serverKey)},`
  const scopeRoot = serverGroupScopeKey(serverKey)
  const groupKeys = Object.keys(prefs.mcpServerGroups ?? {})
  const groupPaths = prefs.mcpGroupPaths ?? []
  const orderEntries = Object.entries(prefs.mcpGroupOrder ?? {})
  const rowOrder = prefs.mcpRowOrder ?? []
  const anchorEntries = Object.entries(prefs.mcpGroupAfterRow ?? {})

  for (const key of groupKeys) {
    if (key.startsWith(prefix)) return true
  }

  for (const path of groupPaths) {
    if (parseServerGroupIdentity(path)?.serverKey === serverKey) return true
  }

  for (const [parent, list] of orderEntries) {
    if (parseServerGroupIdentity(parent)?.serverKey === serverKey) return true

    if (
      Array.isArray(list) &&
      list.some((name) => name === scopeRoot || parseServerGroupIdentity(name)?.serverKey === serverKey)
    )
      return true
  }

  for (const key of rowOrder) {
    if (typeof key === 'string' && key.startsWith(prefix)) return true
  }

  for (const [path, row] of anchorEntries) {
    if (parseServerGroupIdentity(path)?.serverKey === serverKey) return true

    if (typeof row === 'string' && row.startsWith(prefix)) return true
  }

  return false
}

// Project only exact server-qualified keys. Keep the original RPC snapshot for
// capability changes and late native inventory results.
function projectGroupKeys(prefs, ids) {
  if (!prefs || Object.keys(ids).length === 0) return prefs

  const server = (key) => (Object.hasOwn(ids, key) ? ids[key] : key)

  function path(value) {
    const parsed = parseServerGroupIdentity(value)

    if (!parsed || server(parsed.serverKey) === parsed.serverKey) return value

    return [serverGroupScopeKey(server(parsed.serverKey)), ...parsed.segments].join('/')
  }
  function row(key) {
    if (!isMcpGroupKey(key)) return key

    const [id, name] = JSON.parse(key)

    return mcpGroupPreferenceKey(server(id), name)
  }
  function mapped(record, keyOf, valueOf) {
    const entries = new Map()

    const pairs = Object.entries(record ?? {})

    for (const [key, value] of pairs) {
      const next = keyOf(key)

      if (next === key || !entries.has(next)) entries.set(next, valueOf(value))
    }

    return Object.fromEntries(entries)
  }
  const order = new Map()

  const orders = Object.entries(prefs.mcpGroupOrder ?? {})

  for (const [parent, children] of orders) {
    const next = path(parent)
    const prior = order.get(next) ?? []
    const list = children.map((value) => path(value))

    order.set(next, [...new Set(next === parent ? [...list, ...prior] : [...prior, ...list])])
  }

  return {
    ...prefs,
    mcpServerGroups: mapped(prefs.mcpServerGroups, row, path),
    mcpGroupPaths: [...new Set((prefs.mcpGroupPaths ?? []).map((value) => path(value)))],
    mcpGroupOrder: Object.fromEntries(order),
    mcpRowOrder: [...new Set((prefs.mcpRowOrder ?? []).map((value) => row(value)))],
    mcpGroupAfterRow: mapped(prefs.mcpGroupAfterRow, path, row),
  }
}

const legacy = (key) => key && !key.startsWith('srv:')

const legacyPath = (value) => legacy(parseServerGroupIdentity(value)?.serverKey)
const legacyRow = (value) => {
  if (!value?.startsWith('[')) return false

  try {
    const pair = JSON.parse(value)

    return Array.isArray(pair) && typeof pair[0] === 'string' && legacy(pair[0])
  } catch {
    return false
  }
}

function hasAnyNonCanonicalScopedKey(prefs) {
  return (
    Object.keys(prefs.mcpServerGroups ?? {}).some((value) => legacyRow(value)) ||
    (prefs.mcpGroupPaths ?? []).some((value) => legacyPath(value)) ||
    (prefs.mcpRowOrder ?? []).some((value) => legacyRow(value)) ||
    Object.entries(prefs.mcpGroupOrder ?? {}).some(
      ([parent, children]) => legacyPath(parent) || children.some((value) => legacyPath(value)),
    ) ||
    Object.entries(prefs.mcpGroupAfterRow ?? {}).some(([parent, anchor]) => legacyPath(parent) || legacyRow(anchor))
  )
}

function nativeServerTarget(info) {
  return {
    sessionID: '',
    serverId: info.key,
    directory: '',
    scopeKey: 'global',
    isLocal: Boolean(info.isLocal),
  }
}

function withLayout(prefs, layout) {
  const next = {
    ...prefs,
    groupBindings: layout.groupBindings,
    legacyLayout: layout.legacyLayout,
    mcpServerGroups: layout.mcpServerGroups,
    mcpGroupPaths: layout.mcpGroupPaths,
    mcpGroupOrder: layout.mcpGroupOrder,
    mcpGroupAfterRow: layout.mcpGroupAfterRow,
    mcpRowOrder: layout.mcpRowOrder,
  }

  if (Object.hasOwn(layout, 'groupUndo')) next.groupUndo = layout.groupUndo
  else delete next.groupUndo

  if (Object.hasOwn(layout, 'undoDepth')) next.undoDepth = layout.undoDepth
  else delete next.undoDepth

  return next
}

function emptyNativeDialog() {
  return {
    mode: 'closed',
    serverKey: '',
    server: '',
    serverName: '',
    serverLabel: '',
    serverIsLocal: false,
    source: '',
    scope: '',
    type: '',
    original: undefined,
    explicit: undefined,
    draft: undefined,
    error: '',
    reloading: false,
    reloadGen: 0,
    targetKey: '',
  }
}

function createRuntime(ctx) {
  const { signal } = task
  const Sessions = ctx.GetService('Sessions')
  const Tabs = ctx.GetService('Tabs')
  const Servers = ctx.GetService('Servers')
  const Server = ctx.GetService('Server')
  const Layout = ctx.GetService('Layout')
  const Dialog = ctx.GetService('Dialog')
  const Toast = ctx.GetService('Toast')
  const Theme = ctx.GetService('Theme')
  const I18n = ctx.GetService('I18n')
  const t = createTranslator(I18n)
  const groupSync = ctx.services?.Store && groupSyncControls(ctx.services.Store)
  const serverCanonicalIds = ctx.services?.Store?.Memory('serverCanonicalIds', {})
  const localCanonicalIds = new Map()
  const selfMigratedKeys = new Set()
  let rawPrefs
  let connections = 0
  const changed = ctx.CreateSignal()
  const filterEditor = ctx.CreateEditor('')
  const groupSearchEditor = ctx.CreateEditor('')
  const presetNameEditor = ctx.CreateEditor('')
  const presetFilterEditor = ctx.CreateEditor('')
  const nativeStartupEditor = ctx.CreateEditor('')
  const nativeCatalogEditor = ctx.CreateEditor('')
  const nativeExecutionEditor = ctx.CreateEditor('')
  const warningsShown = new Set()
  const throttler = createKeyedThrottler()
  const nativeServerState = new Map()
  let selectionGeneration = 0
  let scopeGeneration = 0
  let loadGeneration = 0
  let mcpGeneration = 0
  let prefsGeneration = 0
  let bulkGeneration = 0
  let undoTimerGen = 0
  let nativeFullGeneration = 0
  let nativeApplyRunning = false
  const nativeApplyQueue = []
  const nativeConfigVersions = new Map()
  const nativeConfigWaiters = new Map()
  let nativeTimeoutTimer
  let nativeSettingEditors = false
  let scopeFolderKey = ''
  let homeServer
  let loadedPrefsMeta
  let initialized = false
  let localeRevision = 0

  const state = {
    target: undefined,
    preferenceScope: 'global',
    prefs: undefined,
    prefsLoading: false,
    prefsError: '',
    groupMutating: 0,
    groupUndo: undefined,
    settingsUndo: undefined,
    undoDepth: 0,
    undoOpacity: 1,
    hiddenGroup: undefined,
    mcp: {
      items: [],
      loading: false,
      error: '',
      loadedKey: '',
      pending: new Set(),
      transient: new Map(),
      actionErrors: {},
      mutating: 0,
      bulk: undefined,
      retry: [],
    },
    settings: {
      busy: false,
      status: '',
      statusError: false,
    },
    nativeConfig: {
      loading: false,
      error: '',
      groups: [],
    },
    groupFilter: undefined,
    hoveredGroup: '',
    collapsedGroups: [],
    dragging: '',
    dropTarget: '',
    dialog: {
      info: { name: '', status: '', error: '' },
      preset: { mode: 'menu', name: '', error: '', busy: false, targetKey: '' },
      nativeConfig: emptyNativeDialog(),
    },
  }

  const notify = () => changed.Fire()
  const version = () =>
    `${changed.Version()}:${filterEditor.Version()}:${groupSearchEditor.Version()}:${presetNameEditor.Version()}:${presetFilterEditor.Version()}:${nativeStartupEditor.Version()}:${nativeCatalogEditor.Version()}:${nativeExecutionEditor.Version()}:${localeRevision}:${I18n.Locale?.()?.id ?? 'en'}:${Theme.IsDark() ? 1 : 0}`

  function sameTarget(target) {
    return targetKey(state.target) === targetKey(target)
  }

  function sameSelection(selGen, target) {
    return !signal?.aborted && selGen === selectionGeneration && sameTarget(target)
  }

  function samePrefsSelection(selGen, target, scope) {
    return sameSelection(selGen, target) && state.preferenceScope === scope
  }

  function readCanonicalIds() {
    return serverCanonicalIds ? serverCanonicalIds.Get() : Object.fromEntries(localCanonicalIds)
  }

  function canonicalServerId(transportKey) {
    if (!transportKey) return ''

    const map = readCanonicalIds()
    const id = map && Object.hasOwn(map, transportKey) ? map[transportKey] : ''

    return typeof id === 'string' && id ? id : transportKey
  }

  function transportKeyFor(serverKey) {
    if (!serverKey) return ''

    if (Servers.List().some((entry) => entry.key === serverKey)) return serverKey

    const candidates = Servers.List().filter(
      (info) => canonicalServerId(info.key) === serverKey && (!info.state || info.state === 'ready'),
    )
    const preferred = [state.groupFilter, state.target?.serverId, homeServer, 'local']

    for (const key of preferred) if (candidates.some((info) => info.key === key)) return key

    if (candidates.length > 0) return candidates[0].key

    return serverKey
  }

  function layoutOwnerTransport(target) {
    if (target) return target.serverId

    if (nativeTargetForServer('local')) return 'local'

    return homeServer || ''
  }

  function recordServerIdentity(transportKey, id) {
    if (!transportKey) return false

    const next = typeof id === 'string' && /^srv:[a-zA-Z0-9._-]+$/u.test(id) ? id : ''

    if (canonicalServerId(transportKey) === (next || transportKey)) return false

    if (serverCanonicalIds) {
      const ids = { ...serverCanonicalIds.Get() }

      if (next) ids[transportKey] = next
      else delete ids[transportKey]

      serverCanonicalIds.Set(ids)
    } else {
      if (next) localCanonicalIds.set(transportKey, next)
      else localCanonicalIds.delete(transportKey)

      projectLoadedPrefs()
    }

    const entry = nativeServerState.get(transportKey)

    if (entry?.group) {
      entry.group = buildNativeGroup(entry, canonicalServerId(transportKey))
      publishNativeGroups()
    }

    return true
  }

  function projectLoadedPrefs() {
    const ids = readCanonicalIds() ?? {}

    state.prefs = projectGroupKeys(rawPrefs, ids)
    for (const [transport, id] of Object.entries(ids))
      migrateCollapsedGroups(serverGroupScopeKey(transport), serverGroupScopeKey(id))
  }

  function maybeMigrateSelfLayout(prefs, target) {
    if (!prefs || !canWrite()) return

    const ownerTransport = layoutOwnerTransport(target)

    if (!ownerTransport) return

    const ownerCanonical = canonicalServerId(ownerTransport)

    if (!ownerCanonical || ownerCanonical === ownerTransport) return

    const known = Array.isArray(prefs.legacyLayout) ? prefs.legacyLayout : undefined
    const hasOwnLegacy = known ? known.includes(ownerTransport) : hasScopedKeyInPrefs(prefs, ownerTransport)

    if (known && known.length === 0) return

    const hasRemoteLegacy =
      ownerTransport !== 'local' &&
      !target?.isLocal &&
      !hasScopedKeyInPrefs(prefs, ownerCanonical) &&
      hasAnyNonCanonicalScopedKey(prefs)

    if (!hasOwnLegacy && !hasRemoteLegacy) return

    const sel = selectionGeneration
    const epoch = connections
    const migrationKey = JSON.stringify([ownerTransport, ownerCanonical, sel, epoch])

    if (selfMigratedKeys.has(migrationKey)) return

    const current = () =>
      sameSelection(sel, target) &&
      epoch === connections &&
      canonicalServerId(ownerTransport) === ownerCanonical &&
      canWrite()

    selfMigratedKeys.add(migrationKey)
    task.spawn(async () => {
      try {
        if (!current()) return

        const migrated = await retryRead('migration', current, () =>
          preferencesCall(
            Server,
            { serverId: ownerTransport },
            'groupLayout',
            { server: ownerCanonical, legacyServer: ownerTransport },
            t,
          ),
        )

        if (
          current() &&
          migrated?.scoped &&
          Array.isArray(migrated.rows) &&
          Array.isArray(migrated.paths) &&
          migrated.groups
        ) {
          // Keep the guard through the verification read, including a no-op on ambiguous data.
          await reloadPreferences({ quiet: true })
        }
      } catch {
        // The next snapshot can retry after recovery.
      } finally {
        selfMigratedKeys.delete(migrationKey)
      }
    })
  }

  function recordLoadedPrefs(prefs, target = state.target, scope = state.preferenceScope) {
    rawPrefs = prefs
    projectLoadedPrefs()
    loadedPrefsMeta = prefs
      ? { serverId: target?.serverId ?? homeServer ?? '', targetKey: targetKey(target), scope }
      : undefined

    if (prefs) {
      maybeMigrateSelfLayout(prefs, target)

      if (Object.hasOwn(prefs, 'groupUndo')) {
        const undoToken = typeof prefs.groupUndo === 'string' && prefs.groupUndo ? prefs.groupUndo : undefined

        if (undoToken) {
          state.settingsUndo = undoToken
          state.undoDepth = typeof prefs.undoDepth === 'number' && prefs.undoDepth > 0 ? prefs.undoDepth : 1

          if (state.groupUndo && state.groupUndo !== undoToken) {
            undoTimerGen++
            state.groupUndo = undefined
          }
        } else {
          undoTimerGen++
          state.groupUndo = undefined
          state.settingsUndo = undefined
          state.undoDepth = 0
        }
      }
    } else {
      undoTimerGen++
      state.groupUndo = undefined
      state.settingsUndo = undefined
      state.undoDepth = 0
    }
  }

  function commitPrefs(selGen, target, scope, prefs) {
    if (!samePrefsSelection(selGen, target, scope)) return false

    prefsGeneration++
    recordLoadedPrefs(prefs, target, scope)
    state.prefsLoading = false
    state.prefsError = ''

    return true
  }

  function serverTitleForGroup(serverKey) {
    const group = state.nativeConfig.groups?.find(
      (candidate) => candidate.serverId === serverKey || candidate.key === serverKey,
    )

    if (group?.name) return String(group.name)

    const transport = transportKeyFor(serverKey)
    const info = Servers.List().find((candidate) => candidate.key === transport)

    return String(info?.name || serverKey)
  }

  function displayGroupPath(path) {
    const canonical = canonicalGroupStoragePath(path)

    if (!canonical) return ''

    const parsed = parseServerGroupIdentity(canonical)

    if (!parsed) return canonical

    const title = serverTitleForGroup(parsed.serverKey)

    return parsed.relative ? [title, parsed.relative].join('/') : title
  }

  function readGroupTarget(value) {
    const raw = String(value ?? '').trim()

    if (!raw) return { group: '' }

    const normalized = normalizeMcpGroupPath(raw)

    if (!normalized) return { error: t('Enter a group name.') }

    const parsed = parseServerGroupIdentity(normalized)

    if (parsed) {
      if (parsed.segments.length === 0) return { error: t('Enter a group name.') }

      const stored = [parsed.root, ...parsed.segments].join('/')

      return { group: stored }
    }

    const lower = normalized.toLocaleLowerCase()

    if (lower === '@server' || lower.startsWith('@server/')) return { error: t('This group name is reserved.') }

    return { group: normalized }
  }

  function nativeTargetForServer(serverKey) {
    const info = Servers.List().find((entry) => entry.key === serverKey)

    return info ? nativeServerTarget(info) : undefined
  }

  function sameNativeTarget(target) {
    if (!target) return false

    const current = nativeTargetForServer(target.serverId)

    return Boolean(current) && targetKey(current) === targetKey(target)
  }

  // A peer only stores its part of the shared layout. Home needs the coordinator's
  // complete layout, while connection preferences and presets stay on the active host.
  async function preferenceRequest(target, method, input, layoutEdit = false, selGen = selectionGeneration) {
    const epoch = connections
    const serverId = homeServer
    const local = !target && serverId && serverId !== 'local' && nativeTargetForServer('local')

    if (!local) {
      const result = await preferencesCall(Server, target, method, input, t)

      if (method === 'state' && epoch !== connections)
        throw Object.assign(new Error(t('Session or server changed. Try again.')), { type: 'location.replaced' })

      if (epoch === connections && selGen === selectionGeneration && (method === 'state' || result?.serverId))
        recordServerIdentity(target?.serverId ?? serverId ?? 'local', result?.serverId)

      return result
    }

    if (method === 'state') {
      const [prefs, layout] = await Promise.all([
        preferencesCall(Server, { serverId }, method, input, t),
        preferencesCall(Server, local, method, input, t),
      ])

      if (epoch !== connections)
        throw Object.assign(new Error(t('Session or server changed. Try again.')), { type: 'location.replaced' })

      if (selGen === selectionGeneration) {
        recordServerIdentity(serverId, prefs?.serverId)
        recordServerIdentity('local', layout?.serverId)
      }

      return withLayout(prefs, layout)
    }

    const result = await preferencesCall(Server, layoutEdit ? local : { serverId }, method, input, t)

    if (epoch === connections && typeof result?.serverId === 'string' && result.serverId)
      recordServerIdentity(layoutEdit ? 'local' : serverId, result.serverId)

    if (serverId !== homeServer || selGen !== selectionGeneration || !state.prefs)
      throw new Error(t('Session or server changed. Try again.'))

    return layoutEdit ? withLayout(state.prefs, result) : withLayout(result, rawPrefs ?? state.prefs)
  }

  function hasFolderTarget(target = state.target) {
    return Boolean(target?.directory && target.scopeKey && target.scopeKey !== 'global')
  }

  function contextFor(target = state.target, scope = state.preferenceScope) {
    return {
      sessionID: target?.sessionID,
      scopeKey: target?.scopeKey ?? 'global',
      preferenceScope: scope,
    }
  }

  function resolveTarget() {
    let session = Sessions.Routed()

    if (!session) {
      const active = Tabs.List().find((tab) => tab.active && tab.kind === 'session' && tab.sessionId)

      if (active)
        session = Sessions.Get(active.sessionId, active.server) ?? {
          id: active.sessionId,
          serverId: active.server,
          directory: active.directory,
        }
    }

    if (!session) return

    const info = Servers.List().find((entry) => entry.key === session.serverId)
    const isLocal = info ? info.isLocal : session.serverId === 'local'
    let scopeKey = 'global'

    if (session.directory)
      scopeKey = isLocal ? session.directory : JSON.stringify([session.serverId, session.directory])

    return {
      sessionID: session.id,
      serverId: session.serverId,
      directory: session.directory,
      scopeKey,
      isLocal,
    }
  }

  function folderPath() {
    return state.target?.directory ?? ''
  }

  function folderName() {
    const path = folderPath()
    let end = path.length

    while (end > 0 && (path[end - 1] === '/' || path[end - 1] === '\\')) end--

    let begin = end

    while (begin > 0 && path[begin - 1] !== '/' && path[begin - 1] !== '\\') begin--

    return path.slice(begin, end) || path
  }

  function scopeLabel(scope = state.preferenceScope) {
    if (scope === 'worktree' && hasFolderTarget())
      return t('This folder — {{name}}', { name: folderName() || t('current folder') })

    return t('All folders')
  }

  function showPreferencesUnavailable() {
    Toast.Show({
      title: t('MCP Deck'),
      description: t('Settings are still loading. Wait a moment and try again.'),
      variant: 'error',
    })
  }

  function schedulePreferencesRetry(target, selGen, generation, myPrefsGen, scope, attempt, options) {
    if (attempt >= MAX_PREFERENCES_RETRIES) return false

    const delay = PREFERENCES_RETRY_BASE_SECONDS * 2 ** attempt

    task.delay(delay, () => {
      if (generation !== loadGeneration || myPrefsGen !== prefsGeneration || !samePrefsSelection(selGen, target, scope))
        return

      task.spawn(() => loadAll(target, { ...options, preferencesAttempt: attempt + 1, preferencesOnly: true }))
    })

    return true
  }

  function isCjk() {
    const locale = I18n.Locale?.()

    return locale?.id === 'zh' || locale?.id === 'zht' || /^zh\b/iu.test(locale?.tag ?? '')
  }

  function showWarnings(warnings) {
    const list = warnings ?? []

    for (const warning of list) {
      if (warningsShown.has(warning)) continue

      warningsShown.add(warning)
      Toast.Show({ title: t('MCP Deck configuration'), description: t(String(warning)), variant: 'error' })
    }
  }

  function canWrite() {
    return Server.CanWrite() !== false
  }

  async function settingsAction(task) {
    if (state.settings.busy) return false

    state.settings.busy = true
    state.settings.status = ''
    state.settings.statusError = false
    notify()
    try {
      const result = await task()

      return result !== false
    } catch (error) {
      state.settings.status = error instanceof Error ? error.message : t('Settings could not be saved. Try again.')
      state.settings.statusError = true
      Toast.Show({
        title: t('MCP settings'),
        description: state.settings.status,
        variant: 'error',
      })

      return false
    } finally {
      state.settings.busy = false
      notify()
    }
  }

  async function saveDesiredState(target, server, enabled, selGen = selectionGeneration) {
    if (!state.prefs) throw new Error(t('Settings are still loading. Wait a moment and try again.'))

    if (!state.prefs.persistMcp || !sameSelection(selGen, target)) return

    const scope = state.preferenceScope
    const prefs = await preferenceRequest(
      target,
      'setDesiredMcpState',
      {
        ...contextFor(target, scope),
        scope: target.scopeKey || 'global',
        server,
        state: enabled ? 'enabled' : 'disabled',
      },
      false,
      selGen,
    )

    commitPrefs(selGen, target, scope, prefs)
  }

  async function saveDesiredStates(target, states, selGen = selectionGeneration) {
    if (!state.prefs) throw new Error(t('Settings are still loading. Wait a moment and try again.'))

    if (!state.prefs.persistMcp || !sameSelection(selGen, target)) return

    const scope = state.preferenceScope
    const prefs = await preferenceRequest(
      target,
      'setDesiredMcpStates',
      {
        ...contextFor(target, scope),
        scope: target.scopeKey || 'global',
        states: JSON.stringify(states),
      },
      false,
      selGen,
    )

    commitPrefs(selGen, target, scope, prefs)
  }

  function setInventory(items, prefs = state.prefs) {
    state.mcp.items = items.filter((item) => item.name !== 'deck' || (prefs && !prefs.ownsDeck))
    const visibleNames = new Set(state.mcp.items.map((item) => item.name))

    if (state.mcp.hoveredRetry && !visibleNames.has(state.mcp.hoveredRetry)) state.mcp.hoveredRetry = undefined

    for (const item of state.mcp.items) {
      const desired = state.prefs?.persistMcp
        ? ownValue(state.prefs.desiredMcpStates, item.name)
        : state.mcp.transient.get(item.name)

      if (item.status === (desired === 'enabled' ? 'connected' : 'disabled') && desired) {
        state.mcp.transient.delete(item.name)
        clearFailure(item.name)
      }
    }
  }

  function setIntent(name, desired) {
    if (!state.prefs.persistMcp) state.mcp.transient.set(name, desired)

    clearFailure(name)
  }

  function clearFailure(name) {
    if (Object.hasOwn(state.mcp.actionErrors, name)) delete state.mcp.actionErrors[name]

    if (state.mcp.hoveredRetry === name) state.mcp.hoveredRetry = undefined

    state.mcp.retry = state.mcp.retry.filter((change) => change.name !== name)

    if (state.mcp.retry.length === 0 && state.mcp.bulk?.status === 'error') state.mcp.bulk = undefined
  }

  function readInventory(target, selGen, generation) {
    let confirmEmpty = state.mcp.loadedKey === targetKey(target) && state.mcp.items.length > 0

    return retryRead(
      'inventory',
      () => generation === mcpGeneration && sameSelection(selGen, target),
      async () => {
        const items = await mcpList(Server, target, t)

        if (confirmEmpty && items.length === 0) {
          confirmEmpty = false
          throw Object.assign(new Error(t('Request failed ({{status}})', { status: 502 })), { status: 502 })
        }

        return items
      },
    )
  }

  async function loadMcpOnly(target, refreshPreferences = false) {
    if (!target || !sameTarget(target)) return false

    const selGen = selectionGeneration
    const myMcpGen = ++mcpGeneration

    state.mcp.loading = true

    try {
      const items = normalizeMcpItems(await readInventory(target, selGen, myMcpGen))

      if (myMcpGen !== mcpGeneration || !sameSelection(selGen, target)) return false

      const needsDeckCheck = !state.prefs?.ownsDeck && items.some((item) => item.name === 'deck')

      // Do not cancel an in-flight startup preferences retry loop.
      if ((refreshPreferences || needsDeckCheck) && (state.prefs || !state.prefsLoading)) {
        await reloadPreferences({ quiet: Boolean(state.prefs) })

        if (myMcpGen !== mcpGeneration || !sameSelection(selGen, target)) return false

        if (!state.prefs && (state.prefsLoading || state.prefsError)) return false
      }

      setInventory(items)
      state.mcp.loadedKey = targetKey(target)
      state.mcp.error = ''

      return true
    } catch (error) {
      if (myMcpGen === mcpGeneration && sameSelection(selGen, target)) state.mcp.error = errorMessage(error, t)

      return false
    } finally {
      if (myMcpGen === mcpGeneration && sameSelection(selGen, target)) {
        state.mcp.loading = false
        notify()
      }
    }
  }

  // Read the same server-wide flag used by OpenCode's Experimental settings.
  // Passing the routed directory here could display a project override.
  async function readMcpApps(server) {
    try {
      const response = await Server.RequestAsync('GET', '/api/experimental/flag', undefined, { server })
      const enabled = response?.json?.data?.mcp_apps

      if (response?.ok && typeof enabled === 'boolean') return enabled
    } catch {
      // Older servers may not expose flags. Keep their MCP inventory usable.
    }
  }

  async function setMcpApps(server, enabled) {
    const target = nativeTargetForServer(server)
    const entry = nativeServerState.get(server)
    const group = state.nativeConfig.groups.find((item) => item.key === server)

    if (
      !target ||
      !entry ||
      !canWrite() ||
      typeof group?.mcpApps !== 'boolean' ||
      typeof enabled !== 'boolean' ||
      group.mcpApps === enabled ||
      entry.configPending
    )
      return false

    const startConfigGen = entry.configGen
    const initialMcpApps = group.mcpApps

    return settingsAction(async () => {
      const appsGen = ++entry.mcpAppsGen
      const before = await readMcpApps(server)

      if (
        !canWrite() ||
        !sameNativeTarget(target) ||
        nativeServerState.get(server) !== entry ||
        entry.configGen !== startConfigGen ||
        entry.mcpAppsGen !== appsGen
      )
        return false

      if (before === undefined) {
        entry.mcpApps = undefined

        if (entry.group) entry.group.mcpApps = undefined

        group.mcpApps = undefined
        throw new Error(t('Experimental switch unavailable.'))
      }

      if (before === initialMcpApps) {
        const saved = await Server.RequestAsync(
          'PATCH',
          '/api/experimental/config',
          { experimental: { mcp_apps: enabled } },
          { server },
        ).catch(() => {})

        if (!saved?.ok) throw new Error(t('Could not save MCP Apps on {{server}}.', { server: group.name }))
      }

      if (!sameNativeTarget(target) || nativeServerState.get(server) !== entry || entry.mcpAppsGen !== appsGen)
        return false

      const actual = await readMcpApps(server)

      if (!sameNativeTarget(target) || nativeServerState.get(server) !== entry || entry.mcpAppsGen !== appsGen)
        return false

      entry.mcpApps = actual

      if (entry.group) entry.group.mcpApps = actual

      const current = state.nativeConfig.groups.find((item) => item.key === server)

      if (current) current.mcpApps = actual

      if (actual !== enabled)
        throw new Error(t('Could not verify MCP Apps on {{server}}. Check server overrides.', { server: group.name }))
    })
  }

  function ensureNativeEntry(info) {
    const normalized = nativeServerInfo(info)
    let entry = nativeServerState.get(normalized.key)

    if (!entry) {
      entry = {
        info: normalized,
        lastState: info.state,
        configGen: 0,
        runtimeGen: 0,
        mcpAppsGen: 0,
        configPending: false,
        ownsDeck: false,
        configured: [],
        runtimeItems: [],
        warnings: [],
        mcpApps: undefined,
        error: '',
        loaded: false,
        group: undefined,
      }
      nativeServerState.set(normalized.key, entry)

      return entry
    }

    if (entry.lastState !== info.state && info.state && info.state !== 'ready') {
      entry.configGen++
      entry.runtimeGen++
      entry.configPending = false
    }

    const changedInfo =
      entry.info.name !== normalized.name ||
      entry.info.label !== normalized.label ||
      entry.info.isLocal !== normalized.isLocal

    entry.info = normalized
    entry.lastState = info.state

    if (changedInfo && entry.group) entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))

    return entry
  }

  function reconcileNativeServers(infos) {
    const visible = new Set(infos.map((info) => info.key))

    for (const key of nativeServerState.keys()) {
      if (visible.has(key)) continue

      nativeServerState.delete(key)
      nativeConfigVersions.delete(key)
      const waiters = nativeConfigWaiters.get(key)

      if (waiters) {
        nativeConfigWaiters.delete(key)
        for (const resolve of waiters) resolve()
      }

      throttler.cancelPending(`native-config-server:${key}`)
      throttler.cancelPending(`native-runtime-server:${key}`)
    }

    for (const key of nativeConfigVersions.keys()) {
      if (!visible.has(key)) nativeConfigVersions.delete(key)
    }

    return infos.map((info) => ({ info, entry: ensureNativeEntry(info) }))
  }

  function hasPendingNativeConfig() {
    for (const entry of nativeServerState.values()) {
      if (entry.configPending) return true
    }

    return false
  }

  function publishNativeGroups(infos = Servers.List()) {
    const groups = []

    for (const info of infos) {
      const entry = nativeServerState.get(info.key)

      if (entry?.group) groups.push(entry.group)
    }

    state.nativeConfig.groups = groups
  }

  function bumpNativeConfigVersion(serverKey) {
    const next = (nativeConfigVersions.get(serverKey) ?? 0) + 1

    nativeConfigVersions.set(serverKey, next)
    const waiters = nativeConfigWaiters.get(serverKey)

    if (waiters) {
      nativeConfigWaiters.delete(serverKey)
      for (const resolve of waiters) resolve()
    }
  }

  function waitNativeConfigBumpOrDelay(serverKey, ms) {
    return new Promise((resolve) => {
      let done = false
      const finish = () => {
        if (done) return

        done = true
        clearTimeout(timer)
        const waiters = nativeConfigWaiters.get(serverKey)

        if (waiters) {
          waiters.delete(finish)

          if (waiters.size === 0) nativeConfigWaiters.delete(serverKey)
        }

        resolve()
      }
      const timer = setTimeout(finish, ms)
      let waiters = nativeConfigWaiters.get(serverKey)

      if (!waiters) {
        waiters = new Set()
        nativeConfigWaiters.set(serverKey, waiters)
      }

      waiters.add(finish)
    })
  }

  async function loadNativeServerEntry(info, entry, attempt = 0) {
    const configGen = ++entry.configGen
    const runtimeGen = ++entry.runtimeGen
    const startAppsGen = entry.mcpAppsGen
    const target = nativeServerTarget(info)
    let mcpApps

    entry.configPending = true

    if (entry.group) entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))

    state.nativeConfig.loading = true

    try {
      const [entriesResult, itemsResult, flagResult] = await Promise.allSettled([
        requestNativeConfigEntries(Server, target, t),
        mcpList(Server, target, t),
        readMcpApps(info.key),
      ])

      if (signal?.aborted || nativeServerState.get(info.key) !== entry || configGen !== entry.configGen) return false

      mcpApps = flagResult.status === 'fulfilled' ? flagResult.value : undefined

      if (entriesResult.status === 'rejected') throw entriesResult.reason

      const documents = extractNativeConfigEntries(entriesResult.value)
      const result = await nativeConfigCall(
        Server,
        target,
        'state',
        { sessionID: '', entries: JSON.stringify(documents) },
        true,
        t,
      )

      if (signal?.aborted || nativeServerState.get(info.key) !== entry || configGen !== entry.configGen) return false

      if (!result || !Array.isArray(result.servers))
        throw new Error(t('Native MCP configuration response was invalid.'))

      recordServerIdentity(info.key, result.serverId)

      entry.ownsDeck = Boolean(result.ownsDeck)
      entry.configured = result.servers
      entry.warnings = Array.isArray(result.warnings) ? result.warnings.map(String) : []

      if (entry.mcpAppsGen === startAppsGen) entry.mcpApps = mcpApps

      entry.error = ''
      entry.loaded = true

      if (runtimeGen === entry.runtimeGen) {
        if (itemsResult.status === 'rejected') throw itemsResult.reason

        entry.runtimeItems = normalizeMcpItems(itemsResult.value)
      }

      entry.configPending = false
      entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))

      return true
    } catch (error) {
      if (signal?.aborted || nativeServerState.get(info.key) !== entry || configGen !== entry.configGen) return false

      const retryableNativeBoot =
        (!entry.loaded && NATIVE_BOOT_RETRY_STATUSES.has(error?.status ?? 0)) || isTransientRpcUnavailable(error)

      if (attempt < MAX_NATIVE_RETRIES && retryableNativeBoot) {
        const delayMs = Math.round(NATIVE_RETRY_BASE_SECONDS * 2 ** attempt * 1000)

        await new Promise((resolve) => setTimeout(resolve, delayMs))

        if (signal?.aborted || nativeServerState.get(info.key) !== entry || configGen !== entry.configGen) return false

        return loadNativeServerEntry(info, entry, attempt + 1)
      }

      if (entry.mcpAppsGen === startAppsGen) entry.mcpApps = mcpApps

      entry.error = errorMessage(error, t)
      entry.loaded = true
      entry.configPending = false
      entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))

      return true
    } finally {
      if (nativeServerState.get(info.key) === entry && configGen === entry.configGen) {
        entry.configPending = false

        if (entry.group && entry.group.loading) entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))
      }
    }
  }

  async function loadNativeServer(serverKey, quiet = true) {
    const infos = Servers.List()
    const info = infos.find((candidate) => candidate.key === serverKey)

    if (!info) return false

    const entry = ensureNativeEntry(info)

    throttler.cancelPending(`native-runtime-server:${serverKey}`)

    const run = loadNativeServerEntry(info, entry)

    entry.configPromise = run

    if (!quiet) {
      publishNativeGroups(infos)
      state.nativeConfig.loading = true
      notify()
    }

    let committed = await run

    for (let hops = 0; !committed && hops < 3; hops++) {
      if (nativeServerState.get(serverKey) !== entry || !entry.configPromise || entry.configPromise === run) break

      const next = entry.configPromise

      committed = await next

      if (committed || entry.configPromise === next) break
    }

    const fresh = nativeServerState.get(serverKey) === entry && entry.loaded && !entry.error && !entry.configPending

    if (!committed && !fresh) return false

    publishNativeGroups()
    state.nativeConfig.loading = hasPendingNativeConfig()
    notify()

    return true
  }

  async function loadNativeRuntime(serverKey) {
    const infos = Servers.List()
    const info = infos.find((candidate) => candidate.key === serverKey)

    if (!info) return false

    if (state.nativeConfig.error) return loadNativeConfig(true)

    const entry = ensureNativeEntry(info)

    if ((!entry.loaded && !entry.configPending) || entry.error) return loadNativeServer(serverKey, true)

    const runtimeGen = ++entry.runtimeGen
    const target = nativeServerTarget(info)

    try {
      const items = normalizeMcpItems(
        await retryRead(
          'native inventory',
          () => nativeServerState.get(serverKey) === entry && runtimeGen === entry.runtimeGen,
          () => mcpList(Server, target, t),
        ),
      )

      if (nativeServerState.get(serverKey) !== entry || runtimeGen !== entry.runtimeGen) return false

      if (
        !entry.ownsDeck &&
        items.some((item) => item.name === 'deck') &&
        entry.runtimeItems.every((item) => item.name !== 'deck')
      )
        return loadNativeServer(serverKey, true)

      entry.runtimeItems = items

      if (entry.loaded && !entry.error) {
        entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))
        publishNativeGroups()
        notify()
      }

      return true
    } catch {
      return false
    }
  }

  async function loadNativeRuntimeAll() {
    const infos = Servers.List()

    reconcileNativeServers(infos)

    if (infos.length === 0) {
      nativeFullGeneration++
      state.nativeConfig = { loading: false, error: '', groups: [] }
      notify()

      return false
    }

    if (state.nativeConfig.error) return loadNativeConfig(true)

    await Promise.all(infos.map((info) => loadNativeRuntime(info.key)))

    return true
  }

  async function loadNativeConfig(quiet = false) {
    const fullGen = ++nativeFullGeneration
    const infos = Servers.List()

    throttler.cancelPendingPrefix('native-config-server:')
    throttler.cancelPendingPrefix('native-runtime-server:')
    throttler.cancelPending('native-config-all')
    throttler.cancelPending('native-runtime-all')

    const entries = reconcileNativeServers(infos)

    if (entries.length === 0) {
      state.nativeConfig = { loading: false, error: '', groups: [] }

      if (!quiet) notify()

      return false
    }

    state.nativeConfig.loading = true
    state.nativeConfig.error = ''

    const runs = entries.map(({ info, entry }) => {
      const run = loadNativeServerEntry(info, entry)

      entry.configPromise = run

      return run
    })

    if (!quiet) {
      publishNativeGroups(infos)
      notify()
    }

    try {
      const settled = await Promise.all(runs)
      const anyCommitted = settled.some(Boolean)

      if (!anyCommitted && fullGen !== nativeFullGeneration) return false

      publishNativeGroups()
      state.nativeConfig.loading = hasPendingNativeConfig()

      if (fullGen === nativeFullGeneration) state.nativeConfig.error = ''

      notify()

      return fullGen === nativeFullGeneration
    } catch (error) {
      if (fullGen === nativeFullGeneration) {
        state.nativeConfig = { loading: hasPendingNativeConfig(), error: errorMessage(error, t), groups: [] }
        notify()
      }

      return false
    }
  }

  function refreshNativeConfig() {
    return loadNativeConfig(false)
  }

  function retryNativeServer(serverKey) {
    if (state.nativeConfig.error) return loadNativeConfig(false)

    return loadNativeServer(serverKey, false)
  }

  function currentNativeTimeoutText() {
    return {
      startup: nativeStartupEditor.Text(),
      catalog: nativeCatalogEditor.Text(),
      execution: nativeExecutionEditor.Text(),
    }
  }

  function validateNativeDialog(dialog, draft = dialog.draft, timeoutText = currentNativeTimeoutText()) {
    if (!draft || !dialog.original) return { patch: {}, changes: [], errors: [] }

    return nativeConfigValidation(dialog.original, draft, timeoutText, dialog.explicit ?? dialog.original ?? {})
  }

  function clearNativeTimeoutTimer() {
    if (nativeTimeoutTimer === undefined) return

    clearTimeout(nativeTimeoutTimer)
    nativeTimeoutTimer = undefined
  }

  function blurNativeTimeoutEditors() {
    const previous = nativeSettingEditors

    nativeSettingEditors = true
    try {
      nativeStartupEditor.Blur?.()
      nativeCatalogEditor.Blur?.()
      nativeExecutionEditor.Blur?.()
    } finally {
      nativeSettingEditors = previous
    }
  }

  function queueNativeApply(dialog = state.dialog.nativeConfig, target = nativeTargetForServer(dialog.serverKey)) {
    if (dialog.mode !== 'edit' || !dialog.draft || !dialog.original || !target || dialog.reloading) return

    const snapshot = {
      dialog,
      target,
      draft: { ...dialog.draft },
      timeoutText: currentNativeTimeoutText(),
    }
    const existing = nativeApplyQueue.findIndex((entry) => entry.dialog === dialog)

    if (existing === -1) nativeApplyQueue.push(snapshot)
    else nativeApplyQueue[existing] = snapshot

    if (nativeApplyRunning) return

    nativeApplyRunning = true
    task.spawn(async () => {
      try {
        while (nativeApplyQueue.length > 0) {
          const next = nativeApplyQueue.shift()

          await applyNativeDialog(next.dialog, next.target, next.draft, next.timeoutText)
        }
      } finally {
        nativeApplyRunning = false
      }
    })
  }

  function scheduleNativeTimeoutApply() {
    if (nativeSettingEditors || state.dialog.nativeConfig.reloading) return

    clearNativeTimeoutTimer()
    nativeTimeoutTimer = setTimeout(() => {
      nativeTimeoutTimer = undefined
      queueNativeApply()
    }, 350)
  }

  function flushNativeTimeoutApply() {
    if (nativeSettingEditors || state.dialog.nativeConfig.reloading) return

    clearNativeTimeoutTimer()
    queueNativeApply()
  }

  function flushNativePendingEdits() {
    clearNativeTimeoutTimer()

    const dialog = state.dialog.nativeConfig
    const target = nativeTargetForServer(dialog.serverKey)

    if (dialog.mode !== 'edit' || !dialog.draft || !dialog.original || !target || dialog.reloading) return

    const validation = validateNativeDialog(dialog)

    if (validation.errors.length === 0 && validation.changes.length > 0) queueNativeApply(dialog, target)
  }

  function applyNativeEditors(fields) {
    const timeout = nativeTimeoutText(fields)

    clearNativeTimeoutTimer()
    nativeSettingEditors = true
    try {
      nativeStartupEditor.SetText(timeout.startup)
      nativeCatalogEditor.SetText(timeout.catalog)
      nativeExecutionEditor.SetText(timeout.execution)
    } finally {
      nativeSettingEditors = false
    }
    blurNativeTimeoutEditors()
  }

  function openNativeConfig(serverKey, name) {
    const group = state.nativeConfig.groups.find((candidate) => candidate.key === serverKey)
    const server = group?.servers.find((candidate) => candidate.name === name)
    const target = nativeTargetForServer(serverKey)

    if (!group || !server?.editable || !canWrite() || !target) return

    const wasOpen = Dialog.IsOpen('mcp-deck-native-config')

    if (state.dialog.nativeConfig.mode === 'edit') flushNativePendingEdits()

    applyNativeEditors(server.fields)
    state.dialog.nativeConfig = {
      mode: 'edit',
      serverKey,
      server: server.name,
      serverName: group.name,
      serverLabel: group.label,
      serverIsLocal: group.isLocal,
      source: server.source || '',
      scope: server.scope || '',
      type: server.type,
      original: structuredClone(server.fields || {}),
      explicit: structuredClone(server.explicitFields || server.fields || {}),
      draft: buildNativeDraft(server.fields),
      error: '',
      reloading: false,
      reloadGen: 0,
      targetKey: targetKey(target),
    }
    notify()

    if (!wasOpen) {
      Dialog.Open('mcp-deck-native-config')
      task.spawn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
        blurNativeTimeoutEditors()
      })
    }
  }

  async function reloadNativeConfig() {
    const dialog = state.dialog.nativeConfig
    const target = nativeTargetForServer(dialog.serverKey)

    if (dialog.mode !== 'edit' || !target || dialog.reloading) return false

    clearNativeTimeoutTimer()

    for (let i = nativeApplyQueue.length - 1; i >= 0; i--) {
      if (nativeApplyQueue[i].dialog === dialog) nativeApplyQueue.splice(i, 1)
    }

    dialog.reloadGen = (dialog.reloadGen ?? 0) + 1
    dialog.reloading = true
    notify()

    try {
      const loaded = state.nativeConfig.error
        ? await loadNativeConfig(false)
        : await loadNativeServer(dialog.serverKey, false)

      if (state.dialog.nativeConfig !== dialog || !sameNativeTarget(target)) return false

      const group = state.nativeConfig.groups?.find((candidate) => candidate.key === dialog.serverKey)

      if (!loaded) {
        dialog.error =
          group?.error || state.nativeConfig.error || t('Could not refresh native MCP configuration. Try again.')

        return false
      }

      if (group?.error) {
        dialog.error = group.error

        return false
      }

      const current = freshNativeServer(dialog)

      if (!current || !current.fresh.editable) {
        dialog.error = t('No editable configuration file defines this server.')

        return false
      }

      const { fresh } = current

      applyNativeEditors(fresh.fields)
      dialog.source = fresh.source || dialog.source
      dialog.scope = fresh.scope || dialog.scope
      dialog.type = fresh.type || dialog.type
      dialog.original = structuredClone(fresh.fields || {})
      dialog.explicit = structuredClone(fresh.explicitFields || fresh.fields || {})
      dialog.draft = buildNativeDraft(fresh.fields)
      dialog.error = ''

      return true
    } finally {
      dialog.reloading = false

      if (state.dialog.nativeConfig === dialog) notify()
    }
  }

  function resetNativeDialog() {
    state.dialog.nativeConfig = emptyNativeDialog()
    notify()
  }

  function closeNativeConfig() {
    if (state.dialog.nativeConfig.mode === 'closed') return

    flushNativePendingEdits()
    state.dialog.nativeConfig = emptyNativeDialog()

    if (Dialog.IsOpen('mcp-deck-native-config')) Dialog.Close()

    notify()
  }

  function nativeConfigDismissed() {
    if (state.dialog.nativeConfig.mode === 'closed') return

    flushNativePendingEdits()
    resetNativeDialog()
  }

  function updateNativeDraft(field, value) {
    const dialog = state.dialog.nativeConfig

    if (dialog.mode !== 'edit' || !dialog.draft || dialog.reloading) return

    if (!['disabled', 'codemode', 'pool', 'protocol'].includes(field)) return

    dialog.draft = { ...dialog.draft, [field]: value }
    dialog.error = ''
    notify()
    queueNativeApply(dialog, nativeTargetForServer(dialog.serverKey))
  }

  function nativeConfigDialogState() {
    const dialog = state.dialog.nativeConfig

    if (dialog.mode === 'closed')
      return {
        dialog,
        blocked: t('Native MCP configuration is not open.'),
        validation: { patch: {}, changes: [], errors: [] },
      }

    const target = nativeTargetForServer(dialog.serverKey)

    if (!target || dialog.targetKey !== targetKey(target))
      return {
        dialog,
        blocked: t('Server list changed; reopen the configuration editor.'),
        validation: { patch: {}, changes: [], errors: [] },
      }

    return { dialog, blocked: '', validation: validateNativeDialog(dialog) }
  }

  function setNativeDialogError(dialog, target, error, startReloadGen = dialog.reloadGen ?? 0) {
    if ((dialog.reloadGen ?? 0) !== startReloadGen) return

    if (state.dialog.nativeConfig !== dialog) {
      Toast.Show({
        title: t('Native MCP configuration'),
        description: error,
        variant: 'error',
      })

      return
    }

    if (!sameNativeTarget(target)) return

    dialog.error = error
    notify()
  }

  function freshNativeServer(dialog) {
    const group = state.nativeConfig.groups?.find((candidate) => candidate.key === dialog.serverKey)

    if (!group || group.error) return

    const fresh = group.servers.find((server) => server.name === dialog.server)

    return fresh ? { group, fresh } : undefined
  }

  async function verifyFreshNativeDialog(dialog, target, startReloadGen = dialog.reloadGen ?? 0) {
    const loaded = state.nativeConfig.error
      ? await loadNativeConfig(true)
      : await loadNativeServer(target.serverId, true)

    if (!sameNativeTarget(target) || (dialog.reloadGen ?? 0) !== startReloadGen) return

    const group = state.nativeConfig.groups?.find((candidate) => candidate.key === dialog.serverKey)

    if (!loaded) {
      setNativeDialogError(
        dialog,
        target,
        group?.error || state.nativeConfig.error || t('Could not refresh native MCP configuration. Try again.'),
        startReloadGen,
      )

      return
    }

    if (group?.error) {
      setNativeDialogError(dialog, target, group.error, startReloadGen)

      return
    }

    const current = freshNativeServer(dialog)

    if (
      !current ||
      !current.fresh.editable ||
      current.fresh.source !== dialog.source ||
      JSON.stringify(current.fresh.fields || {}) !== JSON.stringify(dialog.original || {})
    ) {
      setNativeDialogError(
        dialog,
        target,
        t('Native MCP configuration changed. Reload latest values or reopen this editor.'),
        startReloadGen,
      )

      return
    }

    return { fresh: current.fresh, signature: nativeConfigSignature(current.group.servers) }
  }

  async function waitForSavedNativeServer(dialog, target, previousSignature, startReloadGen = dialog.reloadGen ?? 0) {
    for (let attempt = 0; attempt < NATIVE_SAVE_POLL_ATTEMPTS; attempt++) {
      if ((dialog.reloadGen ?? 0) !== startReloadGen) return { fresh: undefined, confirmed: false }

      const versionBefore = nativeConfigVersions.get(target.serverId) ?? 0
      const refreshed = state.nativeConfig.error
        ? await loadNativeConfig(true)
        : await loadNativeServer(target.serverId, true)

      if (!sameNativeTarget(target) || (dialog.reloadGen ?? 0) !== startReloadGen)
        return { fresh: undefined, confirmed: false }

      const current = freshNativeServer(dialog)

      if (refreshed && current && nativeConfigSignature(current.group.servers) !== previousSignature)
        return { fresh: current.fresh, confirmed: true }

      if (attempt < NATIVE_SAVE_POLL_ATTEMPTS - 1) {
        if ((nativeConfigVersions.get(target.serverId) ?? 0) !== versionBefore) continue

        await waitNativeConfigBumpOrDelay(target.serverId, NATIVE_SAVE_POLL_INTERVAL_MS)
      }
    }

    return { fresh: freshNativeServer(dialog)?.fresh, confirmed: false }
  }

  function applySavedNativeServer(dialog, target, result, startReloadGen = dialog.reloadGen ?? 0) {
    if (!sameNativeTarget(target) || (dialog.reloadGen ?? 0) !== startReloadGen) return

    if (result?.confirmed && result.fresh) {
      dialog.original = structuredClone(result.fresh.fields || {})
      dialog.explicit = structuredClone(result.fresh.explicitFields || result.fresh.fields || {})
      dialog.type = result.fresh.type || dialog.type

      if (state.dialog.nativeConfig !== dialog) return

      dialog.error = ''
      notify()

      return
    }

    setNativeDialogError(dialog, target, t('Could not refresh native MCP configuration. Try again.'), startReloadGen)
  }

  async function applyNativeDialog(dialog, target, draft = dialog.draft, timeoutText = currentNativeTimeoutText()) {
    const startReloadGen = dialog.reloadGen ?? 0

    if (dialog.mode !== 'edit' || !draft || !dialog.original || !sameNativeTarget(target) || dialog.reloading)
      return false

    if (!canWrite()) {
      setNativeDialogError(
        dialog,
        target,
        t('This OpenCode server does not allow configuration changes.'),
        startReloadGen,
      )

      return false
    }

    const validation = validateNativeDialog(dialog, draft, timeoutText)

    if (validation.errors.length > 0) return false

    if (validation.changes.length === 0) {
      if (state.dialog.nativeConfig === dialog && (dialog.reloadGen ?? 0) === startReloadGen && dialog.error) {
        dialog.error = ''
        notify()
      }

      return true
    }

    try {
      const checked = await verifyFreshNativeDialog(dialog, target, startReloadGen)

      if (!checked || (dialog.reloadGen ?? 0) !== startReloadGen) return false

      const preview = await nativeConfigCall(
        Server,
        target,
        'preview',
        {
          sessionID: '',
          path: dialog.source,
          server: dialog.server,
          changes: JSON.stringify(validation.patch),
        },
        false,
        t,
      )

      if ((dialog.reloadGen ?? 0) !== startReloadGen) return false

      if (typeof preview?.token !== 'string' || !preview.token)
        throw new Error(t('Native MCP configuration response was invalid.'))

      await nativeConfigCall(
        Server,
        target,
        'save',
        {
          sessionID: '',
          token: preview.token,
        },
        false,
        t,
      )

      const savedResult = await waitForSavedNativeServer(dialog, target, checked.signature, startReloadGen)

      if (!sameNativeTarget(target) || (dialog.reloadGen ?? 0) !== startReloadGen) return false

      if (state.target && state.target.serverId === target.serverId) await loadMcpOnly(state.target)

      if ((dialog.reloadGen ?? 0) !== startReloadGen) return false

      applySavedNativeServer(dialog, target, savedResult, startReloadGen)

      return Boolean(savedResult?.confirmed)
    } catch (error) {
      setNativeDialogError(dialog, target, errorMessage(error, t), startReloadGen)

      return false
    }
  }

  async function restoreDesired(generation, selGen, target, prefs, items, disabledOnly = false) {
    if (!canWrite() || !prefs.persistMcp || !sameSelection(selGen, target) || state.mcp.mutating > 0) return

    const changes = []

    for (const item of items) {
      const desired = ownValue(prefs.desiredMcpStates, item.name)

      if (disabledOnly && desired !== 'disabled') continue

      const action = mcpRestoreAction(item.status, desired)

      if (action) changes.push({ name: item.name, action })
    }

    if (changes.length === 0) return

    const failed = []

    await Promise.all(
      changes.map(async ({ name, action }) => {
        try {
          await changeServerRaw(target, name, action, selGen)
        } catch {
          if (sameSelection(selGen, target) && generation === loadGeneration) failed.push(name)
        }
      }),
    )

    if (generation !== loadGeneration || !sameSelection(selGen, target)) return

    if (failed.length > 0)
      Toast.Show({
        title: t('MCP preferences'),
        description: t('Could not restore: {{names}}', { names: failed.join(', ') }),
        variant: 'error',
      })

    await loadMcpOnly(target)
  }

  function applyLoadAllPrefs(target, selGen, generation, myPrefsGen, scope, attempt, options, prefsResult) {
    if (prefsResult.status === 'rejected' || attempt)
      diagnostic('startup preferences', attempt, options.started, prefsResult.reason)

    const retryingPreferences =
      prefsResult.status === 'rejected' &&
      isTransientRpcUnavailable(prefsResult.reason) &&
      schedulePreferencesRetry(target, selGen, generation, myPrefsGen, scope, attempt, options)

    state.prefsLoading = retryingPreferences

    if (prefsResult.status === 'fulfilled') {
      recordLoadedPrefs(prefsResult.value, target, scope)
      state.prefsError = ''
      showWarnings(prefsResult.value.warnings)

      return prefsResult.value
    }

    if (!retryingPreferences) state.prefsError = errorMessage(prefsResult.reason, t)

    return null
  }

  function applyLoadAllMcp(target, mcpResult, effectivePrefs) {
    if (!target) {
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.loading = false

      return
    }

    state.mcp.loading = false

    if (mcpResult.status === 'fulfilled') {
      setInventory(normalizeMcpItems(mcpResult.value), effectivePrefs)
      state.mcp.loadedKey = targetKey(target)
      state.mcp.error = ''
    } else state.mcp.error = errorMessage(mcpResult.reason, t)
  }

  async function loadAll(target, options = {}) {
    const selGen = selectionGeneration
    const generation = ++loadGeneration
    const preferencesOnly = Boolean(options.preferencesOnly)
    const myMcpGen = preferencesOnly ? mcpGeneration : ++mcpGeneration
    const myPrefsGen = ++prefsGeneration
    const scope = state.preferenceScope
    const attempt = options.preferencesAttempt ?? 0

    options.started ??= Date.now()

    if (!preferencesOnly) throttler.cancelPendingPrefix('mcp:')

    throttler.cancelPendingPrefix('prefs:')
    state.prefsLoading = true
    state.prefsError = ''

    if (!preferencesOnly) {
      state.mcp.loading = Boolean(target)
      state.mcp.error = ''
    }

    notify()

    let mcpResult

    if (!preferencesOnly) {
      // OpenCode can defer the transform that establishes ownership until the first MCP list.
      const mcpPromise = target ? readInventory(target, selGen, myMcpGen) : Promise.resolve([])

      ;[mcpResult] = await Promise.allSettled([mcpPromise])

      if (generation !== loadGeneration || !sameSelection(selGen, target)) return
    }

    let prefsResult

    if (myPrefsGen === prefsGeneration && samePrefsSelection(selGen, target, scope)) {
      ;[prefsResult] = await Promise.allSettled([
        preferenceRequest(target, 'state', contextFor(target, scope), false, selGen),
      ])
    }

    if (generation !== loadGeneration || !sameSelection(selGen, target)) return

    const prefsCurrent =
      Boolean(prefsResult) && myPrefsGen === prefsGeneration && samePrefsSelection(selGen, target, scope)
    const mcpCurrent = !preferencesOnly && myMcpGen === mcpGeneration && sameSelection(selGen, target)

    if (!prefsCurrent && !mcpCurrent) return

    const effectivePrefs = prefsCurrent
      ? applyLoadAllPrefs(target, selGen, generation, myPrefsGen, scope, attempt, options, prefsResult)
      : state.prefs

    if (mcpCurrent) applyLoadAllMcp(target, mcpResult, effectivePrefs)
    else if (
      preferencesOnly &&
      prefsCurrent &&
      prefsResult.status === 'fulfilled' &&
      state.mcp.loadedKey === targetKey(target)
    )
      setInventory(state.mcp.items, effectivePrefs)

    notify()

    const hasMcpInventory = mcpCurrent
      ? mcpResult.status === 'fulfilled'
      : preferencesOnly && Boolean(target) && state.mcp.loadedKey === targetKey(target) && !state.mcp.error

    if (options.restore !== false && target && prefsCurrent && hasMcpInventory && prefsResult.status === 'fulfilled')
      await restoreDesired(generation, selGen, target, prefsResult.value, state.mcp.items)
  }

  async function refreshAll(restore = true) {
    const target = state.target

    throttler.cancelPending('reconnect')

    if (!target) {
      await Promise.all([loadAll(), loadNativeConfig(true)])

      return
    }

    await Promise.all([loadAll(target, { restore }), loadNativeConfig(true)])
  }

  function refreshPresetPreview() {
    return loadAll(state.target, { restore: false })
  }

  async function reloadFromFile() {
    throttler.cancelPendingPrefix('prefs:')

    return settingsAction(() => Promise.all([reloadPreferences(), loadNativeConfig(true)]))
  }

  async function reloadPreferences(options = {}) {
    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope
    const restoreStartup = !state.prefs && state.prefsLoading && target && state.mcp.loadedKey === targetKey(target)
    const generation = ++prefsGeneration
    const quiet = Boolean(options.quiet && state.prefs)

    if (!quiet) {
      state.prefsLoading = true
      state.prefsError = ''
      notify()
    }

    try {
      const prefs = await retryRead(
        'preferences',
        () => generation === prefsGeneration && samePrefsSelection(selGen, target, scope),
        () => preferenceRequest(target, 'state', contextFor(target, scope), false, selGen),
      )

      if (generation !== prefsGeneration || !samePrefsSelection(selGen, target, scope)) return false

      recordLoadedPrefs(prefs, target, scope)
      state.prefsError = ''
      showWarnings(prefs.warnings)

      if (restoreStartup) await restoreDesired(loadGeneration, selGen, target, prefs, state.mcp.items)

      return true
    } catch (error) {
      if (generation !== prefsGeneration || !samePrefsSelection(selGen, target, scope)) return false

      if (quiet) {
        Toast.Show({
          title: t('MCP preferences'),
          description: errorMessage(error, t) || t('Could not reload MCP preferences in the background.'),
          variant: 'error',
        })

        return false
      }

      state.prefsError = errorMessage(error, t)

      return false
    } finally {
      if (generation === prefsGeneration && samePrefsSelection(selGen, target, scope)) {
        if (!quiet) state.prefsLoading = false

        notify()
      }
    }
  }

  function queuePreferencesReload() {
    // Do not cancel an in-flight startup preferences retry loop.
    if (!state.prefs && state.prefsLoading) return

    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope
    const owner = target?.serverId ?? homeServer ?? ''
    const key = `prefs:${JSON.stringify([owner, targetKey(target), scope, selGen])}`

    throttler.queue(key, async () => {
      if (!samePrefsSelection(selGen, target, scope) || (!state.prefs && state.prefsLoading)) return

      await reloadPreferences({ quiet: Boolean(state.prefs) })
    })
  }

  // Selecting a different Home project can change Current() without a Servers.Changed event.
  function checkSettingsServer() {
    if (!state.target && homeServer !== Servers.Current()) task.defer(() => syncTarget())
  }

  function syncTarget(force = false) {
    const next = resolveTarget()
    const nextHomeServer = next ? undefined : Servers.Current()
    const changedHome = homeServer !== nextHomeServer
    const changedTarget = changedHome || targetKey(next) !== targetKey(state.target)

    if (!changedTarget && !force) return

    if (changedHome || Boolean(next) !== Boolean(state.target)) {
      state.groupFilter = undefined
      groupSearchEditor.SetText('')
    }

    homeServer = nextHomeServer
    state.target = next

    if (state.preferenceScope === 'worktree' && (!hasFolderTarget(next) || next.scopeKey !== scopeFolderKey)) {
      state.preferenceScope = 'global'
      scopeFolderKey = ''
    }

    if (changedTarget) {
      selectionGeneration++
      loadGeneration++
      mcpGeneration++
      prefsGeneration++
      throttler.cancelPendingPrefix('mcp:')
      throttler.cancelPendingPrefix('prefs:')
      state.groupUndo = undefined
      state.settingsUndo = undefined
      state.undoDepth = 0
      state.hiddenGroup = undefined
      recordLoadedPrefs()
      state.prefsError = ''
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.error = ''
      state.mcp.loading = Boolean(next)
      state.mcp.saving = false
      state.mcp.hoveredRetry = undefined
      state.mcp.pending = new Set()
      state.mcp.transient = new Map()
      state.mcp.actionErrors = {}
      state.mcp.mutating = 0
      state.mcp.bulk = undefined
      state.mcp.retry = []
      state.settings.status = ''
      state.settings.statusError = false
      state.hoveredGroup = ''
      state.dragging = ''
      filterEditor.SetText('')
      bulkGeneration++

      state.dialog.preset = { mode: 'menu', name: '', error: '', busy: false, targetKey: '' }

      if (Dialog.IsOpen('mcp-deck-presets')) Dialog.Close()

      if (Dialog.IsOpen('mcp-deck-info')) Dialog.Close()

      notify()
    }

    void loadAll(next)
  }

  // Search and collapsed descendants must not make a populated group look empty.
  function applyPanelMembership(prefs, name) {
    const previous = panelView().visible.find((item) => item.name === name)

    recordLoadedPrefs(prefs, state.target, state.preferenceScope)
    state.hiddenGroup = undefined

    if (!previous) return

    const path = previous.bucketPath

    if (panelView().all.some((item) => item.bucketPath === path || item.bucketPath.startsWith(`${path}/`))) return

    const label = previous.assignedGroup === path ? mcpGroupSegment(path) : previous.bucket
    const hidden = { name: label, path, query: filterEditor.Text() }

    state.hiddenGroup = hidden
    task.delay(2.2, () => {
      if (state.hiddenGroup !== hidden) return

      state.hiddenGroup = undefined
      notify()
    })
  }

  async function changeServerRaw(target, name, action, selGen = selectionGeneration) {
    if (!sameSelection(selGen, target)) throw new Error(t('Session or server changed; retry the action.'))

    if (!canWrite()) throw new Error(t('This OpenCode server does not allow MCP connection changes.'))

    if (state.mcp.pending.has(name)) throw new Error(t('This MCP server is already changing.'))

    state.mcp.pending.add(name)
    state.mcp.mutating++
    state.mcp.actionErrors = Object.fromEntries(Object.entries(state.mcp.actionErrors).filter(([key]) => key !== name))
    notify()
    try {
      await mcpChange(Server, target, action, name, t)

      if (!sameSelection(selGen, target)) return

      state.mcp.items = state.mcp.items.map((item) =>
        item.name === name
          ? {
              ...item,
              status: action === 'connect' ? 'connected' : 'disabled',
              ...(action === 'connect' && { error: undefined }),
            }
          : item,
      )
      state.mcp.actionErrors = Object.fromEntries(
        Object.entries(state.mcp.actionErrors).filter(([key]) => key !== name),
      )
    } catch (error) {
      if (sameSelection(selGen, target)) {
        state.mcp.actionErrors = {
          ...state.mcp.actionErrors,
          [name]: error instanceof Error ? error.message : String(error),
        }
      }

      throw error
    } finally {
      if (sameSelection(selGen, target)) {
        state.mcp.pending.delete(name)
        state.mcp.mutating = Math.max(0, state.mcp.mutating - 1)
        notify()
      }
    }
  }

  function hoverRetry(name, entered) {
    if (!entered && state.mcp.hoveredRetry !== name) return

    const next = entered ? name : undefined

    if (state.mcp.hoveredRetry === next) return

    state.mcp.hoveredRetry = next
    notify()
  }

  async function retryServer(target, name, result) {
    const selGen = selectionGeneration

    if (!target || !sameSelection(selGen, target) || state.mcp.saving || state.mcp.mutating || !canWrite()) return

    if (result !== 'failed' && result !== 'disconnect_failed') return

    if (state.prefsLoading || !state.prefs) return

    const action = result === 'failed' ? 'connect' : 'disconnect'

    state.mcp.hoveredRetry = undefined
    state.mcp.saving = true
    try {
      // Another client may have reversed this choice since the error was rendered.
      if (!(await loadMcpOnly(target, true)) || !sameSelection(selGen, target) || !canWrite()) return

      const item = state.mcp.items.find((row) => row.name === name)

      if (!item || panelSwitch(state, item).result !== result) return

      try {
        await changeServerRaw(target, name, action, selGen)
      } catch {
        // A rejected request can still have changed the host. Read it back once.
      }

      if (!(await loadMcpOnly(target)) || !sameSelection(selGen, target)) return

      const current = state.mcp.items.find((row) => row.name === name)

      if (current?.status === (action === 'connect' ? 'connected' : 'disabled')) clearFailure(name)
    } finally {
      if (sameSelection(selGen, target)) {
        state.mcp.saving = false
        notify()
      }
    }
  }

  async function toggleServer(item) {
    const target = state.target
    const selGen = selectionGeneration
    const { action } = panelSwitch(state, item)

    if (
      !target ||
      !action ||
      state.mcp.saving ||
      state.mcp.mutating > 0 ||
      state.mcp.pending.has(item.name) ||
      !canWrite()
    )
      return

    if (!state.prefs) {
      showPreferencesUnavailable()

      return
    }

    state.mcp.saving = true
    notify()
    try {
      await saveDesiredState(target, item.name, action === 'connect', selGen)

      if (!sameSelection(selGen, target) || (state.prefs.ownsDeck && item.name === 'deck')) return

      const desired = action === 'connect' ? 'enabled' : 'disabled'

      setIntent(item.name, desired)

      if (mcpRestoreAction(item.status, desired)) {
        try {
          await changeServerRaw(target, item.name, action, selGen)
        } catch {
          // Read back the actual state even if the request was rejected.
        }
      }

      if (sameSelection(selGen, target)) await loadMcpOnly(target)
    } catch (error) {
      if (sameSelection(selGen, target))
        Toast.Show({ title: t('MCP preferences'), description: errorMessage(error, t), variant: 'error' })
    } finally {
      if (sameSelection(selGen, target)) {
        state.mcp.saving = false
        notify()
      }
    }
  }

  async function runBulk(target, operation, changes, selGen = selectionGeneration) {
    if (!sameSelection(selGen, target) || state.mcp.mutating > 0 || !canWrite()) return false

    const generation = ++bulkGeneration

    state.mcp.bulk = { ...operation, status: 'running', completed: 0, total: changes.length, failed: [] }
    state.mcp.retry = []
    notify()

    if (changes.length === 0) {
      state.mcp.bulk = { ...operation, status: 'ready', completed: 0, total: 0, failed: [] }
      notify()

      return true
    }

    const failed = []
    const retry = []

    await Promise.all(
      changes.map(async (change) => {
        try {
          await changeServerRaw(target, change.name, change.action, selGen)
        } catch {
          if (sameSelection(selGen, target) && generation === bulkGeneration) {
            failed.push(change.name)
            retry.push(change)
          }
        } finally {
          if (sameSelection(selGen, target) && generation === bulkGeneration && state.mcp.bulk?.status === 'running') {
            state.mcp.bulk = { ...state.mcp.bulk, completed: state.mcp.bulk.completed + 1 }
            notify()
          }
        }
      }),
    )

    if (!sameSelection(selGen, target) || generation !== bulkGeneration) return false

    failed.sort((left, right) => left.localeCompare(right))
    state.mcp.retry = retry
    await loadMcpOnly(target)

    if (!sameSelection(selGen, target) || generation !== bulkGeneration) return false

    state.mcp.bulk = {
      ...operation,
      status: failed.length > 0 ? 'error' : 'ready',
      completed: changes.length - failed.length,
      total: changes.length,
      failed,
    }
    notify()

    if (failed.length > 0) {
      let action
      const groupName =
        operation.groupLabel || (operation.group ? displayGroupPath(operation.group) || operation.group : '')

      if (operation.action === 'preset') action = t('apply {{preset}}', { preset: operation.preset })
      else if (groupName)
        action = t(operation.action === 'connect' ? 'connect {{group}}' : 'disconnect {{group}}', {
          group: groupName,
        })
      else action = t(operation.action === 'connect' ? 'connect' : 'disconnect')

      Toast.Show({
        title: t('MCP servers'),
        description: t('Could not {{action}}: {{names}}', { action, names: failed.join(', ') }),
        variant: 'error',
      })
    }

    return true
  }

  async function toggleGroup(group, bucket, groupLabel) {
    const target = state.target
    const selGen = selectionGeneration

    bucket = bucket.filter((item) => !(state.prefs?.ownsDeck && item.name === 'deck'))
    const action = panelGroupAction(state, bucket)

    if (
      !target ||
      !action ||
      !canWrite() ||
      state.mcp.saving ||
      state.mcp.mutating > 0 ||
      state.mcp.bulk?.status === 'running'
    )
      return

    if (!state.prefs) {
      showPreferencesUnavailable()

      return
    }

    try {
      const desired = Object.fromEntries(
        bucket.map((item) => [item.name, action === 'connect' ? 'enabled' : 'disabled']),
      )

      state.mcp.saving = true
      notify()
      try {
        await saveDesiredStates(target, desired, selGen)
      } finally {
        if (sameSelection(selGen, target)) {
          state.mcp.saving = false
          notify()
        }
      }

      if (!sameSelection(selGen, target)) return

      const changes = []

      for (const item of bucket) {
        const nextAction = mcpRestoreAction(item.status, desired[item.name])

        if (nextAction === action) {
          changes.push({ name: item.name, action })
          setIntent(item.name, desired[item.name])
        } else if (nextAction === undefined) {
          state.mcp.transient.delete(item.name)
          clearFailure(item.name)
        }
      }

      const label = typeof groupLabel === 'string' && groupLabel ? groupLabel : displayGroupPath(group) || group

      await runBulk(target, { action, group, groupLabel: label }, changes, selGen)
    } catch (error) {
      Toast.Show({ title: t('MCP Deck'), description: errorMessage(error, t), variant: 'error' })
    }
  }

  async function retryBulk() {
    const target = state.target
    const bulk = state.mcp.bulk

    if (
      !target ||
      !bulk ||
      bulk.status !== 'error' ||
      state.mcp.retry.length === 0 ||
      !canWrite() ||
      state.mcp.saving ||
      state.mcp.mutating > 0 ||
      state.prefsLoading ||
      !state.prefs
    )
      return

    const selGen = selectionGeneration

    const pendingRetry = [...state.mcp.retry]
    const operation = {
      action: bulk.action,
      ...(bulk.preset && { preset: bulk.preset }),
      ...(bulk.group && { group: bulk.group }),
      ...(bulk.groupLabel && { groupLabel: bulk.groupLabel }),
    }

    state.mcp.saving = true
    notify()
    let refreshed = false

    try {
      refreshed = await loadMcpOnly(target, true)
    } finally {
      if (sameSelection(selGen, target)) {
        state.mcp.saving = false
        notify()
      }
    }

    if (!refreshed || !sameSelection(selGen, target) || !canWrite()) return

    const byName = new Map(state.mcp.items.map((item) => [item.name, item]))
    const needed = pendingRetry.filter((change) => {
      const current = byName.get(change.name)

      if (!current) return false

      const desired = change.action === 'connect' ? 'enabled' : 'disabled'

      if (state.prefs?.persistMcp) {
        const persisted = ownValue(state.prefs.desiredMcpStates, change.name)

        if (persisted && persisted !== desired) return false
      }

      return mcpRestoreAction(current.status, desired) === change.action
    })

    if (needed.length === 0) {
      state.mcp.retry = []
      state.mcp.bulk = undefined
      notify()

      return
    }

    await runBulk(target, operation, needed, selGen)
  }

  function openInfo(item) {
    state.dialog.info = {
      name: item.name,
      status: item.status,
      error: item.error || ownValue(state.mcp.actionErrors, item.name) || '',
    }
    notify()
    Dialog.Open('mcp-deck-info')
  }

  function openPresets() {
    presetFilterEditor.SetText('')
    state.dialog.preset = { mode: 'menu', name: '', error: '', busy: false, targetKey: targetKey(state.target) }
    notify()
    Dialog.Open('mcp-deck-presets')
  }

  function previewPreset(name) {
    if (!ownValue(state.prefs?.mcpPresets, name)) return

    state.dialog.preset = {
      mode: 'preview',
      name,
      error: '',
      busy: false,
      targetKey: targetKey(state.target),
    }
    notify()
    task.spawn(() => refreshPresetPreview())
  }

  function presetDialogState() {
    const dialog = state.dialog.preset

    if (dialog.mode !== 'preview') return { dialog, blocked: '', preview: undefined }

    if (!state.prefs || state.prefsLoading)
      return {
        dialog,
        blocked: t('Settings are still loading. Wait a moment and try again.'),
        preview: undefined,
      }

    if (!state.target || !hasFolderTarget(state.target))
      return { dialog, blocked: t('Open a session to apply a preset.'), preview: undefined }

    if (dialog.targetKey !== targetKey(state.target))
      return { dialog, blocked: t('Session or server changed; reopen the preview.'), preview: undefined }

    const saved = ownValue(state.prefs?.mcpPresets, dialog.name)
    const preset =
      saved && state.prefs.ownsDeck
        ? Object.fromEntries(Object.entries(saved).filter(([name]) => name !== 'deck'))
        : saved

    if (!preset) return { dialog, blocked: t('Preset no longer exists.'), preview: undefined }

    if (state.mcp.mutating > 0 || state.mcp.bulk?.status === 'running')
      return { dialog, blocked: t('Wait for the current MCP operation to finish.'), preview: undefined }

    if (state.mcp.error)
      return {
        dialog,
        blocked: t('Could not refresh MCP: {{error}}. Retry to update the preview.', { error: state.mcp.error }),
        preview: undefined,
      }

    if (!canWrite())
      return {
        dialog,
        blocked: t('This OpenCode server does not allow MCP connection changes.'),
        preview: undefined,
      }

    if (state.mcp.loading || state.prefsLoading || state.mcp.loadedKey !== targetKey(state.target))
      return { dialog, blocked: t('Refreshing MCP states…'), preview: undefined }

    return { dialog, blocked: '', preview: mcpPresetPreview(state.mcp.items, preset), preset }
  }

  async function applyPresetPreview() {
    const info = presetDialogState()
    const dialog = state.dialog.preset
    const target = state.target

    if (!target || dialog.mode !== 'preview' || info.blocked || !info.preset || dialog.busy) return

    const selGen = selectionGeneration

    dialog.busy = true
    dialog.error = ''
    notify()
    try {
      if (state.prefs?.persistMcp && Object.keys(info.preset).length > 0) {
        state.mcp.saving = true
        notify()
        try {
          await saveDesiredStates(target, info.preset, selGen)
        } finally {
          if (sameSelection(selGen, target)) {
            state.mcp.saving = false
            notify()
          }
        }

        if (!sameSelection(selGen, target)) throw new Error(t('Session or server changed; reopen the preview.'))
      }

      const changeNames = new Set(info.preview.changes.map((change) => change.name))

      for (const change of info.preview.changes)
        setIntent(change.name, change.action === 'connect' ? 'enabled' : 'disabled')

      for (const item of state.mcp.items) {
        if (changeNames.has(item.name)) continue

        const desired = ownValue(info.preset, item.name)
        const staleTransient = state.mcp.transient.get(item.name)

        if (
          desired &&
          (mcpRestoreAction(item.status, desired) === undefined || (staleTransient && staleTransient !== desired))
        ) {
          state.mcp.transient.delete(item.name)
          clearFailure(item.name)
        }
      }

      const completed = await runBulk(target, { action: 'preset', preset: dialog.name }, info.preview.changes, selGen)

      if (!sameSelection(selGen, target) || completed === false)
        throw new Error(t('Session, server or MCP state changed; reopen the preview.'))

      if (state.mcp.bulk?.status === 'error')
        throw new Error(t('Some servers could not change. Review the MCP section and retry the failed servers.'))

      dialog.busy = false
      Dialog.Close()
      notify()
      Toast.Show({
        title: t('Applied {{name}}', { name: dialog.name }),
        description: state.prefs?.persistMcp
          ? t('Connections updated. Remembered for this folder: {{folder}}.', {
              folder: folderName() || folderPath(),
            })
          : t('Connections updated. Nothing was remembered.'),
        variant: 'success',
      })
    } catch (error) {
      dialog.busy = false
      dialog.error = error instanceof Error ? error.message : t('Could not apply this preset.')
      notify()
    }
  }

  function presetBackToMenu() {
    state.dialog.preset = { mode: 'menu', name: '', error: '', busy: false, targetKey: targetKey(state.target) }
    presetFilterEditor.SetText('')
    notify()
  }

  function setPreferenceScope(value) {
    const next = value === 'worktree' && hasFolderTarget() ? 'worktree' : 'global'

    if (state.preferenceScope === next) return

    state.preferenceScope = next
    scopeGeneration++
    scopeFolderKey = next === 'worktree' ? (state.target?.scopeKey ?? '') : ''
    state.prefsLoading = true
    state.prefsError = ''
    state.settings.status = ''
    state.settings.statusError = false
    prefsGeneration++
    throttler.cancelPendingPrefix('prefs:')
    notify()
    task.spawn(() => reloadPreferences())
  }

  async function setPersistMcp(value) {
    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope

    await settingsAction(async () => {
      const prefs = await preferenceRequest(
        target,
        'setPersistMcp',
        { ...contextFor(target, scope), value },
        false,
        selGen,
      )

      if (!commitPrefs(selGen, target, scope, prefs)) return

      if (prefs.persistMcp) state.mcp.transient.clear()

      if (target && sameSelection(selGen, target) && prefs.persistMcp) await loadMcpOnly(target)
    })
  }

  async function clearMcpStates() {
    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope
    const name = scopeLabel(scope)

    await settingsAction(async () => {
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Clear remembered MCP states?'),
        body: t('This clears remembered choices for {{scope}}. Current connections will not change.', {
          scope: name,
        }),
        confirmLabel: t('Clear'),
        destructive: true,
      })

      if (!confirmed) return false

      if (!samePrefsSelection(selGen, target, scope)) throw new Error(t('Session or preference changed. Try again.'))

      const prefs = await preferenceRequest(target, 'clearMcpStates', contextFor(target, scope), false, selGen)

      commitPrefs(selGen, target, scope, prefs)

      return true
    })
  }

  async function savePresetFromCurrent() {
    await settingsAction(async () => {
      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error(t('Open a session and wait for MCP states to finish loading, then try again.'))

      const target = state.target
      const selGen = selectionGeneration
      const scope = state.preferenceScope
      const items = state.mcp.items
      const name = presetNameEditor.Text()
      const prefs = await preferenceRequest(
        target,
        'savePreset',
        {
          ...contextFor(target, scope),
          name,
          states: JSON.stringify(captureMcpPreset(items)),
        },
        false,
        selGen,
      )

      if (!commitPrefs(selGen, target, scope, prefs)) return false

      presetNameEditor.SetText('')

      return true
    })
  }

  async function renamePreset(current) {
    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope
    const before = ownValue(state.prefs?.mcpPresets, current)

    if (!before) {
      state.settings.status = t('MCP preset no longer exists.')
      state.settings.statusError = true
      notify()

      return
    }

    await settingsAction(async () => {
      const original = ownValue(state.prefs?.mcpPresets, current)

      if (!original) throw new Error(t('MCP preset no longer exists.'))

      let initial = current
      let error = ''
      let next = ''

      for (;;) {
        const value = await Dialog.PromptAsync({
          title: t('Rename MCP preset'),
          body: error || t('Presets are shared across all folders.'),
          initial,
          confirmLabel: t('Rename'),
        })

        if (value === null || value === undefined) return false

        const trimmed = value.trim()

        if (!trimmed) {
          error = t('Enter a preset name.')
          initial = value
          continue
        }

        if (trimmed === current) return false

        const duplicate = Object.keys(state.prefs?.mcpPresets ?? {}).some(
          (name) => name !== current && name.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
        )

        if (duplicate) {
          error = t('A preset with this name already exists.')
          initial = value
          continue
        }

        next = trimmed
        break
      }

      const latest = ownValue(state.prefs?.mcpPresets, current)

      if (!sameSelection(selGen, target) || JSON.stringify(before) !== JSON.stringify(latest) || !latest)
        throw new Error(t('Preset or session changed. Try again.'))

      const prefs = await preferenceRequest(
        target,
        'renamePreset',
        {
          ...contextFor(target, scope),
          name: current,
          next,
        },
        false,
        selGen,
      )

      commitPrefs(selGen, target, scope, prefs)

      return true
    })
  }

  async function updatePreset(name) {
    await settingsAction(async () => {
      const before = ownValue(state.prefs?.mcpPresets, name)

      if (!before) throw new Error(t('MCP preset no longer exists.'))

      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error(t('Open a session and wait for MCP states to finish loading, then try again.'))

      const target = state.target
      const selGen = selectionGeneration
      const scope = state.preferenceScope
      const states = captureMcpPreset(state.mcp.items)
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Update preset {{name}}?', { name }),
        body: t('Save the current connection states into this shared preset. Connections will not change.'),
        confirmLabel: t('Update preset'),
      })

      if (!confirmed) return false

      if (!sameSelection(selGen, target)) throw new Error(t('Preset or session changed. Review the action again.'))

      if (JSON.stringify(before) !== JSON.stringify(ownValue(state.prefs?.mcpPresets, name)))
        throw new Error(t('Preset or session changed. Review the action again.'))

      if (
        !state.mcp.loadedKey ||
        state.mcp.loading ||
        state.mcp.error ||
        state.mcp.mutating > 0 ||
        JSON.stringify(states) !== JSON.stringify(captureMcpPreset(state.mcp.items))
      )
        throw new Error(t('MCP states changed. Refresh and review again.'))

      const prefs = await preferenceRequest(
        target,
        'updatePreset',
        {
          ...contextFor(target, scope),
          name,
          states: JSON.stringify(states),
        },
        false,
        selGen,
      )

      commitPrefs(selGen, target, scope, prefs)

      return true
    })
  }

  async function deletePreset(name) {
    await settingsAction(async () => {
      if (!ownValue(state.prefs?.mcpPresets, name)) throw new Error(t('MCP preset no longer exists.'))

      const target = state.target
      const selGen = selectionGeneration
      const scope = state.preferenceScope
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Delete preset {{name}}?', { name }),
        body: t('This deletes the shared preset and cannot be undone. Current connections will not change.'),
        confirmLabel: t('Delete preset'),
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameSelection(selGen, target) || !ownValue(state.prefs?.mcpPresets, name))
        throw new Error(t('Preset or session changed. Try again.'))

      const prefs = await preferenceRequest(
        target,
        'deletePreset',
        { ...contextFor(target, scope), name },
        false,
        selGen,
      )

      commitPrefs(selGen, target, scope, prefs)

      return true
    })
  }

  function migrateCollapsedGroups(fromPath, toPath) {
    const fromKey = groupPathKey(fromPath)

    if (!fromKey || !Array.isArray(state.collapsedGroups) || state.collapsedGroups.length === 0) return

    const next = []
    const seen = new Set()

    for (const key of state.collapsedGroups) {
      const normalized = groupPathKey(key)
      let mapped = key

      if (normalized === fromKey) mapped = toPath
      else if (normalized.length > fromKey.length && normalized.startsWith(`${fromKey}/`))
        mapped = `${toPath}/${normalized.slice(fromKey.length + 1)}`

      if (!seen.has(mapped)) {
        seen.add(mapped)
        next.push(mapped)
      }
    }

    state.collapsedGroups = next
  }

  async function changeGroups(target, method, input, selGen = selectionGeneration) {
    state.groupMutating++
    let succeeded = false

    try {
      if (rawPrefs?.groupBindings && method !== 'undoGroup') {
        const bindings = Object.entries(readCanonicalIds() ?? {}).filter(
          ([key]) => (!target || target.serverId === key) && hasScopedKeyInPrefs(rawPrefs, key),
        )

        if (bindings.length > 0) input = { ...input, bindings: JSON.stringify(Object.fromEntries(bindings)) }
      }

      const prefs = await preferenceRequest(target, method, input, true, selGen)

      if (sameSelection(selGen, target)) {
        const token = typeof prefs.groupUndo === 'string' && prefs.groupUndo ? prefs.groupUndo : undefined
        const fallbackDepth = token ? 1 : 0

        const myUndoGen = ++undoTimerGen

        state.hiddenGroup = undefined
        state.groupUndo = token
        state.settingsUndo = token
        state.undoDepth = typeof prefs.undoDepth === 'number' && prefs.undoDepth > 0 ? prefs.undoDepth : fallbackDepth
        state.undoOpacity = 1

        if (token) {
          task.delay(9.6, () => {
            if (myUndoGen !== undoTimerGen || state.groupUndo !== token) return

            // Schedule the frames together so a slow render cannot extend the undo window.
            for (let frame = 1; frame <= 12; frame++) {
              task.delay(frame / 30, () => {
                if (myUndoGen !== undoTimerGen || state.groupUndo !== token) return

                state.undoOpacity = 1 - frame / 12

                if (frame === 12) state.groupUndo = undefined

                notify()
              })
            }
          })
        }
      }

      groupSync?.changed()
      succeeded = true

      return prefs
    } finally {
      state.groupMutating = Math.max(0, state.groupMutating - 1)

      if (!succeeded) notify()
    }
  }

  async function setGroup(serverKey, name, value, order, afterRow) {
    if (!serverKey || !name || state.groupMutating > 0) return false

    const parsedTarget = readGroupTarget(value)

    if (parsedTarget.error) {
      Toast.Show({
        title: t('MCP groups'),
        description: parsedTarget.error,
        variant: 'error',
      })

      return false
    }

    const group = parsedTarget.group
    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope
    const canonical = canonicalServerId(serverKey)
    const transport = transportKeyFor(canonical)
    const ownerTransport = layoutOwnerTransport(target)
    const ownerSupportsCanonical = Boolean(ownerTransport && canonicalServerId(ownerTransport) !== ownerTransport)
    const legacyServer =
      ownerSupportsCanonical && transport && transport !== canonical ? { legacyServer: transport } : {}
    const key = mcpGroupPreferenceKey(canonical, name)

    try {
      const prefs = await changeGroups(
        target,
        'setGroup',
        {
          ...(order && { order: JSON.stringify(order) }),
          ...(afterRow && { afterRow }),
          ...contextFor(target, scope),
          server: key,
          ...legacyServer,
          ...(group && { group }),
        },
        selGen,
      )

      if (!samePrefsSelection(selGen, target, scope)) {
        notify()

        return false
      }

      prefsGeneration++
      state.prefsLoading = false
      state.prefsError = ''
      state.hoveredGroup = ''

      if (canonical === canonicalServerId(target?.serverId)) applyPanelMembership(prefs, name)
      else recordLoadedPrefs(prefs, target, scope)

      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error, t), variant: 'error' })

      return false
    }
  }

  function parentExistsForNewGroup(parent) {
    if (!parent) return true

    const parsed = parseServerGroupIdentity(parent)

    if (parsed && parsed.segments.length === 0) {
      const serverGroups = state.nativeConfig?.groups ?? []

      return (
        serverGroups.some((group) => group.serverId === parsed.serverKey || group.key === parsed.serverKey) ||
        Servers.List().some(
          (server) => canonicalServerId(server.key) === parsed.serverKey || server.key === parsed.serverKey,
        )
      )
    }

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)

    return [...paths].some((path) => groupPathKey(path) === groupPathKey(parent))
  }

  function newGroupCandidate(parent, raw) {
    const name = raw.trim()

    if (!name) return { error: t('Enter a group name.') }

    if (name.includes('/')) return { error: t('Group names cannot contain /.') }

    if (!parent && name.toLocaleLowerCase() === '@server') return { error: t('This group name is reserved.') }

    const fullPath = parent ? [parent, name].join('/') : name
    const storedFull = normalizeGroupStorageValue(fullPath)

    if (!storedFull) return { error: t('This group name is reserved.') }

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)

    if ([...paths].some((path) => groupPathKey(path) === groupPathKey(storedFull)))
      return { error: t('A group with this name already exists.') }

    return { name, storedFull }
  }

  async function editLayout(method, input) {
    if (state.settings.busy || state.groupMutating > 0) return false

    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope

    try {
      const prefs = await changeGroups(target, method, { ...contextFor(target, scope), ...input }, selGen)

      if (!commitPrefs(selGen, target, scope, prefs)) {
        notify()

        return false
      }

      if (method === 'moveGroup' && input.group && input.destination)
        migrateCollapsedGroups(input.group, input.destination)

      state.hoveredGroup = ''
      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error, t), variant: 'error' })

      return false
    }
  }

  async function undoGroup(explicitToken) {
    const token =
      typeof explicitToken === 'string' && explicitToken ? explicitToken : state.groupUndo || state.settingsUndo

    return token ? editLayout('undoGroup', { token }) : false
  }

  function moveGroup(group, parent, anchor, after, afterRow) {
    if (!normalizeGroupStorageValue(group)) return false

    if (mcpGroupParent(group) === parent && !afterRow && !anchor) return false

    if (
      group === parent ||
      parent.startsWith(`${group}/`) ||
      parseServerGroupIdentity(group)?.root !== parseServerGroupIdentity(parent)?.root
    )
      return false

    const destination = [parent, mcpGroupSegment(group)].filter(Boolean).join('/')

    return editLayout('moveGroup', {
      group,
      destination,
      ...(anchor && { anchor, after }),
      ...(afterRow && { afterRow }),
    })
  }

  function groupPromptTitle(parent, rename) {
    if (rename) return t('Rename {{group}}', { group: displayGroupPath(rename) })

    return parent ? t('New group in {{group}}', { group: displayGroupPath(parent) }) : t('New MCP group')
  }

  async function promptNewGroup(parentPath = '', rename = '') {
    if (state.settings.busy || state.groupMutating > 0) return false

    const target = state.target
    const selGen = selectionGeneration
    const rawParent = String(parentPath ?? '').trim()
    const parent = rawParent ? normalizeGroupStorageValue(rawParent, true) : ''

    if (rawParent && (!parent || !parentExistsForNewGroup(parent))) {
      Toast.Show({
        title: t('MCP groups'),
        description: t('Parent group no longer exists. Refresh and try again.'),
        variant: 'error',
      })

      return false
    }

    const title = groupPromptTitle(parent, rename)
    let initial = rename ? mcpGroupSegment(rename) : ''
    let error = ''

    for (;;) {
      const raw = await Dialog.PromptAsync({
        title,
        body: error || t('Group names are shared across all folders.'),
        initial,
        placeholder: t('Group name'),
        confirmLabel: t('Save'),
      })

      if (raw === null || raw === undefined) return false

      if (rename && raw.trim() === mcpGroupSegment(rename)) return false

      const candidate = newGroupCandidate(parent, raw)

      if (candidate.error) {
        error = candidate.error
        initial = raw
        continue
      }

      if (!sameSelection(selGen, target)) {
        Toast.Show({
          title: t('MCP groups'),
          description: t('Session or server changed. Try again.'),
          variant: 'error',
        })

        return false
      }

      try {
        if (rename) return editLayout('moveGroup', { group: rename, destination: candidate.storedFull })

        if (state.groupMutating > 0) return false

        const scope = state.preferenceScope
        const prefs = await changeGroups(
          target,
          'createGroup',
          {
            ...contextFor(target, scope),
            ...(parent && { parent }),
            name: candidate.name,
          },
          selGen,
        )

        if (!commitPrefs(selGen, target, scope, prefs)) {
          notify()

          return false
        }

        state.hoveredGroup = parent
        notify()

        return true
      } catch (error_) {
        error = errorMessage(error_, t)
        initial = raw
      }
    }
  }

  function groupFilter() {
    if (state.groupFilter !== undefined) return state.groupFilter

    return state.target?.serverId ?? 'all'
  }

  function setGroupFilter(value) {
    const next = typeof value === 'string' && value ? value : 'all'

    if (state.groupFilter === next) return

    state.groupFilter = next
    notify()
  }

  function setHoveredGroup(path) {
    if (state.dragging) return

    const next = typeof path === 'string' ? path : ''

    if (state.hoveredGroup === next) return

    state.hoveredGroup = next
    notify()
  }

  function setDragging(value, source) {
    if (state.dragging === value) return

    state.hoveredGroup = ''
    state.dropTarget = ''
    state.dragSource = source
    state.dragging = value
    notify()
  }

  function setDropTarget(key) {
    if (!state.dragging || state.dropTarget === key) return

    state.dropTarget = key
    notify()
  }

  function toggleGroupCollapsed(key) {
    const value = typeof key === 'string' ? key : ''

    if (!value) return

    const current = Array.isArray(state.collapsedGroups) ? state.collapsedGroups : []

    state.collapsedGroups = current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    notify()
  }

  function rowOrderForDrop(source, anchor, placement) {
    // Include rows hidden by search or the server filter, retaining ranks for offline MCPs.
    const rows = []

    for (const group of state.nativeConfig.groups) {
      const servers = group.servers ?? []
      const groupServerKey = group.serverId || group.key

      for (const item of servers) rows.push({ serverKey: groupServerKey, serverTitle: group.name, name: item.name })
    }

    if (state.target) {
      const targetServerKey = canonicalServerId(state.target.serverId)

      for (const item of state.mcp.items)
        rows.push({
          serverKey: targetServerKey,
          serverTitle: serverTitleForGroup(targetServerKey),
          name: item.name,
        })
    }

    const order = state.prefs?.mcpRowOrder ?? []
    const keys = new Set(order)

    rows.sort(rowComparator(order))
    for (const row of rows) keys.add(mcpGroupPreferenceKey(row.serverKey, row.name))

    return moveRelative([...keys], source, anchor, placement)
  }

  async function dropMcpIntoGroup(data, targetServerKey, groupPath, anchor, placement) {
    let parsed

    try {
      parsed = JSON.parse(String(data ?? ''))
    } catch {
      return false
    }

    if (!Array.isArray(parsed) || parsed.length !== 2 || typeof parsed[0] !== 'string' || typeof parsed[1] !== 'string')
      return false

    const [transport, name] = parsed
    const serverKey = canonicalServerId(transport)

    if (!serverKey || !name) return false

    data = mcpGroupPreferenceKey(serverKey, name)

    if (anchor && isMcpGroupKey(anchor)) {
      const [anchorServer, targetName] = JSON.parse(anchor)

      anchor = mcpGroupPreferenceKey(canonicalServerId(anchorServer), targetName)
    }

    if (targetServerKey && canonicalServerId(targetServerKey) !== serverKey) return false

    const rawGroup = String(groupPath ?? '').trim()
    const value = normalizeGroupStorageValue(rawGroup, true)

    if (rawGroup && !value) return false

    const scope = parseServerGroupIdentity(value)

    if (scope && canonicalServerId(scope.serverKey) !== serverKey) return false

    let group = value

    if (scope) group = scope.relative ? `${serverGroupScopeKey(serverKey)}/${scope.relative}` : ''

    const order = anchor ? rowOrderForDrop(data, anchor, placement) : undefined

    if (anchor && !order) return false

    // If a subgroup follows the target, inserting at the line just above
    // that subgroup should leave it below the newly inserted MCP.
    const afterRow =
      placement === 'after' && Object.values(state.prefs?.mcpGroupAfterRow ?? {}).includes(anchor) ? anchor : undefined

    return setGroup(serverKey, name, group, order, afterRow)
  }

  async function reorderGroup(sourcePath, targetPath, placement = 'after', afterRow) {
    const source = normalizeGroupStorageValue(sourcePath, true)
    const targetPathName = normalizeGroupStorageValue(targetPath, true)

    if (!source || !targetPathName || source === targetPathName) return false

    const parentPath = mcpGroupParent(source)

    if (placement === 'inside') return moveGroup(source, targetPathName, undefined, undefined, afterRow)

    const nextParent = mcpGroupParent(targetPathName)

    const anchors = state.prefs?.mcpGroupAfterRow ?? {}

    if (parentPath !== nextParent || ownValue(anchors, source) !== ownValue(anchors, targetPathName))
      return moveGroup(source, nextParent, targetPathName, placement === 'after')

    if (state.groupMutating > 0) return false

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)
    const order = state.prefs?.mcpGroupOrder ?? {}

    if (!parentPath) {
      const roots = order[''] ?? []

      for (const root of roots) if (parseServerGroupIdentity(root)) paths.add(root)
      for (const info of Servers.List()) paths.add(serverGroupScopeKey(canonicalServerId(info.key)))

      if (state.target) paths.add(serverGroupScopeKey(canonicalServerId(state.target.serverId)))
    }

    const siblings = sortedChildSegments(paths, parentPath, order)
    const sourceSegment = mcpGroupSegment(source)
    const targetSegment = mcpGroupSegment(targetPathName)

    if (!siblings.includes(sourceSegment) || !siblings.includes(targetSegment)) return false

    const next = moveRelative(siblings, sourceSegment, targetSegment, placement)

    if (!next || next.every((key, index) => key === siblings[index])) return false

    const target = state.target
    const selGen = selectionGeneration
    const scope = state.preferenceScope

    try {
      const prefs = await changeGroups(
        target,
        'setGroupOrder',
        {
          ...contextFor(target, scope),
          parent: parentPath,
          order: JSON.stringify(next),
        },
        selGen,
      )

      if (!commitPrefs(selGen, target, scope, prefs)) {
        notify()

        return false
      }

      state.hoveredGroup = ''
      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error, t), variant: 'error' })

      return false
    }
  }

  async function selectGroup(serverKey, name, value) {
    const scope = parseServerGroupIdentity(value)

    if (scope && scope.serverKey !== serverKey) return false

    return setGroup(serverKey, name, value)
  }

  async function deleteGroup(path) {
    if (state.settings.busy || state.groupMutating > 0) return false

    const group = normalizeGroupStorageValue(path)

    if (!group) return false

    const target = state.target
    const selGen = selectionGeneration
    const parentPath = mcpGroupParent(group)
    const isTopLevel = !parentPath
    const displayGroup = displayGroupPath(group)
    const displayParent = displayGroupPath(parentPath)
    const body = isTopLevel
      ? t('This deletes {{group}} and its subgroups. MCPs in them return to their server default group.', {
          group: displayGroup,
        })
      : t('This deletes {{group}}. Its MCPs and subgroups move to {{parent}}.', {
          group: displayGroup,
          parent: displayParent,
        })
    const confirmed = await Dialog.ConfirmAsync({
      title: t('Delete group {{group}}?', { group: displayGroup }),
      body,
      confirmLabel: t('Delete group'),
      destructive: true,
    })

    if (!confirmed) return false

    if (!sameSelection(selGen, target) || state.groupMutating > 0) return false

    const scope = state.preferenceScope

    try {
      const prefs = await changeGroups(
        target,
        'deleteGroup',
        {
          ...contextFor(target, scope),
          group,
        },
        selGen,
      )

      if (!commitPrefs(selGen, target, scope, prefs)) {
        notify()

        return false
      }

      const prefixCheck = (value) => {
        const normalized = groupPathKey(value)
        const wanted = groupPathKey(group)

        return (
          normalized === wanted ||
          (normalized.length > wanted.length &&
            normalized.slice(0, wanted.length) === wanted &&
            normalized.charAt(wanted.length) === '/')
        )
      }

      state.collapsedGroups = (state.collapsedGroups ?? []).filter((key) => !prefixCheck(key))

      if (prefixCheck(state.hoveredGroup)) state.hoveredGroup = ''

      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error, t), variant: 'error' })

      return false
    }
  }

  function panelView() {
    const prefs = state.prefs
    const target = state.target
    const transportKey = target?.serverId ?? ''
    const serverKey = canonicalServerId(transportKey)
    let defaultGroup = t('Ungrouped')

    if (target) {
      const info = Servers.List().find((entry) => entry.key === transportKey)

      if (info?.name) defaultGroup = info.name
      else if (info?.isLocal ?? target.isLocal) defaultGroup = t('Local')
      else defaultGroup = target.serverId
    }

    return buildPanelView({
      items: state.mcp.items,
      groups: prefs?.mcpServerGroups ?? {},
      groupOrder: prefs?.mcpGroupOrder ?? {},
      rowOrder: prefs?.mcpRowOrder ?? [],
      query: filterEditor.Text(),
      hiddenGroup: state.hiddenGroup,
      serverKey,
      defaultGroup,
    })
  }

  function openPanel(sessionId) {
    Layout.OpenPanel('mcpDeck', sessionId ? { sessionId } : undefined)
  }

  function openSettings() {
    Layout.OpenSettings('settings')
  }

  function closeDialog() {
    Dialog.Close()
    notify()
  }

  function start() {
    if (initialized) return

    initialized = true
    I18n.Changed.Connect(() => {
      localeRevision++
      notify()
    })
    for (const editor of [nativeStartupEditor, nativeCatalogEditor, nativeExecutionEditor]) {
      editor.Changed?.Connect?.(() => scheduleNativeTimeoutApply())
      editor.Submitted?.Connect?.(() => flushNativeTimeoutApply())
      editor.FocusChanged?.Connect?.((focused) => {
        if (!focused) flushNativeTimeoutApply()
      })
    }
    groupSync?.disabled.Changed.Connect(notify)
    groupSync?.ready.Changed.Connect(notify)
    groupSync?.times.Changed.Connect(notify)
    groupSync?.reasons.Changed.Connect(notify)
    groupSync?.revision.Changed.Connect(() => queuePreferencesReload())
    serverCanonicalIds?.Changed.Connect(() => {
      projectLoadedPrefs()
      for (const entry of nativeServerState.values()) {
        if (entry.group) entry.group = buildNativeGroup(entry, canonicalServerId(entry.info.key))
      }

      publishNativeGroups()
      notify()
    })
    watchGroupEvents(Servers, Server, (event, subscribedServer) => {
      const rawServerId = typeof event?.serverId === 'string' && event.serverId ? event.serverId : ''

      if (rawServerId && rawServerId !== subscribedServer) return

      const eventServerId = rawServerId || subscribedServer
      const owner = state.target?.serverId ?? nativeTargetForServer('local')?.serverId ?? homeServer

      if (eventServerId !== owner) return

      queuePreferencesReload()
    })
    Sessions.RoutedChanged.Connect(() => syncTarget())
    Sessions.Changed.Connect(() => syncTarget())
    Tabs.Changed.Connect(() => syncTarget())
    Servers.Changed.Connect(() => {
      connections++
      const infos = Servers.List()
      const online = new Set(infos.filter((info) => !info.state || info.state === 'ready').map((info) => info.key))
      const known = Object.keys(readCanonicalIds() ?? {})

      for (const key of known) if (!online.has(key)) recordServerIdentity(key, '')
      syncTarget()
      const previousStates = new Map([...nativeServerState].map(([key, entry]) => [key, entry.lastState]))
      const entries = reconcileNativeServers(infos)

      publishNativeGroups(infos)
      state.nativeConfig.loading = hasPendingNativeConfig()
      notify()

      if (entries.length === 0) return

      if (state.nativeConfig.error) {
        throttler.queue('native-config-all', () => loadNativeConfig(true))

        return
      }

      for (const { info, entry } of entries) {
        const prevState = previousStates.get(info.key)
        const ready = !info.state || info.state === 'ready'
        const needsLoad =
          (ready && ((!entry.loaded && !entry.configPending) || Boolean(entry.error))) ||
          (prevState !== info.state && info.state === 'ready')

        if (needsLoad) throttler.queue(`native-config-server:${info.key}`, () => loadNativeServer(info.key, true))
      }
    })
    Server.Connected.Connect((connected) => {
      if (connected) throttler.queue('reconnect', () => refreshAll())
    })
    watchServerEvents(Servers, Server, 'mcp.status.changed', (event, subscribedServer) => {
      const rawServerId = typeof event?.serverId === 'string' && event.serverId ? event.serverId : ''
      const eventDirectory = typeof event?.directory === 'string' && event.directory ? event.directory : ''
      const knownServer = rawServerId ? Servers.List().some((info) => info.key === rawServerId) : false

      if (knownServer && rawServerId !== subscribedServer) return

      const eventServerId = rawServerId || subscribedServer

      if (knownServer || !rawServerId) {
        throttler.queue(`native-runtime-server:${eventServerId}`, () => loadNativeRuntime(eventServerId))
      } else {
        throttler.queue('native-runtime-all', () => loadNativeRuntimeAll())
      }

      const target = state.target
      const matchesServer = !rawServerId || rawServerId === target?.serverId
      const matchesDirectory = !eventDirectory || eventDirectory === target?.directory
      const matchesSubscription = Boolean(rawServerId) || subscribedServer === target?.serverId

      if (target && matchesServer && matchesDirectory && matchesSubscription) {
        const selGen = selectionGeneration
        const key = `mcp:${JSON.stringify([target.serverId, target.directory, selGen])}`

        throttler.queue(key, async () => {
          if (!sameSelection(selGen, target) || state.mcp.saving || state.mcp.mutating > 0) return

          const generation = loadGeneration

          if (
            !(await loadMcpOnly(target, true)) ||
            generation !== loadGeneration ||
            !sameSelection(selGen, target) ||
            state.prefsLoading ||
            state.prefsError ||
            state.mcp.saving ||
            state.mcp.error ||
            !state.prefs?.persistMcp
          )
            return

          await restoreDesired(generation, selGen, target, state.prefs, state.mcp.items, true)
        })
      }
    })
    watchServerEvents(Servers, Server, 'config.updated', (event, subscribedServer) => {
      const rawServerId = typeof event?.serverId === 'string' && event.serverId ? event.serverId : ''
      const knownServer = rawServerId ? Servers.List().some((info) => info.key === rawServerId) : false

      if (knownServer && rawServerId !== subscribedServer) return

      const eventServerId = rawServerId || subscribedServer

      if (knownServer || !rawServerId) {
        bumpNativeConfigVersion(eventServerId)

        if (!state.nativeConfig.error) {
          throttler.cancelPending(`native-runtime-server:${eventServerId}`)
          throttler.queue(`native-config-server:${eventServerId}`, () => loadNativeServer(eventServerId, true))

          return
        }
      }

      for (const info of Servers.List()) bumpNativeConfigVersion(info.key)
      throttler.cancelPendingPrefix('native-config-server:')
      throttler.cancelPendingPrefix('native-runtime-server:')
      throttler.queue('native-config-all', () => loadNativeConfig(true))
    })
    syncTarget(true)
    void loadNativeConfig(true)
  }

  return {
    state,
    t,
    isCjk,
    groupSync,
    formatSyncTime: (ms) => I18n.Date(ms, 'monthDayYearTime'),
    editors: {
      filter: filterEditor,
      groupSearch: groupSearchEditor,
      presetName: presetNameEditor,
      presetFilter: presetFilterEditor,
      nativeStartup: nativeStartupEditor,
      nativeCatalog: nativeCatalogEditor,
      nativeExecution: nativeExecutionEditor,
    },
    version,
    folderPath,
    folderName,
    copyPath: (path) => ctx.GetService('System').CopyText(path),
    scopeLabel,
    organizationSource: () => {
      let liveTarget

      try {
        liveTarget = resolveTarget()
      } catch {
        return { status: 'unavailable' }
      }

      if (targetKey(liveTarget) !== targetKey(state.target)) return { status: 'unavailable' }

      let serverId = ''

      if (state.target) {
        serverId = typeof state.target.serverId === 'string' ? state.target.serverId : ''
      } else {
        let liveHome

        try {
          liveHome = Servers?.Current?.()
        } catch {
          return { status: 'unavailable' }
        }

        if (!homeServer || liveHome !== homeServer) return { status: 'unavailable' }

        serverId = homeServer
      }

      if (!serverId) return { status: 'unavailable' }

      let infos

      try {
        infos = Servers?.List?.()
      } catch {
        return { status: 'unavailable' }
      }

      const info = Array.isArray(infos) ? infos.find((entry) => entry && entry.key === serverId) : undefined

      if (!info) return { status: 'unavailable' }

      const effectiveServerId = canonicalServerId(serverId)
      const identityKey = JSON.stringify([
        serverId,
        effectiveServerId,
        targetKey(state.target),
        state.preferenceScope,
        selectionGeneration,
        scopeGeneration,
      ])

      if (state.prefsLoading) return { status: 'loading', identityKey }

      if (state.prefsError || !state.prefs) return { status: 'unavailable' }

      if (
        !loadedPrefsMeta ||
        loadedPrefsMeta.serverId !== serverId ||
        loadedPrefsMeta.targetKey !== targetKey(state.target) ||
        loadedPrefsMeta.scope !== state.preferenceScope
      ) {
        return {
          status:
            loadedPrefsMeta &&
            loadedPrefsMeta.serverId === serverId &&
            loadedPrefsMeta.targetKey === targetKey(state.target)
              ? 'loading'
              : 'unavailable',
          identityKey,
        }
      }

      const rawName = typeof info.name === 'string' ? info.name.trim() : ''
      const fallbackQualifier = t(info.isLocal ? 'Local' : 'Server')
      const label = isUnsafeServerLabel(rawName, serverId, info) ? fallbackQualifier : rawName

      return {
        status: 'ready',
        identityKey,
        serverId: effectiveServerId,
        label,
        fallbackQualifier,
        prefs: state.prefs,
      }
    },
    canonicalServerId,
    start,
    checkSettingsServer,
    syncTarget,
    refreshAll,
    refreshPresetPreview,
    reloadFromFile,
    reloadPreferences,
    toggleServer,
    hoverRetry,
    retryServer,
    toggleGroup,
    retryBulk,
    openInfo,
    openPresets,
    previewPreset,
    presetDialogState,
    applyPresetPreview,
    presetBackToMenu,
    setPreferenceScope,
    setMcpApps,
    setPersistMcp,
    clearMcpStates,
    savePresetFromCurrent,
    renamePreset,
    updatePreset,
    deletePreset,
    selectGroup,
    deleteGroup,
    promptNewGroup,
    groupFilter,
    setGroupFilter,
    setHoveredGroup,
    setDragging,
    setDropTarget,
    toggleGroupCollapsed,
    dropMcpIntoGroup,
    reorderGroup,
    undoGroup,
    renameGroup: (group) => promptNewGroup(mcpGroupParent(group), group),
    panelView,
    openPanel,
    openSettings,
    closeDialog,
    canWrite,
    loadNativeConfig,
    refreshNativeConfig,
    retryNativeServer,
    reloadNativeConfig,
    openNativeConfig,
    closeNativeConfig,
    nativeConfigDismissed,
    updateNativeDraft,
    nativeConfigDialogState,
  }
}

module.exports = { createRuntime }
