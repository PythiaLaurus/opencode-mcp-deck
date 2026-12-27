import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

type OrganizationSourceEntry = {
  id: string
  label: string
  revision: string
}

type OrganizationSourcesResult = {
  version: number
  status: 'ready' | 'loading' | 'unavailable' | 'denied'
  sources: OrganizationSourceEntry[]
}

type OrganizationReadResult = {
  version: number
  id: string
  revision: string
  groups: { path: string; members: string[] }[]
  presets: { name: string; members: { name: string; enabled: boolean }[] }[]
}

type OrganizationContract = {
  sources: () => OrganizationSourcesResult
  read: (id: string, revision: string) => OrganizationReadResult | null
}

const { createOrganization, registerOrganization } = require('../../gui/organization.js') as {
  createOrganization: (source: () => unknown, isAuthorized: () => boolean) => OrganizationContract
  registerOrganization: (ctx: unknown, runtime: unknown) => void
}

const { createRuntime } = require('../../gui/runtime.js') as {
  createRuntime: (ctx: unknown) => Record<string, any>
}

type Signal = {
  Connect: (fn: (...args: any[]) => void) => { Disconnect: () => void }
  Fire: (...args: any[]) => void
}

function makeSignal(): Signal {
  const listeners = new Set<(...args: any[]) => void>()

  return {
    Connect(fn) {
      listeners.add(fn)

      return { Disconnect: () => void listeners.delete(fn) }
    },
    Fire(...args) {
      for (const fn of listeners) fn(...args)
    },
  }
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 15))
}

function ensureTaskGlobal() {
  const scope = globalThis as {
    task?: {
      spawn: (fn: () => void) => void
      defer: (fn: () => void) => void
      delay: (seconds: number, fn: () => void) => void
    }
  }

  scope.task ??= {
    spawn: (fn) => void Promise.try(fn),
    defer: (fn) => void Promise.try(fn),
    delay: (seconds, fn) => void setTimeout(fn, seconds * 1000),
  }
}

type RuntimeFixtureOptions = {
  servers?: { key: string; name?: string; label?: string; isLocal?: boolean; current?: boolean }[]
  routed?: { id: string; serverId: string; directory?: string } | undefined
  canWrite?: () => boolean
  locale?: { id: string; tag: string }
  prefsByServer?: Record<string, () => Record<string, unknown> | Promise<Record<string, unknown>>>
  options?: Record<string, unknown>
}

