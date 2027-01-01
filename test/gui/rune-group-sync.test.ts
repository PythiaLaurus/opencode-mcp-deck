import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

import { moveGroup, recordTransition } from '../../src/entities/preferences/model/group-edit'
import {
  applyGroupLayout,
  groupLayout,
  mergeGroupLayouts,
  parseGroupLayout,
} from '../../src/entities/preferences/model/group-sync'
import { applyPreferencesUpdate } from '../../src/entities/preferences/model/reducer'
import { emptyPreferencesDocument, parsePreferencesDocument } from '../../src/entities/preferences/model/schema'

const require = createRequire(import.meta.url)
// oxlint-disable-next-line typescript/no-require-imports
const { groupSyncControls, startGroupSync } = require('../../gui/group-sync.js') as {
  groupSyncControls: (store: unknown) => {
    enabled: (key: string) => boolean
    setEnabled: (key: string, enabled: boolean) => void
  }
  startGroupSync: (ctx: unknown, scheduler: unknown, repeat: unknown) => void
}

const server = 'wsl'
const root = '@server/wsl'
const a = JSON.stringify([server, 'a'])
const b = JSON.stringify([server, 'b'])
const other = JSON.stringify(['local', 'a'])
const legacyState = { mcpServerGroups: {}, mcpGroupPaths: [], mcpRowOrder: [], persistMcp: true }
const empty = groupLayout(emptyPreferencesDocument(), server)

test('initial merge isolates server identities and preserves hidden rows, empty groups and private settings', () => {
  const desktop = emptyPreferencesDocument()

  desktop.user = {
    mcpServerGroups: { a: 'Home', [other]: 'Home', [a]: 'Core' },
    mcpServerGroupPaths: ['@server/local/Private', 'Empty'],
    mcpServerGroupOrder: { '': ['Core', '@server/local', 'Home'], '@server/local': ['Private'] },
    mcpRowOrder: [a, other, b],
    favoriteMcpServers: ['a'],
  }
  const remote = emptyPreferencesDocument()

  remote.user = { mcpServerGroups: { [a]: 'core', [b]: `${root}/Tools` }, mcpServerGroupPaths: ['Empty/Child'] }
  const local = groupLayout(desktop, server)
  const peer = groupLayout(remote, server)
  const base = mergeGroupLayouts(local, peer, undefined, server)

  expect(base.paths).toEqual(['@server/wsl/Tools', 'Core', 'Empty', 'Empty/Child', 'Home', 'core'])
  expect(base.groups).toEqual({ [a]: 'Core', [b]: `${root}/Tools` })
  expect(base.rows).toEqual([a, b])
  expect(base.order).toEqual({ '': ['Core', 'Home'] })
  const first = applyGroupLayout(desktop, server, base)
  const second = applyGroupLayout(remote, server, base)

  expect(groupLayout(first, server)).toEqual(base)
  expect(groupLayout(second, server)).toEqual(base)
  expect(applyGroupLayout(first, server, base)).toBe(first)
  expect(second.user.favoriteMcpServers).toBeUndefined()
  expect(second.user.mcpServerGroups?.[other]).toBeUndefined()
  expect(first.user.favoriteMcpServers).toEqual(['a'])
  const changed = mergeGroupLayouts(
    base,
    { ...base, rows: [b, a], order: { '': ['Home', root, 'Core'] } },
    base,
    server,
  )
  const updated = applyGroupLayout(first, server, changed)

  expect(updated.user.mcpRowOrder).toEqual([b, other, a])
  expect(updated.user.mcpServerGroupOrder).toEqual({
    '': ['Home', '@server/local', root, 'Core'],
    '@server/local': ['Private'],
  })
  expect(updated.user.mcpServerGroups?.[other]).toBe('Home')
})

test('offline changes merge by identity, and deletion promotes other members without resurrecting empty groups', () => {
  const desktop = emptyPreferencesDocument()

  desktop.user = {
    mcpServerGroups: { [a]: 'Work/Core', [b]: 'Work', [other]: 'Work/Core/Tools' },
    mcpServerGroupPaths: ['Empty'],
  }
  const base = groupLayout(desktop, server)
  const peer = applyGroupLayout(emptyPreferencesDocument(), server, base)
  const deleted = applyPreferencesUpdate(peer, { user: { mcpServerGroupDelete: { path: 'Work/Core' } } })
  const remote = applyPreferencesUpdate(deleted, { user: { mcpServerGroupCreate: { name: 'New' } } })
  const local = applyPreferencesUpdate(desktop, {
    user: { mcpServerGroupDelete: { path: 'Empty' }, mcpServerGroup: { name: b, group: 'Second' } },
  })
  const merged = mergeGroupLayouts(groupLayout(local, server), groupLayout(remote, server), base, server)
  const result = applyGroupLayout(local, server, merged)

  expect(merged.paths).toEqual(['New', 'Second', 'Work', 'Work/Tools'])
  expect(result.user.mcpServerGroups).toEqual({ [a]: 'Work', [b]: 'Second', [other]: 'Work/Tools' })
  const removed = applyPreferencesUpdate(result, { user: { mcpServerGroupDelete: { path: 'Work' } } })
  const next = mergeGroupLayouts(groupLayout(removed, server), merged, merged, server)

  expect(next.paths).toEqual(['New', 'Second'])
  expect(next.groups[a]).toBe(root)
  expect(mergeGroupLayouts(next, next, next, server)).toEqual(next)
})

test('reject foreign IDs, unknown fields, and lossy normalization before a sync can remove anything', () => {
  for (const packet of [
    { groups: { [other]: 'X' }, paths: ['X'] },
    { order: { '': ['@server/local'] } },
    { paths: ['@server/local/Hidden'] },
    { rows: [other] },
    { groups: { a: 'Work' } },
    { paths: ['Work/Child'] },
    { mcpPresets: {} },
    { paths: ['a', 'a'] },
  ]) {
    expect(() => parseGroupLayout(JSON.stringify({ ...empty, ...packet }), server)).toThrow()
  }
})

test('edits from offline peers survive more than sixteen group changes', () => {
  let doc = emptyPreferencesDocument()

  for (let i = 0; i < 40; i++)
    doc = recordTransition(doc, { id: `${Date.now() + i}-${crypto.randomUUID()}`, from: `Group ${i}` })

  const remote = groupLayout(doc, server)
  const merged = mergeGroupLayouts(empty, remote, empty, server)

  expect(parseGroupLayout(JSON.stringify(merged), server).edits).toHaveLength(40)
})

test('a deleted ancestor stays deleted after a competing offline addition, while unrelated edits survive', () => {
  const base = { ...empty, paths: ['Work', 'Work/Core'] }
  const local = { ...empty, paths: ['Other'] }
  const peer = { ...empty, paths: ['New', 'Work', 'Work/Core', 'Work/Core/Tools'], groups: { [a]: 'Work/Core/Tools' } }
  const merged = mergeGroupLayouts(local, peer, base, server)

  expect(merged.paths).toEqual(['New', 'Other'])
  expect(merged.groups).toEqual({ [a]: root })
})

