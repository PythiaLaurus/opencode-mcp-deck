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
  const newGroupEditor = ctx.CreateEditor('')
  const presetFilterEditor = ctx.CreateEditor('')
  const warningsShown = new Set()
  let loadGeneration = 0
  let bulkGeneration = 0
  let lastSession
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
      actionErrors: {},
      mutating: 0,
      bulk: undefined,
      retry: [],
    },
    panel: { showAllKey: undefined },
    settings: {
      groupDrafts: {},
      groupBusy: {},
      newGroupFor: undefined,
      busy: false,
      status: '',
    },
    dialog: {
      info: { name: '', status: '', error: '' },
      preset: { mode: 'menu', name: '', error: '', busy: false, targetKey: '' },
    },
  }

  const notify = () => changed.Fire()
  const version = () =>
    `${changed.Version()}:${filterEditor.Version()}:${presetNameEditor.Version()}:${newGroupEditor.Version()}:${presetFilterEditor.Version()}:${Theme.IsDark() ? 1 : 0}`

  function sameTarget(target) {
    return Boolean(target) && targetKey(state.target) === targetKey(target)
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

    if (session) {
      lastSession = { id: session.id, serverId: session.serverId, directory: session.directory }
    } else {
      const active = Tabs.List().find((tab) => tab.active && tab.kind === 'session' && tab.sessionId)

      if (active) {
        session = Sessions.Get(active.sessionId, active.server) ?? {
          id: active.sessionId,
          serverId: active.server,
          directory: active.directory,
        }
        lastSession = { id: session.id, serverId: session.serverId, directory: session.directory }
      } else if (lastSession) {
        const open = Sessions.Open().find(
          (item) => item.id === lastSession.id && item.serverId === lastSession.serverId,
        )

        if (open) session = open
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

  async function settingsAction(task, successMessage) {
    if (state.settings.busy) return false

    state.settings.busy = true
    state.settings.status = ''
    notify()
    try {
      const result = await task()

      if (result !== false && successMessage) state.settings.status = successMessage

      return result !== false
    } catch (error) {
      state.settings.status = error instanceof Error ? error.message : 'Settings could not be saved. Try again.'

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
    return settingsAction(() => reloadPreferences(), 'Private preferences reloaded.')
  }

  async function reloadPreferences() {
    const target = state.target
    const generation = loadGeneration

    state.prefsLoading = true
    state.prefsError = ''
    notify()
    try {
      const prefs = await preferencesCall(Server, target, 'state', contextFor(target))

      if (generation !== loadGeneration || !sameTarget(target)) return

      state.prefs = prefs
      showWarnings(prefs.warnings)
    } catch (error) {
      if (generation === loadGeneration && sameTarget(target)) state.prefsError = errorMessage(error)
    } finally {
      if (generation === loadGeneration && sameTarget(target)) {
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

    if (!next || (state.preferenceScope === 'worktree' && (!next.scopeKey || next.scopeKey === 'global')))
      state.preferenceScope = 'global'

    if (changedTarget) {
      state.mcp.items = []
      state.mcp.loadedKey = ''
      state.mcp.error = ''
      state.mcp.loading = Boolean(next)
      state.mcp.pending = new Set()
      state.mcp.actionErrors = {}
      state.mcp.mutating = 0
      state.mcp.bulk = undefined
      state.mcp.retry = []
      state.panel.showAllKey = undefined
      state.settings.groupDrafts = {}
      state.settings.groupBusy = {}
      state.settings.newGroupFor = undefined
      state.settings.status = ''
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

    try {
      const prefs = await preferencesCall(Server, target, 'toggleFavorite', { ...contextFor(target), server: name })

      if (!sameTarget(target)) return

      state.prefs = prefs
      showWarnings(prefs.warnings)
      notify()
    } catch (error) {
      Toast.Show({ title: 'MCP Deck', description: errorMessage(error), variant: 'error' })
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
    state.preferenceScope = value === 'worktree' && state.prefs?.canUseWorktreeScope ? 'worktree' : 'global'
    notify()
    task.spawn(() => reloadPreferences())
  }

  async function setPersistMcp(value) {
    await settingsAction(async () => {
      const target = state.target
      const prefs = await preferencesCall(Server, target, 'setPersistMcp', { ...contextFor(target), value })

      if (sameTarget(target)) state.prefs = prefs

      if (sameTarget(target) && prefs.persistMcp) await loadMcpOnly(target, true)
    })
  }

  async function promptItemLimit() {
    await settingsAction(async () => {
      const scope = state.preferenceScope
      const target = state.target
      const value = await Dialog.PromptAsync({
        title: 'MCP item limit',
        initial: String(state.prefs?.selectedItemLimit ?? 0),
        confirmLabel: 'Save',
      })

      if (value === null || value === undefined) return false

      if (!/^\d+$/.test(value.trim())) throw new Error('Enter a non-negative whole number (0 for All).')

      const limit = Number(value)

      if (!Number.isSafeInteger(limit) || limit > 100_000)
        throw new Error('Enter a non-negative whole number (0 for All).')

      if (!sameTarget(target) || state.preferenceScope !== scope)
        throw new Error('Preference scope or session changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'setItemLimit', { ...contextFor(target), value: limit })

      if (sameTarget(target)) state.prefs = prefs

      return true
    }, 'Item limit saved.')
  }

  async function clearMcpStates() {
    await settingsAction(async () => {
      const scope = state.preferenceScope
      const target = state.target
      const confirmed = await Dialog.ConfirmAsync({
        title: 'Clear remembered MCP states?',
        body: 'Forget desired states for this scope. Existing connections are unchanged.',
        confirmLabel: 'Clear',
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameTarget(target) || state.preferenceScope !== scope)
        throw new Error('Preference scope or session changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'clearMcpStates', contextFor(target))

      if (sameTarget(target)) state.prefs = prefs

      return true
    }, 'Preferences refreshed.')
  }

  async function savePresetFromCurrent() {
    await settingsAction(async () => {
      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error('Refresh MCP before saving a preset.')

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
    }, 'MCP preset saved.')
  }

  async function renamePreset(current) {
    await settingsAction(async () => {
      if (!state.prefs?.mcpPresets?.[current]) throw new Error('MCP preset no longer exists.')

      const target = state.target
      const before = state.prefs.mcpPresets[current]
      const next = await Dialog.PromptAsync({
        title: 'Rename MCP preset',
        initial: current,
        confirmLabel: 'Rename',
      })

      if (next === null || next === undefined || next === current || !next.trim()) return false

      if (
        !sameTarget(target) ||
        JSON.stringify(before) !== JSON.stringify(state.prefs?.mcpPresets?.[current]) ||
        !state.prefs?.mcpPresets?.[current]
      )
        throw new Error('Preset, scope or session changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'renamePreset', {
        ...contextFor(target),
        name: current,
        next,
      })

      if (sameTarget(target)) state.prefs = prefs

      return true
    }, 'Preset saved.')
  }

  async function updatePreset(name) {
    await settingsAction(async () => {
      if (!state.prefs?.mcpPresets?.[name]) throw new Error('MCP preset no longer exists.')

      if (!state.target || !state.mcp.loadedKey || state.mcp.loading || state.mcp.error || state.mcp.mutating > 0)
        throw new Error('MCP state changed or is unavailable. Refresh and review the update again.')

      const target = state.target
      const before = state.prefs.mcpPresets[name]
      const states = captureMcpPreset(state.mcp.items)
      const confirmed = await Dialog.ConfirmAsync({
        title: `Update preset ${name}?`,
        body: 'Replace this preset with the current observed MCP states. This does not apply it.',
        confirmLabel: 'Update preset',
      })

      if (!confirmed) return false

      if (!sameTarget(target)) throw new Error('Preset, scope or session changed. Review the action again.')

      if (JSON.stringify(before) !== JSON.stringify(state.prefs?.mcpPresets?.[name]))
        throw new Error('Preset, scope or session changed. Review the action again.')

      if (
        !state.mcp.loadedKey ||
        state.mcp.loading ||
        state.mcp.error ||
        state.mcp.mutating > 0 ||
        JSON.stringify(states) !== JSON.stringify(captureMcpPreset(state.mcp.items))
      )
        throw new Error('MCP state changed or is unavailable. Refresh and review the update again.')

      const prefs = await preferencesCall(Server, target, 'updatePreset', {
        ...contextFor(target),
        name,
        states: JSON.stringify(states),
      })

      if (sameTarget(target)) state.prefs = prefs

      return true
    }, 'Preset saved.')
  }

  async function deletePreset(name) {
    await settingsAction(async () => {
      if (!state.prefs?.mcpPresets?.[name]) throw new Error('MCP preset no longer exists.')

      const target = state.target
      const confirmed = await Dialog.ConfirmAsync({
        title: `Delete preset ${name}?`,
        body: 'Remove this private preset. Current connections stay unchanged.',
        confirmLabel: 'Delete preset',
        destructive: true,
      })

      if (!confirmed) return false

      if (!sameTarget(target) || !state.prefs?.mcpPresets?.[name])
        throw new Error('Preset, scope or session changed. Try again.')

      const prefs = await preferencesCall(Server, target, 'deletePreset', { ...contextFor(target), name })

      if (sameTarget(target)) state.prefs = prefs

      return true
    }, 'Preset saved.')
  }

  function groupDraft(server) {
    return state.settings.groupDrafts[server] ?? state.prefs?.mcpServerGroups?.[server] ?? ''
  }

  function setGroupDraft(server, value) {
    state.settings.groupDrafts = { ...state.settings.groupDrafts, [server]: value }
    state.settings.newGroupFor = undefined
    notify()
  }

  function startNewGroup(server) {
    newGroupEditor.SetText('')
    state.settings.newGroupFor = server
    state.settings.groupDrafts = { ...state.settings.groupDrafts, [server]: '' }
    notify()
  }

  function cancelGroupEdit(server) {
    const nextDrafts = { ...state.settings.groupDrafts }

    delete nextDrafts[server]
    state.settings.groupDrafts = nextDrafts

    if (state.settings.newGroupFor === server) state.settings.newGroupFor = undefined

    notify()
  }

  async function saveGroup(server) {
    await settingsAction(async () => {
      const target = state.target
      const creating = state.settings.newGroupFor === server
      const raw = creating ? newGroupEditor.Text() : groupDraft(server)
      const group = raw.trim() || undefined

      if (creating && !group) throw new Error('Enter a group name.')

      if (raw.trim().length > 64) throw new Error('Group names can contain at most 64 characters.')

      state.settings.groupBusy = { ...state.settings.groupBusy, [server]: true }
      notify()
      try {
        const prefs = await preferencesCall(Server, target, 'setGroup', {
          ...contextFor(target),
          server,
          ...(group && { group }),
        })

        if (sameTarget(target)) state.prefs = prefs

        const nextDrafts = { ...state.settings.groupDrafts }

        delete nextDrafts[server]
        state.settings.groupDrafts = nextDrafts

        if (state.settings.newGroupFor === server) state.settings.newGroupFor = undefined

        return true
      } finally {
        state.settings.groupBusy = { ...state.settings.groupBusy, [server]: false }
        notify()
      }
    }, 'MCP group saved.')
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
      newGroup: newGroupEditor,
      presetFilter: presetFilterEditor,
    },
    version,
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
    promptItemLimit,
    clearMcpStates,
    savePresetFromCurrent,
    renamePreset,
    updatePreset,
    deletePreset,
    groupDraft,
    setGroupDraft,
    startNewGroup,
    cancelGroupEdit,
    saveGroup,
    panelView,
    toggleShowAll,
    openPanel,
    openSettings,
    closeDialog,
    canWrite,
  }
}

module.exports = { createRuntime }
