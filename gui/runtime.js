const {
  MAX_GROUP_NAME_LENGTH,
  MAX_GROUP_STORED_LENGTH,
  buildPanelView,
  canonicalGroupStoragePath,
  captureMcpPreset,
  collectMcpGroupPaths,
  groupPathKey,
  mcpGroupParent,
  mcpGroupPreferenceKey,
  mcpGroupSegment,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpToggleAction,
  namedGroupDefaults,
  normalizeGroupStorageValue,
  normalizeMcpGroupPath,
  normalizeMcpItems,
  parseServerGroupIdentity,
  resolveMcpGroup,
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
const { groupSyncControls, watchGroupEvents } = require('./group-sync')
const { createTranslator } = require('./i18n')
const {
  errorMessage,
  mcpChange,
  mcpList,
  nativeConfigCall,
  nativeConfigEntries: requestNativeConfigEntries,
  preferencesCall,
} = require('./rpc')

const MAX_PREFERENCES_RETRIES = 4
const PREFERENCES_RETRY_BASE_SECONDS = 0.08

function targetKey(target) {
  return target ? JSON.stringify([target.sessionID, target.serverId, target.directory, target.scopeKey]) : 'none'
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
  return {
    ...prefs,
    mcpServerGroups: layout.mcpServerGroups,
    mcpGroupPaths: layout.mcpGroupPaths,
    mcpGroupOrder: layout.mcpGroupOrder,
    mcpGroupAfterRow: layout.mcpGroupAfterRow,
    mcpRowOrder: layout.mcpRowOrder,
    groupUndo: layout.groupUndo,
  }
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
    targetKey: '',
  }
}