test('sync, renames and deletion never promote or rewrite TUI assignments', () => {
  const remote = emptyPreferencesDocument()

  remote.user.mcpServerGroups = { a: 'Work', b: 'Private' }
  expect(groupLayout(remote, server)).toEqual(empty)
  const incoming = { ...empty, paths: ['Work'], groups: { [a]: 'Work' } }
  const after = applyGroupLayout(remote, server, incoming)

  expect(after.user.mcpServerGroups).toEqual({ a: 'Work', b: 'Private', [a]: 'Work' })
  expect(groupLayout(after, server)).toEqual(incoming)
  const moved = moveGroup(after, 'Work', 'Renamed')

  expect(moved.user.mcpServerGroups).toEqual({ a: 'Work', b: 'Private', [a]: 'Renamed' })
  const removed = applyGroupLayout(after, server, empty)

  expect(removed.user.mcpServerGroups).toEqual(remote.user.mcpServerGroups)
  expect(groupLayout(removed, server)).toEqual(empty)
})

test('returning a row to its server does not recreate a name-only assignment', () => {
  const doc = emptyPreferencesDocument()

  doc.user.mcpServerGroups = { a: 'Private', [a]: 'Work' }
  const reset = applyPreferencesUpdate(doc, { user: { mcpServerGroup: { name: a } } })

  expect(reset.user.mcpServerGroups).toEqual({ a: 'Private' })
  expect(groupLayout(reset, server)).toEqual({ ...empty, paths: ['Work'] })
})

function syncStore() {
  const values = new Map<string, unknown>()
  const listeners = new Map<string, Set<() => void>>()
  const value = (name: string, fallback: unknown) => ({
    Get: () => values.get(name) ?? fallback,
    Set(next: unknown) {
      values.set(name, next)
      const callbacks = listeners.get(name) ?? []

      for (const notify of callbacks) notify()
    },
    Changed: {
      Connect(notify: () => void) {
        if (!listeners.has(name)) listeners.set(name, new Set())

        listeners.get(name)!.add(notify)
      },
    },
  })

  return { values, store: { Value: value, Memory: value } }
}

test('sync defaults on and preserves disabled peers across upgrades and new windows', () => {
  const { values, store } = syncStore()

  values.set('groupSyncPeers', ['active'])
  values.set('groupSyncTimes', { active: 123, paused: 456 })
  const controls = groupSyncControls(store)

  expect(controls.enabled('active')).toBe(true)
  expect(controls.enabled('paused')).toBe(false)
  expect(controls.enabled('new')).toBe(true)
  controls.setEnabled('new', false)
  controls.setEnabled('paused', true)
  controls.setEnabled('active', false)
  values.set('groupSyncTimes', { active: 123, paused: 789, later: 900 })
  const reopened = groupSyncControls(store)

  expect(reopened.enabled('active')).toBe(false)
  expect(reopened.enabled('paused')).toBe(true)
  expect(reopened.enabled('new')).toBe(false)
  expect(reopened.enabled('later')).toBe(true)
  expect(values.get('groupSyncPeers')).toEqual(['active'])
})

test('the Desktop coordinator only advances the baseline after acknowledgement and retries stale writes on reconnect', async () => {
  const listeners: (() => void)[] = []
  const tasks: (() => Promise<void>)[] = []
  const enqueue = (job: () => Promise<void>) => tasks.push(job)

  async function drain() {
    while (tasks.length > 0) await tasks.shift()?.()
  }
  const { values, store } = syncStore()
  const old = JSON.stringify({ groups: { [a]: 'Work' }, paths: ['Work'], order: {}, rows: [] })

  values.set('groupSyncBase:wsl', old)
  expect(() => parseGroupLayout(old, server)).toThrow()

  const list = [
    { key: 'local', isLocal: true, state: 'ready' },
    { key: server, isLocal: false, state: 'failed' },
  ]
  const calls: string[] = []
  const layout = JSON.stringify({ ...empty, paths: ['Work'] })
  let remote = JSON.stringify(empty)
  let reject = true
  const subscriptions = new Set<string>()
  const services = {
    Servers: { List: () => list, Changed: { Connect: (f: () => void) => listeners.push(f) } },
    Store: store,
    System: { Now: () => 123_456 },
    Server: {
      OnEvent: (_name: string, { server: key }: { server: string }) => {
        if (list.every((entry) => entry.key !== key)) throw new Error('Unlisted event target')

        return {
          Connect: () => {
            subscriptions.add(key)

            return { Disconnect: () => subscriptions.delete(key) }
          },
        }
      },
      RpcAsync: async (_id: string, method: string, input: Record<string, string>, target: { server: string }) => {
        calls.push(`${target.server}:${method}`)

        if (method === 'state') return { ok: true, json: JSON.stringify(legacyState) }

        if (method === 'mergeGroups') {
          const local = emptyPreferencesDocument()

          local.user = { mcpServerGroupPaths: ['Work'], mcpServerGroups: { [other]: 'Work' } }
          const merged = mergeGroupLayouts(
            groupLayout(local, server),
            JSON.parse(input.layout),
            input.base && JSON.parse(input.base),
            server,
          )

          return { ok: true, json: JSON.stringify({ layout: JSON.stringify(merged), changed: false }) }
        }

        if (!input.layout) return { ok: true, json: remote }

        if (reject) return { ok: false, status: 409 }

        remote = input.layout

        return { ok: true, json: remote }
      },
    },
  }
  const ctx = { GetService: (name: keyof typeof services) => services[name] }

  startGroupSync(ctx, { spawn: enqueue, defer: enqueue }, () => {})
  await drain()
  expect(calls).toEqual([])
  expect(values.has('groupSyncPeers')).toBe(false)
  expect(values.get('groupSyncReasons')).toEqual({ wsl: 'Server offline' })
  list[1].state = 'ready'
  listeners[0]()
  await drain()
  expect(calls).toEqual(['wsl:state', 'wsl:groupLayout', 'local:mergeGroups', 'wsl:groupLayout'])
  expect(values.has('scopedGroupSyncBase:wsl')).toBe(false)
  expect(values.get('groupSyncReasons')).toEqual({ wsl: 'Layout changed. Retrying…' })
  reject = false
  listeners[0]()
  await drain()
  expect(values.get('scopedGroupSyncBase:wsl')).toBe(layout)
  expect(values.get('groupSyncBase:wsl')).toBe(old)
  expect(values.get('groupSyncReady')).toEqual([server])
  expect(values.get('groupSyncTimes')).toEqual({ wsl: 123_456 })
  const controls = groupSyncControls(store)

  controls.setEnabled(server, false)
  await drain()
  expect(values.get('groupSyncReady')).toEqual([])
  expect(calls).toHaveLength(8)
  expect([...subscriptions]).toEqual(['local', server])
  list.pop()
  for (const notify of listeners) notify()
  expect([...subscriptions]).toEqual(['local'])
  list.push({ key: server, isLocal: false, state: 'ready' })
  for (const notify of listeners) notify()
  await drain()
  expect(calls).toHaveLength(8)
  controls.setEnabled(server, true)
  await drain()
  expect(calls.slice(8)).toEqual(['wsl:state', 'wsl:groupLayout', 'local:mergeGroups'])
  expect(values.get('scopedGroupSyncBase:wsl')).toBe(layout)
  expect(values.get('groupSyncReady')).toEqual([server])
})

