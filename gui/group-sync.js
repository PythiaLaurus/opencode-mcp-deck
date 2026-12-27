const { preferencesCall } = require('./rpc')

const GROUP_EVENT = 'rpc.opencode-mcp-deck.preferences.groupsChanged'

// Desktop rejects wildcard subscriptions during remote plugin setup. Keep one
// connection per visible server and release it when the server disappears.
function watchGroupEvents(servers, server, onChange) {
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

      connections.set(key, server.OnEvent(GROUP_EVENT, { server: key }).Connect(onChange))
    }
  }

  servers.Changed.Connect(reconcile)
  reconcile()
}

function syncError(error, stage) {
  if ([401, 403].includes(error.status)) return 'Permission denied'

  if ([404, 405].includes(error.status)) return 'Group sync unavailable. Check the plugin version.'

  if (error.status === 409 || /changed during sync/iu.test(error.message)) return 'Layout changed. Retrying…'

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

    if (!connected(key)) return mark(key, false, enabled(key) ? 'Server offline' : '')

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
      const { layout, changed } = await preferencesCall(server, { serverId: 'local' }, 'mergeGroups', {
        server: key,
        layout: expected,
        ...(base && { base }),
      })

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

      if (layout !== base) baseline.Set(layout)

      if (generation !== request.Get()) {
        pending.add(key)

        return
      }

      if (layout !== base || layout !== expected || !ready.Get().includes(key) || !times.Get()[key])
        times.Set({ ...times.Get(), [key]: ctx.GetService('System').Now() })

      mark(key, true)
    } catch (error) {
      if (enabled(key)) mark(key, false, syncError(error, stage))
    } finally {
      running.delete(key)

      if (pending.delete(key)) scheduler.defer(() => sync(key))
    }
  }

  function refresh() {
    const keys = new Set([...peers(), ...ready.Get()])

    for (const key of keys) scheduler.spawn(() => sync(key))
  }

  request.Changed.Connect(refresh)
  disabled.Changed.Connect(refresh)
  servers.Changed.Connect(refresh)
  watchGroupEvents(servers, server, (event) => {
    if (event.serverId === 'local' || enabled(event.serverId)) refresh()
  })
  // Recover missed events, including edits made with Desktop closed.
  repeat(refresh, 5000)
  refresh()
}

module.exports = { groupSyncControls, startGroupSync, watchGroupEvents }