function createRuntime(ctx) {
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
  const changed = ctx.CreateSignal()
  const filterEditor = ctx.CreateEditor('')
  const groupSearchEditor = ctx.CreateEditor('')
  const presetNameEditor = ctx.CreateEditor('')
  const presetFilterEditor = ctx.CreateEditor('')
  const nativeStartupEditor = ctx.CreateEditor('')
  const nativeCatalogEditor = ctx.CreateEditor('')
  const nativeExecutionEditor = ctx.CreateEditor('')
  const warningsShown = new Set()
  let loadGeneration = 0
  let prefsGeneration = 0
  let bulkGeneration = 0
  let nativeGeneration = 0
  let nativeApplyRunning = false
  let nativeApplyPending
  let nativeTimeoutTimer
  let nativeSettingEditors = false
  let scopeFolderKey = ''
  let homeServer
  let initialized = false
  let localeRevision = 0

  const state = {
    target: undefined,
    preferenceScope: 'global',
    prefs: undefined,
    prefsLoading: false,
    prefsError: '',
    mcp: {
      items: [],
      loading: false,
      error: '',
      loadedKey: '',
      pending: new Set(),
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
    `${changed.Version()}:${filterEditor.Version()}:${groupSearchEditor.Version()}:${presetNameEditor.Version()}:${presetFilterEditor.Version()}:${nativeStartupEditor.Version()}:${nativeCatalogEditor.Version()}:${nativeExecutionEditor.Version()}:${localeRevision}:${I18n.Locale?.().id ?? 'en'}:${Theme.IsDark() ? 1 : 0}`

  function sameTarget(target) {
    return targetKey(state.target) === targetKey(target)
  }

  function serverTitleForGroup(serverKey) {
    const group = state.nativeConfig.groups?.find((candidate) => candidate.key === serverKey)

    return String(group?.name || serverKey)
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

      if (parsed.segments.join('/').length > MAX_GROUP_NAME_LENGTH)
        return { error: t('Group names can contain at most 64 characters.') }

      const stored = [parsed.root, ...parsed.segments].join('/')

      if (stored.length > MAX_GROUP_STORED_LENGTH) return { error: t('Group names can contain at most 64 characters.') }

      return { group: stored }
    }

    const lower = normalized.toLocaleLowerCase()

    if (lower === '@server' || lower.startsWith('@server/')) return { error: t('This group name is reserved.') }

    if (normalized.length > MAX_GROUP_NAME_LENGTH) return { error: t('Group names can contain at most 64 characters.') }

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
  async function preferenceRequest(target, method, input, layoutEdit = false) {
    const serverId = homeServer
    const local = !target && serverId && serverId !== 'local' && nativeTargetForServer('local')

    if (!local) return preferencesCall(Server, target, method, input, t)

    if (method === 'state') {
      const [prefs, layout] = await Promise.all([
        preferencesCall(Server, { serverId }, method, input, t),
        preferencesCall(Server, local, method, input, t),
      ])

      return withLayout(prefs, layout)
    }

    const result = await preferencesCall(Server, layoutEdit ? local : { serverId }, method, input, t)

    if (serverId !== homeServer || !state.prefs) throw new Error(t('Session or server changed. Try again.'))

    return layoutEdit ? withLayout(state.prefs, result) : withLayout(result, state.prefs)
  }

  function hasFolderTarget(target = state.target) {
    return Boolean(target?.directory && target.scopeKey && target.scopeKey !== 'global')
  }

  function contextFor(target = state.target) {
    return {
      sessionID: target?.sessionID,
      scopeKey: target?.scopeKey ?? 'global',
      preferenceScope: state.preferenceScope,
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

  function schedulePreferencesRetry(target, generation, attempt) {
    if (attempt >= MAX_PREFERENCES_RETRIES) return false

    const delay = PREFERENCES_RETRY_BASE_SECONDS * 2 ** attempt

    task.delay(delay, () => {
      if (generation !== loadGeneration || !sameTarget(target)) return

      task.spawn(() => loadAll(target, { preferencesAttempt: attempt + 1 }))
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

      return false
    } finally {
      state.settings.busy = false
      notify()
    }
  }

  async function saveDesiredState(target, server, enabled) {
    if (!state.prefs) throw new Error(t('Settings are still loading. Wait a moment and try again.'))

    if (!state.prefs.persistMcp || !sameTarget(target)) return

    const prefs = await preferenceRequest(target, 'setDesiredMcpState', {
      ...contextFor(target),
      scope: target.scopeKey || 'global',
      server,
      state: enabled ? 'enabled' : 'disabled',
    })

    if (sameTarget(target)) state.prefs = prefs
  }

  async function saveDesiredStates(target, states) {
    if (!state.prefs) throw new Error(t('Settings are still loading. Wait a moment and try again.'))

    if (!state.prefs.persistMcp || !sameTarget(target)) return

    const prefs = await preferenceRequest(target, 'setDesiredMcpStates', {
      ...contextFor(target),
      scope: target.scopeKey || 'global',
      states: JSON.stringify(states),
    })

    if (sameTarget(target)) state.prefs = prefs
  }

  async function loadMcpOnly(target, quiet = false) {
    if (!sameTarget(target)) return

    const generation = loadGeneration

    state.mcp.loading = true

    if (!quiet) notify()

    try {
      const items = normalizeMcpItems(await mcpList(Server, target))

      if (generation !== loadGeneration || !sameTarget(target)) return

      state.mcp.items = items
      state.mcp.loadedKey = targetKey(target)
      state.mcp.error = ''
    } catch (error) {
      if (generation === loadGeneration && sameTarget(target)) state.mcp.error = errorMessage(error)
    } finally {
      if (generation === loadGeneration && sameTarget(target)) {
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
    const group = state.nativeConfig.groups.find((item) => item.key === server)

    if (
      !target ||
      !canWrite() ||
      typeof group?.mcpApps !== 'boolean' ||
      typeof enabled !== 'boolean' ||
      group.mcpApps === enabled ||
      state.nativeConfig.loading
    )
      return false

    return settingsAction(async () => {
      const before = await readMcpApps(server)

      if (!canWrite() || !sameNativeTarget(target) || !state.nativeConfig.groups.includes(group)) return false

      if (before === undefined) throw new Error(t('MCP Apps status unavailable.'))

      if (before === group.mcpApps) {
        const saved = await Server.RequestAsync(
          'PATCH',
          '/api/experimental/config',
          { experimental: { mcp_apps: enabled } },
          { server },
        ).catch(() => {})

        if (!saved?.ok) throw new Error(t('Could not save MCP Apps on {{server}}.', { server: group.name }))
      }

      if (!sameNativeTarget(target)) return false

      const actual = await readMcpApps(server)

      if (!sameNativeTarget(target)) return false

      const current = state.nativeConfig.groups.find((item) => item.key === server)

      if (current) current.mcpApps = actual

      if (actual !== enabled)
        throw new Error(t('Could not verify MCP Apps on {{server}}. Check server overrides.', { server: group.name }))
    })
  }

  async function reloadMcpApps(server) {
    const target = nativeTargetForServer(server)
    const group = state.nativeConfig.groups.find((item) => item.key === server)

    if (!target || !canWrite() || typeof group?.mcpApps !== 'boolean') return false

    return settingsAction(async () => {
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Reload configuration on {{server}}?', { server: group.name }),
        body: t(
          'This reloads every open project on this server and cancels pending permission requests and forms. Running sessions continue at the next step.',
        ),
        confirmLabel: t('Reload configuration'),
        destructive: true,
      })

      if (
        !confirmed ||
        !canWrite() ||
        !sameNativeTarget(target) ||
        state.nativeConfig.groups.every(
          (item) => !(item.key === server && item.name === group.name && item.mcpApps === group.mcpApps),
        )
      )
        return false

      const response = await Server.RequestAsync('POST', '/api/location/reload', undefined, { server }).catch(() => {})

      if (!response?.ok) throw new Error(t('Could not reload configuration on {{server}}.', { server: group.name }))

      if (sameNativeTarget(target)) await loadNativeConfig(true)
    })
  }

  async function loadNativeGroup(info, generation) {
    const target = nativeServerTarget(info)
    const base = {
      key: info.key,
      name: info.name || info.key,
      label: info.label || '',
      isLocal: Boolean(info.isLocal),
    }

    try {
      const [entriesResult, itemsResult, flagResult] = await Promise.allSettled([
        requestNativeConfigEntries(Server, target),
        mcpList(Server, target),
        readMcpApps(info.key),
      ])

      if (generation !== nativeGeneration) return

      base.mcpApps = flagResult.status === 'fulfilled' ? flagResult.value : undefined

      if (entriesResult.status === 'rejected') throw entriesResult.reason

      const documents = extractNativeConfigEntries(entriesResult.value)
      const result = await nativeConfigCall(
        Server,
        target,
        'state',
        { sessionID: '', entries: JSON.stringify(documents) },
        true,
      )

      if (generation !== nativeGeneration) return

      if (!result || !Array.isArray(result.servers))
        throw new Error(t('Native MCP configuration response was invalid.'))

      const runtimeItems = itemsResult.status === 'fulfilled' ? normalizeMcpItems(itemsResult.value) : []
      const runtimeByName = new Map(runtimeItems.map((item) => [item.name, item]))
      const servers = result.servers.map((server) => ({
        ...server,
        ...(runtimeByName.has(server.name) && { runtime: runtimeByName.get(server.name) }),
      }))
      const known = new Set(servers.map((server) => server.name))

      for (const item of runtimeItems) {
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

      return {
        ...base,
        error: '',
        servers,
        warnings: Array.isArray(result.warnings) ? result.warnings.map(String) : [],
      }
    } catch (error) {
      if (generation !== nativeGeneration) return

      return { ...base, error: errorMessage(error), servers: [], warnings: [] }
    }
  }

  async function loadNativeConfig(quiet = false) {
    const generation = ++nativeGeneration
    const infos = Servers.List()

    if (infos.length === 0) {
      state.nativeConfig = { loading: false, error: '', groups: [] }

      if (!quiet) notify()

      return false
    }

    state.nativeConfig.loading = true
    state.nativeConfig.error = ''

    if (!quiet) notify()

    try {
      const groups = await Promise.all(infos.map((info) => loadNativeGroup(info, generation)))

      if (generation !== nativeGeneration) return false

      state.nativeConfig = { loading: false, error: '', groups: groups.filter(Boolean) }

      return true
    } catch (error) {
      if (generation === nativeGeneration) {
        state.nativeConfig = { loading: false, error: errorMessage(error), groups: [] }
      }

      return false
    } finally {
      if (generation === nativeGeneration) {
        state.nativeConfig.loading = false
        notify()
      }
    }
  }

  function refreshNativeConfig() {
    return loadNativeConfig(false)
  }

  function currentNativeTimeoutText() {
    return {
      startup: nativeStartupEditor.Text(),
      catalog: nativeCatalogEditor.Text(),
      execution: nativeExecutionEditor.Text(),
    }
  }

  function validateNativeDialog(dialog) {
    if (!dialog.draft || !dialog.original) return { patch: {}, changes: [], errors: [] }

    return nativeConfigValidation(
      dialog.original,
      dialog.draft,
      currentNativeTimeoutText(),
      dialog.explicit ?? dialog.original ?? {},
    )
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
    if (dialog.mode !== 'edit' || !dialog.draft || !dialog.original || !target) return

    nativeApplyPending = { dialog, target }

    if (nativeApplyRunning) return

    nativeApplyRunning = true
    task.spawn(async () => {
      try {
        while (nativeApplyPending) {
          const next = nativeApplyPending

          nativeApplyPending = undefined
          await applyNativeDialog(next.dialog, next.target)
        }
      } finally {
        nativeApplyRunning = false
      }
    })
  }

  function scheduleNativeTimeoutApply() {
    if (nativeSettingEditors) return

    clearNativeTimeoutTimer()
    nativeTimeoutTimer = setTimeout(() => {
      nativeTimeoutTimer = undefined
      queueNativeApply()
    }, 350)
  }

  function flushNativeTimeoutApply() {
    if (nativeSettingEditors) return

    clearNativeTimeoutTimer()
    queueNativeApply()
  }

  function flushNativePendingEdits() {
    clearNativeTimeoutTimer()

    const dialog = state.dialog.nativeConfig
    const target = nativeTargetForServer(dialog.serverKey)

    if (dialog.mode !== 'edit' || !dialog.draft || !dialog.original || !target) return

    const validation = validateNativeDialog(dialog)

    if (validation.errors.length === 0 && validation.changes.length > 0) queueNativeApply(dialog, target)
  }

  function openNativeConfig(serverKey, name) {
    const group = state.nativeConfig.groups.find((candidate) => candidate.key === serverKey)
    const server = group?.servers.find((candidate) => candidate.name === name)
    const target = nativeTargetForServer(serverKey)

    if (!group || !server?.editable || !canWrite() || !target) return

    const timeout = nativeTimeoutText(server.fields)
    const wasOpen = Dialog.IsOpen('mcp-deck-native-config')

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

    if (dialog.mode !== 'edit' || !dialog.draft) return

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

  function setNativeDialogError(dialog, target, error) {
    if (state.dialog.nativeConfig !== dialog || !sameNativeTarget(target)) return

    dialog.error = error
    notify()
  }

  function freshNativeServer(dialog) {
    const group = state.nativeConfig.groups?.find((candidate) => candidate.key === dialog.serverKey)

    if (!group || group.error) return

    const fresh = group.servers.find((server) => server.name === dialog.server)

    return fresh ? { group, fresh } : undefined
  }

  async function verifyFreshNativeDialog(dialog, target) {
    const loaded = await loadNativeConfig(true)

    if (!sameNativeTarget(target)) return

    if (!loaded) {
      setNativeDialogError(
        dialog,
        target,
        state.nativeConfig.error || t('Could not refresh native MCP configuration. Try again.'),
      )

      return
    }

    const current = freshNativeServer(dialog)

    if (
      !current ||
      !current.fresh.editable ||
      current.fresh.source !== dialog.source ||
      JSON.stringify(current.fresh.fields || {}) !== JSON.stringify(dialog.original || {})
    ) {
      setNativeDialogError(dialog, target, t('Native MCP configuration changed. Close and reopen this editor.'))

      return
    }

    return { fresh: current.fresh, signature: nativeConfigSignature(current.group.servers) }
  }

  async function waitForSavedNativeServer(dialog, target, previousSignature) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const refreshed = await loadNativeConfig(true)

      if (!sameNativeTarget(target)) return

      const current = freshNativeServer(dialog)

      if (refreshed && current && nativeConfigSignature(current.group.servers) !== previousSignature)
        return current.fresh

      if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 150))
    }

    return freshNativeServer(dialog)?.fresh
  }

  function applySavedNativeServer(dialog, target, fresh) {
    if (state.dialog.nativeConfig !== dialog || !sameNativeTarget(target)) return

    if (fresh) {
      dialog.original = structuredClone(fresh.fields || {})
      dialog.explicit = structuredClone(fresh.explicitFields || fresh.fields || {})
      dialog.type = fresh.type || dialog.type
    }

    dialog.error = ''
    notify()
  }

  async function applyNativeDialog(dialog, target) {
    if (dialog.mode !== 'edit' || !dialog.draft || !dialog.original || !sameNativeTarget(target)) return false

    if (!canWrite()) {
      setNativeDialogError(dialog, target, t('This OpenCode server does not allow configuration changes.'))

      return false
    }

    const validation = validateNativeDialog(dialog)

    if (validation.errors.length > 0) return false

    if (validation.changes.length === 0) {
      if (state.dialog.nativeConfig === dialog && dialog.error) {
        dialog.error = ''
        notify()
      }

      return true
    }

    try {
      const checked = await verifyFreshNativeDialog(dialog, target)

      if (!checked) return false

      const preview = await nativeConfigCall(Server, target, 'preview', {
        sessionID: '',
        path: dialog.source,
        server: dialog.server,
        changes: JSON.stringify(validation.patch),
      })

      if (typeof preview?.token !== 'string' || !preview.token)
        throw new Error(t('Native MCP configuration response was invalid.'))

      await nativeConfigCall(Server, target, 'save', {
        sessionID: '',
        token: preview.token,
      })

      const freshServer = await waitForSavedNativeServer(dialog, target, checked.signature)

      if (!sameNativeTarget(target)) return false

      if (state.target && state.target.serverId === target.serverId) await loadMcpOnly(state.target, true)

      applySavedNativeServer(dialog, target, freshServer)

      return true
    } catch (error) {
      setNativeDialogError(dialog, target, errorMessage(error))

      return false
    }
  }

  async function restoreDesired(generation, target, prefs, items, disabledOnly = false) {
    if (!prefs.persistMcp || !sameTarget(target) || state.mcp.mutating > 0) return

    const changes = []

    for (const item of items) {
      const desired = prefs.desiredMcpStates?.[item.name]

      if (disabledOnly && desired !== 'disabled') continue

      const action = mcpRestoreAction(item.status, desired)

      if (action) changes.push({ name: item.name, action })
    }

    if (changes.length === 0) return

    const failed = []

    await Promise.all(
      changes.map(async ({ name, action }) => {
        try {
          await changeServerRaw(target, name, action)
        } catch {
          if (sameTarget(target) && generation === loadGeneration) failed.push(name)
        }
      }),
    )

    if (generation !== loadGeneration || !sameTarget(target)) return

    if (failed.length > 0)
      Toast.Show({
        title: t('MCP preferences'),
        description: t('Could not restore: {{names}}', { names: failed.join(', ') }),
        variant: 'error',
      })

    await loadMcpOnly(target, true)
  }

  async function loadAll(target, options = {}) {
    const generation = ++loadGeneration
    const attempt = options.preferencesAttempt ?? 0

    prefsGeneration++
    state.prefsLoading = true
    state.prefsError = ''
    state.mcp.loading = Boolean(target)
    state.mcp.error = ''
    notify()

    const prefsPromise = preferenceRequest(target, 'state', contextFor(target))
    const mcpPromise = target ? mcpList(Server, target) : Promise.resolve([])
    const [prefsResult, mcpResult] = await Promise.allSettled([prefsPromise, mcpPromise])

    if (generation !== loadGeneration || !sameTarget(target)) return

    const retryingPreferences =
      prefsResult.status === 'rejected' && schedulePreferencesRetry(target, generation, attempt)

    state.prefsLoading = retryingPreferences

    if (prefsResult.status === 'fulfilled') {
      state.prefs = prefsResult.value
      showWarnings(prefsResult.value.warnings)
    } else if (!retryingPreferences) state.prefsError = errorMessage(prefsResult.reason)

    if (target) {
      state.mcp.loading = false

      if (mcpResult.status === 'fulfilled') {
        state.mcp.items = normalizeMcpItems(mcpResult.value)
        state.mcp.loadedKey = targetKey(target)
      } else state.mcp.error = errorMessage(mcpResult.reason)
    } else {
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.loading = false
    }

    notify()

    if (target && prefsResult.status === 'fulfilled' && mcpResult.status === 'fulfilled')
      await restoreDesired(generation, target, prefsResult.value, normalizeMcpItems(mcpResult.value))
  }

  async function refreshAll() {
    const target = state.target

    if (!target) {
      await Promise.all([loadAll(), loadNativeConfig(true)])

      return
    }

    await Promise.all([loadAll(target), loadNativeConfig(true)])
  }

  async function reloadFromFile() {
    return settingsAction(() => Promise.all([reloadPreferences(), loadNativeConfig(true)]))
  }

  async function reloadPreferences() {
    const target = state.target
    const generation = ++prefsGeneration

    state.prefsLoading = true
    state.prefsError = ''
    notify()
    try {
      const prefs = await preferenceRequest(target, 'state', contextFor(target))

      if (generation !== prefsGeneration || !sameTarget(target)) return

      state.prefs = prefs
      showWarnings(prefs.warnings)
    } catch (error) {
      if (generation === prefsGeneration && sameTarget(target)) state.prefsError = errorMessage(error)
    } finally {
      if (generation === prefsGeneration && sameTarget(target)) {
        state.prefsLoading = false
        notify()
      }
    }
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
      state.groupUndo = undefined
      state.hiddenGroup = undefined
      prefsGeneration++
      state.prefs = undefined
      state.prefsError = ''
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.error = ''
      state.mcp.loading = Boolean(next)
      state.mcp.pending = new Set()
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

    state.prefs = prefs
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

  async function changeServerRaw(target, name, action) {
    if (!sameTarget(target)) throw new Error(t('Session or server changed; retry the action.'))

    if (!canWrite()) throw new Error(t('This OpenCode server does not allow MCP connection changes.'))

    if (state.mcp.pending.has(name)) throw new Error(t('This MCP server is already changing.'))

    state.mcp.pending.add(name)
    state.mcp.mutating++
    state.mcp.actionErrors = Object.fromEntries(Object.entries(state.mcp.actionErrors).filter(([key]) => key !== name))
    notify()
    try {
      await mcpChange(Server, target, action, name)

      if (!sameTarget(target)) return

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
      if (sameTarget(target)) {
        state.mcp.actionErrors = {
          ...state.mcp.actionErrors,
          [name]: error instanceof Error ? error.message : String(error),
        }
      }

      throw error
    } finally {
      if (sameTarget(target)) {
        state.mcp.pending.delete(name)
        state.mcp.mutating = Math.max(0, state.mcp.mutating - 1)
        notify()
      }
    }
  }

  async function toggleServer(item) {
    const target = state.target
    const action = mcpToggleAction(item.status)

    if (!target || !action || state.mcp.mutating > 0 || state.mcp.pending.has(item.name) || !canWrite()) return

    if (!state.prefs) {
      showPreferencesUnavailable()

      return
    }

    try {
      await saveDesiredState(target, item.name, action === 'connect')
      await changeServerRaw(target, item.name, action)

      if (sameTarget(target)) await loadMcpOnly(target, true)
    } catch {
      if (sameTarget(target)) notify()
    }
  }

  async function runBulk(target, operation, changes) {
    if (!sameTarget(target) || state.mcp.mutating > 0 || !canWrite()) return false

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
          await changeServerRaw(target, change.name, change.action)
        } catch {
          if (sameTarget(target) && generation === bulkGeneration) {
            failed.push(change.name)
            retry.push(change)
          }
        } finally {
          if (sameTarget(target) && generation === bulkGeneration && state.mcp.bulk?.status === 'running') {
            state.mcp.bulk = { ...state.mcp.bulk, completed: state.mcp.bulk.completed + 1 }
            notify()
          }
        }
      }),
    )

    if (!sameTarget(target) || generation !== bulkGeneration) return false

    failed.sort((left, right) => left.localeCompare(right))
    state.mcp.retry = retry
    await loadMcpOnly(target, true)

    if (!sameTarget(target) || generation !== bulkGeneration) return false

    state.mcp.bulk = {
      ...operation,
      status: failed.length > 0 ? 'error' : 'ready',
      completed: changes.length,
      total: changes.length,
      failed,
    }
    notify()

    if (failed.length > 0) {
      let action

      if (operation.action === 'preset') action = t('apply {{preset}}', { preset: operation.preset })
      else if (operation.group)
        action = t(operation.action === 'connect' ? 'connect {{group}}' : 'disconnect {{group}}', {
          group: operation.group,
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

  async function toggleGroup(group, bucket) {
    const target = state.target
    const action = mcpGroupToggleAction(bucket)

    if (!target || !action || !canWrite() || state.mcp.mutating > 0 || state.mcp.bulk?.status === 'running') return

    if (!state.prefs) {
      showPreferencesUnavailable()

      return
    }

    try {
      const desired = Object.fromEntries(
        bucket.map((item) => [item.name, action === 'connect' ? 'enabled' : 'disabled']),
      )

      await saveDesiredStates(target, desired)

      if (!sameTarget(target)) return

      const changes = bucket
        .filter((item) => mcpToggleAction(item.status) === action)
        .map((item) => ({ name: item.name, action }))

      await runBulk(target, { action, group }, changes)
    } catch (error) {
      Toast.Show({ title: t('MCP Deck'), description: errorMessage(error), variant: 'error' })
    }
  }

  async function retryBulk() {
    const target = state.target
    const bulk = state.mcp.bulk

    if (!target || !bulk || bulk.status !== 'error' || state.mcp.retry.length === 0) return

    await runBulk(
      target,
      { action: bulk.action, ...(bulk.preset && { preset: bulk.preset }), ...(bulk.group && { group: bulk.group }) },
      [...state.mcp.retry],
    )
  }

  function openInfo(item) {
    state.dialog.info = {
      name: item.name,
      status: item.status,
      error: item.error || state.mcp.actionErrors[item.name] || '',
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
    if (!state.prefs?.mcpPresets?.[name]) return

    state.dialog.preset = {
      mode: 'preview',
      name,
      error: '',
      busy: false,
      targetKey: targetKey(state.target),
    }
    notify()
    task.spawn(() => refreshAll())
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

    const preset = state.prefs?.mcpPresets?.[dialog.name]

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

    dialog.busy = true
    dialog.error = ''
    notify()
    try {
      if (state.prefs?.persistMcp) {
        await saveDesiredStates(target, info.preset)

        if (!sameTarget(target)) throw new Error(t('Session or server changed; reopen the preview.'))
      }

      const completed = await runBulk(target, { action: 'preset', preset: dialog.name }, info.preview.changes)

      if (!sameTarget(target) || completed === false)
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
    scopeFolderKey = next === 'worktree' ? (state.target?.scopeKey ?? '') : ''
    state.settings.status = ''
    state.settings.statusError = false
    notify()
    task.spawn(() => reloadPreferences())
  }

  async function setPersistMcp(value) {
    const target = state.target

    await settingsAction(async () => {
      const prefs = await preferenceRequest(target, 'setPersistMcp', { ...contextFor(target), value })

      if (sameTarget(target)) state.prefs = prefs

      if (target && sameTarget(target) && prefs.persistMcp) await loadMcpOnly(target, true)
    })
  }

  async function clearMcpStates() {
    const target = state.target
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

      if (!sameTarget(target) || state.preferenceScope !== scope)
        throw new Error(t('Session or preference changed. Try again.'))

      const prefs = await preferenceRequest(target, 'clearMcpStates', contextFor(target))

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function savePresetFromCurrent() {
    await settingsAction(async () => {
      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error(t('Open a session and wait for MCP states to finish loading, then try again.'))

      const target = state.target
      const items = state.mcp.items
      const name = presetNameEditor.Text()
      const prefs = await preferenceRequest(target, 'savePreset', {
        ...contextFor(target),
        name,
        states: JSON.stringify(captureMcpPreset(items)),
      })

      if (!sameTarget(target)) return false

      state.prefs = prefs
      presetNameEditor.SetText('')

      return true
    })
  }

  async function renamePreset(current) {
    const target = state.target
    const before = state.prefs?.mcpPresets?.[current]

    if (!before) {
      state.settings.status = t('MCP preset no longer exists.')
      state.settings.statusError = true
      notify()

      return
    }

    await settingsAction(async () => {
      const original = state.prefs?.mcpPresets?.[current]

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

        if (trimmed.length > 64) {
          error = t('Preset names can contain at most 64 characters.')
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

      if (
        !sameTarget(target) ||
        JSON.stringify(before) !== JSON.stringify(state.prefs?.mcpPresets?.[current]) ||
        !state.prefs?.mcpPresets?.[current]
      )
        throw new Error(t('Preset or session changed. Try again.'))

      const prefs = await preferenceRequest(target, 'renamePreset', {
        ...contextFor(target),
        name: current,
        next,
      })

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function updatePreset(name) {
    await settingsAction(async () => {
      if (!state.prefs?.mcpPresets?.[name]) throw new Error(t('MCP preset no longer exists.'))

      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error(t('Open a session and wait for MCP states to finish loading, then try again.'))

      const target = state.target
      const before = state.prefs.mcpPresets[name]
      const states = captureMcpPreset(state.mcp.items)
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Update preset {{name}}?', { name }),
        body: t('Save the current connection states into this shared preset. Connections will not change.'),
        confirmLabel: t('Update preset'),
      })

      if (!confirmed) return false

      if (!sameTarget(target)) throw new Error(t('Preset or session changed. Review the action again.'))

      if (JSON.stringify(before) !== JSON.stringify(state.prefs?.mcpPresets?.[name]))
        throw new Error(t('Preset or session changed. Review the action again.'))

      if (
        !state.mcp.loadedKey ||
        state.mcp.loading ||
        state.mcp.error ||
        state.mcp.mutating > 0 ||
        JSON.stringify(states) !== JSON.stringify(captureMcpPreset(state.mcp.items))
      )
        throw new Error(t('MCP states changed. Refresh and review again.'))

      const prefs = await preferenceRequest(target, 'updatePreset', {
        ...contextFor(target),
        name,
        states: JSON.stringify(states),
      })

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function deletePreset(name) {
    await settingsAction(async () => {
      if (!state.prefs?.mcpPresets?.[name]) throw new Error(t('MCP preset no longer exists.'))

      const target = state.target
      const confirmed = await Dialog.ConfirmAsync({
        title: t('Delete preset {{name}}?', { name }),
        body: t('This deletes the shared preset and cannot be undone. Current connections will not change.'),
        confirmLabel: t('Delete preset'),
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameTarget(target) || !state.prefs?.mcpPresets?.[name])
        throw new Error(t('Preset or session changed. Try again.'))

      const prefs = await preferenceRequest(target, 'deletePreset', { ...contextFor(target), name })

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function changeGroups(target, method, input) {
    const prefs = await preferenceRequest(target, method, input, true)

    if (sameTarget(target)) {
      const token = prefs.groupUndo

      state.hiddenGroup = undefined
      state.groupUndo = token
      state.undoOpacity = 1

      if (token) {
        task.delay(9.6, () => {
          if (state.groupUndo !== token) return

          // Schedule the frames together so a slow render cannot extend the undo window.
          for (let frame = 1; frame <= 12; frame++) {
            task.delay(frame / 30, () => {
              if (state.groupUndo !== token) return

              state.undoOpacity = 1 - frame / 12

              if (frame === 12) state.groupUndo = undefined

              notify()
            })
          }
        })
      }
    }

    groupSync?.changed()

    return prefs
  }

  async function setGroup(serverKey, name, value, order, afterRow) {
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
    const key = serverKey === null ? name : mcpGroupPreferenceKey(serverKey, name)

    if (serverKey === null && !namedGroupDefaults(state.prefs?.mcpServerGroups).includes(name)) return false

    try {
      const prefs = await changeGroups(target, 'setGroup', {
        ...(order && { order: JSON.stringify(order) }),
        ...(afterRow && { afterRow }),
        ...contextFor(target),
        server: key,
        ...(group && { group }),
      })

      if (!sameTarget(target)) return false

      if (serverKey === null || serverKey === target?.serverId) applyPanelMembership(prefs, name)
      else state.prefs = prefs

      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error), variant: 'error' })

      return false
    }
  }

  function parentExistsForNewGroup(parent) {
    if (!parent) return true

    const parsed = parseServerGroupIdentity(parent)

    if (parsed && parsed.segments.length === 0) {
      const serverGroups = state.nativeConfig?.groups ?? []

      return (
        serverGroups.some((group) => group.key === parsed.serverKey) ||
        Servers.List().some((server) => server.key === parsed.serverKey)
      )
    }

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)

    return [...paths].some((path) => groupPathKey(path) === groupPathKey(parent))
  }

  function newGroupCandidate(parent, raw) {
    const name = raw.trim()

    if (!name) return { error: t('Enter a group name.') }

    if (name.includes('/')) return { error: t('Group names cannot contain /.') }

    if (name.length > MAX_GROUP_NAME_LENGTH) return { error: t('Group names can contain at most 64 characters.') }

    if (!parent && name.toLocaleLowerCase() === '@server') return { error: t('This group name is reserved.') }

    const fullPath = parent ? [parent, name].join('/') : name
    const parsedFull = parseServerGroupIdentity(fullPath)
    const displayFull = parsedFull ? parsedFull.segments.join('/') : fullPath

    if (displayFull.length > MAX_GROUP_NAME_LENGTH || fullPath.length > MAX_GROUP_STORED_LENGTH)
      return { error: t('Group names can contain at most 64 characters.') }

    const storedFull = normalizeGroupStorageValue(fullPath)

    if (!storedFull) return { error: t('This group name is reserved.') }

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)

    if ([...paths].some((path) => groupPathKey(path) === groupPathKey(storedFull)))
      return { error: t('A group with this name already exists.') }

    return { name, storedFull }
  }

  async function editLayout(method, input) {
    if (state.settings.busy) return false

    const target = state.target

    try {
      const prefs = await changeGroups(target, method, { ...contextFor(target), ...input })

      if (!sameTarget(target)) return false

      state.prefs = prefs
      state.hoveredGroup = ''
      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error), variant: 'error' })

      return false
    }
  }

  async function undoGroup() {
    const token = state.groupUndo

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

  function groupPromptTitle(parent, rename, assignment) {
    if (rename) return t('Rename {{group}}', { group: displayGroupPath(rename) })

    if (assignment) return t('New group for {{server}}', { server: assignment.name })

    return parent ? t('New group in {{group}}', { group: displayGroupPath(parent) }) : t('New MCP group')
  }

  async function promptNewGroup(parentPath = '', rename = '', assignment) {
    if (state.settings.busy) return false

    const target = state.target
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

    const title = groupPromptTitle(parent, rename, assignment)
    let initial = rename ? mcpGroupSegment(rename) : ''
    let error = ''

    for (;;) {
      const raw = await Dialog.PromptAsync({
        title,
        body: error || t('Group names are shared across all folders. Up to 64 characters.'),
        initial,
        placeholder: t('Group name'),
        confirmLabel: t('Save'),
      })

      if (raw === null || raw === undefined) return false

      if (assignment && !assignment.valid()) return false

      if (rename && raw.trim() === mcpGroupSegment(rename)) return false

      const candidate = newGroupCandidate(parent, raw)

      if (candidate.error) {
        error = candidate.error
        initial = raw
        continue
      }

      if (!sameTarget(target)) {
        Toast.Show({
          title: t('MCP groups'),
          description: t('Session or server changed. Try again.'),
          variant: 'error',
        })

        return false
      }

      try {
        if (rename) return editLayout('moveGroup', { group: rename, destination: candidate.storedFull })

        if (assignment) return selectGroup(assignment.serverKey, assignment.name, candidate.storedFull)

        const prefs = await changeGroups(target, 'createGroup', {
          ...contextFor(target),
          ...(parent && { parent }),
          name: candidate.name,
        })

        if (!sameTarget(target)) return false

        state.prefs = prefs
        state.hoveredGroup = parent
        notify()

        return true
      } catch (error_) {
        error = errorMessage(error_)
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

      for (const item of servers) rows.push({ serverKey: group.key, serverTitle: group.name, name: item.name })
    }

    if (state.target) {
      for (const item of state.mcp.items)
        rows.push({
          serverKey: state.target.serverId,
          serverTitle: serverTitleForGroup(state.target.serverId),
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

    const [serverKey, name] = parsed

    if (!serverKey || !name) return false

    if (targetServerKey && targetServerKey !== serverKey) return false

    const rawGroup = String(groupPath ?? '').trim()
    const value = normalizeGroupStorageValue(rawGroup, true)

    if (rawGroup && !value) return false

    const scope = parseServerGroupIdentity(value)

    if (scope && scope.serverKey !== serverKey) return false

    const group = scope?.root === value ? '' : value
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

    if (parentPath !== nextParent || anchors[source] !== anchors[targetPathName])
      return moveGroup(source, nextParent, targetPathName, placement === 'after')

    const paths = collectMcpGroupPaths(state.prefs?.mcpServerGroups, state.prefs?.mcpGroupPaths)
    const order = state.prefs?.mcpGroupOrder ?? {}

    if (!parentPath) {
      const roots = order[''] ?? []

      for (const root of roots) if (parseServerGroupIdentity(root)) paths.add(root)
      for (const info of Servers.List()) paths.add(serverGroupScopeKey(info.key))

      if (state.target) paths.add(serverGroupScopeKey(state.target.serverId))
    }

    const siblings = sortedChildSegments(paths, parentPath, order)
    const sourceSegment = mcpGroupSegment(source)
    const targetSegment = mcpGroupSegment(targetPathName)

    if (!siblings.includes(sourceSegment) || !siblings.includes(targetSegment)) return false

    const next = moveRelative(siblings, sourceSegment, targetSegment, placement)

    if (!next || next.every((key, index) => key === siblings[index])) return false

    const target = state.target

    try {
      const prefs = await changeGroups(target, 'setGroupOrder', {
        ...contextFor(target),
        parent: parentPath,
        order: JSON.stringify(next),
      })

      if (!sameTarget(target)) return false

      state.prefs = prefs
      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error), variant: 'error' })

      return false
    }
  }

  async function selectGroup(serverKey, name, value) {
    const scope = parseServerGroupIdentity(value)

    if (scope && scope.serverKey !== serverKey) return false

    return setGroup(serverKey, name, value)
  }

  async function editGroupDefaults() {
    const prefs = state.prefs
    const names = namedGroupDefaults(prefs?.mcpServerGroups).sort()

    if (names.length === 0 || !canWrite()) return false

    const name = await Dialog.SelectAsync({
      title: t('Saved group defaults'),
      body: t('These defaults apply by MCP name. Server-specific assignments take priority.'),
      placeholder: t('Search MCP'),
      options: names.map((key) => ({ value: key, label: key, description: prefs.mcpServerGroups[key] })),
    })

    if (!names.includes(name) || prefs !== state.prefs) return false

    return chooseMcpGroup(null, name)
  }

  async function chooseMcpGroup(serverKey, name) {
    const prefs = state.prefs
    const target = state.target
    const home = homeServer
    const valid = () =>
      prefs &&
      prefs === state.prefs &&
      sameTarget(target) &&
      (target || home === Servers.Current()) &&
      canWrite() &&
      !state.settings.busy &&
      !state.prefsLoading &&
      !state.mcp.mutating &&
      state.mcp.bulk?.status !== 'running'

    if (!valid()) return false

    const current = resolveMcpGroup(prefs.mcpServerGroups, serverKey, name)
    const paths = collectMcpGroupPaths(prefs.mcpServerGroups, prefs.mcpGroupPaths)
    const options = [
      serverKey === null
        ? { value: 'default', label: t('Clear group default') }
        : { value: 'default', label: serverTitleForGroup(serverKey), description: t('Server default group') },
    ]

    for (const path of [...paths].sort()) {
      const scope = parseServerGroupIdentity(path)

      if (scope && scope.serverKey !== serverKey) continue

      options.push({
        value: `path:${path}`,
        label: displayGroupPath(path),
        description: t(scope ? 'Server' : 'Shared group'),
      })
    }

    const value = current ? `path:${current}` : 'default'
    const choice = await Dialog.SelectAsync({
      title: t('Choose a group for {{name}}', { name }),
      placeholder: t('Search groups'),
      value,
      options: [...options, { value: 'new', label: t('New group…') }],
    })

    if (!choice || choice === value || !valid()) return false

    if (choice === 'new') return promptNewGroup('', '', { serverKey, name, valid })

    if (options.every((option) => option.value !== choice)) return false

    return selectGroup(serverKey, name, choice === 'default' ? '' : choice.slice('path:'.length))
  }

  async function deleteGroup(path) {
    const group = normalizeGroupStorageValue(path)

    if (!group) return false

    const target = state.target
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

    if (!sameTarget(target)) return false

    try {
      const prefs = await changeGroups(target, 'deleteGroup', {
        ...contextFor(target),
        group,
      })

      if (!sameTarget(target)) return false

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

      state.prefs = prefs
      state.collapsedGroups = (state.collapsedGroups ?? []).filter((key) => !prefixCheck(key))

      if (prefixCheck(state.hoveredGroup)) state.hoveredGroup = ''

      notify()

      return true
    } catch (error) {
      Toast.Show({ title: t('MCP groups'), description: errorMessage(error), variant: 'error' })

      return false
    }
  }

  function panelView() {
    const prefs = state.prefs
    const target = state.target
    const serverKey = target?.serverId ?? ''
    let defaultGroup = t('Ungrouped')

    if (target) {
      const info = Servers.List().find((entry) => entry.key === serverKey)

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
    groupSync?.peers.Changed.Connect(notify)
    groupSync?.ready.Changed.Connect(notify)
    groupSync?.times.Changed.Connect(notify)
    groupSync?.reasons.Changed.Connect(notify)
    groupSync?.revision.Changed.Connect(() => task.spawn(() => reloadPreferences()))
    watchGroupEvents(Servers, Server, (event) => {
      const owner = state.target?.serverId ?? nativeTargetForServer('local')?.serverId ?? homeServer

      if (event.serverId !== owner) return

      task.spawn(() => reloadPreferences())
    })
    Sessions.RoutedChanged.Connect(() => syncTarget())
    Sessions.Changed.Connect(() => syncTarget())
    Tabs.Changed.Connect(() => syncTarget())
    Servers.Changed.Connect(() => syncTarget())
    Servers.Changed.Connect(() => task.spawn(() => loadNativeConfig(true)))
    Server.Connected.Connect((connected) => {
      if (connected) task.spawn(() => refreshAll())
    })
    Server.OnEvent('mcp.status.changed').Connect((event) => {
      const target = state.target

      task.spawn(() => loadNativeConfig(true))

      if (target && event?.serverId === target.serverId && (!event.directory || event.directory === target.directory))
        task.spawn(async () => {
          await loadMcpOnly(target, true)

          if (!sameTarget(target) || state.mcp.mutating > 0 || !state.prefs?.persistMcp) return

          await restoreDesired(loadGeneration, target, state.prefs, state.mcp.items, true)
        })
    })
    Server.OnEvent('config.updated').Connect(() => {
      task.spawn(() => loadNativeConfig(true))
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
    presetSource: () => {
      if (state.prefsLoading || state.prefsError || !state.prefs) return

      const server = state.target?.serverId ?? homeServer

      if (!server) return

      return { server, presets: state.prefs.mcpPresets }
    },
    start,
    checkSettingsServer,
    syncTarget,
    refreshAll,
    reloadFromFile,
    reloadPreferences,
    toggleServer,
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
    reloadMcpApps,
    setPersistMcp,
    clearMcpStates,
    savePresetFromCurrent,
    renamePreset,
    updatePreset,
    deletePreset,
    selectGroup,
    chooseMcpGroup,
    editGroupDefaults,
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
    openNativeConfig,
    closeNativeConfig,
    nativeConfigDismissed,
    updateNativeDraft,
    nativeConfigDialogState,
  }
}

module.exports = { createRuntime }