function createWindowFixture(opts: RuntimeFixtureOptions = {}) {
  ensureTaskGlobal()
  let servers = opts.servers ?? [
    {
      key: 'https://host-a.example.invalid:4096',
      name: 'Alpha',
      label: 'https://host-a.example.invalid:4096',
      isLocal: false,
      current: true,
    },
    { key: 'local', name: 'Local', label: 'http://127.0.0.1:4096', isLocal: true, current: false },
  ]
  let currentServer = servers.find((entry) => entry.current)?.key ?? servers[0]?.key ?? ''
  let routed = opts.routed
  let writable = opts.canWrite ?? (() => true)
  const locale = opts.locale ?? { id: 'en', tag: 'en-US' }
  const catalog = require(`../../gui/locales/${locale.id}.json`) as Record<string, string>
  const rpcCalls: { target: unknown; method: string; input: unknown }[] = []
  const provided = new Map<string, OrganizationContract>()
  const dialogs: string[] = []
  const serversChanged = makeSignal()
  const sessionsChanged = makeSignal()
  const tabsChanged = makeSignal()
  const mcpEvent = makeSignal()
  const configEvent = makeSignal()

  const prefsFactory = (serverKey: string) => {
    const custom = opts.prefsByServer?.[serverKey]

    if (custom) return custom()

    return {
      scopeKey: 'global',
      preferenceScope: 'global',
      canUseWorktreeScope: Boolean(routed?.directory),
      mcpServerGroups: {},
      mcpGroupPaths: [],
      mcpGroupOrder: {},
      mcpRowOrder: [],
      mcpPresets: {},
      persistMcp: true,
      selectedPersistMcp: true,
      desiredMcpStates: { calendar: 'enabled' },
      folderOverrides: { persistMcp: false },
      warnings: [],
    }
  }

  const services: Record<string, unknown> = {
    Sessions: {
      Routed: () => routed,
      Get: () => routed,
      RoutedChanged: sessionsChanged,
      Changed: sessionsChanged,
    },
    Tabs: {
      List: () => [],
      Changed: tabsChanged,
    },
    Servers: {
      List: () => servers,
      Current: () => currentServer,
      Changed: serversChanged,
    },
    Server: {
      CanWrite: () => writable(),
      Connected: makeSignal(),
      RequestAsync: async (method: string, path: string, _body: unknown, target?: { server?: string }) => {
        rpcCalls.push({ target, method: `${method} ${path}`, input: undefined })

        if (path === '/api/config') return { ok: true, status: 200, json: [] }

        return { ok: true, status: 200, json: { data: [] } }
      },
      RpcAsync: async (pluginId: string, method: string, input: unknown, target?: { server?: string }) => {
        rpcCalls.push({ target, method: `${pluginId}.${method}`, input })
        const key = target?.server || routed?.serverId || currentServer

        if (pluginId === 'opencode-mcp-deck.preferences' && method === 'state') {
          return { ok: true, status: 200, json: { output: JSON.stringify(await prefsFactory(key)) } }
        }

        return { ok: true, status: 200, json: { output: JSON.stringify({ groups: [], servers: [], warnings: [] }) } }
      },
      OnEvent: (name: string) => (name === 'config.updated' ? configEvent : mcpEvent),
    },
    Layout: { OpenPanel: () => {}, OpenSettings: () => {} },
    Dialog: { IsOpen: () => false, Close: () => {}, Open: () => {} },
    Toast: { Show: () => {} },
    Theme: { IsDark: () => false },
    I18n: {
      Locale: () => locale,
      Date: () => 'now',
      Changed: makeSignal(),
      T: (key: string) => catalog[key] ?? key,
    },
    System: { CopyText: () => {} },
    Contracts: {
      Provide: (id: string, value: OrganizationContract) => {
        provided.set(id, value)
      },
    },
  }

  const ctx = {
    id: 'opencode-mcp-deck',
    options: opts.options ?? {},
    GetService: (name: string) => services[name],
    CreateSignal: () => ({ Version: () => 0, Fire: () => {} }),
    CreateEditor: (initial = '') => {
      let text = initial

      return {
        Text: () => text,
        SetText: (next: string) => {
          text = next
        },
        Version: () => 0,
      }
    },
    AddDialog: (spec: { id: string }) => dialogs.push(spec.id),
  }

  const runtime = createRuntime(ctx)

  registerOrganization(ctx, runtime)

  return {
    ctx,
    runtime,
    provided,
    dialogs,
    rpcCalls,
    servers,
    contract: () => provided.get('opencode-mcp-deck.mcp-organization-v1'),
    setServers: (next: typeof servers) => {
      servers = next
    },
    setCurrentServer: (key: string) => {
      currentServer = key
    },
    setRouted: (next: typeof routed) => {
      routed = next
    },
    setWritable: (next: () => boolean) => {
      writable = next
    },
    fireServersChanged: () => serversChanged.Fire(),
    fireSessionsChanged: () => sessionsChanged.Fire(),
  }
}