test('moves preserve descendants, empty siblings, case, and ordering across peers', () => {
  const desktop = emptyPreferencesDocument()

  desktop.user = {
    mcpServerGroupPaths: ['Work', 'Work/One', 'Work/Two', 'Dest', 'Dest/first'],
    mcpServerGroupOrder: { Work: ['Two', 'One'], Dest: ['first'] },
    mcpServerGroups: { [a]: 'Work/One', [other]: 'Work/Two' },
  }
  const moved = moveGroup(desktop, 'Work', 'Dest/work', { anchor: 'Dest/first', after: false })

  expect(moved.user.mcpServerGroupOrder).toEqual({ 'Dest/work': ['Two', 'One'], Dest: ['work', 'first'] })
  expect(moved.user.mcpServerGroups?.[a]).toBe('Dest/work/One')
  const lifted = moveGroup(moved, 'Dest/work', 'work', { anchor: '@server/wsl', after: true })

  expect(lifted.user.mcpServerGroupOrder?.['']).toEqual(['Dest', '@server/wsl', 'work'])
  expect(lifted.user.mcpServerGroupPaths).not.toContain('@server/wsl')
  expect(() => moveGroup(desktop, 'Work', 'Work/One/Work')).toThrow('itself')
  expect(() => moveGroup(desktop, 'Work', 'Dest')).toThrow('exists')
  expect(() => moveGroup(desktop, 'Work', '@server/wsl/Work')).toThrow('same server')
  const transition = { id: `${Date.now()}-${crypto.randomUUID()}`, from: 'Work', to: 'Dest/work' }
  const next = groupLayout(recordTransition(moved, transition), server)
  const merged = applyGroupLayout(desktop, server, next)

  expect(merged.user.mcpServerGroups?.[other]).toBe('Dest/work/Two')
  const deletion = { id: `${Date.now() + 10}-${crypto.randomUUID()}`, from: 'Dest' }
  const removed = recordTransition(
    applyPreferencesUpdate(merged, { user: { mcpServerGroupDelete: { path: 'Dest' } } }),
    deletion,
  )
  const after = applyGroupLayout(merged, server, groupLayout(removed, server))

  expect(after.user.mcpServerGroups?.[other]).not.toBe('Dest/work/Two')
  const undo = recordTransition(
    { ...merged, user: { ...merged.user, mcpGroupEdits: removed.user.mcpGroupEdits } },
    { id: `${Date.now() + 20}-${crypto.randomUUID()}`, from: 'Dest', undo: deletion.id },
  )

  expect(applyGroupLayout(after, server, groupLayout(undo, server)).user.mcpServerGroups?.[other]).toBe('Dest/work/Two')
})

test('subgroup row placement follows renames, sibling moves, sync scope and deletion', () => {
  const doc = emptyPreferencesDocument()

  doc.user = {
    mcpServerGroupPaths: ['Work', 'Tools', 'Other', 'Work/Child'],
    mcpServerGroups: { [a]: 'Work', [other]: 'Work', [b]: 'Tools' },
  }
  const moved = moveGroup(doc, 'Tools', 'Work/Tools', undefined, a)

  expect(moved.user.mcpGroupAfterRow).toEqual({ 'Work/Tools': a })
  expect(groupLayout(moved, 'local').afterRow).toBeUndefined()
  const projected = groupLayout(moved, server)
  const synced = mergeGroupLayouts(groupLayout(doc, server), projected, groupLayout(doc, server), server)

  expect(synced.afterRow).toEqual({ 'Work/Tools': a })
  expect(applyGroupLayout(doc, server, synced).user.mcpGroupAfterRow).toEqual({ 'Work/Tools': a })
  expect(() => parseGroupLayout(JSON.stringify({ ...projected, afterRow: { 'Work/Tools': other } }), server)).toThrow(
    'foreign',
  )
  expect(() => moveGroup(doc, 'Tools', 'Work/Tools', undefined, b)).toThrow('no longer exists')
  const inserted = applyPreferencesUpdate(moved, {
    user: { mcpServerGroup: { name: other, group: 'Work', order: [a, other], afterRow: a } },
  })

  expect(inserted.user.mcpGroupAfterRow).toEqual({ 'Work/Tools': other })
  const first = moveGroup(moved, 'Work/Tools', 'Work/Tools', undefined, '@start')

  for (const peer of [server, 'local']) {
    const base = groupLayout(moved, peer)
    const next = mergeGroupLayouts(base, groupLayout(first, peer), base, peer)

    expect(next.afterRow).toEqual({ 'Work/Tools': '@start' })
    const updated = applyGroupLayout(moved, peer, next)

    expect(updated.user.mcpGroupAfterRow).toEqual({ 'Work/Tools': '@start' })
  }
  const renamed = moveGroup(moved, 'Work', 'work')

  expect(renamed.user.mcpGroupAfterRow).toEqual({ 'work/Tools': a })
  const adjacent = moveGroup(renamed, 'Other', 'work/Other', { anchor: 'work/Tools', after: true })

  expect(adjacent.user.mcpGroupAfterRow).toEqual({ 'work/Tools': a, 'work/Other': a })
  const repositioned = moveGroup(adjacent, 'work/Tools', 'work/Tools', undefined, other)

  expect(repositioned.user.mcpGroupAfterRow?.['work/Tools']).toBe(other)
  const without = applyPreferencesUpdate(repositioned, { user: { mcpServerGroupDelete: { path: 'work/Tools' } } })

  expect(without.user.mcpGroupAfterRow).toEqual({ 'work/Other': a })
  const cleared = applyPreferencesUpdate(without, { user: { mcpServerGroup: { name: a, group: 'work/Child' } } })

  expect(cleared.user.mcpGroupAfterRow).toBeUndefined()
})

test('large layouts preserve every path, anchor and distinct long preset name on a round trip', () => {
  const paths = Array.from({ length: 601 }, (_, i) => `Parent/Group ${i}`)
  const anchors = Object.fromEntries(paths.map((path) => [path, '@start']))
  const presets = Object.fromEntries(paths.map((path) => [`${'P'.repeat(90)}${path}`, { docs: 'enabled' }]))
  const user = { mcpServerGroupPaths: paths, mcpGroupAfterRow: anchors, mcpPresets: presets }
  const parsed = parsePreferencesDocument({ ...emptyPreferencesDocument(), user })

  expect(parsePreferencesDocument(structuredClone(parsed)).user).toMatchObject(user)
})

