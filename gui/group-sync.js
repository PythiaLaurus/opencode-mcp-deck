const { diagnostic, isTransientRpcUnavailable, preferencesCall } = require('./rpc')

const GROUP_EVENT = 'rpc.opencode-mcp-deck.preferences.groupsChanged'
const CONFLICT_RETRY_MS = [300, 600, 1200, 2400]
const IDLE_SYNC_INTERVAL_MS = 30_000
const ECHO_WINDOW_MS = 2000
const PERSISTENT_ERROR_STATUSES = new Set([401, 403, 404, 405])

function validateLayout(layout) {
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value)

  if (
    !layout?.scoped ||
    !Array.isArray(layout.rows) ||
    !Array.isArray(layout.paths) ||
    !record(layout.groups) ||
    !record(layout.order)
  )
    throw Object.assign(new Error('Invalid or foreign MCP group layout'), { status: 502 })
}

function isEmptyGroupLayout(layout) {
  if (!layout || typeof layout !== 'object' || Array.isArray(layout)) return false

  const paths = Array.isArray(layout.paths) ? layout.paths : null
  const rows = Array.isArray(layout.rows) ? layout.rows : null
  const groups =
    layout.groups && typeof layout.groups === 'object' && !Array.isArray(layout.groups) ? layout.groups : null
  const order = layout.order && typeof layout.order === 'object' && !Array.isArray(layout.order) ? layout.order : null

  if (!paths || !rows || !groups || !order) return false

  const edits = Array.isArray(layout.edits) ? layout.edits : []
  const afterRow =
    layout.afterRow && typeof layout.afterRow === 'object' && !Array.isArray(layout.afterRow) ? layout.afterRow : {}

  return (
    paths.length === 0 &&
    rows.length === 0 &&
    Object.keys(groups).length === 0 &&
    Object.keys(order).length === 0 &&
    edits.length === 0 &&
    Object.keys(afterRow).length === 0
  )
}

function pruneEchoes(list, now) {
  while (list.length > 0 && list[0] < now) list.shift()
}

// Desktop rejects wildcard subscriptions during remote plugin setup. Keep one
// connection per visible server and release it when the server disappears.
function watchServerEvents(servers, server, eventName, onChange) {
  const connections = new Map()

  function reconcile() {
    const visible = new Set(servers.List().map((info) => info.key))

    for (const [key, connection] of connections) {
      if (visible.has(key)) continue

      connection.Disconnect()
      connections.delete(key)
    }
    for (const key of visible) {
      if (connections.has(key)) continue

      connections.set(
        key,
        server.OnEvent(eventName, { server: key }).Connect((event) => onChange(event, key)),
      )
    }
  }

  servers.Changed.Connect(reconcile)
  reconcile()
}

function watchGroupEvents(servers, server, onChange) {
  return watchServerEvents(servers, server, GROUP_EVENT, onChange)
}

function syncError(error, stage) {
  const status = error?.status

  if ([401, 403].includes(status)) return 'Permission denied'

  if ([404, 405].includes(status)) return 'Group sync unavailable. Check the plugin version.'

  const message = typeof error?.message === 'string' ? error.message : ''

  if (status === 409 || /changed during sync/iu.test(message)) return 'Layout changed. Retrying…'

  if (stage === 'read') return 'Could not read the remote layout.'

  if (stage === 'merge') return 'Could not merge the layouts.'

  return 'Remote save was not confirmed.'
}