test('contract registration is strictly data-only, respects sessionPicker:false, and tolerates missing/partial hosts', () => {
  const enabled = createWindowFixture()

  expect([...enabled.provided.keys()]).toEqual(['opencode-mcp-deck.mcp-organization-v1'])
  expect(enabled.provided.get('opencode-mcp-deck.mcp-picker-v1')).toBeUndefined()
  expect(enabled.dialogs).toEqual([])
  expect(enabled.runtime.sessionPicker).toBeUndefined()
  expect(Object.keys(enabled.contract()!).sort()).toEqual(['read', 'sources'])

  const disabled = createWindowFixture({ options: { sessionPicker: false } })

  expect([...disabled.provided.keys()]).toEqual([])
  expect(disabled.dialogs).toEqual([])

  // Missing Contracts service, partial Contracts, throwing GetService, missing ctx.id
  const runtimeStub = { organizationSource: () => ({ status: 'unavailable' }) }

  expect(() => registerOrganization({ id: 'opencode-mcp-deck', GetService: () => {} }, runtimeStub)).not.toThrow()
  expect(() =>
    registerOrganization({ id: 'opencode-mcp-deck', GetService: () => ({ Summary: () => ({}) }) }, runtimeStub),
  ).not.toThrow()
  expect(() =>
    registerOrganization(
      {
        id: 'opencode-mcp-deck',
        GetService: () => {
          throw new Error('unsupported')
        },
      },
      runtimeStub,
    ),
  ).not.toThrow()
  expect(() => registerOrganization({ id: '', GetService: () => ({ Provide: () => {} }) }, runtimeStub)).not.toThrow()

  // Partial mock runtime where Server.CanWrite is missing fails closed as denied
  const partialProvided = new Map<string, OrganizationContract>()

  registerOrganization(
    {
      id: 'opencode-mcp-deck',
      GetService: (name: string) =>
        name === 'Contracts'
          ? { Provide: (id: string, value: OrganizationContract) => partialProvided.set(id, value) }
          : {},
    },
    runtimeStub,
  )
  const partialContract = partialProvided.get('opencode-mcp-deck.mcp-organization-v1')!

  expect(partialContract.sources()).toEqual({ version: 1, status: 'denied', sources: [] })
  expect(partialContract.read('src-1', 'rev-1')).toBeNull()
})

