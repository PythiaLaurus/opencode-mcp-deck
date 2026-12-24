const {
  buildPanelView,
  captureMcpPreset,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpToggleAction,
  normalizeMcpItems,
} = require('./mcp-logic')
const {
  buildNativeDraft,
  nativeConfigEntries: extractNativeConfigEntries,
  nativeConfigSignature,
  nativeConfigValidation,
  nativeTimeoutText,
} = require('./native-config')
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

function emptyNativeDialog() {
  return {
    mode: 'closed',
    server: '',
    source: '',
    type: '',
    original: undefined,
    draft: undefined,
    preview: undefined,
    error: '',
    busy: false,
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
  const changed = ctx.CreateSignal()
  const filterEditor = ctx.CreateEditor('')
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
  let scopeFolderKey = ''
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
      favoritePending: new Set(),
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
      loadedKey: '',
      error: '',
      servers: [],
      warnings: [],
    },
    dialog: {
      info: { name: '', status: '', error: '' },
      preset: { mode: 'menu', name: '', error: '', busy: false, targetKey: '' },
      nativeConfig: emptyNativeDialog(),
    },
  }

  const notify = () => changed.Fire()
  const version = () =>
    `${changed.Version()}:${filterEditor.Version()}:${presetNameEditor.Version()}:${presetFilterEditor.Version()}:${nativeStartupEditor.Version()}:${nativeCatalogEditor.Version()}:${nativeExecutionEditor.Version()}:${localeRevision}:${I18n.Locale?.().id ?? 'en'}:${Theme.IsDark() ? 1 : 0}`

  function sameTarget(target) {
    return targetKey(state.target) === targetKey(target)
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
      Toast.Show({ title: t('MCP Deck configuration'), description: String(warning), variant: 'error' })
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

    const prefs = await preferencesCall(Server, target, 'setDesiredMcpState', {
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

    const prefs = await preferencesCall(Server, target, 'setDesiredMcpStates', {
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

  async function loadNativeConfig(quiet = false) {
    const target = state.target

    if (!target) {
      nativeGeneration++
      state.nativeConfig.loading = false
      state.nativeConfig.loadedKey = ''
      state.nativeConfig.error = ''
      state.nativeConfig.servers = []
      state.nativeConfig.warnings = []

      if (!quiet) notify()

      return false
    }

    const generation = ++nativeGeneration

    state.nativeConfig.loading = true
    state.nativeConfig.error = ''

    if (!quiet) notify()

    try {
      const entries = await requestNativeConfigEntries(Server, target)

      if (generation !== nativeGeneration || !sameTarget(target)) return false

      const documents = extractNativeConfigEntries(entries)
      const result = await nativeConfigCall(
        Server,
        target,
        'state',
        { sessionID: target.sessionID, entries: JSON.stringify(documents) },
        true,
      )

      if (generation !== nativeGeneration || !sameTarget(target)) return false

      if (!result || !Array.isArray(result.servers))
        throw new Error(t('Native MCP configuration response was invalid.'))

      state.nativeConfig.servers = result.servers
      state.nativeConfig.warnings = Array.isArray(result.warnings) ? result.warnings.map(String) : []
      state.nativeConfig.loadedKey = targetKey(target)
      state.nativeConfig.error = ''

      return true
    } catch (error) {
      if (generation === nativeGeneration && sameTarget(target)) state.nativeConfig.error = errorMessage(error)

      return false
    } finally {
      if (generation === nativeGeneration && sameTarget(target)) {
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

    return nativeConfigValidation(dialog.original, dialog.draft, currentNativeTimeoutText())
  }

  function openNativeConfig(name) {
    const target = state.target
    const server = state.nativeConfig.servers.find((candidate) => candidate.name === name)

    if (!target || !server?.editable || !canWrite()) return

    const timeout = nativeTimeoutText(server.fields)

    nativeStartupEditor.SetText(timeout.startup)
    nativeCatalogEditor.SetText(timeout.catalog)
    nativeExecutionEditor.SetText(timeout.execution)
    state.dialog.nativeConfig = {
      mode: 'edit',
      server: server.name,
      source: server.source ?? '',
      type: server.type,
      original: structuredClone(server.fields ?? {}),
      draft: buildNativeDraft(server.fields),
      preview: undefined,
      error: '',
      busy: false,
      targetKey: targetKey(target),
    }
    notify()
    Dialog.Open('mcp-deck-native-config')
  }

  function closeNativeConfig() {
    if (Dialog.IsOpen('mcp-deck-native-config')) Dialog.Close()

    state.dialog.nativeConfig = emptyNativeDialog()
    notify()
  }

  function updateNativeDraft(field, value) {
    const dialog = state.dialog.nativeConfig

    if (dialog.mode !== 'edit' || !dialog.draft) return

    if (!['disabled', 'codemode', 'pool', 'protocol'].includes(field)) return

    dialog.draft = { ...dialog.draft, [field]: value }
    dialog.error = ''
    notify()
  }

  function nativeConfigDialogState() {
    const dialog = state.dialog.nativeConfig

    if (dialog.mode === 'closed')
      return {
        dialog,
        blocked: t('Native MCP configuration is not open.'),
        validation: { patch: {}, changes: [], errors: [] },
      }

    const target = state.target

    if (!target || dialog.targetKey !== targetKey(target))
      return {
        dialog,
        blocked: t('Session or server changed; reopen the configuration editor.'),
        validation: { patch: {}, changes: [], errors: [] },
      }

    const validation = validateNativeDialog(dialog)

    if (dialog.mode === 'preview' && !dialog.preview)
      return {
        dialog,
        blocked: t('Native MCP configuration preview is unavailable. Go back and review again.'),
        validation,
      }

    return { dialog, blocked: '', validation }
  }

  async function previewNativeConfig() {
    const target = state.target
    const dialog = state.dialog.nativeConfig

    if (!target || dialog.mode !== 'edit' || dialog.busy || dialog.targetKey !== targetKey(target)) return

    if (!canWrite()) {
      dialog.error = t('This OpenCode server does not allow configuration changes.')
      notify()

      return
    }

    const validation = validateNativeDialog(dialog)

    if (validation.errors.length > 0) return

    if (validation.changes.length === 0) {
      dialog.error = t('Choose at least one setting to change.')
      notify()

      return
    }

    dialog.busy = true
    dialog.error = ''
    notify()
    try {
      const loaded = await loadNativeConfig(true)
      const fresh = state.nativeConfig.servers.find((server) => server.name === dialog.server)

      if (
        !loaded ||
        !fresh?.editable ||
        fresh.source !== dialog.source ||
        JSON.stringify(fresh.fields ?? {}) !== JSON.stringify(dialog.original ?? {})
      ) {
        dialog.busy = false
        dialog.error = loaded
          ? t('Native MCP configuration changed. Close and reopen this editor.')
          : state.nativeConfig.error || t('Could not refresh native MCP configuration. Try again.')
        notify()

        return
      }

      const result = await nativeConfigCall(Server, target, 'preview', {
        sessionID: target.sessionID,
        path: dialog.source,
        server: dialog.server,
        changes: JSON.stringify(validation.patch),
      })

      if (state.dialog.nativeConfig !== dialog || !sameTarget(target) || dialog.targetKey !== targetKey(target)) return

      if (typeof result?.token !== 'string' || !result.token)
        throw new Error(t('Native MCP configuration response was invalid.'))

      dialog.mode = 'preview'
      dialog.preview = {
        token: result.token,
        path: typeof result.path === 'string' && result.path ? result.path : dialog.source,
        changes: validation.changes,
      }
      dialog.busy = false
      dialog.error = ''
      notify()
    } catch (error) {
      if (state.dialog.nativeConfig === dialog && sameTarget(target)) {
        dialog.busy = false
        dialog.error = errorMessage(error)
        notify()
      }
    }
  }

  function nativeConfigBack() {
    const dialog = state.dialog.nativeConfig

    if (dialog.mode !== 'preview' || dialog.busy) return

    dialog.mode = 'edit'
    dialog.preview = undefined
    dialog.error = ''
    notify()
  }

  async function applyNativeConfigPreview() {
    const target = state.target
    const dialog = state.dialog.nativeConfig
    const preview = dialog.preview

    if (!target || dialog.mode !== 'preview' || !preview || dialog.busy || dialog.targetKey !== targetKey(target))
      return false

    if (!canWrite()) {
      dialog.error = t('This OpenCode server does not allow configuration changes.')
      notify()

      return false
    }

    dialog.busy = true
    dialog.error = ''
    notify()
    try {
      const loaded = await loadNativeConfig(true)
      const fresh = state.nativeConfig.servers.find((server) => server.name === dialog.server)

      if (
        !loaded ||
        !fresh?.editable ||
        fresh.source !== preview.path ||
        JSON.stringify(fresh.fields ?? {}) !== JSON.stringify(dialog.original ?? {})
      ) {
        dialog.busy = false
        dialog.error = loaded
          ? t('Native MCP configuration changed. Review the preview again.')
          : state.nativeConfig.error || t('Could not refresh native MCP configuration. Try again.')
        notify()

        return false
      }

      const previousSignature = nativeConfigSignature(state.nativeConfig.servers)

      await nativeConfigCall(Server, target, 'save', {
        sessionID: target.sessionID,
        token: preview.token,
      })

      if (state.dialog.nativeConfig !== dialog || !sameTarget(target) || dialog.targetKey !== targetKey(target))
        return false

      dialog.mode = 'closed'
      dialog.preview = undefined
      dialog.busy = false
      state.dialog.nativeConfig = emptyNativeDialog()
      Dialog.Close()
      notify()
      Toast.Show({
        title: t('Native MCP configuration'),
        description: t('Saved native MCP configuration for {{server}}. OpenCode will reload the file.', {
          server: dialog.server,
        }),
        variant: 'success',
      })

      for (let attempt = 0; attempt < 6; attempt++) {
        const refreshed = await loadNativeConfig(true)

        if (!sameTarget(target)) return false

        if (state.nativeConfig.error) break

        if (refreshed && nativeConfigSignature(state.nativeConfig.servers) !== previousSignature) break

        if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 150))
      }

      if (sameTarget(target)) await loadMcpOnly(target, true)

      return true
    } catch (error) {
      if (state.dialog.nativeConfig === dialog && sameTarget(target)) {
        dialog.busy = false
        dialog.error = errorMessage(error)
        notify()
      }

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

    const prefsPromise = preferencesCall(Server, target, 'state', contextFor(target))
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
      const prefs = await preferencesCall(Server, target, 'state', contextFor(target))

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

  function syncTarget(force = false) {
    const next = resolveTarget()
    const changedTarget = targetKey(next) !== targetKey(state.target)

    if (!changedTarget && !force) return

    state.target = next

    if (state.preferenceScope === 'worktree' && (!hasFolderTarget(next) || next.scopeKey !== scopeFolderKey)) {
      state.preferenceScope = 'global'
      scopeFolderKey = ''
    }

    if (changedTarget) {
      prefsGeneration++
      nativeGeneration++
      state.prefs = undefined
      state.prefsError = ''
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.error = ''
      state.mcp.loading = Boolean(next)
      state.mcp.pending = new Set()
      state.mcp.favoritePending = new Set()
      state.mcp.actionErrors = {}
      state.mcp.mutating = 0
      state.mcp.bulk = undefined
      state.mcp.retry = []
      state.settings.status = ''
      state.settings.statusError = false
      state.nativeConfig = {
        loading: Boolean(next),
        loadedKey: '',
        error: '',
        servers: [],
        warnings: [],
      }
      filterEditor.SetText('')
      bulkGeneration++

      if (Dialog.IsOpen('mcp-deck-presets')) Dialog.Close()

      if (Dialog.IsOpen('mcp-deck-info')) Dialog.Close()

      if (Dialog.IsOpen('mcp-deck-native-config')) Dialog.Close()

      state.dialog.preset = { mode: 'menu', name: '', error: '', busy: false, targetKey: '' }
      state.dialog.nativeConfig = emptyNativeDialog()
      notify()
    }

    void loadAll(next)
    void loadNativeConfig(true)
  }

  async function toggleFavorite(name) {
    const target = state.target

    if (!target || state.mcp.favoritePending.has(name)) return

    state.mcp.favoritePending = new Set([...state.mcp.favoritePending, name])
    notify()
    try {
      const prefs = await preferencesCall(Server, target, 'toggleFavorite', { ...contextFor(target), server: name })

      if (!sameTarget(target)) return

      state.prefs = prefs
      showWarnings(prefs.warnings)
    } catch (error) {
      Toast.Show({ title: t('MCP Deck'), description: errorMessage(error), variant: 'error' })
    } finally {
      if (state.mcp.favoritePending.has(name)) {
        const next = new Set(state.mcp.favoritePending)

        next.delete(name)
        state.mcp.favoritePending = next
        notify()
      }
    }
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
      const prefs = await preferencesCall(Server, target, 'setPersistMcp', { ...contextFor(target), value })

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

      const prefs = await preferencesCall(Server, target, 'clearMcpStates', contextFor(target))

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
      const prefs = await preferencesCall(Server, target, 'savePreset', {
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

      const prefs = await preferencesCall(Server, target, 'renamePreset', {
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

      const prefs = await preferencesCall(Server, target, 'updatePreset', {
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

      const prefs = await preferencesCall(Server, target, 'deletePreset', { ...contextFor(target), name })

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function setGroup(server, value) {
    const group = value.trim()

    if (group.length > 64) {
      Toast.Show({
        title: t('MCP groups'),
        description: t('Group names can contain at most 64 characters.'),
        variant: 'error',
      })

      return false
    }

    const target = state.target

    try {
      const prefs = await preferencesCall(Server, target, 'setGroup', {
        ...contextFor(target),
        server,
        ...(group && { group }),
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

  async function promptNewGroup(server) {
    if (state.settings.busy) return false

    const target = state.target
    let initial = ''
    let error = ''

    for (;;) {
      const raw = await Dialog.PromptAsync({
        title: t('New group for {{server}}', { server }),
        body: error || t('Group names are shared across all folders. Up to 64 characters.'),
        initial,
        placeholder: t('Group name'),
        confirmLabel: t('Save'),
      })

      if (raw === null || raw === undefined) return false

      const group = raw.trim()

      if (!group) {
        error = t('Enter a group name.')
        initial = raw
        continue
      }

      if (group.length > 64) {
        error = t('Group names can contain at most 64 characters.')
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
        const prefs = await preferencesCall(Server, target, 'setGroup', {
          ...contextFor(target),
          server,
          group,
        })

        if (!sameTarget(target)) return false

        state.prefs = prefs
        notify()

        return true
      } catch (error_) {
        Toast.Show({ title: t('MCP groups'), description: errorMessage(error_), variant: 'error' })

        return false
      }
    }
  }

  async function selectGroup(server, value) {
    return value === '__new__' ? promptNewGroup(server) : setGroup(server, value)
  }

  function panelView() {
    const prefs = state.prefs

    return buildPanelView({
      items: state.mcp.items,
      favorites: prefs?.favoriteMcpServers ?? [],
      groups: prefs?.mcpServerGroups ?? {},
      query: filterEditor.Text(),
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
    Sessions.RoutedChanged.Connect(() => syncTarget())
    Sessions.Changed.Connect(() => syncTarget())
    Tabs.Changed.Connect(() => syncTarget())
    Servers.Changed.Connect(() => syncTarget())
    Server.Connected.Connect((connected) => {
      if (connected) task.spawn(() => refreshAll())
    })
    Server.OnEvent('mcp.status.changed').Connect((event) => {
      const target = state.target

      if (target && event?.serverId === target.serverId && (!event.directory || event.directory === target.directory))
        task.spawn(async () => {
          await loadMcpOnly(target, true)

          if (!sameTarget(target) || state.mcp.mutating > 0 || !state.prefs?.persistMcp) return

          await restoreDesired(loadGeneration, target, state.prefs, state.mcp.items, true)
        })
    })
    Server.OnEvent('config.updated').Connect((event) => {
      const target = state.target

      if (target && event?.serverId === target.serverId && (!event.directory || event.directory === target.directory))
        task.spawn(() => loadNativeConfig(true))
    })
    syncTarget(true)
  }

  return {
    state,
    t,
    isCjk,
    editors: {
      filter: filterEditor,
      presetName: presetNameEditor,
      presetFilter: presetFilterEditor,
      nativeStartup: nativeStartupEditor,
      nativeCatalog: nativeCatalogEditor,
      nativeExecution: nativeExecutionEditor,
    },
    version,
    folderPath,
    folderName,
    scopeLabel,
    start,
    syncTarget,
    refreshAll,
    reloadFromFile,
    reloadPreferences,
    toggleFavorite,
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
    setPersistMcp,
    clearMcpStates,
    savePresetFromCurrent,
    renamePreset,
    updatePreset,
    deletePreset,
    selectGroup,
    panelView,
    openPanel,
    openSettings,
    closeDialog,
    canWrite,
    loadNativeConfig,
    refreshNativeConfig,
    openNativeConfig,
    closeNativeConfig,
    updateNativeDraft,
    nativeConfigDialogState,
    previewNativeConfig,
    nativeConfigBack,
    applyNativeConfigPreview,
  }
}

module.exports = { createRuntime }