test('sync handles multi-level ancestor+descendant deletion, prototype group names, and bounds transitions at 256', () => {
  // Multi-level ancestor+descendant deletion must not deadlock applyGroupLayout.
  const local = emptyPreferencesDocument()

  local.user = {
    mcpServerGroupPaths: ['Parent', 'Parent/Child', 'Parent/Child/Leaf'],
    mcpServerGroups: { [other]: 'Parent/Child/Leaf' },
  }
  const next = parseGroupLayout(
    JSON.stringify({ scoped: true, groups: {}, paths: ['Parent'], order: {}, rows: [] }),
    server,
  )
  const applied = applyGroupLayout(local, server, next)

  expect(groupLayout(applied, server).paths).toEqual(['Parent'])
  expect(applied.user.mcpServerGroups?.[other]).toBe('Parent')

  // Prototype property names (toString, constructor) never throw during merge/apply.
  const protoLocal = emptyPreferencesDocument()

  protoLocal.user = {
    mcpServerGroupPaths: ['toString', 'toString/Child'],
    mcpServerGroupOrder: { toString: ['Child'] },
    mcpServerGroups: { [a]: 'toString/Child' },
  }
  const protoRemote = emptyPreferencesDocument()
  const merged = mergeGroupLayouts(groupLayout(protoLocal, server), groupLayout(protoRemote, server), undefined, server)

  expect(merged.order.toString).toEqual(['Child'])
  expect(applyGroupLayout(protoRemote, server, merged).user.mcpServerGroupOrder?.toString).toEqual(['Child'])

  // Transition log stays bounded at 256 entries while preserving long offline history.
  let doc = emptyPreferencesDocument()

  for (let index = 0; index < 270; index += 1) {
    doc = recordTransition(doc, {
      id: `${String(1_700_000_000_000 + index)}-${crypto.randomUUID()}`,
      from: `Group${index}`,
    })
  }

  expect(doc.user.mcpGroupEdits).toHaveLength(256)
  expect(doc.user.mcpGroupEdits?.[0].from).toBe('Group14')
  expect(doc.user.mcpGroupEdits?.at(-1)?.from).toBe('Group269')

  // Malformed JSON or null payload throws domain error instead of SyntaxError/TypeError.
  expect(() => parseGroupLayout('{bad', server)).toThrow('Invalid or foreign')
  expect(() => parseGroupLayout('null', server)).toThrow('Invalid or foreign')
})

test('group sync pauses persistent auth/404 errors and avoids redundant fan-out on single-peer events', async () => {
  const listeners = {
    servers: new Set<() => void>(),
    events: new Map<string, Set<(event: unknown) => void>>(),
  }
  const values = new Map<string, { get: () => unknown; set: (v: unknown) => void }>()
  const makeValue = (key: string, initial: unknown) => {
    if (!values.has(key)) {
      let current = initial
      const subs = new Set<() => void>()

      values.set(key, {
        get: () => current,
        set: (next: unknown) => {
          current = next
          for (const cb of subs) cb()
        },
        Changed: {
          Connect: (cb: () => void) => {
            subs.add(cb)

            return { Disconnect: () => void subs.delete(cb) }
          },
        },
      } as unknown as { get: () => unknown; set: (v: unknown) => void })
    }

    const entry = values.get(key) as unknown as {
      get: () => unknown
      set: (v: unknown) => void
      Changed: { Connect: (cb: () => void) => { Disconnect: () => void } }
    }

    return { Get: entry.get, Set: entry.set, Changed: entry.Changed }
  }
  const serversList = [
    { key: 'local', isLocal: true, state: 'ready' },
    { key: 'peer-a', isLocal: false, state: 'ready' },
    { key: 'peer-b', isLocal: false, state: 'ready' },
  ]
  const rpcCalls: { server?: string; method: string }[] = []
  let pollFn: (() => void) | undefined
  const queued: (() => Promise<void>)[] = []
  const ctx = {
    GetService: (name: string) => {
      if (name === 'Servers')
        return {
          List: () => serversList,
          Changed: { Connect: (cb: () => void) => void listeners.servers.add(cb) },
        }

      if (name === 'Store') return { Value: makeValue, Memory: makeValue }

      if (name === 'System') return { Now: () => 1_700_000_000_000 }

      return {
        OnEvent: (_event: string, opts?: { server?: string }) => ({
          Connect: (cb: (event: unknown) => void) => {
            const key = opts?.server ?? '*'
            const set = listeners.events.get(key) ?? new Set()

            set.add(cb)
            listeners.events.set(key, set)

            return { Disconnect: () => void set.delete(cb) }
          },
        }),
        RpcAsync: async (_id: string, method: string, _input: unknown, opts?: { server?: string }) => {
          rpcCalls.push({ server: opts?.server, method })

          if (opts?.server === 'peer-a') return { ok: false, status: 403, json: { message: 'Forbidden' } }

          if (method === 'state') return { ok: true, json: JSON.stringify(legacyState) }

          if (method === 'groupLayout')
            return {
              ok: true,
              status: 200,
              json: { output: JSON.stringify({ scoped: true, groups: {}, paths: [], order: {}, rows: [] }) },
            }

          return {
            ok: true,
            status: 200,
            json: {
              output: JSON.stringify({
                layout: JSON.stringify({ scoped: true, groups: {}, paths: [], order: {}, rows: [] }),
                changed: false,
              }),
            },
          }
        },
      }
    },
  }

  startGroupSync(
    ctx,
    {
      spawn: (fn: () => Promise<void>) => queued.push(fn),
      defer: (fn: () => Promise<void>) => queued.push(fn),
    },
    (fn: () => void) => {
      pollFn = fn
    },
  )
  const drain = async () => {
    while (queued.length > 0) await queued.shift()?.()
  }

  await drain()
  expect(rpcCalls.filter((call) => call.server === 'peer-a')).toHaveLength(1)

  // Periodic 5s poll skips paused 403 peer-a and already-ready idle peer-b.
  rpcCalls.length = 0
  pollFn?.()
  await drain()
  expect(rpcCalls).toHaveLength(0)

  // Single-peer groupsChanged event only syncs peer-b, not peer-a (even when payload omits serverId).
  const peerBListeners = listeners.events.get('peer-b') ?? []

  for (const cb of peerBListeners) cb({})
  await drain()
  expect(rpcCalls.some((call) => call.server === 'peer-b')).toBe(true)
  expect(rpcCalls.some((call) => call.server === 'peer-a')).toBe(false)
})