test('data safety: filters groups to exact server, includes nonempty ancestors, honors global mcpRowOrder and subgroup order, preserves preset order/exclusions, defensive copies', () => {
  const serverId = 'https://private-host.internal:8443/api'
  const peerId = 'https://peer-host.internal:8443/api'
  const secretToken = 'SECRET_TOKEN_999'
  const org = createOrganization(
    () => ({
      status: 'ready',
      identityKey: 'id-1',
      serverId,
      label: 'Staging',
      prefs: {
        scopeKey: '/Users/example/private-repo',
        preferenceScope: 'worktree',
        persistMcp: true,
        desiredMcpStates: { calendar: 'enabled', secret: 'disabled' },
        folderOverrides: { persistMcp: true },
        warnings: [secretToken],
        mcpGroupPaths: [
          'EmptyGroup',
          'Work',
          'Work/EmptyChild',
          `@server/${encodeURIComponent(serverId)}/EmptyServerGroup`,
        ],
        mcpServerGroups: {
          // Exact server assignments: custom nested + subgroup ordering + server-scoped nested
          [JSON.stringify([serverId, 'notes'])]: 'Work/Docs',
          [JSON.stringify([serverId, 'calendar'])]: 'Work/Docs',
          [JSON.stringify([serverId, 'mail'])]: 'Work/Inbox',
          [JSON.stringify([serverId, 'search'])]: 'Tools',
          [JSON.stringify([serverId, 'runner'])]: `@server/${encodeURIComponent(serverId)}/LocalOnly/Deep`,
          // Excluded: empty assignment, bare @server root, cross-server @server path, peer server, TUI-only
          [JSON.stringify([serverId, 'blank'])]: ' '.repeat(3),
          [JSON.stringify([serverId, 'root-only'])]: `@server/${encodeURIComponent(serverId)}`,
          [JSON.stringify([serverId, 'wrong-server-group'])]: `@server/${encodeURIComponent(peerId)}/Stolen`,
          [JSON.stringify([peerId, 'peer-mcp'])]: 'Tools',
          'tui-only-mcp': 'Work/Docs',
        },
        mcpGroupOrder: {
          '': ['Work', 'Tools', `@server/${encodeURIComponent(serverId)}`],
          Work: ['Inbox', 'Docs'],
        },
        mcpRowOrder: [
          JSON.stringify([serverId, 'notes']),
          JSON.stringify([serverId, 'calendar']),
          JSON.stringify([serverId, 'mail']),
        ],
        mcpPresets: {
          Zebra: { notes: 'disabled', calendar: 'enabled' },
          Alpha: { search: 'enabled', runner: 'disabled' },
        },
      },
    }),
    () => true,
  )

  // read() before sources() must return null and cannot issue a handle
  expect(org.read('src-1', 'rev-1')).toBeNull()

  const listed = org.sources()

  expect(Object.keys(listed)).toEqual(['version', 'status', 'sources'])
  expect(listed.version).toBe(1)
  expect(listed.status).toBe('ready')
  expect(listed.sources).toHaveLength(1)

  const [entry] = listed.sources

  expect(Object.keys(entry)).toEqual(['id', 'label', 'revision'])
  expect(entry.label).toBe('Staging')
  expect(entry.id).not.toContain(serverId)
  expect(entry.id).not.toContain('private-host')
  expect(entry.id).not.toContain('Staging')

  const data = org.read(entry.id, entry.revision)

  expect(data).not.toBeNull()
  expect(Object.keys(data!)).toEqual(['version', 'id', 'revision', 'groups', 'presets'])
  expect(data).toEqual({
    version: 1,
    id: entry.id,
    revision: entry.revision,
    groups: [
      { path: 'Work', members: [] },
      { path: 'Work/Inbox', members: ['mail'] },
      { path: 'Work/Docs', members: ['notes', 'calendar'] },
      { path: 'Tools', members: ['search'] },
      { path: 'LocalOnly', members: [] },
      { path: 'LocalOnly/Deep', members: ['runner'] },
    ],
    presets: [
      {
        name: 'Zebra',
        members: [
          { name: 'notes', enabled: false },
          { name: 'calendar', enabled: true },
        ],
      },
      {
        name: 'Alpha',
        members: [
          { name: 'search', enabled: true },
          { name: 'runner', enabled: false },
        ],
      },
    ],
  })

  const serialized = JSON.stringify({ listed, data })

  expect(serialized).not.toContain('@server')
  expect(serialized).not.toContain(serverId)
  expect(serialized).not.toContain(peerId)
  expect(serialized).not.toContain(secretToken)
  expect(serialized).not.toContain('private-repo')
  expect(serialized).not.toContain('peer-mcp')
  expect(serialized).not.toContain('tui-only-mcp')
  expect(serialized).not.toContain('EmptyGroup')
  expect(serialized).not.toContain('EmptyChild')
  expect(serialized).not.toContain('EmptyServerGroup')
  expect(serialized).not.toContain('desiredMcpStates')

  // Defensive copy: mutating returned objects cannot poison subsequent reads
  entry.label = 'Mutated'
  data!.groups[0].members.push('injected')
  data!.presets[0].members[0].enabled = true

  const again = org.sources()
  const dataAgain = org.read(again.sources[0].id, again.sources[0].revision)

  expect(again.sources[0].label).toBe('Staging')
  expect(dataAgain!.groups[0].members).toEqual([])
  expect(dataAgain!.groups[2].members).toEqual(['notes', 'calendar'])
  expect(dataAgain!.presets[0].members[0].enabled).toBe(false)
})

test('shared and server-owned root collisions stay distinct, resolve qualifier collisions, preserve descendants, and use localized labels', () => {
  const org = createOrganization(
    () => ({
      status: 'ready',
      identityKey: 'k-collision',
      serverId: 'local',
      label: '本地',
      fallbackQualifier: '本地',
      prefs: {
        mcpServerGroups: {
          [JSON.stringify(['local', 'a'])]: 'work',
          [JSON.stringify(['local', 'q'])]: 'work (本地)',
          [JSON.stringify(['local', 'b'])]: '@server/local/work/sub',
          [JSON.stringify(['local', 'c'])]: '@server/local/distinct',
        },
        mcpGroupOrder: {},
        mcpRowOrder: [JSON.stringify(['local', 'b']), JSON.stringify(['local', 'a'])],
        mcpPresets: {},
      },
    }),
    () => true,
  )

  const [source] = org.sources().sources
  const data = org.read(source.id, source.revision)!

  expect(data.groups).toEqual([
    { path: 'work', members: ['a'] },
    { path: 'work (本地)', members: ['q'] },
    { path: 'distinct', members: ['c'] },
    { path: 'work (本地 2)', members: [] },
    { path: 'work (本地 2)/sub', members: ['b'] },
  ])
  expect(JSON.stringify(data)).not.toContain('@server')
})

