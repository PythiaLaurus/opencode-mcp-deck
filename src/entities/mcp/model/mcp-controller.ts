import { createSignal } from 'solid-js'

import { type DesiredMcpStates, type McpPresets } from '../../../shared/config'
import { mcpPresetPreview } from '../../../shared/lib/preset-preview'
import { createRequestState, isAbortError, retryBackgroundRefresh } from '../../../shared/lib/request-state'

import { mcpGroupToggleAction } from './grouping'
import { mcpToggleAction } from './status'

import type { Notifications } from '../../../shared/lib/lifecycle'
import type { McpMutation, McpSource, McpTarget, McpItem as TuiSidebarMcpItem } from './source'

export type McpPreferencesAccess = {
  load(): Promise<void> | undefined
  desiredMcpState(scope: string, name: string): DesiredMcpStates[string] | undefined
  desiredMcpStates?(scope: string): DesiredMcpStates
  setDesiredMcpState(scope: string, name: string, state: DesiredMcpStates[string]): void
  setDesiredMcpStates?(scope: string, states: DesiredMcpStates): void
}

type McpAction = 'connect' | 'disconnect'

function unsupportedChange(action: McpAction) {
  return new Error(`This OpenCode server does not expose MCP ${action}.`)
}

function serverKey(current: McpTarget, name: string) {
  return JSON.stringify([current.key, name])
}

export type McpBulkState = {
  action: McpAction | 'preset'
  preset?: string
  group?: string
  status: 'idle' | 'running' | 'ready' | 'error'
  completed: number
  total: number
  failed: string[]
}

type McpChange = { name: string; action: McpAction }
type McpBulkOperation = { action: McpAction | 'preset'; preset?: string; group?: string }
type McpMutationRecord = { action: McpAction; promise: Promise<void>; cancel(): void }

const MAX_INACTIVE_TARGETS = 100
const MAX_INACTIVE_BYTES = 4 * 1024 * 1024

function omitKeys<Value>(values: Record<string, Value>, keys: ReadonlySet<string>) {
  let changed = false

  for (const key of keys) {
    if (Object.hasOwn(values, key)) {
      changed = true
      break
    }
  }

  if (!changed) return values

  const next = { ...values }

  for (const key of keys) delete next[key]

  return next
}

function estimateSnapshotBytes(items: readonly TuiSidebarMcpItem[]) {
  let bytes = 64

  for (const item of items) {
    bytes += 96 + (item.name.length + item.status.length + (item.title?.length ?? 0) + (item.error?.length ?? 0)) * 2
  }

  return bytes
}

function bulkDescription(operation: McpBulkOperation, action: McpAction) {
  if (operation.action === 'preset') return `apply ${operation.preset} MCP preset`

  if (operation.group) return `${action} ${operation.group} MCP group`

  return `${action} all MCP servers`
}

export function matchingMcpPreset(items: readonly TuiSidebarMcpItem[], presets: McpPresets) {
  if (items.length === 0) return

  return Object.keys(presets)
    .sort((left, right) => left.localeCompare(right))
    .find((name) => {
      const states = presets[name]

      return (
        Object.keys(states).length === items.length &&
        items.every(
          (item) =>
            (item.status === 'connected' && states[item.name] === 'enabled') ||
            (item.status === 'disabled' && states[item.name] === 'disabled'),
        )
      )
    })
}

function mcpRestoreAction(status: string, desired: DesiredMcpStates[string] | undefined): McpAction | undefined {
  if (desired === 'disabled') return mcpToggleAction(status) === 'disconnect' ? 'disconnect' : undefined

  if (desired !== 'enabled' || status === 'connected' || status === 'pending') return

  return mcpToggleAction(status) === 'connect' ||
    status === 'failed' ||
    status === 'needs_auth' ||
    status === 'needs_client_registration'
    ? 'connect'
    : undefined
}