test('group sync protects against corrupt baselines and empty remotes, handles SSE echoes and concurrent local edits, and cleans up on abort', async () => {
  const listeners = {
    servers: new Set<() => void>(),
    events: new Map<string, Set<(event: unknown) => void>>(),
  }
  const { values, store } = syncStore()
  const serversList = [
    { key: 'local', isLocal: true, state: 'ready' },
    { key: 'peer-a', isLocal: false, state: 'ready' },
    { key: 'peer-b', isLocal: false, state: 'ready' },
  ]
  const workLayout = JSON.stringify({ scoped: true, groups: {}, paths: ['Work'], order: {}, rows: [] })
  const emptyLayout = JSON.stringify({ scoped: true, groups: {}, paths: [], order: {}, rows: [] })
  const peerLayouts = new Map<string, string>([['peer-b', emptyLayout]])
  const mergeInputs: Record<string, string>[] = []
  const rpcCalls: { server?: string; method: string; input: Record<string, string> }[] = []
  let now = 1_700_000_000_000
  const failPeerA = true
  let mergeChanged = false
  let mergeResultLayout = workLayout
  let onMergeHook: (() => Promise<void>) | undefined
  let onWriteHook: (() => void) | undefined
  let corruptBaseOnce = false
  let conflictCount = 0
  let clearedInterval: unknown
  const fakeInterval = { id: 'sync-interval' } as unknown as ReturnType<typeof setInterval>
  const originalClearInterval = globalThis.clearInterval
  const ac = new AbortController()

  // Seed non-empty baseline for peer-b while remote peer-b is completely empty (fresh wipe).
  values.set('scopedGroupSyncBase:peer-b', workLayout)

  const queued: (() => Promise<void>)[] = []
  const drain = async () => {
    while (queued.length > 0) await queued.shift()?.()
  }
  const emit = (serverKey: string, payload: unknown = {}) => {
    const callbacks = listeners.events.get(serverKey)

    if (!callbacks) return

    for (const cb of callbacks) cb(payload)
  }

  const ctx = {
    GetService: (name: string) => {
      if (name === 'Servers')
        return {
          List: () => serversList,
          Changed: { Connect: (cb: () => void) => void listeners.servers.add(cb) },
        }

      if (name === 'Store') return store

      if (name === 'System') return { Now: () => now }

      return {
        OnEvent: (_event: string, opts?: { server?: string }) => ({
          Connect: (cb: (event: unknown) => void) => {
            const key = opts?.server ?? '*'
            const set = listeners.events.get(key) ?? new Set()

            set.add(cb)
            listeners.events.set(key, set)

            return { Disconnect: () => void set.delete(cb) }
          },
        }),
        RpcAsync: async (_id: string, method: string, input: Record<string, string>, opts?: { server?: string }) => {
          rpcCalls.push({ server: opts?.server, method, input })

          if (opts?.server === 'peer-a' && failPeerA) return { ok: false, status: 403, json: { message: 'Forbidden' } }

          if (method === 'state') {
            return { ok: true, status: 200, json: { output: JSON.stringify(legacyState) } }
          }

          if (method === 'mergeGroups') {
            mergeInputs.push({ ...input })

            if (onMergeHook) {
              const hook = onMergeHook

              onMergeHook = undefined
              await hook()
            }

            if (corruptBaseOnce && input.base) {
              corruptBaseOnce = false

              return { ok: false, status: 400, json: { message: 'Invalid or foreign MCP group layout' } }
            }

            return {
              ok: true,
              status: 200,
              json: { output: JSON.stringify({ layout: mergeResultLayout, changed: mergeChanged }) },
            }
          }

          if (method === 'groupLayout' && input.layout === undefined) {
            return {
              ok: true,
              status: 200,
              json: { output: peerLayouts.get(opts?.server ?? '') ?? emptyLayout },
            }
          }

          if (method === 'groupLayout' && input.layout !== undefined) {
            if (conflictCount > 0) {
              conflictCount -= 1

              return { ok: false, status: 409, json: { message: 'MCP groups changed during sync' } }
            }

            peerLayouts.set(opts?.server ?? '', input.layout)
            onWriteHook?.()

            return { ok: true, status: 200, json: { output: input.layout } }
          }

          return { ok: false, status: 500 }
        },
      }
    },
  }

  globalThis.clearInterval = (id?: ReturnType<typeof setInterval>) => {
    clearedInterval = id
    originalClearInterval(id)
  }

  try {
    startGroupSync(
      ctx,
      {
        spawn: (fn: () => Promise<void>) => queued.push(fn),
        defer: (fn: () => Promise<void>) => queued.push(fn),
        signal: ac.signal,
      },
      () => fakeInterval,
    )

    // 1) Empty remote peer-b with non-empty baseline omits `base` so local layout is preserved,
    //    and peer-a is paused on 403.
    await drain()
    expect(mergeInputs).toHaveLength(1)
    expect(mergeInputs[0].base).toBeUndefined()
    expect(peerLayouts.get('peer-b')).toBe(workLayout)
    expect(values.get('scopedGroupSyncBase:peer-b')).toBe(workLayout)

    // 2) Self-echo from peer-b's write does NOT trigger a redundant sync round-trip.
    rpcCalls.length = 0
    emit('peer-b')
    await drain()
    expect(rpcCalls).toHaveLength(0)

    // 3) Next genuine peer-b edit DOES sync; if baseline is corrupt, client clears baseline and retries once without base.
    const teamLayout = JSON.stringify({ scoped: true, groups: {}, paths: ['Team'], order: {}, rows: [] })

    peerLayouts.set('peer-b', teamLayout)
    mergeResultLayout = teamLayout
    mergeChanged = true
    corruptBaseOnce = true
    mergeInputs.length = 0
    rpcCalls.length = 0
    emit('peer-b')
    await drain()
    expect(mergeInputs).toHaveLength(2)
    expect(mergeInputs[0].base).toBe(workLayout)
    expect(mergeInputs[1].base).toBeUndefined()
    expect(values.get('scopedGroupSyncBase:peer-b')).toBe(teamLayout)
    // Fan-out on changed:true skips paused peer-a.
    expect(rpcCalls.some((call) => call.server === 'peer-a')).toBe(false)

    // 4) Delayed async local SSE echo from our own mergeGroups(changed: true) is suppressed and does NOT unpause peer-a.
    rpcCalls.length = 0
    emit('local', { serverId: 'local' })
    await drain()
    expect(rpcCalls).toHaveLength(0)

    // 5) Genuine local edit arriving DURING mergeGroups(changed: false) is not dropped and skips paused peer-a.
    mergeChanged = false
    rpcCalls.length = 0
    onMergeHook = async () => {
      emit('local', { serverId: 'local' })
    }
    emit('peer-b')
    await drain()
    // First sync from peer-b + follow-up non-unpausing sync triggered by concurrent local event = 2 peer-b reads, 0 peer-a.
    expect(rpcCalls.filter((call) => call.server === 'peer-b' && call.method === 'groupLayout')).toHaveLength(2)
    expect(rpcCalls.some((call) => call.server === 'peer-a')).toBe(false)

    // 6) In-flight peer write echo arriving during write does not cause redundant sync.
    const nextLayout = JSON.stringify({ scoped: true, groups: {}, paths: ['Next'], order: {}, rows: [] })

    mergeResultLayout = nextLayout
    onWriteHook = () => {
      emit('peer-b', { serverId: 'peer-b' })
    }
    rpcCalls.length = 0
    emit('local', { serverId: 'local' })
    await drain()
    expect(rpcCalls.filter((call) => call.server === 'peer-b' && call.method === 'groupLayout')).toHaveLength(2)
    onWriteHook = undefined

    // 7) Exhausting conflict retries resets on explicit refresh(true), and abort clears interval & retry timers.
    now += 60_000
    mergeResultLayout = workLayout
    conflictCount = 10
    for (let attempt = 0; attempt < 5; attempt++) {
      emit('local', { serverId: 'local' })
      await drain()
    }
    // Explicit refresh(true) via servers.Changed resets conflictAttempts so a conflict schedules a timer again.
    conflictCount = 1
    for (const cb of listeners.servers) cb()
    await drain()

    // Abort clears interval and pending conflict retry timers, preventing further work.
    ac.abort()
    expect(clearedInterval).toBe(fakeInterval)
    rpcCalls.length = 0
    emit('local', { serverId: 'local' })
    await drain()
    expect(rpcCalls).toHaveLength(0)
  } finally {
    globalThis.clearInterval = originalClearInterval
  }
})

