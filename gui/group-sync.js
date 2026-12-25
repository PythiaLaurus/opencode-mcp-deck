const { preferencesCall } = require('./rpc')

const GROUP_EVENT = 'rpc.opencode-mcp-deck.preferences.groupsChanged'

function groupSyncControls(store) {
  const peers = store.Value('groupSyncPeers', [])
  const ready = store.Memory('groupSyncReady', [])
  const request = store.Memory('groupSyncRequest', 0)
  const revision = store.Memory('groupSyncRevision', 0)

  return {
    peers,
    ready,
    request,
    revision,
    changed() {
      request.Set(request.Get() + 1)
    },
    setEnabled(key, enabled) {
      const others = peers.Get().filter((value) => value !== key)

      peers.Set(enabled ? [...others, key] : others)
    },
  }
}

// Run once in the local Desktop process. A remote window may only see its own
// server, and must never act as a second coordinator.
function startGroupSync(ctx, scheduler = task, repeat = setInterval) {
  const servers = ctx.GetService('Servers')
  const server = ctx.GetService('Server')
  const store = ctx.GetService('Store')
  const { peers, ready, request, revision } = groupSyncControls(store)
  const running = new Set()
  const pending = new Set()

  function connected(key) {
    const list = servers.List()

    return (
      peers.Get().includes(key) &&
      list.some((info) => info.isLocal && info.key === 'local' && info.state === 'ready') &&
      list.some((info) => !info.isLocal && info.key === key && info.state === 'ready')
    )
  }

  function mark(key, synced) {
    const current = ready.Get()

    if (current.includes(key) === synced) return

    ready.Set(synced ? [...current, key] : current.filter((value) => value !== key))
  }

  async function sync(key) {
    if (running.has(key)) {
      pending.add(key)

      return
    }

    if (!connected(key)) return mark(key, false)

    running.add(key)

    try {
      const baseline = store.Value(`groupSyncBase:${key}`, '')
      const base = baseline.Get()
      const peer = { serverId: key }
      const expected = JSON.stringify(await preferencesCall(server, peer, 'groupLayout', { server: key }))

      if (!connected(key)) return

      const { layout, changed } = await preferencesCall(server, { serverId: 'local' }, 'mergeGroups', {
        server: key,
        layout: expected,
        ...(base && { base }),
      })

      if (!connected(key)) return

      if (changed) {
        revision.Set(revision.Get() + 1)
        for (const other of peers.Get()) if (other !== key) scheduler.defer(() => sync(other))
      }

      if (layout !== expected) {
        const saved = await preferencesCall(server, peer, 'groupLayout', { server: key, expected, layout })

        if (JSON.stringify(saved) !== layout) throw new Error('MCP group sync was not acknowledged')
      }

      if (!connected(key)) return

      if (layout !== base) baseline.Set(layout)

      mark(key, true)
    } catch (error) {
      if (ready.Get().includes(key)) ctx.GetService('Console').Warn('MCP group sync paused:', error.message)

      mark(key, false)
    } finally {
      running.delete(key)

      if (pending.delete(key)) scheduler.defer(() => sync(key))
    }
  }

  function refresh() {
    const keys = new Set([...peers.Get(), ...ready.Get()])

    for (const key of keys) scheduler.spawn(() => sync(key))
  }

  request.Changed.Connect(refresh)
  peers.Changed.Connect(refresh)
  servers.Changed.Connect(refresh)
  server.OnEvent(GROUP_EVENT, { server: '*' }).Connect((event) => {
    if (event.serverId === 'local' || peers.Get().includes(event.serverId)) refresh()
  })
  // Recover missed events, including edits made with Desktop closed.
  repeat(refresh, 5000)
  refresh()
}

module.exports = { GROUP_EVENT, groupSyncControls, startGroupSync }