export function createMcpModel(
  options: {
    target(): McpTarget
    source: McpSource
    cache: 'source' | 'model'
    change: McpMutation
    supportsChange?(current: McpTarget, action: McpAction): boolean
    signal?: AbortSignal
    notifications: Notifications
    maxInactiveTargets?: number
    maxInactiveBytes?: number
  },
  persist: () => boolean,
  preferences: McpPreferencesAccess,
) {
  const { source } = options
  const maxInactiveTargets = options.maxInactiveTargets ?? MAX_INACTIVE_TARGETS
  const maxInactiveBytes = options.maxInactiveBytes ?? MAX_INACTIVE_BYTES
  const [snapshots, setSnapshots] = createSignal<Record<string, readonly TuiSidebarMcpItem[]>>({})
  const [mutationCounts, setMutationCounts] = createSignal<Record<string, number>>({})
  const [bulkStates, setBulkStates] = createSignal<Record<string, McpBulkState>>({})
  const [selectedPresets, setSelectedPresets] = createSignal<Record<string, string>>({})
  const refreshing = new Map<string, Promise<readonly TuiSidebarMcpItem[]>>()
  const mutations = new Map<string, McpMutationRecord>()
  const mutationRetries = new Map<string, () => Promise<void>>()
  const activeBulk = new Map<string, number>()
  const bulkRetries = new Map<string, McpChange[]>()
  const selectedPresetStates = new Map<string, DesiredMcpStates>()
  const targetServerKeys = new Map<string, Set<string>>()
  const recentTargets = new Set<string>()
  const snapshotBytes = new Map<string, number>()
  const lifecycle = new AbortController()
  let isDisposed = Boolean(options.signal?.aborted)

  if (isDisposed) lifecycle.abort(options.signal?.reason)

  const requests = createRequestState(lifecycle.signal)
  const serverRequests = createRequestState(lifecycle.signal)
  let activation = 0
  let bulkSequence = 0
  let activeTarget: string | undefined
  let reconnectController: AbortController | undefined

  function cancelReconnect(reason?: unknown) {
    if (!reconnectController) return

    const active = reconnectController

    reconnectController = undefined
    active.abort(reason ?? new DOMException('Superseded', 'AbortError'))
  }

  function cancelTargetMutations(targetKey?: string) {
    if (!targetKey) {
      for (const pending of mutations.values()) pending.cancel()
      mutations.clear()

      return
    }

    const keys = targetServerKeys.get(targetKey)

    if (!keys) return

    for (const key of keys) mutations.get(key)?.cancel()
  }
  const canChange = (action: McpAction, current = target()) => options.supportsChange?.(current, action) !== false
  const requireChange = (action: McpAction, current: McpTarget) => {
    if (!canChange(action, current)) throw unsupportedChange(action)
  }

  function touchTarget(key: string) {
    if (isDisposed) return

    recentTargets.delete(key)
    recentTargets.add(key)
  }

  function trackServerKey(targetKey: string, key: string) {
    if (isDisposed) return

    let keys = targetServerKeys.get(targetKey)

    if (!keys) {
      keys = new Set()
      targetServerKeys.set(targetKey, keys)
    }

    keys.add(key)
  }

  function hasMutationRetry(targetKey: string) {
    if (mutationRetries.size === 0) return false

    const keys = targetServerKeys.get(targetKey)

    if (!keys) return false

    for (const key of keys) if (mutationRetries.has(key)) return true

    return false
  }

  function hasActiveServerRequest(targetKey: string) {
    const keys = targetServerKeys.get(targetKey)

    if (!keys) return false

    for (const key of keys) if (serverRequests.isActive(key)) return true

    return false
  }

  function isProtectedTarget(targetKey: string) {
    if (targetKey === activeTarget) return true

    if (refreshing.has(targetKey) || requests.isActive(targetKey)) return true

    if ((mutationCounts()[targetKey] ?? 0) > 0 || hasActiveServerRequest(targetKey)) return true

    if (activeBulk.has(targetKey)) return true

    const bulk = bulkStates()[targetKey]

    if (bulk?.status === 'running' || bulk?.status === 'error') return true

    if ((bulkRetries.get(targetKey)?.length ?? 0) > 0) return true

    return hasMutationRetry(targetKey)
  }

  function dropTargets(keys: readonly string[]) {
    if (keys.length === 0) return

    const removeSet = new Set(keys)
    const serverKeys: string[] = []

    for (const key of keys) {
      recentTargets.delete(key)
      snapshotBytes.delete(key)
      selectedPresetStates.delete(key)
      bulkRetries.delete(key)

      const servers = targetServerKeys.get(key)

      if (servers) {
        for (const server of servers) {
          serverKeys.push(server)
          mutationRetries.delete(server)
        }

        targetServerKeys.delete(key)
      }
    }

    requests.removeMany(keys)

    if (serverKeys.length > 0) serverRequests.removeMany(serverKeys)

    setSnapshots((values) => omitKeys(values, removeSet))
    setBulkStates((values) => omitKeys(values, removeSet))
    setSelectedPresets((values) => omitKeys(values, removeSet))
  }

  function pruneInactive() {
    if (isDisposed) return

    let inactiveCount = 0
    let inactiveBytes = 0
    const candidates: string[] = []

    for (const key of recentTargets) {
      if (isProtectedTarget(key)) continue

      inactiveCount += 1
      inactiveBytes += snapshotBytes.get(key) ?? 0
      candidates.push(key)
    }

    if (inactiveCount <= maxInactiveTargets && inactiveBytes <= maxInactiveBytes) return

    const evict: string[] = []

    for (const key of candidates) {
      if (inactiveCount <= maxInactiveTargets && inactiveBytes <= maxInactiveBytes) break

      evict.push(key)
      inactiveCount -= 1
      inactiveBytes -= snapshotBytes.get(key) ?? 0
    }

    dropTargets(evict)
  }

  function releaseTarget(targetKey: string) {
    if (isDisposed || isProtectedTarget(targetKey)) return false

    dropTargets([targetKey])

    return true
  }

  function dispose() {
    if (isDisposed) return

    isDisposed = true
    options.signal?.removeEventListener('abort', dispose)
    activeTarget = undefined
    activation += 1
    cancelReconnect(options.signal?.aborted ? options.signal.reason : new DOMException('Disposed', 'AbortError'))
    activeBulk.clear()
    refreshing.clear()
    cancelTargetMutations()
    mutationRetries.clear()
    bulkRetries.clear()
    selectedPresetStates.clear()
    targetServerKeys.clear()
    recentTargets.clear()
    snapshotBytes.clear()

    if (!lifecycle.signal.aborted)
      lifecycle.abort(options.signal?.aborted ? options.signal.reason : new DOMException('Disposed', 'AbortError'))

    requests.clear()
    serverRequests.clear()
    setSnapshots({})
    setMutationCounts({})
    setBulkStates({})
    setSelectedPresets({})
  }

  if (!isDisposed) options.signal?.addEventListener('abort', dispose, { once: true })

  function changeMutationCount(current: McpTarget, offset: number) {
    if (isDisposed) return

    setMutationCounts((values) => {
      const next = Math.max(0, (values[current.key] ?? 0) + offset)

      if (next === 0) {
        const copy = { ...values }

        delete copy[current.key]

        return copy
      }

      return { ...values, [current.key]: next }
    })
  }

  function setActive(current: McpTarget, preserveReconnect?: AbortController) {
    if (isDisposed || activeTarget === current.key) return

    const previous = activeTarget

    if (previous) {
      activeBulk.delete(previous)
      setBulkStates((values) => {
        const state = values[previous]

        if (!state || state.status !== 'running') return values

        return { ...values, [previous]: { ...state, status: 'idle' } }
      })
    }

    activation += 1

    if (!preserveReconnect || reconnectController !== preserveReconnect) cancelReconnect()

    if (previous) cancelTargetMutations(previous)

    requests.abortAll()
    serverRequests.abortAll()
    refreshing.clear()
    activeTarget = current.key

    if (previous) touchTarget(previous)

    touchTarget(current.key)
    pruneInactive()
  }

  function target(): McpTarget {
    return options.target()
  }

  function mutating(current?: McpTarget) {
    if (isDisposed) return false

    const resolved = current ?? target()

    return (mutationCounts()[resolved.key] ?? 0) > 0
  }

  function resetSelectedPreset(current: McpTarget) {
    if (isDisposed) return

    selectedPresetStates.delete(current.key)
    setSelectedPresets((values) => {
      const next = { ...values }

      delete next[current.key]

      return next
    })
  }

  function invalidatePresetOperation(current: McpTarget, name: string) {
    if (isDisposed) return

    const state = bulkStates()[current.key]

    if (state?.action !== 'preset' || state.preset !== name) return

    activeBulk.delete(current.key)
    bulkRetries.delete(current.key)
    setBulkStates((values) => ({
      ...values,
      [current.key]: { ...state, status: 'idle', completed: 0, total: 0, failed: [] },
    }))
    pruneInactive()
  }

  function reconcileSelectedPreset(current: McpTarget, items: readonly TuiSidebarMcpItem[]) {
    if (isDisposed) return

    const states = selectedPresetStates.get(current.key)
    const bulk = bulkStates()[current.key]

    if (!states || (bulk?.action === 'preset' && (bulk.status === 'running' || bulk.status === 'error'))) return

    const isChanged = items.some((item) => {
      const desired = states[item.name]

      if (!desired) return false

      return (item.status === 'connected' ? 'enabled' : 'disabled') !== desired
    })

    if (isChanged) resetSelectedPreset(current)
  }

  function clearBulkFailure(current: McpTarget, name: string) {
    if (isDisposed) return

    setBulkStates((values) => {
      const state = values[current.key]

      if (!state || state.status !== 'error' || !state.failed.includes(name)) return values

      const failed = state.failed.filter((candidate) => candidate !== name)
      const remaining = (bulkRetries.get(current.key) ?? []).filter((candidate) => candidate.name !== name)

      if (remaining.length > 0) bulkRetries.set(current.key, remaining)
      else bulkRetries.delete(current.key)

      return {
        ...values,
        [current.key]: { ...state, status: failed.length > 0 ? 'error' : 'ready', failed },
      }
    })
  }

  function list(current?: McpTarget) {
    if (isDisposed) return []

    const resolved = current ?? target()

    return options.cache === 'source' ? source.list(resolved) : (snapshots()[resolved.key] ?? source.list(resolved))
  }

  async function refresh(current?: McpTarget, force = false): Promise<readonly TuiSidebarMcpItem[]> {
    if (isDisposed) return []

    const resolved = current ?? target()
    const pending = refreshing.get(resolved.key)

    if (pending && !force) return pending

    const hasData =
      options.cache === 'source'
        ? Boolean(requests.state(resolved.key).lastSuccessfulAt) || source.list(resolved).length > 0
        : Object.hasOwn(snapshots(), resolved.key)
    const requestState = requests.start(resolved.key, 'refresh MCP servers', hasData, force)

    if (!requestState) return pending ?? []

    touchTarget(resolved.key)
    const request = source
      .refresh(resolved, force, requestState.signal)
      .then((items) => {
        if (isDisposed || !requestState.isCurrent()) return items

        if (options.cache === 'model') {
          snapshotBytes.set(resolved.key, estimateSnapshotBytes(items))
          setSnapshots((value) => ({ ...value, [resolved.key]: items }))
        }

        reconcileSelectedPreset(resolved, items)
        touchTarget(resolved.key)
        requestState.succeed()

        return items
      })
      .catch((error) => {
        if (!isDisposed) requestState.fail(error)

        throw error
      })
      .finally(() => {
        requestState.finish()

        if (refreshing.get(resolved.key) === request) refreshing.delete(resolved.key)

        pruneInactive()
      })

    refreshing.set(resolved.key, request)

    return request
  }

  async function changeServer(
    current: McpTarget,
    name: string,
    action: McpAction,
    operation = `${action} MCP server`,
    refreshAfter = true,
  ) {
    if (isDisposed) return

    requireChange(action, current)
    const key = serverKey(current, name)
    const pending = mutations.get(key)

    if (pending) {
      if (action !== 'disconnect' || pending.action !== 'connect') return pending.promise

      pending.cancel()
    }

    const requestState = serverRequests.start(key, operation, false)

    if (!requestState) return mutations.get(key)?.promise

    touchTarget(current.key)
    trackServerKey(current.key, key)
    changeMutationCount(current, 1)
    let released = false
    const releaseMutation = () => {
      if (released) return

      released = true
      changeMutationCount(current, -1)
    }
    const request = options
      .change(current, name, action, requestState.signal)
      .then(() => {
        if (isDisposed || mutations.get(key)?.promise !== request) return

        requestState.succeed()
        mutationRetries.delete(key)
        clearBulkFailure(current, name)
      })
      .catch((error) => {
        if (!isDisposed && mutations.get(key)?.promise === request) {
          requestState.fail(error)

          if (!requestState.signal.aborted && !isAbortError(error)) {
            mutationRetries.set(key, () => changeServer(current, name, action, operation))
          }
        }

        throw error
      })
      .finally(() => {
        requestState.finish()
        releaseMutation()

        if (mutations.get(key)?.promise === request) mutations.delete(key)

        pruneInactive()
      })
    const cancel = () => {
      const active = mutations.get(key)

      if (!active || active.promise !== request) return

      mutations.delete(key)
      serverRequests.abort(key)
      releaseMutation()
    }

    mutations.set(key, { action, promise: request, cancel })
    await request

    if (
      refreshAfter &&
      !isDisposed &&
      !requestState.signal.aborted &&
      (activeTarget === undefined || activeTarget === current.key)
    )
      await refresh(current, true)
  }

  function save(current: McpTarget, name: string, disabled: boolean) {
    if (isDisposed || !persist()) return

    preferences.setDesiredMcpState(current.scope, name, disabled ? 'disabled' : 'enabled')
  }

  async function toggle(name: string) {
    if (isDisposed) return

    const current = target()
    const item = list(current).find((candidate) => candidate.name === name)
    const action = item && mcpToggleAction(item.status)
    const pending = mutations.get(serverKey(current, name))

    if (!action || (pending && !(action === 'disconnect' && pending.action === 'connect'))) return

    requireChange(action, current)
    activation += 1
    resetSelectedPreset(current)
    save(current, name, action === 'disconnect')
    await changeServer(current, name, action)
  }

  async function activateTarget(resolved: McpTarget, preserveReconnect?: AbortController) {
    if (isDisposed || target().key !== resolved.key) return

    if (!preserveReconnect || reconnectController !== preserveReconnect) cancelReconnect()

    setActive(resolved, preserveReconnect)
    const generation = ++activation
    const hydration = preferences.load()

    if (!hydration) return

    await hydration

    if (isDisposed || generation !== activation || target().key !== resolved.key) return

    const items = await refresh(resolved, true)

    if (isDisposed || !persist() || generation !== activation || target().key !== resolved.key) return

    const desiredByName = preferences.desiredMcpStates?.(resolved.scope)
    const results = await Promise.allSettled(
      items.map(async (item) => {
        if (isDisposed || !persist() || generation !== activation || target().key !== resolved.key) return

        let desired: DesiredMcpStates[string] | undefined

        if (desiredByName) desired = Object.hasOwn(desiredByName, item.name) ? desiredByName[item.name] : undefined
        else desired = preferences.desiredMcpState(resolved.scope, item.name)

        const action = mcpRestoreAction(item.status, desired)

        if (!action || !canChange(action, resolved)) return

        await changeServer(resolved, item.name, action, 'restore MCP preference', false)
      }),
    )
    const failed =
      isDisposed || lifecycle.signal.aborted
        ? []
        : results.flatMap((result, index) =>
            result.status === 'rejected' && !isAbortError(result.reason) ? [items[index].name] : [],
          )

    if (!isDisposed && failed.length > 0 && generation === activation && target().key === resolved.key) {
      options.notifications.show({
        variant: 'warning',
        title: 'MCP preferences',
        message: `Could not restore: ${failed.join(', ')}`,
      })
    }

    if (!isDisposed && generation === activation && target().key === resolved.key) await refresh(resolved, true)
  }

  function activate(current?: McpTarget) {
    if (isDisposed) return Promise.resolve()

    return activateTarget(current ?? target())
  }

  function reconnect(current?: McpTarget) {
    if (isDisposed) return Promise.resolve()

    const resolved = current ?? target()

    if (target().key !== resolved.key) return Promise.resolve()

    cancelReconnect()
    const attempt = new AbortController()

    reconnectController = attempt
    const onDisposeAbort = () => attempt.abort(lifecycle.signal.reason)

    lifecycle.signal.addEventListener('abort', onDisposeAbort, { once: true })

    return retryBackgroundRefresh(() => activateTarget(resolved, attempt), { signal: attempt.signal }).finally(() => {
      lifecycle.signal.removeEventListener('abort', onDisposeAbort)

      if (reconnectController === attempt) reconnectController = undefined
    })
  }

  function bulkState(current?: McpTarget): McpBulkState {
    if (isDisposed) {
      return {
        action: 'connect',
        status: 'idle',
        completed: 0,
        total: 0,
        failed: [],
      }
    }

    const resolved = current ?? target()

    return (
      bulkStates()[resolved.key] ?? {
        action: 'connect',
        status: 'idle',
        completed: 0,
        total: 0,
        failed: [],
      }
    )
  }

  async function changeMany(operation: McpBulkOperation, changes: McpChange[], current?: McpTarget) {
    if (isDisposed) return

    const resolved = current ?? target()

    if (mutating(resolved)) return

    setActive(resolved)
    const generation = ++bulkSequence

    activeBulk.set(resolved.key, generation)
    touchTarget(resolved.key)
    setBulkStates((values) => ({
      ...values,
      [resolved.key]: { ...operation, status: 'running', completed: 0, total: changes.length, failed: [] },
    }))

    if (changes.length === 0) {
      activeBulk.delete(resolved.key)
      bulkRetries.delete(resolved.key)
      setBulkStates((values) => ({
        ...values,
        [resolved.key]: { ...operation, status: 'ready', completed: 0, total: 0, failed: [] },
      }))

      return
    }

    const failed: string[] = []
    const retry: McpChange[] = []

    try {
      await Promise.all(
        changes.map(async ({ name, action }) => {
          try {
            if (isDisposed || activeBulk.get(resolved.key) !== generation) return

            requireChange(action, resolved)

            if (operation.action !== 'preset') save(resolved, name, action === 'disconnect')

            await changeServer(resolved, name, action, bulkDescription(operation, action), false)
          } catch (error) {
            if (!isDisposed && !isAbortError(error)) {
              failed.push(name)
              retry.push({ name, action })
            }
          } finally {
            setBulkStates((values) => {
              if (isDisposed || activeBulk.get(resolved.key) !== generation) return values

              const state = values[resolved.key]

              if (!state || state.action !== operation.action) return values

              return { ...values, [resolved.key]: { ...state, completed: state.completed + 1 } }
            })
          }
        }),
      )

      if (isDisposed || activeBulk.get(resolved.key) !== generation) return

      if (retry.length > 0) bulkRetries.set(resolved.key, retry)
      else bulkRetries.delete(resolved.key)

      if (activeTarget === resolved.key) await refresh(resolved, true).catch(() => {})

      if (isDisposed || activeBulk.get(resolved.key) !== generation) return

      failed.sort((left, right) => left.localeCompare(right))
      setBulkStates((values) => ({
        ...values,
        [resolved.key]: {
          ...operation,
          status: failed.length > 0 ? 'error' : 'ready',
          completed: changes.length,
          total: changes.length,
          failed,
        },
      }))

      if (!isDisposed && failed.length > 0 && activeTarget === resolved.key) {
        let action = operation.action === 'preset' ? `apply ${operation.preset}` : operation.action

        if (operation.group) action += ` ${operation.group}`

        options.notifications.show({
          variant: 'warning',
          title: 'MCP servers',
          message: `Could not ${action}: ${failed.join(', ')}`,
        })
      }
    } finally {
      if (activeBulk.get(resolved.key) === generation) activeBulk.delete(resolved.key)

      pruneInactive()
    }
  }

  return {
    list,
    refresh,
    reconnect,
    activate,
    deactivate(current: McpTarget) {
      if (isDisposed || activeTarget !== current.key) return

      activeTarget = undefined
      activation += 1
      cancelReconnect()
      cancelTargetMutations(current.key)
      activeBulk.delete(current.key)
      setBulkStates((values) => {
        const state = values[current.key]

        if (!state || state.status !== 'running') return values

        return { ...values, [current.key]: { ...state, status: 'idle' } }
      })
      requests.abortAll()
      serverRequests.abortAll()
      refreshing.clear()
      touchTarget(current.key)
      pruneInactive()
    },
    reconcilePreset(current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      reconcileSelectedPreset(resolved, list(resolved))
    },
    releaseTarget,
    dispose,
    target,
    toggle,
    canChange,
    persist,
    state(current?: McpTarget) {
      if (isDisposed) return requests.state('')

      return requests.state((current ?? target()).key)
    },
    retry(current?: McpTarget) {
      if (isDisposed) return Promise.resolve([])

      return refresh(current ?? target(), true)
    },
    serverState(name: string, current?: McpTarget) {
      if (isDisposed) return serverRequests.state('')

      return serverRequests.state(serverKey(current ?? target(), name))
    },
    retryServer(name: string, current?: McpTarget) {
      if (isDisposed) return

      return mutationRetries.get(serverKey(current ?? target(), name))?.()
    },
    mutating,
    bulkState,
    selectedPreset(current?: McpTarget) {
      if (isDisposed) return

      return selectedPresets()[(current ?? target()).key]
    },
    capturePreset(current?: McpTarget): DesiredMcpStates {
      if (isDisposed) return {}

      return Object.fromEntries(
        list(current ?? target()).map((item) => [item.name, item.status === 'connected' ? 'enabled' : 'disabled']),
      ) as DesiredMcpStates
    },
    applyPreset(name: string, states: Record<string, 'enabled' | 'disabled'>, current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      if (mutating(resolved)) return

      if (source.internal)
        states = Object.fromEntries(Object.entries(states).filter(([key]) => !source.internal?.(resolved, key)))

      const { changes } = mcpPresetPreview(list(resolved), states)

      const unsupported = changes.find(({ action }) => !canChange(action, resolved))

      if (unsupported) return Promise.reject(unsupportedChange(unsupported.action))

      if (persist()) {
        if (preferences.setDesiredMcpStates) preferences.setDesiredMcpStates(resolved.scope, states)
        else {
          for (const [server, state] of Object.entries(states)) {
            preferences.setDesiredMcpState(resolved.scope, server, state)
          }
        }
      }

      setSelectedPresets((values) => ({ ...values, [resolved.key]: name }))
      selectedPresetStates.set(resolved.key, { ...states })

      return changeMany({ action: 'preset', preset: name }, changes, resolved)
    },
    updateSelectedPreset(name: string, current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      invalidatePresetOperation(resolved, name)

      if (selectedPresets()[resolved.key] === name) resetSelectedPreset(resolved)
    },
    renameSelectedPreset(previous: string, current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      invalidatePresetOperation(resolved, previous)

      if (selectedPresets()[resolved.key] === previous) resetSelectedPreset(resolved)
    },
    clearSelectedPreset(name: string, current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      invalidatePresetOperation(resolved, name)

      if (selectedPresets()[resolved.key] === name) resetSelectedPreset(resolved)
    },
    connectAll(current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      if (mutating(resolved) || !canChange('connect', resolved)) return

      resetSelectedPreset(resolved)

      return changeMany(
        { action: 'connect' },
        list(resolved)
          .filter((item) => mcpToggleAction(item.status) === 'connect')
          .map((item) => ({ name: item.name, action: 'connect' })),
        resolved,
      )
    },
    disconnectAll(current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      if (mutating(resolved) || !canChange('disconnect', resolved)) return

      resetSelectedPreset(resolved)

      return changeMany(
        { action: 'disconnect' },
        list(resolved)
          .filter((item) => mcpToggleAction(item.status) === 'disconnect')
          .map((item) => ({ name: item.name, action: 'disconnect' })),
        resolved,
      )
    },
    toggleGroup(group: string, names: readonly string[], current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()

      if (target().key !== resolved.key || mutating(resolved) || bulkState(resolved).status === 'running') return

      const selected = new Set(names)
      const items = list(resolved).filter((item) => selected.has(item.name))
      const action = mcpGroupToggleAction(items)

      if (!action || !canChange(action, resolved)) return

      resetSelectedPreset(resolved)

      if (action === 'connect') {
        for (const item of items) if (mcpToggleAction(item.status) === 'disconnect') save(resolved, item.name, false)
      }

      return changeMany(
        { action, group },
        items.filter((item) => mcpToggleAction(item.status) === action).map((item) => ({ name: item.name, action })),
        resolved,
      )
    },
    retryBulk(current?: McpTarget) {
      if (isDisposed) return

      const resolved = current ?? target()
      const state = bulkState(resolved)

      if (state.status !== 'error' || state.failed.length === 0) return

      const changes = bulkRetries.get(resolved.key) ?? []

      return changeMany(
        {
          action: state.action,
          ...(state.preset && { preset: state.preset }),
          ...(state.group && { group: state.group }),
        },
        changes,
        resolved,
      )
    },
  }
}

export type McpController = ReturnType<typeof createMcpModel>