test('startGroupSync retries transient HTTP 400 rpc.unavailable without pausing the peer or flashing stale errors', async () => {
  const { values, store } = syncStore()
  const serverList = [
    { key: 'local', isLocal: true, state: 'ready' },
    { key: 'ubuntu', isLocal: false, state: 'ready' },
  ]
  const workLayout = JSON.stringify({ scoped: true, groups: {}, paths: ['main'], order: {}, rows: [] })
  let readAttempts = 0
  let mergeAttempts = 0
  const ac = new AbortController()
  const originalClearInterval = globalThis.clearInterval
  const originalSetTimeout = globalThis.setTimeout
  const timers: (() => void)[] = []

  globalThis.setTimeout = ((fn: () => void) => {
    timers.push(fn)

    return { unref() {} } as unknown as ReturnType<typeof setTimeout>
  }) as typeof setTimeout
  globalThis.clearInterval = () => {}

  try {
    let settled: Promise<void> = Promise.resolve()
    const scheduler = {
      signal: ac.signal,
      spawn(fn: () => Promise<void> | void) {
        settled = settled.then(async () => {
          await fn()
        })
      },
      defer(fn: () => Promise<void> | void) {
        settled = settled.then(async () => {
          await fn()
        })
      },
    }
    const ctx = {
      GetService(name: string) {
        if (name === 'Store') return store

        if (name === 'Servers')
          return {
            List: () => serverList,
            Changed: { Connect: () => ({ Disconnect() {} }) },
          }

        if (name === 'Server')
          return {
            OnEvent: () => ({ Connect: () => ({ Disconnect() {} }) }),
            async RpcAsync(_id: string, method: string, _input: unknown, options?: { server?: string }) {
              if (method === 'groupLayout' && options?.server === 'ubuntu') {
                readAttempts += 1

                if (readAttempts === 1) {
                  return {
                    ok: false,
                    status: 400,
                    json: {
                      _tag: 'RpcError',
                      type: 'rpc.unavailable',
                      message: 'RPC is unavailable: opencode-mcp-deck.preferences',
                    },
                  }
                }

                return { ok: true, status: 200, json: { output: workLayout } }
              }

              if (method === 'state') {
                return { ok: true, status: 200, json: { output: JSON.stringify(legacyState) } }
              }

              if (method === 'mergeGroups') {
                mergeAttempts += 1

                if (mergeAttempts === 1) {
                  return {
                    ok: false,
                    status: 400,
                    json: {
                      _tag: 'RpcError',
                      type: 'rpc.unavailable',
                      message: 'RPC is unavailable: opencode-mcp-deck.preferences',
                    },
                  }
                }

                return {
                  ok: true,
                  status: 200,
                  json: { output: JSON.stringify({ changed: false, layout: workLayout }) },
                }
              }

              return { ok: true, status: 200, json: { output: workLayout } }
            },
          }

        return { Now: () => 1_700_000_000_000 }
      },
    }

    startGroupSync(ctx, scheduler, () => 1)
    await settled
    // First attempt failed at groupLayout with 400 rpc.unavailable -> scheduled retry.
    expect(readAttempts).toBe(1)
    expect(timers).toHaveLength(1)

    // Run retry #1 -> groupLayout succeeds, mergeGroups fails with 400 rpc.unavailable -> schedules retry #2.
    timers.shift()!()
    await settled
    expect(readAttempts).toBe(2)
    expect(mergeAttempts).toBe(1)
    expect(timers).toHaveLength(1)

    // Run retry #2 -> both succeed and peer converges to ready with empty error reason.
    timers.shift()!()
    await settled
    expect(readAttempts).toBe(3)
    expect(mergeAttempts).toBe(2)
    expect(values.get('groupSyncReady')).toEqual(['ubuntu'])
    expect((values.get('groupSyncReasons') as Record<string, string>)?.ubuntu ?? '').toBe('')
    ac.abort()
  } finally {
    globalThis.setTimeout = originalSetTimeout
    globalThis.clearInterval = originalClearInterval
  }
})

