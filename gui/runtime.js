const {
  buildPanelView,
  captureMcpPreset,
  mcpGroupToggleAction,
  mcpPresetPreview,
  mcpRestoreAction,
  mcpToggleAction,
  normalizeMcpItems,
} = require('./mcp-logic')
const { errorMessage, mcpChange, mcpList, preferencesCall } = require('./rpc')

function targetKey(target) {
  return target ? JSON.stringify([target.sessionID, target.serverId, target.directory, target.scopeKey]) : 'none'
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
  const changed = ctx.CreateSignal()
  const filterEditor = ctx.CreateEditor('')
  const presetNameEditor = ctx.CreateEditor('')
  const presetFilterEditor = ctx.CreateEditor('')
  const limitEditor = ctx.CreateEditor('0')
  const warningsShown = new Set()
  let loadGeneration = 0
  let prefsGeneration = 0
  let bulkGeneration = 0
  let scopeFolderKey = ''
  let initialized = false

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
    panel: { showAllKey: undefined },
    settings: {
      busy: false,
      status: '',
      statusError: false,
      limitError: '',
      limitBusy: false,
    },
    dialog: {
      info: { name: '', status: '', error: '' },
      preset: { mode: 'menu', name: '', error: '', busy: false, targetKey: '' },
    },
  }

  const notify = () => changed.Fire()
  const version = () =>
    `${changed.Version()}:${filterEditor.Version()}:${presetNameEditor.Version()}:${presetFilterEditor.Version()}:${limitEditor.Version()}:${Theme.IsDark() ? 1 : 0}`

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
    if (scope === 'worktree' && hasFolderTarget()) return `This folder — ${folderName() || 'current folder'}`

    return 'All folders'
  }

  function syncLimitEditor(prefs = state.prefs) {
    limitEditor.SetText(String(prefs?.selectedItemLimit ?? 0))
  }

  function showWarnings(warnings) {
    const list = warnings ?? []

    for (const warning of list) {
      if (warningsShown.has(warning)) continue

      warningsShown.add(warning)
      Toast.Show({ title: 'MCP Deck configuration', description: String(warning), variant: 'error' })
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
      state.settings.status = error instanceof Error ? error.message : 'Settings could not be saved. Try again.'
      state.settings.statusError = true

      return false
    } finally {
      state.settings.busy = false
      notify()
    }
  }

  async function saveDesiredState(target, server, enabled) {
    if (!state.prefs?.persistMcp || !sameTarget(target)) return

    const prefs = await preferencesCall(Server, target, 'setDesiredMcpState', {
      ...contextFor(target),
      scope: target.scopeKey || 'global',
      server,
      state: enabled ? 'enabled' : 'disabled',
    })

    if (sameTarget(target)) state.prefs = prefs
  }

  async function saveDesiredStates(target, states) {
    if (!state.prefs?.persistMcp || !sameTarget(target)) return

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

  async function restoreDesired(generation, target, prefs, items) {
    if (!prefs.persistMcp || !sameTarget(target) || state.mcp.mutating > 0) return

    const changes = []

    for (const item of items) {
      const action = mcpRestoreAction(item.status, prefs.desiredMcpStates?.[item.name])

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
      Toast.Show({ title: 'MCP preferences', description: `Could not restore: ${failed.join(', ')}`, variant: 'error' })

    await loadMcpOnly(target, true)
  }

  async function loadAll(target) {
    const generation = ++loadGeneration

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

    state.prefsLoading = false

    if (prefsResult.status === 'fulfilled') {
      state.prefs = prefsResult.value
      showWarnings(prefsResult.value.warnings)
      syncLimitEditor(prefsResult.value)
    } else state.prefsError = errorMessage(prefsResult.reason)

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
      await loadAll()

      return
    }

    await loadAll(target)
  }

  async function reloadFromFile() {
    return settingsAction(() => reloadPreferences())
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
      syncLimitEditor(prefs)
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
      state.panel.showAllKey = undefined
      state.settings.status = ''
      state.settings.statusError = false
      state.settings.limitError = ''
      state.settings.limitBusy = false
      filterEditor.SetText('')
      bulkGeneration++

      if (Dialog.IsOpen('mcp-deck-presets')) Dialog.Close()

      if (Dialog.IsOpen('mcp-deck-info')) Dialog.Close()

      state.dialog.preset = { mode: 'menu', name: '', error: '', busy: false, targetKey: '' }
      notify()
    }

    void loadAll(next)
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
      Toast.Show({ title: 'MCP Deck', description: errorMessage(error), variant: 'error' })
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
    if (!sameTarget(target)) throw new Error('Session or server changed; retry the action.')

    if (!canWrite()) throw new Error('This OpenCode server does not allow MCP connection changes.')

    if (state.mcp.pending.has(name)) throw new Error('This MCP server is already changing.')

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
      let action = operation.action

      if (operation.group) action += ` ${operation.group}`

      if (operation.action === 'preset') action = `apply ${operation.preset}`

      Toast.Show({ title: 'MCP servers', description: `Could not ${action}: ${failed.join(', ')}`, variant: 'error' })
    }

    return true
  }

  async function toggleGroup(group, bucket) {
    const target = state.target
    const action = mcpGroupToggleAction(bucket)

    if (!target || !action || !canWrite() || state.mcp.mutating > 0 || state.mcp.bulk?.status === 'running') return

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
      Toast.Show({ title: 'MCP Deck', description: errorMessage(error), variant: 'error' })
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

    if (!state.target || !hasFolderTarget(state.target))
      return { dialog, blocked: 'Open a session to apply a preset.', preview: undefined }

    if (dialog.targetKey !== targetKey(state.target))
      return { dialog, blocked: 'Session or server changed; reopen the preview.', preview: undefined }

    const preset = state.prefs?.mcpPresets?.[dialog.name]

    if (!preset) return { dialog, blocked: 'Preset no longer exists.', preview: undefined }

    if (state.mcp.mutating > 0 || state.mcp.bulk?.status === 'running')
      return { dialog, blocked: 'Wait for the current MCP operation to finish.', preview: undefined }

    if (state.mcp.error)
      return {
        dialog,
        blocked: `Could not refresh MCP: ${state.mcp.error}. Retry to update the preview.`,
        preview: undefined,
      }

    if (!canWrite())
      return {
        dialog,
        blocked: 'This OpenCode server does not allow MCP connection changes.',
        preview: undefined,
      }

    if (state.mcp.loading || state.prefsLoading || state.mcp.loadedKey !== targetKey(state.target))
      return { dialog, blocked: 'Refreshing MCP states…', preview: undefined }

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

        if (!sameTarget(target)) throw new Error('Session or server changed; reopen the preview.')
      }

      const completed = await runBulk(target, { action: 'preset', preset: dialog.name }, info.preview.changes)

      if (!sameTarget(target) || completed === false)
        throw new Error('Session, server or MCP state changed; reopen the preview.')

      if (state.mcp.bulk?.status === 'error')
        throw new Error('Some servers could not change. Review the MCP section and retry the failed servers.')

      dialog.busy = false
      Dialog.Close()
      notify()
      Toast.Show({
        title: `Applied ${dialog.name}`,
        description: state.prefs?.persistMcp
          ? `Connections updated. Remembered for this folder: ${folderName() || folderPath()}.`
          : 'Connections updated. Nothing was remembered.',
        variant: 'success',
      })
    } catch (error) {
      dialog.busy = false
      dialog.error = error instanceof Error ? error.message : 'Could not apply this preset.'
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
    state.settings.limitError = ''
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

  async function setItemLimit(value) {
    if (state.settings.busy || state.settings.limitBusy) return false

    const raw = (value ?? limitEditor.Text()).trim()
    const target = state.target
    const scope = state.preferenceScope

    if (!/^\d+$/.test(raw)) {
      state.settings.limitError = 'Enter a whole number from 0 to 100000.'
      notify()

      return false
    }

    const limit = Number(raw)

    if (!Number.isSafeInteger(limit) || limit > 100_000) {
      state.settings.limitError = 'Enter a whole number from 0 to 100000.'
      notify()

      return false
    }

    if (state.prefs?.selectedItemLimit === limit) {
      const normalized = String(limit)
      const changedText = limitEditor.Text() !== normalized
      const hadError = Boolean(state.settings.limitError)

      state.settings.limitError = ''

      if (changedText) limitEditor.SetText(normalized)

      if (hadError || changedText) notify()

      return true
    }

    state.settings.limitBusy = true
    state.settings.limitError = ''
    const context = { ...contextFor(target), value: limit }

    try {
      const prefs = await preferencesCall(Server, target, 'setItemLimit', context)

      if (!sameTarget(target) || state.preferenceScope !== scope) return false

      state.prefs = prefs
      limitEditor.SetText(String(limit))
      notify()

      return true
    } catch (error) {
      if (sameTarget(target) && state.preferenceScope === scope) {
        state.settings.limitError = errorMessage(error)
        notify()
      }

      return false
    } finally {
      state.settings.limitBusy = false
    }
  }

  async function clearMcpStates() {
    const target = state.target
    const scope = state.preferenceScope
    const name = scopeLabel(scope)

    await settingsAction(async () => {
      const confirmed = await Dialog.ConfirmAsync({
        title: 'Clear remembered MCP states?',
        body: `This clears remembered choices for ${name}. Current connections will not change.`,
        confirmLabel: 'Clear',
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameTarget(target) || state.preferenceScope !== scope)
        throw new Error('Session or preference changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'clearMcpStates', contextFor(target))

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function savePresetFromCurrent() {
    await settingsAction(async () => {
      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error('Open a session and wait for MCP states to finish loading, then try again.')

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
      state.settings.status = 'MCP preset no longer exists.'
      state.settings.statusError = true
      notify()

      return
    }

    await settingsAction(async () => {
      const original = state.prefs?.mcpPresets?.[current]

      if (!original) throw new Error('MCP preset no longer exists.')

      let initial = current
      let error = ''
      let next = ''

      for (;;) {
        const value = await Dialog.PromptAsync({
          title: 'Rename MCP preset',
          body: error || 'Presets are shared across all folders.',
          initial,
          confirmLabel: 'Rename',
        })

        if (value === null || value === undefined) return false

        const trimmed = value.trim()

        if (!trimmed) {
          error = 'Enter a preset name.'
          initial = value
          continue
        }

        if (trimmed.length > 64) {
          error = 'Preset names can contain at most 64 characters.'
          initial = value
          continue
        }

        if (trimmed === current) return false

        const duplicate = Object.keys(state.prefs?.mcpPresets ?? {}).some(
          (name) => name !== current && name.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
        )

        if (duplicate) {
          error = 'A preset with this name already exists.'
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
        throw new Error('Preset or session changed. Try again.')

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
      if (!state.prefs?.mcpPresets?.[name]) throw new Error('MCP preset no longer exists.')

      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error('Open a session and wait for MCP states to finish loading, then try again.')

      const target = state.target
      const before = state.prefs.mcpPresets[name]
      const states = captureMcpPreset(state.mcp.items)
      const confirmed = await Dialog.ConfirmAsync({
        title: `Update preset ${name}?`,
        body: 'Save the current connection states into this shared preset. Connections will not change.',
        confirmLabel: 'Update preset',
      })

      if (!confirmed) return false

      if (!sameTarget(target)) throw new Error('Preset or session changed. Review the action again.')

      if (JSON.stringify(before) !== JSON.stringify(state.prefs?.mcpPresets?.[name]))
        throw new Error('Preset or session changed. Review the action again.')

      if (
        !state.mcp.loadedKey ||
        state.mcp.loading ||
        state.mcp.error ||
        state.mcp.mutating > 0 ||
        JSON.stringify(states) !== JSON.stringify(captureMcpPreset(state.mcp.items))
      )
        throw new Error('MCP states changed. Refresh and review again.')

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
      if (!state.prefs?.mcpPresets?.[name]) throw new Error('MCP preset no longer exists.')

      const target = state.target
      const confirmed = await Dialog.ConfirmAsync({
        title: `Delete preset ${name}?`,
        body: 'This deletes the shared preset and cannot be undone. Current connections will not change.',
        confirmLabel: 'Delete preset',
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameTarget(target) || !state.prefs?.mcpPresets?.[name])
        throw new Error('Preset or session changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'deletePreset', { ...contextFor(target), name })

      if (sameTarget(target)) state.prefs = prefs

      return true
    })
  }

  async function setGroup(server, value) {
    const group = value.trim()

    if (group.length > 64) {
      Toast.Show({
        title: 'MCP groups',
        description: 'Group names can contain at most 64 characters.',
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
      Toast.Show({ title: 'MCP groups', description: errorMessage(error), variant: 'error' })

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
        title: `New group for ${server}`,
        body: error || 'Group names are shared across all folders. Up to 64 characters.',
        initial,
        placeholder: 'Group name',
        confirmLabel: 'Save',
      })

      if (raw === null || raw === undefined) return false

      const group = raw.trim()

      if (!group) {
        error = 'Enter a group name.'
        initial = raw
        continue
      }

      if (group.length > 64) {
        error = 'Group names can contain at most 64 characters.'
        initial = raw
        continue
      }

      if (!sameTarget(target)) {
        Toast.Show({ title: 'MCP groups', description: 'Session or server changed. Try again.', variant: 'error' })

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
        Toast.Show({ title: 'MCP groups', description: errorMessage(error_), variant: 'error' })

        return false
      }
    }
  }

  async function selectGroup(server, value) {
    return value === '__new__' ? promptNewGroup(server) : setGroup(server, value)
  }

  function panelView() {
    const prefs = state.prefs
    const query = filterEditor.Text()
    const limit = prefs?.itemLimit ?? 0
    const showKey = `${targetKey(state.target)}:${JSON.stringify(prefs?.favoriteMcpServers ?? [])}:${JSON.stringify(prefs?.mcpServerGroups ?? {})}:${limit}:${query}`
    const expanded = state.panel.showAllKey === showKey

    return {
      showKey,
      expanded,
      ...buildPanelView({
        items: state.mcp.items,
        favorites: prefs?.favoriteMcpServers ?? [],
        groups: prefs?.mcpServerGroups ?? {},
        query,
        limit,
        expanded,
      }),
    }
  }

  function toggleShowAll(key) {
    state.panel.showAllKey = state.panel.showAllKey === key ? undefined : key
    notify()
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
    limitEditor.FocusChanged.Connect((focused) => {
      if (!focused) void setItemLimit(limitEditor.Text())
    })
    limitEditor.Submitted.Connect((value) => {
      void setItemLimit(value)
    })
    Sessions.RoutedChanged.Connect(() => syncTarget())
    Sessions.Changed.Connect(() => syncTarget())
    Tabs.Changed.Connect(() => syncTarget())
    Servers.Changed.Connect(() => syncTarget())
    Server.Connected.Connect((connected) => {
      if (connected) task.spawn(() => refreshAll())
    })
    Server.OnEvent('mcp.status.changed', { server: '*' }).Connect((event) => {
      const target = state.target

      if (target && event?.serverId === target.serverId && (!event.directory || event.directory === target.directory))
        task.spawn(() => loadMcpOnly(target, true))
    })
    syncTarget(true)
  }

  return {
    state,
    editors: {
      filter: filterEditor,
      presetName: presetNameEditor,
      presetFilter: presetFilterEditor,
      limit: limitEditor,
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
    setItemLimit,
    clearMcpStates,
    savePresetFromCurrent,
    renamePreset,
    updatePreset,
    deletePreset,
    selectGroup,
    panelView,
    toggleShowAll,
    openPanel,
    openSettings,
    closeDialog,
    canWrite,
  }
}

module.exports = { createRuntime }