function groupSyncControls(store) {
  const disabled = store.Value('groupSyncDisabledPeers', null)
  const ready = store.Memory('groupSyncReady', [])
  const request = store.Memory('groupSyncRequest', 0)
  const revision = store.Memory('groupSyncRevision', 0)
  const reasons = store.Memory('groupSyncReasons', {})
  const times = store.Value('groupSyncTimes', {})

  // Older versions saved only the enabled list. A confirmed peer missing
  // from that list was turned off. Snapshot this before recording new syncs.
  if (disabled.Get() === null) {
    const previous = new Set(store.Value('groupSyncPeers', []).Get())

    disabled.Set(Object.keys(times.Get()).filter((key) => !previous.has(key)))
  }

  function mark(key, synced, reason = '') {
    const current = ready.Get()

    if (current.includes(key) !== synced) ready.Set(synced ? [...current, key] : current.filter((item) => item !== key))

    if ((reasons.Get()[key] ?? '') !== reason) reasons.Set({ ...reasons.Get(), [key]: reason })
  }

  return {
    disabled,
    enabled: (key) => !disabled.Get().includes(key),
    ready,
    request,
    revision,
    reasons,
    times,
    mark,
    changed() {
      for (const key of ready.Get()) mark(key, false)
      request.Set(request.Get() + 1)
    },
    setEnabled(key, enabled) {
      const others = disabled.Get().filter((value) => value !== key)

      mark(key, false)
      disabled.Set(enabled ? others : [...others, key])
    },
  }
}