test('authority check enforced on both reads; revocation and restoration invalidate previous revision', () => {
  let allowed = true
  const org = createOrganization(
    () => ({
      status: 'ready',
      identityKey: 'k1',
      serverId: 'local',
      label: 'Local',
      prefs: {
        mcpServerGroups: { [JSON.stringify(['local', 'docs'])]: 'Core' },
        mcpPresets: { Default: { docs: 'enabled' } },
      },
    }),
    () => allowed,
  )

  const initial = org.sources()

  expect(initial.status).toBe('ready')
  const { id, revision } = initial.sources[0]

  expect(org.read(id, revision)).not.toBeNull()

  // Revoke write access: both read() and sources() deny immediately
  allowed = false
  expect(org.read(id, revision)).toBeNull()
  expect(org.sources()).toEqual({ version: 1, status: 'denied', sources: [] })

  // Restore write access: old revision stays invalid; sources() mints a fresh revision
  allowed = true
  expect(org.read(id, revision)).toBeNull()
  const restored = org.sources()

  expect(restored.status).toBe('ready')
  expect(restored.sources[0].revision).not.toBe(revision)
  expect(org.read(restored.sources[0].id, restored.sources[0].revision)).not.toBeNull()

  // Throwing CanWrite fails closed
  const throwing = createOrganization(
    () => ({ status: 'ready', identityKey: 'k1', serverId: 'local', label: 'Local', prefs: {} }),
    () => {
      throw new Error('policy unavailable')
    },
  )

  expect(throwing.sources()).toEqual({ version: 1, status: 'denied', sources: [] })
})

