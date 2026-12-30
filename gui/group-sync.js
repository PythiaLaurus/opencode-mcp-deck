const { preferencesCall } = require('./rpc')

const GROUP_EVENT = 'rpc.opencode-mcp-deck.preferences.groupsChanged'
const CONFLICT_RETRY_MS = [300, 600, 1200, 2400]
const IDLE_SYNC_INTERVAL_MS = 30_000
const PERSISTENT_ERROR_STATUSES = new Set([401, 403, 404, 405])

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
  const running = new Set()
  const pending = new Set()
  const paused = new Set()
  const conflictAttempts = new Map()
  const retryTimers = new Map()
  const lastPollAt = new Map()
  let mergingPeers = 0

  function clearRetryTimer(key) {
    const timer = retryTimers.get(key)

    if (timer !== undefined) {
      clearTimeout(timer)
      retryTimers.delete(key)
    }
  }

  function scheduleConflictRetry(key) {
    clearRetryTimer(key)
    const attempt = conflictAttempts.get(key) ?? 0

    if (attempt >= CONFLICT_RETRY_MS.length) return

    conflictAttempts.set(key, attempt + 1)
    const timer = setTimeout(() => {
      retryTimers.delete(key)

      if (connected(key)) scheduler.spawn(() => sync(key))
    }, CONFLICT_RETRY_MS[attempt])

    timer?.unref?.()
    retryTimers.set(key, timer)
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

  async function sync(key) {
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
    let stage = 'read'
    const generation = request.Get()

    running.add(key)

    try {
      // Old snapshots also contained inferred TUI assignments. Missing entries
      // after an upgrade are not evidence that someone deleted a shared group.
      const baseline = store.Value(`scopedGroupSyncBase:${key}`, '')
      const base = baseline.Get()
      const peer = { serverId: key }
      const expected = JSON.stringify(await preferencesCall(server, peer, 'groupLayout', { server: key }))

      if (!connected(key)) return

      stage = 'merge'
      mergingPeers += 1
      let merged

      try {
        merged = await preferencesCall(server, { serverId: 'local' }, 'mergeGroups', {
          server: key,
          layout: expected,
          ...(base && { base }),
        })
      } finally {
        mergingPeers = Math.max(0, mergingPeers - 1)
      }

      const { layout, changed } = merged

      if (!connected(key)) return

      if (changed) {
        revision.Set(revision.Get() + 1)
        for (const other of peers()) if (other !== key) scheduler.defer(() => sync(other))
      }

      if (layout !== expected) {
        stage = 'write'
        const saved = await preferencesCall(server, peer, 'groupLayout', { server: key, expected, layout })

        if (JSON.stringify(saved) !== layout) throw new Error('MCP group sync was not acknowledged')
      }

      if (!connected(key)) return

      paused.delete(key)
      conflictAttempts.delete(key)
      baseline.Set(layout)
      const now = ctx.GetService('System')?.Now?.() ?? Date.now()

      lastPollAt.set(key, now)
      times.Set({ ...times.Get(), [key]: now })
      mark(key, request.Get() === generation)

      if (request.Get() !== generation) pending.add(key)
    } catch (error) {
      if (connected(key)) {
        mark(key, false, syncError(error, stage))

        if (PERSISTENT_ERROR_STATUSES.has(error?.status)) {
          paused.add(key)
        } else if (error?.status === 409 || /changed during sync/iu.test(error?.message ?? '')) {
          scheduleConflictRetry(key)
        }
      }
    } finally {
      running.delete(key)

      if (pending.delete(key) && connected(key)) scheduler.defer(() => sync(key))
    }
  }

  function refresh(force = false) {
    const active = new Set(peers())
    const readyList = new Set(ready.Get())
    const now = ctx.GetService('System')?.Now?.() ?? Date.now()

    for (const key of ready.Get()) if (!active.has(key)) mark(key, false)
    for (const key of paused) if (!active.has(key)) paused.delete(key)
    for (const key of retryTimers.keys()) if (!active.has(key)) clearRetryTimer(key)
    for (const key of conflictAttempts.keys()) if (!active.has(key)) conflictAttempts.delete(key)
    for (const key of lastPollAt.keys()) if (!active.has(key)) lastPollAt.delete(key)

    for (const key of active) {
      if (force) paused.delete(key)
      else if (paused.has(key) || (readyList.has(key) && now - (lastPollAt.get(key) ?? 0) < IDLE_SYNC_INTERVAL_MS))
        continue

      scheduler.spawn(() => sync(key))
    }
  }

  servers.Changed.Connect(() => refresh(true))
  disabled.Changed.Connect(() => refresh(true))
  request.Changed.Connect(() => refresh(true))
  watchGroupEvents(servers, server, (event, subscribedServer) => {
    const eventServer = typeof event?.serverId === 'string' ? event.serverId : ''

    if (eventServer && eventServer !== subscribedServer) return

    const targetServer = eventServer || subscribedServer

    if (targetServer && targetServer !== 'local') {
      paused.delete(targetServer)

      if (peers().includes(targetServer)) scheduler.spawn(() => sync(targetServer))

      return
    }

    if (mergingPeers > 0) return

    refresh(true)
  })
  repeat(() => refresh(false), 5000)
  refresh(true)
}

module.exports = { groupSyncControls, startGroupSync, watchGroupEvents, watchServerEvents }