// Run once in the local Desktop process. A remote window may only see its own
// server, and must never act as a second coordinator.
function startGroupSync(ctx, scheduler = task, repeat = setInterval) {
  const servers = ctx.GetService('Servers')
  const server = ctx.GetService('Server')
  const store = ctx.GetService('Store')
  const { disabled, enabled, ready, request, revision, times, mark } = groupSyncControls(store)
  const serverIds = store.Memory('serverCanonicalIds', {})
  const resolvedPeerIds = new Map()
  const recovery = store.Value('groupSyncRecovery', 0)
  const writers = new Map()
  let connectionGeneration = 0
  const running = new Set()
  const pending = new Set()
  const paused = new Set()
  const conflictAttempts = new Map()
  const retryTimers = new Map()
  const lastPollAt = new Map()
  const expectedLocalEchoes = []
  const writingPeers = new Map()
  const expectedPeerEchoes = new Map()
  let mergingPeers = 0
  let localEventsDuringMerge = 0
  let disposed = false

  function recordCanonicalId(key, id) {
    resolvedPeerIds.set(key, id)
    const current = serverIds.Get() ?? {}

    if ((current[key] ?? '') === id) return

    const next = { ...current }

    if (id) next[key] = id
    else delete next[key]

    serverIds.Set(next)
  }

  async function probe(key, epoch) {
    const state = await preferencesCall(server, { serverId: key }, 'state', {})

    if (disposed || epoch !== connectionGeneration) return ''

    const id = state?.serverId ?? ''

    if (id && (typeof id !== 'string' || !/^srv:[a-zA-Z0-9._-]+$/u.test(id))) throw new Error('Invalid server identity')

    recordCanonicalId(key, id)

    return id
  }

  async function resolvePeerIdentity(key, epoch) {
    if (resolvedPeerIds.get(key) === '' && !serverIds.Get()?.[key]) return { server: key, canonical: false }

    const id = await probe(key, epoch)

    return { server: id || key, canonical: Boolean(id) }
  }

  async function serializeWriter(id, operation) {
    const previous = writers.get(id) ?? Promise.resolve()
    const result = previous.then(operation)
    const done = result.catch(() => {})

    writers.set(id, done)
    try {
      await result
    } finally {
      if (writers.get(id) === done) writers.delete(id)
    }
  }

  function currentTime() {
    return ctx.GetService('System')?.Now?.() ?? Date.now()
  }

  function consumeExpectedLocalEcho() {
    pruneEchoes(expectedLocalEchoes, currentTime())

    if (expectedLocalEchoes.length === 0) return false

    expectedLocalEchoes.shift()

    return true
  }

  function recordExpectedPeerEcho(key) {
    const now = currentTime()
    let list = expectedPeerEchoes.get(key)

    if (!list) {
      list = []
      expectedPeerEchoes.set(key, list)
    }

    pruneEchoes(list, now)
    list.push(now + ECHO_WINDOW_MS)
  }

  function consumeExpectedPeerEcho(key) {
    const list = expectedPeerEchoes.get(key)

    if (!list) return false

    pruneEchoes(list, currentTime())

    if (list.length === 0) {
      expectedPeerEchoes.delete(key)

      return false
    }

    list.shift()

    if (list.length === 0) expectedPeerEchoes.delete(key)

    return true
  }

  function clearRetryTimer(key) {
    const timer = retryTimers.get(key)

    if (timer !== undefined) {
      clearTimeout(timer)
      retryTimers.delete(key)
    }
  }

  function scheduleConflictRetry(key) {
    if (retryTimers.has(key)) return

    if (disposed) return

    const attempt = conflictAttempts.get(key) ?? 0

    if (attempt >= CONFLICT_RETRY_MS.length) return

    conflictAttempts.set(key, attempt + 1)
    const timer = setTimeout(() => {
      retryTimers.delete(key)

      if (!disposed && connected(key)) scheduler.spawn(() => sync(key))
    }, CONFLICT_RETRY_MS[attempt])

    timer?.unref?.()
    retryTimers.set(key, timer)
  }

  function syncLocalPeers() {
    if (disposed) return

    for (const key of peers()) {
      if (paused.has(key)) continue

      scheduler.spawn(() => sync(key))
    }
  }

  function peers() {
    const list = servers.List()

    if (list.every((info) => !info.isLocal || info.key !== 'local')) return []

    return list.filter((info) => !info.isLocal && enabled(info.key)).map((info) => info.key)
  }

  function connected(key) {
    const list = servers.List()

    return (
      enabled(key) &&
      list.some((info) => info.isLocal && info.key === 'local' && info.state === 'ready') &&
      list.some((info) => !info.isLocal && info.key === key && info.state === 'ready')
    )
  }

  async function mergeRemoteLayout(key, canonicalServer, canonical, expected, baseline, effectiveBase) {
    mergingPeers += 1
    let mergeChanged = false
    const legacy = canonical && canonicalServer !== key ? { legacyServer: key } : {}

    try {
      let merged

      try {
        merged = await preferencesCall(server, { serverId: 'local' }, 'mergeGroups', {
          server: canonicalServer,
          ...legacy,
          layout: expected,
          ...(effectiveBase && { base: effectiveBase }),
        })
      } catch (error) {
        if (!effectiveBase || !/invalid or foreign mcp group layout/iu.test(error?.message ?? '')) throw error

        baseline.Set('')
        merged = await preferencesCall(server, { serverId: 'local' }, 'mergeGroups', {
          server: canonicalServer,
          ...legacy,
          layout: expected,
        })
      }

      mergeChanged = Boolean(merged?.changed)

      return merged
    } finally {
      if (mergeChanged) {
        if (localEventsDuringMerge > 0) localEventsDuringMerge -= 1
        else expectedLocalEchoes.push(currentTime() + ECHO_WINDOW_MS)
      }

      mergingPeers = Math.max(0, mergingPeers - 1)

      if (mergingPeers === 0 && localEventsDuringMerge > 0) {
        localEventsDuringMerge = 0
        scheduler.defer(() => syncLocalPeers())
      }
    }
  }

  async function writePeerLayout(key, canonicalServer, canonical, peer, expected, layout) {
    writingPeers.set(key, 0)
    let writeSucceeded = false
    const legacy = canonical && canonicalServer !== key ? { legacyServer: key } : {}

    try {
      const saved = await preferencesCall(server, peer, 'groupLayout', {
        server: canonicalServer,
        ...legacy,
        expected,
        layout,
      })

      if (JSON.stringify(saved) !== layout) throw new Error('MCP group sync was not acknowledged')

      writeSucceeded = true
    } finally {
      const seen = writingPeers.get(key) ?? 0

      writingPeers.delete(key)

      if (writeSucceeded && seen === 0) recordExpectedPeerEcho(key)
    }
  }

  function clearOtherPeerBaselines(exceptKey, exceptCanonical) {
    const known = new Set([...servers.List().map((info) => info.key), ...Object.keys(times.Get()), ...disabled.Get()])
    const knownIds = serverIds.Get() ?? {}

    for (const other of known) {
      if (!other || other === 'local' || other === exceptKey) continue

      store.Value(`scopedGroupSyncBase:${other}`, '').Set('')
      const otherCanonical = knownIds[other] || resolvedPeerIds.get(other)

      if (otherCanonical && otherCanonical !== exceptCanonical)
        store.Value(`serverGroupSyncBase:${otherCanonical}`, '').Set('')
    }

    for (const [transport, id] of Object.entries(knownIds)) {
      if (!id || transport === 'local' || transport === exceptKey || id === exceptCanonical) continue

      store.Value(`serverGroupSyncBase:${id}`, '').Set('')
    }
  }

  function handleSyncError(key, stage, error) {
    if (disposed || !connected(key)) return

    if (isTransientRpcUnavailable(error) && (conflictAttempts.get(key) ?? 0) < CONFLICT_RETRY_MS.length) {
      if (!ready.Get().includes(key)) mark(key, false, syncError(error, stage))

      scheduleConflictRetry(key)

      return
    }

    mark(key, false, syncError(error, stage))

    if (PERSISTENT_ERROR_STATUSES.has(error?.status)) {
      paused.add(key)
    } else if (error?.status === 409 || /changed during sync/iu.test(error?.message ?? '')) {
      scheduleConflictRetry(key)
    }
  }

  async function sync(key) {
    if (disposed || retryTimers.has(key)) return

    if (running.has(key)) {
      pending.add(key)

      return
    }

    if (!connected(key)) {
      clearRetryTimer(key)
      conflictAttempts.delete(key)

      return mark(key, false, enabled(key) ? 'Server offline' : '')
    }

    clearRetryTimer(key)
    const started = Date.now()
    let stage = 'read'
    const generation = request.Get()

    const epoch = connectionGeneration
    const valid = () => !disposed && connected(key) && epoch === connectionGeneration

    running.add(key)

    try {
      const { server: canonicalServer, canonical } = await resolvePeerIdentity(key, epoch)

      if (!valid()) return

      if (!canonical) return await exchange(false)

      await serializeWriter(canonicalServer, async () => {
        if (!valid()) return

        const localId = await probe('local', epoch)

        if (!valid()) return

        if (localId === canonicalServer) return mark(key, true)

        await exchange(Boolean(localId))
      })

      async function exchange(localCanonical) {
        // Old snapshots also contained inferred TUI assignments. Missing entries
        // after an upgrade are not evidence that someone deleted a shared group.
        // Canonical server-owned IDs use a dedicated baseline namespace so stale
        // client-local keys from before migration never mask recovered groups.
        const baseline = store.Value(
          canonical ? `serverGroupSyncBase:${canonicalServer}` : `scopedGroupSyncBase:${key}`,
          '',
        )
        const stamp = store.Value(`groupSyncBaseRecovery:${canonicalServer}`, 0)
        const peer = { serverId: key }
        const legacy = canonical && canonicalServer !== key ? { legacyServer: key } : {}
        const remoteLayout = await preferencesCall(server, peer, 'groupLayout', {
          server: canonicalServer,
          ...legacy,
        })

        if (!valid()) return

        validateLayout(remoteLayout)
        const recoveryAtRead = recovery.Get()
        const base = stamp.Get() === recoveryAtRead ? baseline.Get() : ''
        const expected = JSON.stringify(remoteLayout)
        const effectiveBase = base && !isEmptyGroupLayout(remoteLayout) ? base : ''

        stage = 'merge'
        const { layout, changed, localWasEmpty } = await mergeRemoteLayout(
          key,
          canonicalServer,
          localCanonical,
          expected,
          baseline,
          effectiveBase,
        )

        if (!valid()) return

        validateLayout(JSON.parse(layout))

        if (localWasEmpty) {
          recovery.Set(recovery.Get() + 1)
          clearOtherPeerBaselines(key, canonical ? canonicalServer : '')
        } else if (recoveryAtRead !== recovery.Get()) {
          pending.add(key)

          return
        }

        if (!valid()) return

        const mergedRecovery = recovery.Get()

        if (changed) {
          revision.Set(revision.Get() + 1)
          for (const other of peers()) if (other !== key && !paused.has(other)) scheduler.defer(() => sync(other))
        }

        if (layout !== expected) {
          stage = 'write'
          await writePeerLayout(key, canonicalServer, canonical, peer, expected, layout)
        }

        if (!valid()) return

        if (conflictAttempts.has(key))
          diagnostic('sync', conflictAttempts.get(key), started, undefined, remoteLayout.paths.length)

        paused.delete(key)
        conflictAttempts.delete(key)
        baseline.Set(layout)
        stamp.Set(mergedRecovery)
        const now = currentTime()

        lastPollAt.set(key, now)
        times.Set({ ...times.Get(), [key]: now })
        mark(key, request.Get() === generation)

        if (request.Get() !== generation) pending.add(key)
      }
    } catch (error) {
      if (valid()) {
        diagnostic(`sync ${stage}`, conflictAttempts.get(key) ?? 0, started, error)
        handleSyncError(key, stage, error)
      }
    } finally {
      running.delete(key)

      if (!disposed && pending.delete(key) && connected(key)) scheduler.defer(() => sync(key))
    }
  }

  function refresh(force = false) {
    if (disposed) return

    const active = new Set(peers())
    const readyList = new Set(ready.Get())
    const now = currentTime()

    for (const key of ready.Get()) if (!active.has(key)) mark(key, false)
    for (const key of paused) if (!active.has(key)) paused.delete(key)
    for (const key of retryTimers.keys()) if (!active.has(key)) clearRetryTimer(key)
    for (const key of conflictAttempts.keys()) if (!active.has(key)) conflictAttempts.delete(key)
    for (const key of lastPollAt.keys()) if (!active.has(key)) lastPollAt.delete(key)
    for (const key of expectedPeerEchoes.keys()) if (!active.has(key)) expectedPeerEchoes.delete(key)
    for (const key of resolvedPeerIds.keys()) if (!active.has(key)) resolvedPeerIds.delete(key)

    for (const key of active) {
      if (force) {
        paused.delete(key)

        if (resolvedPeerIds.get(key) === '') resolvedPeerIds.delete(key)
      } else if (paused.has(key) || (readyList.has(key) && now - (lastPollAt.get(key) ?? 0) < IDLE_SYNC_INTERVAL_MS))
        continue

      scheduler.spawn(() => sync(key))
    }
  }

  servers.Changed.Connect(() => {
    connectionGeneration++
    resolvedPeerIds.clear()
    // Expedite one pending retry on a connection change without resetting its budget.
    for (const key of retryTimers.keys()) if (conflictAttempts.get(key) === 1) clearRetryTimer(key)
    const online = new Set(
      servers
        .List()
        .filter((info) => info.state === 'ready')
        .map((info) => info.key),
    )

    const known = Object.keys(serverIds.Get() ?? {})

    for (const key of known) if (!online.has(key)) recordCanonicalId(key, '')
    refresh(true)
  })
  disabled.Changed.Connect(() => refresh(true))
  request.Changed.Connect(() => refresh(true))
  watchGroupEvents(servers, server, (event, subscribedServer) => {
    if (disposed) return

    const eventServer = typeof event?.serverId === 'string' ? event.serverId : ''

    if (eventServer && eventServer !== subscribedServer) return

    const targetServer = eventServer || subscribedServer

    if (targetServer && targetServer !== 'local') {
      if (writingPeers.has(targetServer)) {
        const seen = (writingPeers.get(targetServer) ?? 0) + 1

        writingPeers.set(targetServer, seen)

        if (seen === 1) return
      } else if (consumeExpectedPeerEcho(targetServer)) {
        return
      }

      paused.delete(targetServer)

      if (peers().includes(targetServer)) scheduler.spawn(() => sync(targetServer))

      return
    }

    if (mergingPeers > 0) {
      localEventsDuringMerge += 1

      return
    }

    if (consumeExpectedLocalEcho()) return

    syncLocalPeers()
  })
  const interval = repeat(() => refresh(false), 5000)
  const signal = scheduler?.signal

  function dispose() {
    if (disposed) return

    disposed = true

    if (interval !== undefined) clearInterval(interval)

    for (const timer of retryTimers.values()) clearTimeout(timer)

    retryTimers.clear()
    expectedLocalEchoes.length = 0
    expectedPeerEchoes.clear()
    writingPeers.clear()
  }

  if (signal?.aborted) dispose()
  else signal?.addEventListener?.('abort', dispose, { once: true })

  refresh(true)
}

module.exports = { groupSyncControls, startGroupSync, watchGroupEvents, watchServerEvents }