test('startGroupSync clears stale baselines for offline peers when local recovers from an empty preferences file', async () => {
  const { values, store } = syncStore()
  const wsl = 'http://127.0.0.1:49375'
  const ubuntu = 'ssh:68e13c4e-09f9-4040-8370-0f9d4071f8ec'
  const wslBrowse = JSON.stringify([wsl, 'browse'])
  const ubuBrowse = JSON.stringify([ubuntu, 'browse'])
  const wslLayout = JSON.stringify({
    scoped: true,
    groups: { [wslBrowse]: 'main' },
    paths: ['main'],
    order: {},
    rows: [],
  })
  const ubuLayout = JSON.stringify({
    scoped: true,
    groups: { [ubuBrowse]: 'main' },
    paths: ['main'],
    order: {},
    rows: [],
  })

  // Both peers previously synced, so Desktop Store still holds non-empty baselines for both.
  values.set('groupSyncDisabledPeers', [])
  values.set(`scopedGroupSyncBase:${wsl}`, wslLayout)
  values.set(`scopedGroupSyncBase:${ubuntu}`, ubuLayout)
  values.set('groupSyncTimes', { [wsl]: 1000, [ubuntu]: 1000 })

  const serverList = [
    { key: 'local', isLocal: true, state: 'ready' },
    { key: wsl, isLocal: false, state: 'ready' },
    { key: ubuntu, isLocal: false, state: 'offline' },
  ]
  const mergeCalls: { server?: string; base?: string }[] = []
  const serversChanged: (() => void)[] = []
  const ac = new AbortController()
  const originalClearInterval = globalThis.clearInterval

  globalThis.clearInterval = () => {}

  try {
    let settled: Promise<void> = Promise.resolve()
    const scheduler = {
      signal: ac.signal,
      spawn(fn: () => Promise<void> | void) {
        settled = settled.then(async () => {
          await fn()
        })
      },
      defer(fn: () => Promise<void> | void) {
        settled = settled.then(async () => {
          await fn()
        })
      },
    }
    const ctx = {
      GetService(name: string) {
        if (name === 'Store') return store

        if (name === 'Servers')
          return {
            List: () => serverList,
            Changed: {
              Connect: (cb: () => void) => ({ Disconnect: () => serversChanged.splice(serversChanged.indexOf(cb), 1) }),
            },
          }

        if (name === 'Server')
          return {
            OnEvent: () => ({ Connect: () => ({ Disconnect() {} }) }),
            async RpcAsync(
              _id: string,
              method: string,
              input: { server?: string; base?: string },
              options?: { server?: string },
            ) {
              if (method === 'groupLayout') {
                return { ok: true, status: 200, json: { output: options?.server === ubuntu ? ubuLayout : wslLayout } }
              }

              if (method === 'state') {
                return { ok: true, status: 200, json: { output: JSON.stringify(legacyState) } }
              }

              if (method === 'mergeGroups') {
                mergeCalls.push({ server: input.server, base: input.base })

                if (input.server === wsl) {
                  return {
                    ok: true,
                    status: 200,
                    json: { output: JSON.stringify({ changed: true, layout: wslLayout, localWasEmpty: true }) },
                  }
                }

                return { ok: true, status: 200, json: { output: JSON.stringify({ changed: true, layout: ubuLayout }) } }
              }

              return { ok: true, status: 200, json: { output: ubuLayout } }
            },
          }

        return { Now: () => 1_700_000_000_000 }
      },
    }

    // Intercept Servers.Changed.Connect so we can bring ubuntu online after wsl recovers local.
    const origGet = ctx.GetService.bind(ctx)

    ctx.GetService = (name: string) => {
      if (name === 'Servers')
        return {
          List: () => serverList,
          Changed: {
            Connect(cb: () => void) {
              serversChanged.push(cb)

              return { Disconnect() {} }
            },
          },
        }

      return origGet(name)
    }

    startGroupSync(ctx, scheduler, () => 1)
    await settled

    // When wsl recovered the empty local preferences file, ubuntu's stale baseline was cleared immediately.
    expect(values.get(`scopedGroupSyncBase:${wsl}`)).toBe(wslLayout)
    expect(values.get(`scopedGroupSyncBase:${ubuntu}`)).toBe('')

    // Later (even after restart), ubuntu comes online and merges WITHOUT its stale baseline -> main is preserved.
    serverList[2].state = 'ready'
    for (const cb of serversChanged) cb()
    await settled
    const ubuntuMerge = mergeCalls.find((call) => call.server === ubuntu)

    expect(ubuntuMerge).toBeDefined()
    expect(ubuntuMerge?.base).toBeUndefined()
    expect(values.get(`scopedGroupSyncBase:${ubuntu}`)).toBe(ubuLayout)
    ac.abort()
  } finally {
    globalThis.clearInterval = originalClearInterval
  }
})

test('two Desktops with distinct client transport keys converge via the remote server canonical serverId', async () => {
  const canonicalId = 'srv:3b7422de-a5bc-4215-8321-84200edc93f4'
  const winTransport = 'http://127.0.0.1:49375'
  const macTransport = 'ssh:e45d3a9b-1c50-4c75-82c6-4e5173b33e8d'
  let remoteDoc = emptyPreferencesDocument()

  remoteDoc.user = {
    serverId: canonicalId,
    mcpServerGroupPaths: ['main'],
    mcpServerGroups: { [JSON.stringify([canonicalId, 'browse'])]: 'main' },
  }

  let macDoc = emptyPreferencesDocument()

  macDoc.user = { mcpServerGroupPaths: ['main'] }

  const macValues = new Map<string, unknown>([
    [`scopedGroupSyncBase:${macTransport}`, JSON.stringify(groupLayout(emptyPreferencesDocument(), macTransport))],
  ])
  const makeStore = (values: Map<string, unknown>) => ({
    Value: (key: string, fallback: unknown) => ({
      Get: () => (values.has(key) ? values.get(key) : fallback),
      Set: (value: unknown) => values.set(key, value),
      Changed: { Connect: () => ({ Disconnect() {} }) },
    }),
    Memory: (key: string, fallback: unknown) => ({
      Get: () => (values.has(key) ? values.get(key) : fallback),
      Set: (value: unknown) => values.set(key, value),
      Changed: { Connect: () => ({ Disconnect() {} }) },
    }),
  })
  const makeCoordinator = (
    transport: string,
    values: Map<string, unknown>,
    getLocal: () => typeof macDoc,
    setLocal: (d: typeof macDoc) => void,
  ) => {
    const queued: (() => Promise<void>)[] = []
    const ac = new AbortController()
    const mergeInputs: Record<string, string>[] = []
    const ctx = {
      GetService(name: string) {
        if (name === 'Store') return makeStore(values)

        if (name === 'Servers')
          return {
            List: () => [
              { key: 'local', isLocal: true, state: 'ready' },
              { key: transport, isLocal: false, state: 'ready' },
            ],
            Changed: { Connect: () => ({ Disconnect() {} }) },
          }

        if (name === 'Server')
          return {
            OnEvent: () => ({ Connect: () => ({ Disconnect() {} }) }),
            RpcAsync: async (
              _id: string,
              method: string,
              input: Record<string, string>,
              opts?: { server?: string },
            ) => {
              if (method === 'state') {
                return {
                  ok: true,
                  status: 200,
                  json: {
                    output: JSON.stringify({
                      ...legacyState,
                      serverId: opts?.server === transport ? canonicalId : 'srv:desktop',
                    }),
                  },
                }
              }

              if (method === 'groupLayout' && opts?.server === transport) {
                if (input.layout === undefined) {
                  return {
                    ok: true,
                    status: 200,
                    json: { output: JSON.stringify(groupLayout(remoteDoc, input.server)) },
                  }
                }

                remoteDoc = applyGroupLayout(remoteDoc, input.server, parseGroupLayout(input.layout, input.server))

                return { ok: true, status: 200, json: { output: JSON.stringify(groupLayout(remoteDoc, input.server)) } }
              }

              if (method === 'mergeGroups' && opts?.server === 'local') {
                mergeInputs.push({ ...input })
                const local = getLocal()
                const merged = mergeGroupLayouts(
                  groupLayout(local, input.server),
                  parseGroupLayout(input.layout, input.server),
                  input.base ? parseGroupLayout(input.base, input.server) : undefined,
                  input.server,
                )
                const next = applyGroupLayout(local, input.server, merged)
                const changed = next !== local

                setLocal(next)

                return {
                  ok: true,
                  status: 200,
                  json: {
                    output: JSON.stringify({ changed, layout: JSON.stringify(groupLayout(next, input.server)) }),
                  },
                }
              }

              return { ok: false, status: 500 }
            },
          }

        return { Now: () => 1_700_000_000_000 }
      },
    }

    startGroupSync(
      ctx,
      {
        signal: ac.signal,
        spawn: (fn: () => Promise<void>) => queued.push(fn),
        defer: (fn: () => Promise<void>) => queued.push(fn),
      },
      () => 1,
    )

    return {
      mergeInputs,
      drain: async () => {
        while (queued.length > 0) await queued.shift()!()
      },
      stop: () => ac.abort(),
    }
  }

  let winDoc = emptyPreferencesDocument()

  winDoc.user = {
    mcpServerGroupPaths: ['main'],
    mcpServerGroups: { [JSON.stringify([canonicalId, 'browse'])]: 'main' },
  }
  const winValues = new Map<string, unknown>()
  const originalClearInterval = globalThis.clearInterval

  globalThis.clearInterval = () => {}
  try {
    const mac = makeCoordinator(
      macTransport,
      macValues,
      () => macDoc,
      (d) => (macDoc = d),
    )
    const win = makeCoordinator(
      winTransport,
      winValues,
      () => winDoc,
      (d) => (winDoc = d),
    )

    await mac.drain()
    await win.drain()

    // Mac ignored stale scopedGroupSyncBase:<macTransport> and synced under canonicalId.
    expect(macDoc.user.mcpServerGroups).toEqual({ [JSON.stringify([canonicalId, 'browse'])]: 'main' })
    expect(macValues.get(`serverGroupSyncBase:${canonicalId}`)).toBe(
      JSON.stringify(groupLayout(remoteDoc, canonicalId)),
    )
    expect(mac.mergeInputs[0]).toMatchObject({ server: canonicalId, legacyServer: macTransport })

    // Windows converged cleanly with the exact same canonical layout and baseline key.
    expect(winDoc.user.mcpServerGroups).toEqual({ [JSON.stringify([canonicalId, 'browse'])]: 'main' })
    expect(winValues.get(`serverGroupSyncBase:${canonicalId}`)).toBe(
      JSON.stringify(groupLayout(remoteDoc, canonicalId)),
    )
    expect(win.mergeInputs[0]).toMatchObject({ server: canonicalId, legacyServer: winTransport })

    mac.stop()
    win.stop()
  } finally {
    globalThis.clearInterval = originalClearInterval
  }
})