test('lifecycle: identical background reload keeps revision; changed content, stale label, scope change, same-server switch, and A→B→A rotate revision with zero extra RPCs', async () => {
  const serverA = 'https://alpha.example.invalid:4096'
  const serverB = 'https://beta.example.invalid:4096'
  let prefsA: Record<string, unknown> = {
    scopeKey: 'global',
    preferenceScope: 'global',
    canUseWorktreeScope: true,
    mcpServerGroups: { [JSON.stringify([serverA, 'calendar'])]: 'Agenda' },
    mcpGroupOrder: {},
    mcpRowOrder: [],
    mcpPresets: { Focus: { calendar: 'enabled', chat: 'disabled' } },
    persistMcp: true,
    desiredMcpStates: {},
    warnings: [],
  }
  const prefsB: Record<string, unknown> = {
    scopeKey: 'global',
    preferenceScope: 'global',
    canUseWorktreeScope: false,
    mcpServerGroups: { [JSON.stringify([serverB, 'build'])]: 'Ops' },
    mcpGroupOrder: {},
    mcpRowOrder: [],
    mcpPresets: {},
    persistMcp: true,
    desiredMcpStates: {},
    warnings: [],
  }
  let releaseReload: (() => void) | undefined
  let deferNextA = false

  const fixture = createWindowFixture({
    servers: [
      { key: serverA, name: 'Alpha', label: serverA, isLocal: false, current: true },
      { key: serverB, name: 'Beta', label: serverB, isLocal: false, current: false },
    ],
    routed: { id: 'ses_alpha', serverId: serverA, directory: '/workspace/project' },
    prefsByServer: {
      [serverA]: async () => {
        if (deferNextA) {
          deferNextA = false
          await new Promise<void>((resolve) => {
            releaseReload = resolve
          })
        }

        return structuredClone(prefsA)
      },
      [serverB]: () => structuredClone(prefsB),
    },
  })

  fixture.runtime.start()
  await flush()

  const contract = fixture.contract()!
  const callsBefore = fixture.rpcCalls.length
  const first = contract.sources()

  expect(first.status).toBe('ready')
  expect(first.sources).toHaveLength(1)
  expect(first.sources[0].label).toBe('Alpha')
  expect(first.sources[0].id).not.toContain(serverA)

  const snap1 = contract.read(first.sources[0].id, first.sources[0].revision)

  expect(snap1).toEqual({
    version: 1,
    id: first.sources[0].id,
    revision: first.sources[0].revision,
    groups: [{ path: 'Agenda', members: ['calendar'] }],
    presets: [
      {
        name: 'Focus',
        members: [
          { name: 'calendar', enabled: true },
          { name: 'chat', enabled: false },
        ],
      },
    ],
  })
  // Contract reads must never trigger RPCs
  expect(fixture.rpcCalls).toHaveLength(callsBefore)

  // Identical background prefs reload: loading during reload, same revision when done
  deferNextA = true
  const reloadPromise = fixture.runtime.reloadPreferences()

  expect(contract.sources()).toEqual({ version: 1, status: 'loading', sources: [] })
  expect(contract.read(first.sources[0].id, first.sources[0].revision)).toBeNull()
  releaseReload!()
  await reloadPromise

  // Because last sources() returned loading, read() requires sources() again once ready
  expect(contract.read(first.sources[0].id, first.sources[0].revision)).toBeNull()
  const afterSameReload = contract.sources()

  expect(afterSameReload).toEqual(first)
  expect(contract.read(first.sources[0].id, first.sources[0].revision)).toEqual(snap1)

  // Stale label change invalidates old revision immediately
  fixture.servers[0].name = 'Alpha Renamed'
  expect(contract.read(first.sources[0].id, first.sources[0].revision)).toBeNull()
  const afterLabelChange = contract.sources()

  expect(afterLabelChange.sources[0].label).toBe('Alpha Renamed')
  expect(afterLabelChange.sources[0].revision).not.toBe(first.sources[0].revision)

  // Content change during reload: old revision rejected even without calling sources() first
  prefsA = {
    ...prefsA,
    mcpServerGroups: { [JSON.stringify([serverA, 'calendar'])]: 'Renamed' },
  }
  await fixture.runtime.reloadPreferences()
  expect(contract.read(afterLabelChange.sources[0].id, afterLabelChange.sources[0].revision)).toBeNull()
  const afterEdit = contract.sources()

  expect(afterEdit.status).toBe('ready')
  expect(afterEdit.sources[0].revision).not.toBe(afterLabelChange.sources[0].revision)
  expect(contract.read(afterEdit.sources[0].id, afterEdit.sources[0].revision)?.groups).toEqual([
    { path: 'Renamed', members: ['calendar'] },
  ])

  // Scope change invalidates immediately and issues fresh revision
  fixture.runtime.setPreferenceScope('worktree')
  expect(contract.read(afterEdit.sources[0].id, afterEdit.sources[0].revision)).toBeNull()
  await flush()
  const afterScope = contract.sources()

  expect(afterScope.status).toBe('ready')
  expect(afterScope.sources[0].revision).not.toBe(afterEdit.sources[0].revision)

  // Same-server session switch invalidates prior source/revision
  fixture.setRouted({ id: 'ses_alpha_2', serverId: serverA, directory: '/workspace/other-folder' })
  fixture.fireSessionsChanged()
  await flush()
  expect(contract.read(afterScope.sources[0].id, afterScope.sources[0].revision)).toBeNull()
  const afterSameServerSwitch = contract.sources()

  expect(afterSameServerSwitch.status).toBe('ready')
  expect(afterSameServerSwitch.sources[0].id).not.toBe(afterScope.sources[0].id)
  expect(afterSameServerSwitch.sources[0].revision).not.toBe(afterScope.sources[0].revision)

  // Unobserved A → B → A transition must still issue a fresh revision and reject old handle
  fixture.setRouted({ id: 'ses_beta', serverId: serverB, directory: '/workspace/other' })
  fixture.fireSessionsChanged()
  await flush()
  fixture.setRouted({ id: 'ses_alpha_2', serverId: serverA, directory: '/workspace/other-folder' })
  fixture.fireSessionsChanged()
  await flush()

  expect(contract.read(afterSameServerSwitch.sources[0].id, afterSameServerSwitch.sources[0].revision)).toBeNull()
  const returnedToA = contract.sources()

  expect(returnedToA.status).toBe('ready')
  expect(returnedToA.sources[0].id).not.toBe(afterSameServerSwitch.sources[0].id)
  expect(returnedToA.sources[0].revision).not.toBe(afterSameServerSwitch.sources[0].revision)

  // Unsynced server visibility loss or live target drift returns unavailable without switching/querying
  const callsBeforeDrift = fixture.rpcCalls.length

  fixture.setRouted({ id: 'ses_beta', serverId: serverB, directory: '/workspace/other' })
  expect(contract.sources()).toEqual({ version: 1, status: 'unavailable', sources: [] })
  expect(contract.read(returnedToA.sources[0].id, returnedToA.sources[0].revision)).toBeNull()
  expect(fixture.rpcCalls).toHaveLength(callsBeforeDrift)
})