test('canonical recovery survives a new coordinator, serializes aliases and checks both endpoints', async () => {
  const { values, store } = syncStore()
  const old = JSON.stringify({ ...empty, paths: ['Beta'] })

  values.set('serverGroupSyncBase:srv:B', old)
  const merges: Record<string, string>[] = []
  let inFlight = 0
  let peak = 0
  let localId: string | undefined = 'srv:local'

  async function run(id: string, transports: string[], recover = false) {
    const tasks: Promise<void>[] = []
    const ac = new AbortController()
    const services = {
      Store: store,
      Servers: {
        List: () => ['local', ...transports].map((key) => ({ key, state: 'ready', isLocal: key === 'local' })),
        Changed: { Connect() {} },
      },
      Server: {
        OnEvent: () => ({ Connect() {} }),
        async RpcAsync(_rpc: string, method: string, input: Record<string, string>, target: { server: string }) {
          const reply = (value: unknown) => ({ ok: true, json: { output: JSON.stringify(value) } })

          if (method === 'state') return reply({ ...legacyState, serverId: target.server === 'local' ? localId : id })

          if (method === 'groupLayout') {
            inFlight++
            peak = Math.max(peak, inFlight)

            return reply(JSON.parse(old))
          }

          merges.push(input)
          inFlight--

          return reply({ layout: old, changed: false, localWasEmpty: recover })
        },
      },
    }
    const start = (fn: () => Promise<void>) => tasks.push(fn())

    startGroupSync(
      { GetService: (name: keyof typeof services) => services[name] },
      { signal: ac.signal, spawn: start, defer: start },
      () => {},
    )
    await Promise.all(tasks)
    ac.abort()
  }
  await run('srv:A', ['ssh:a'], true)
  values.delete('serverCanonicalIds')
  await run('srv:B', ['ssh:b', 'ssh:other'])
  expect(merges[1].base).toBeUndefined()
  expect(merges[2].base).toBe(old)
  expect(peak).toBe(1)
  localId = undefined
  await run('srv:C', ['ssh:b'])
  expect(merges.at(-1)?.server).toBe('srv:C')
  expect(merges.at(-1)?.legacyServer).toBeUndefined()
  await run('', ['ssh:b'])
  expect(merges.at(-1)?.server).toBe('ssh:b')
  expect(merges.at(-1)?.legacyServer).toBeUndefined()
})

test('idle sync discovers a legacy peer upgraded at the same address without a connection event', async () => {
  const { store } = syncStore()
  const tasks: Promise<void>[] = []
  const merges: Record<string, string>[] = []
  let tick!: () => void
  let now = 100_000
  const peer: { id?: string } = {}
  const services = {
    Store: store,
    System: { Now: () => now },
    Servers: {
      List: () => ['local', 'ssh:peer'].map((key) => ({ key, state: 'ready', isLocal: key === 'local' })),
      Changed: { Connect() {} },
    },
    Server: {
      OnEvent: () => ({ Connect() {} }),
      async RpcAsync(_rpc: string, method: string, input: Record<string, string>, target: { server: string }) {
        const reply = (value: unknown) => ({ ok: true, json: { output: JSON.stringify(value) } })

        if (method === 'state')
          return reply({ ...legacyState, serverId: target.server === 'local' ? 'srv:local' : peer.id })

        if (method === 'groupLayout') return reply(empty)

        merges.push(input)

        return reply({ layout: JSON.stringify(empty), changed: false })
      },
    },
  }
  const start = (fn: () => Promise<void>) => tasks.push(fn())

  startGroupSync(
    { GetService: (name: keyof typeof services) => services[name] },
    { spawn: start, defer: start },
    (cb: () => void) => {
      tick = cb
    },
  )
  await Promise.all(tasks)
  expect(merges[0].server).toBe('ssh:peer')
  peer.id = 'srv:upgraded'
  now += 35_000
  tick()
  await Promise.all(tasks)
  expect(merges[1]).toMatchObject({ server: peer.id, legacyServer: 'ssh:peer' })
})