test('cross-window token isolation, unsafe label fallbacks (URL/host/IP/path/serverId), and Home server fallback', async () => {
  const hiddenAddress = 'https://10.20.30.40:9443'
  const unsafeNames = [
    '',
    'https://private.invalid/example',
    'private.invalid',
    ['10', '20', '30', '40'].join('.'),
    '[::1]:4096',
    'box:4096',
    '/home/user/repo',
    String.raw`C:\Users\dev`,
    'alice@host',
    hiddenAddress,
  ]
  const win1 = createWindowFixture({
    servers: [{ key: hiddenAddress, name: '', label: hiddenAddress, isLocal: false, current: true }],
    prefsByServer: {
      [hiddenAddress]: () => ({
        scopeKey: 'global',
        preferenceScope: 'global',
        canUseWorktreeScope: false,
        mcpServerGroups: { [JSON.stringify([hiddenAddress, 'git'])]: 'Dev' },
        mcpPresets: {},
        persistMcp: true,
        desiredMcpStates: {},
        warnings: [],
      }),
    },
  })
  const win2 = createWindowFixture({
    locale: { id: 'zh', tag: 'zh-CN' },
    servers: [
      {
        key: 'local',
        name: 'https://private.invalid/example',
        label: 'http://127.0.0.1:4096',
        isLocal: true,
        current: true,
      },
    ],
    prefsByServer: {
      local: () => ({
        scopeKey: 'global',
        preferenceScope: 'global',
        canUseWorktreeScope: false,
        mcpServerGroups: { [JSON.stringify(['local', 'docs'])]: 'Notes' },
        mcpPresets: {},
        persistMcp: true,
        desiredMcpStates: {},
        warnings: [],
      }),
    },
  })

  win1.runtime.start()
  win2.runtime.start()
  await flush()

  for (const unsafe of unsafeNames) {
    win1.servers[0].name = unsafe
    const listed = win1.contract()!.sources()

    expect(listed.status).toBe('ready')
    expect(listed.sources[0].label).toBe('Server')
    expect(JSON.stringify(listed)).not.toContain(hiddenAddress)
  }

  const list1 = win1.contract()!.sources()
  const list2 = win2.contract()!.sources()

  expect(list2.status).toBe('ready')
  expect(list2.sources[0].label).toBe('本地')

  // Two windows that both called sources() must never accept each other's tokens
  expect(list1.sources[0].id).not.toBe(list2.sources[0].id)
  expect(list1.sources[0].revision).not.toBe(list2.sources[0].revision)
  expect(win2.contract()!.read(list1.sources[0].id, list1.sources[0].revision)).toBeNull()
  expect(win1.contract()!.read(list2.sources[0].id, list2.sources[0].revision)).toBeNull()

  // Revoking window 1 does not affect window 2
  win1.setWritable(() => false)
  expect(win1.contract()!.sources()).toEqual({ version: 1, status: 'denied', sources: [] })
  expect(win2.contract()!.read(list2.sources[0].id, list2.sources[0].revision)?.groups).toEqual([
    { path: 'Notes', members: ['docs'] },
  ])

  // Removing server from Servers.List() makes window 2 unavailable
  win2.setServers([])
  expect(win2.contract()!.sources()).toEqual({ version: 1, status: 'unavailable', sources: [] })
  expect(win2.contract()!.read(list2.sources[0].id, list2.sources[0].revision)).toBeNull()
})

test('preserves 80-level nested groups, handles malformed data safely, and skips re-scanning assignments on warm reads for 2500 groups', () => {
  const deepSegments = Array.from({ length: 80 }, (_, index) => `d${index}`)
  const deepPath = deepSegments.join('/')
  const malformed = createOrganization(
    () => ({
      status: 'ready',
      identityKey: 'k-malformed',
      serverId: 'local',
      label: 'Local',
      prefs: {
        mcpServerGroups: {
          [JSON.stringify(['local', 'ok'])]: 'Good',
          [JSON.stringify(['local', 'deep'])]: deepPath,
          [JSON.stringify(['local', 'nonstring'])]: 42,
          [JSON.stringify(['local', 'obj'])]: { nested: true },
        },
        mcpGroupOrder: 'not-an-object',
        mcpRowOrder: 'not-an-array',
        mcpPresets: {},
      },
    }),
    () => true,
  )

  const [malformedSource] = malformed.sources().sources
  const malformedGroups = malformed.read(malformedSource.id, malformedSource.revision)!.groups

  expect(malformedGroups).toHaveLength(81)
  expect(malformedGroups[0]).toEqual({ path: 'd0', members: [] })
  expect(malformedGroups[79]).toEqual({ path: deepPath, members: ['deep'] })
  expect(malformedGroups[80]).toEqual({ path: 'Good', members: ['ok'] })

  // Corrupt presets fail closed
  const corruptPresets = createOrganization(
    () => ({
      status: 'ready',
      identityKey: 'k-corrupt',
      serverId: 'local',
      label: 'Local',
      prefs: { mcpServerGroups: {}, mcpPresets: { Broken: { a: 'maybe' } } },
    }),
    () => true,
  )

  expect(corruptPresets.sources()).toEqual({ version: 1, status: 'unavailable', sources: [] })

  // Deterministic cache check: warm sources() and read() do not inspect mcpServerGroups again at 2500 groups
  const largeGroups: Record<string, string> = {}
  const largeRowOrder: string[] = []

  for (let index = 0; index < 2500; index += 1) {
    const key = JSON.stringify(['local', `svc-${index}`])

    largeGroups[key] = `g-${index}`
    largeRowOrder.push(key)
  }

  let assignmentReads = 0
  const trackedGroups = new Proxy(largeGroups, {
    ownKeys(target) {
      assignmentReads += 1

      return Reflect.ownKeys(target)
    },
    get(target, prop, receiver) {
      assignmentReads += 1

      return Reflect.get(target, prop, receiver)
    },
  })
  const largePrefs = {
    mcpServerGroups: trackedGroups,
    mcpGroupOrder: {},
    mcpRowOrder: largeRowOrder,
    mcpPresets: {},
  }
  const perfOrg = createOrganization(
    () => ({ status: 'ready', identityKey: 'k-large', serverId: 'local', label: 'Local', prefs: largePrefs }),
    () => true,
  )

  const cold = perfOrg.sources()
  const readsAfterColdSources = assignmentReads

  expect(readsAfterColdSources).toBeGreaterThan(0)
  const coldData = perfOrg.read(cold.sources[0].id, cold.sources[0].revision)

  expect(coldData?.groups).toHaveLength(2500)
  expect(assignmentReads).toBe(readsAfterColdSources)

  const warm = perfOrg.sources()
  const warmData = perfOrg.read(warm.sources[0].id, warm.sources[0].revision)

  expect(warm).toEqual(cold)
  expect(warmData?.groups).toHaveLength(2500)
  expect(assignmentReads).toBe(readsAfterColdSources)
})

test('gui/organization.js stays Rune-portable without referencing globalThis', () => {
  const source = readFileSync(new URL('../../gui/organization.js', import.meta.url), 'utf8')

  expect(source).not.toMatch(/\bglobalThis\b/u)
})
