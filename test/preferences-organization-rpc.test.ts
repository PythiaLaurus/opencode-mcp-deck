import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'

import { setupMcpDeckPreferencesServer } from '../src/features/sidebar-settings/server/mcp-deck-preferences'
import { type OrganizationSnapshot, organizationRequest } from '../src/features/sidebar-settings/server/organization'

import type { Context } from '@opencode/plugin/promise/plugin'

type Handler = (input: unknown, context?: { signal: AbortSignal }) => Promise<string>

async function createFixture(options: { hostOptions?: Record<string, unknown>; workspaceID?: string } = {}) {
  const sandbox = await mkdtemp(join(tmpdir(), 'mcp-deck-org-rpc-'))
  const hostWorkspace = join(sandbox, 'host-workspace')
  const stateHome = join(sandbox, 'state')
  const configHome = join(sandbox, 'config')
  const home = join(sandbox, 'home')
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
  }

  await Promise.all([
    mkdir(hostWorkspace, { recursive: true }),
    mkdir(join(configHome, 'opencode'), { recursive: true }),
    mkdir(join(stateHome, 'opencode'), { recursive: true }),
    mkdir(home, { recursive: true }),
  ])
  process.env.HOME = home
  process.env.XDG_CONFIG_HOME = configHome
  process.env.XDG_STATE_HOME = stateHome

  const storage = new Map<string, unknown>()
  const handlers: Record<string, Handler> = {}
  let registeredMethods: string[] = []
  let disposed = false

  let hostOptions: Record<string, unknown> = options.hostOptions ?? {}

  const host = {
    location: { directory: hostWorkspace, ...(options.workspaceID && { workspaceID: options.workspaceID }) },
    get options() {
      return hostOptions
    },
    storage: {
      get: async (key: string) => storage.get(key),
      set: async (key: string, value: unknown) => {
        storage.set(key, value)
      },
    },
    rpc: {
      register: async (
        definition: { id: string; methods: Record<string, unknown> },
        value: Record<string, Handler>,
      ) => {
        expect(definition.id).toBe('opencode-mcp-deck.preferences')
        registeredMethods = Object.keys(definition.methods)
        Object.assign(handlers, value)

        return {
          events: { emit: async () => {} },
          dispose: async () => {
            disposed = true
          },
        }
      },
    },
    session: {
      get: async () => {
        throw new Error('organization must not read OpenCode sessions')
      },
    },
    mcp: {
      list: async () => {
        throw new Error('organization must not perform live MCP discovery')
      },
    },
  } as unknown as Context

  const cleanup = await setupMcpDeckPreferencesServer(host)

  async function writePreferences(document: Record<string, unknown>) {
    const dir = join(stateHome, 'opencode', 'opencode-mcp-deck')

    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'preferences.json'), JSON.stringify(document))
  }

  async function writeUserDefaults(defaults: Record<string, unknown>) {
    const dir = join(configHome, '.opencode-mcp-deck')

    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'settings.json'), JSON.stringify(defaults))
  }

  async function writeService(service: Record<string, unknown>) {
    await writeFile(join(stateHome, 'opencode', 'service.json'), JSON.stringify(service))
  }

  async function call(method: string, input: Record<string, unknown> = {}, signal?: AbortSignal) {
    const handler = handlers[method]

    if (!handler) throw new Error(`Missing RPC handler: ${method}`)

    const raw = await handler(input, { signal: signal ?? new AbortController().signal })

    return JSON.parse(raw)
  }

  async function organization(directory: string, names: string[], signal?: AbortSignal) {
    return (await call('organization', { directory, names }, signal)) as OrganizationSnapshot
  }

  async function dispose() {
    await cleanup()

    if (previous.HOME === undefined) delete process.env.HOME
    else process.env.HOME = previous.HOME

    if (previous.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = previous.XDG_CONFIG_HOME

    if (previous.XDG_STATE_HOME === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previous.XDG_STATE_HOME

    await rm(sandbox, { recursive: true, force: true })
  }

  return {
    sandbox,
    hostWorkspace,
    stateHome,
    configHome,
    host,
    setOptions: (next: Record<string, unknown>) => {
      hostOptions = next
    },
    storage,
    handlers,
    registeredMethods: () => registeredMethods,
    disposed: () => disposed,
    writePreferences,
    writeUserDefaults,
    writeService,
    call,
    organization,
    dispose,
  }
}

test('organization flattens nested groups, row order, anchored subgroups, server root order and root collisions', async () => {
  const f = await createFixture()

  try {
    await f.writePreferences({
      global: {},
      worktrees: {},
      user: {
        mcpServerGroupPaths: ['EmptyTop', 'Tools/EmptyChild', '@server/local/EmptyServer'],
        mcpServerGroups: {
          a: 'TuiOnly',
          '["local","a"]': 'Tools',
          '["local","b"]': 'Tools',
          '["local","c"]': 'Tools/First',
          '["local","d"]': 'Tools/MidB',
          '["local","e"]': 'Tools/MidA',
          '["local","f"]': 'Tools/GhostAnchor',
          '["local","g"]': 'Tools/Tail',
          '["local","h"]': 'tools',
          '["local","deep"]': 'Ancestor/Middle/Leaf',
          '["local","u1"]': '@server/local',
          '["local","srvLead"]': '@server/local/LeadLocal',
          '["local","srvCollision"]': '@server/local/Tools/Inside',
          '["local","srvSecondCollision"]': '@server/local/Work/Deep',
          '["local","sharedWork"]': 'Work',
          '["local","sharedWorkQual"]': 'Work (Server)',
          '["local","unrequested"]': 'HiddenGroup',
          '["peer","u2"]': 'PeerGroup',
        },
        mcpServerGroupOrder: {
          '': ['tools', 'Tools', '@server/local', 'Work', 'Ancestor'],
          Tools: ['Tail', 'MidB', 'MidA', 'GhostAnchor', 'First'],
          '@server/local': ['Work', 'Tools', 'LeadLocal'],
        },
        mcpRowOrder: ['["local","b"]', '["local","a"]', '["local","u2"]', '["local","u1"]', '["local","unrequested"]'],
        mcpGroupAfterRow: {
          'Tools/First': '@start',
          'Tools/MidA': '["local","b"]',
          'Tools/MidB': '["local","b"]',
          'Tools/GhostAnchor': '["local","absentRow"]',
          '@server/local/LeadLocal': '@start',
          '@server/local/Tools': '["local","u2"]',
        },
      },
    })

    const result = await f.organization('/workspace/app', [
      'a',
      'b',
      'c',
      'd',
      'e',
      'f',
      'g',
      'h',
      'deep',
      'u1',
      'u2',
      'srvLead',
      'srvCollision',
      'srvSecondCollision',
      'sharedWork',
      'sharedWorkQual',
    ])

    expect(result.version).toBe(1)
    expect(result.rows).toEqual([
      { path: 'tools' },
      { path: 'tools', name: 'h' },
      { path: 'Tools' },
      { path: 'Tools/First' },
      { path: 'Tools/First', name: 'c' },
      { path: 'Tools', name: 'b' },
      { path: 'Tools/MidB' },
      { path: 'Tools/MidB', name: 'd' },
      { path: 'Tools/MidA' },
      { path: 'Tools/MidA', name: 'e' },
      { path: 'Tools', name: 'a' },
      { path: 'Tools/Tail' },
      { path: 'Tools/Tail', name: 'g' },
      { path: 'Tools/GhostAnchor' },
      { path: 'Tools/GhostAnchor', name: 'f' },
      // Server root sits between Tools and Work with no heading row and empty-root services.
      { path: 'LeadLocal' },
      { path: 'LeadLocal', name: 'srvLead' },
      { path: '', name: 'u2' },
      { path: 'Tools (Server)' },
      { path: 'Tools (Server)/Inside' },
      { path: 'Tools (Server)/Inside', name: 'srvCollision' },
      { path: '', name: 'u1' },
      { path: 'Work (Server 2)' },
      { path: 'Work (Server 2)/Deep' },
      { path: 'Work (Server 2)/Deep', name: 'srvSecondCollision' },
      { path: 'Work' },
      { path: 'Work', name: 'sharedWork' },
      { path: 'Ancestor' },
      { path: 'Ancestor/Middle' },
      { path: 'Ancestor/Middle/Leaf' },
      { path: 'Ancestor/Middle/Leaf', name: 'deep' },
      { path: 'Work (Server)' },
      { path: 'Work (Server)', name: 'sharedWorkQual' },
    ])
    expect(JSON.stringify(result)).not.toContain('@server')
    expect(JSON.stringify(result)).not.toContain('HiddenGroup')
    expect(JSON.stringify(result)).not.toContain('EmptyTop')
    expect(JSON.stringify(result)).not.toContain('PeerGroup')
    expect(JSON.stringify(result)).not.toContain('TuiOnly')
  } finally {
    await f.dispose()
  }
})

test('organization preserves exact member names, deep nesting, deduplication, return-to-server overrides and rejects invalid inputs', async () => {
  const f = await createFixture({
    hostOptions: {
      mcpServerGroups: {
        '["local","returned"]': 'DefaultGroup',
      },
    },
  })

  try {
    const deepSegments = Array.from({ length: 80 }, (_, index) => `L${index}`)
    const deepPath = deepSegments.join('/')
    const longName = `Svc_${'x'.repeat(1200)}`

    await f.writePreferences({
      global: {},
      worktrees: {},
      user: {
        mcpServerGroups: {
          [JSON.stringify(['local', longName])]: 'Long',
          '["local","Mail_Bridge-v2"]': '工作/主邮箱',
          '["local","deck"]': 'PublicDeck',
          '["local","constructor"]': 'toString',
          '["local","deep"]': deepPath,
          '["local","returned"]': '@server/local',
        },
        mcpGroupAfterRow: {},
      },
    })

    const result = await f.organization('/workspace/project', [
      longName,
      'Mail_Bridge-v2',
      'Mail_Bridge-v2',
      'deck',
      'constructor',
      'deep',
      'returned',
    ])

    const services = result.rows.filter((row): row is { path: string; name: string } => 'name' in row)

    expect(services).toEqual([
      { path: deepPath, name: 'deep' },
      { path: 'Long', name: longName },
      { path: 'PublicDeck', name: 'deck' },
      { path: 'toString', name: 'constructor' },
      { path: '工作/主邮箱', name: 'Mail_Bridge-v2' },
      { path: '', name: 'returned' },
    ])
    expect(result.rows.filter((row) => !('name' in row) && row.path.startsWith('L0'))).toHaveLength(80)

    const empty = await f.organization('/', [])

    expect(empty).toEqual({ version: 1, rows: [], presets: [], defaults: [] })

    for (const badDirectory of [
      '',
      'relative/path',
      String.raw`C:\Work\proj`,
      '/workspace/../etc',
      '/workspace/./app',
      '/workspace/\u{0}bad',
      '/workspace/line\nbreak',
      `/${'a'.repeat(4096)}`,
    ]) {
      await Promise.resolve(expect(f.organization(badDirectory, ['a'])).rejects.toThrow('absolute path'))
    }

    for (const badNames of [[''], [' '.repeat(3)], ['bad\u{0}name'], ['bad\u{202E}bidi']]) {
      await Promise.resolve(expect(f.organization('/workspace/app', badNames)).rejects.toThrow('non-empty strings'))
    }

    await Promise.resolve(
      expect(f.call('organization', { directory: '/workspace/app', names: 'not-array' })).rejects.toThrow(),
    )

    const aborted = new AbortController()

    aborted.abort()
    await Promise.resolve(expect(f.organization('/workspace/app', ['a'], aborted.signal)).rejects.toThrow())
  } finally {
    await f.dispose()
  }
})

test('organization resolves effective defaults gated by persistMcp and filters presets strictly to requested names', async () => {
  const f = await createFixture()

  try {
    await f.writeUserDefaults({
      mcp: {
        fromUser: 'enabled',
        overridden: 'enabled',
        secretUser: 'disabled',
      },
      mcpPresets: {
        BasePreset: {
          fromUser: 'enabled',
          overridden: 'disabled',
          secretPresetMcp: 'enabled',
        },
        UnrelatedOnly: {
          secretPresetMcp: 'enabled',
        },
      },
    })
    await f.writePreferences({
      global: {
        behavior: { persistMcp: true },
        mcp: {
          overridden: 'disabled',
          globalOnly: 'enabled',
          unrequested: 'disabled',
        },
      },
      worktrees: {
        '/workspace/active': {
          mcp: {
            overridden: 'enabled',
            folderDisabled: 'disabled',
            unrequestedFolder: 'enabled',
          },
        },
        '/workspace/persist-off': {
          behavior: { persistMcp: false },
          mcp: {
            overridden: 'enabled',
          },
        },
        '/workspace/other': {
          mcp: {
            fromUser: 'disabled',
          },
        },
      },
      user: {
        mcpPresets: {
          Work: {
            folderDisabled: 'disabled',
            globalOnly: 'enabled',
            hiddenMcp: 'enabled',
          },
          OtherProject: {
            hiddenMcp: 'disabled',
          },
        },
      },
    })

    const requested = ['fromUser', 'overridden', 'globalOnly', 'folderDisabled', 'noChoice']
    const active = await f.organization('/workspace/active', requested)

    expect(active.defaults).toEqual([
      { name: 'folderDisabled', enabled: false },
      { name: 'fromUser', enabled: true },
      { name: 'globalOnly', enabled: true },
      { name: 'overridden', enabled: true },
    ])
    expect(active.presets).toEqual([
      {
        name: 'BasePreset',
        members: [
          { name: 'fromUser', enabled: true },
          { name: 'overridden', enabled: false },
        ],
      },
      {
        name: 'Work',
        members: [
          { name: 'folderDisabled', enabled: false },
          { name: 'globalOnly', enabled: true },
        ],
      },
    ])

    const session = await f.call('organization', { scope: 'session', names: requested })

    expect(session).toEqual({ ...active, defaults: [] })
    for (const input of [{}, { scope: 'folder' }, { directory: '/workspace/active', scope: 'session' }]) {
      await Promise.resolve(expect(f.call('organization', { ...input, names: requested })).rejects.toThrow())
    }

    // Folder override persistMcp:false clears defaults while preserving presets and rows.
    const folderOff = await f.organization('/workspace/persist-off', requested)

    expect(folderOff.defaults).toEqual([])
    expect(folderOff.presets).toEqual(active.presets)
    expect(folderOff.rows).toHaveLength(requested.length)

    // Global persistMcp:false clears defaults unless folder override re-enables persistMcp:true.
    await f.writePreferences({
      global: {
        behavior: { persistMcp: false },
        mcp: { globalOnly: 'enabled' },
      },
      worktrees: {
        '/workspace/re-enabled': {
          behavior: { persistMcp: true },
          mcp: { folderDisabled: 'disabled' },
        },
      },
      user: {
        mcpPresets: {
          Work: { globalOnly: 'enabled' },
        },
      },
    })

    const globalOff = await f.organization('/workspace/active', requested)

    expect(globalOff.defaults).toEqual([])
    expect(globalOff.presets).toEqual([
      {
        name: 'BasePreset',
        members: [
          { name: 'fromUser', enabled: true },
          { name: 'overridden', enabled: false },
        ],
      },
      { name: 'Work', members: [{ name: 'globalOnly', enabled: true }] },
    ])

    const reEnabled = await f.organization('/workspace/re-enabled', requested)

    expect(reEnabled.defaults).toEqual([
      { name: 'folderDisabled', enabled: false },
      { name: 'fromUser', enabled: true },
      { name: 'globalOnly', enabled: true },
      { name: 'overridden', enabled: true },
    ])

    // Host option persist_mcp:false also disables defaults when not overridden.
    f.setOptions({ persist_mcp: false })
    await f.writePreferences({
      global: { mcp: { globalOnly: 'enabled' } },
      worktrees: {},
      user: {},
    })
    const hostOptionOff = await f.organization('/workspace/active', requested)

    expect(hostOptionOff.defaults).toEqual([])
  } finally {
    await f.dispose()
  }
})

test('organization derives verified server identity like mobile inventory with strict server and folder scope isolation', async () => {
  const f = await createFixture()

  try {
    const registeredUrl = 'http://127.0.0.1:43210'
    const remoteKey = 'ssh:workbox'
    const remoteDir = '/workspace/remote'
    const remoteScope = JSON.stringify([remoteKey, remoteDir])
    const registeredScope = JSON.stringify([registeredUrl, remoteDir])
    const peerScope = JSON.stringify(['ssh:other', remoteDir])

    await f.writeService({ url: registeredUrl, password: 'SECRET_SERVICE_PASSWORD', pid: process.pid })
    await f.writePreferences({
      global: {},
      worktrees: {
        [remoteDir]: { mcp: { alpha: 'disabled' } },
        [registeredScope]: { mcp: { alpha: 'enabled' } },
        [remoteScope]: { mcp: { alpha: 'disabled', beta: 'enabled' } },
        [peerScope]: { mcp: { alpha: 'enabled', beta: 'disabled' } },
      },
      user: {
        mcpServerGroups: {
          [JSON.stringify([registeredUrl, 'alpha'])]: 'RegisteredGroup',
          [JSON.stringify([remoteKey, 'alpha'])]: 'RemoteGroup',
          [JSON.stringify(['ssh:other', 'beta'])]: 'PeerGroup',
        },
      },
    })

    // Before Desktop presentation, verified current-PID service.json matches its own scoped assignments.
    const initial = await f.organization(remoteDir, ['alpha', 'beta'])

    expect(initial.rows).toEqual([
      { path: 'RegisteredGroup' },
      { path: 'RegisteredGroup', name: 'alpha' },
      { path: '', name: 'beta' },
    ])
    expect(initial.defaults).toEqual([{ name: 'alpha', enabled: true }])
    expect(JSON.stringify(initial)).not.toContain('127.0.0.1')
    expect(JSON.stringify(initial)).not.toContain('SECRET_SERVICE_PASSWORD')

    // Wrong PID in service.json must not adopt the registered URL.
    await f.writeService({ url: registeredUrl, password: 'SECRET_SERVICE_PASSWORD', pid: process.pid + 1 })
    const wrongPid = await f.organization(remoteDir, ['alpha', 'beta'])

    expect(wrongPid.rows).toEqual([
      { path: '', name: 'alpha' },
      { path: '', name: 'beta' },
    ])
    expect(wrongPid.defaults).toEqual([{ name: 'alpha', enabled: false }])

    // Non-loopback URL in service.json must not be adopted.
    await f.writeService({ url: 'https://evil.example.invalid:4096', password: 'SECRET', pid: process.pid })
    const nonLoopback = await f.organization(remoteDir, ['alpha'])

    expect(nonLoopback.rows).toEqual([{ path: '', name: 'alpha' }])

    // Cached Desktop presentation establishes this server's verified key without exposing label/key.
    await f.call('desktopPresentation', { server: remoteKey, name: 'Private Desktop Label', language: 'en' })
    const withDesktop = await f.organization(remoteDir, ['alpha', 'beta'])

    expect(withDesktop.rows).toEqual([
      { path: 'RemoteGroup' },
      { path: 'RemoteGroup', name: 'alpha' },
      { path: '', name: 'beta' },
    ])
    expect(withDesktop.defaults).toEqual([
      { name: 'alpha', enabled: false },
      { name: 'beta', enabled: true },
    ])
    const serialized = JSON.stringify(withDesktop)

    expect(serialized).not.toContain(remoteKey)
    expect(serialized).not.toContain('Private Desktop Label')
    expect(serialized).not.toContain(hostname())
    expect(serialized).not.toContain('PeerGroup')
    expect(serialized).not.toContain('RegisteredGroup')
  } finally {
    await f.dispose()
  }
})

test('organization enforces isolation, privacy, zero caller-path filesystem access and read-only fresh state', async () => {
  const f = await createFixture({ workspaceID: 'ws_remote' })

  try {
    // Trap project defaults in both host.location.directory and caller directory must never be read.
    const callerDir = join(f.sandbox, 'caller-workspace')

    await Promise.all([
      mkdir(join(f.hostWorkspace, '.opencode'), { recursive: true }),
      mkdir(join(callerDir, '.opencode'), { recursive: true }),
    ])
    await Promise.all([
      writeFile(
        join(f.hostWorkspace, '.opencode', 'mcp-deck.json'),
        JSON.stringify({
          mcp: { alpha: 'disabled' },
          mcpServerGroups: { '["local","alpha"]': 'HostProjectLeak' },
          mcpPresets: { HostPresetLeak: { alpha: 'disabled' } },
        }),
      ),
      writeFile(
        join(callerDir, '.opencode', 'mcp-deck.json'),
        JSON.stringify({
          mcp: { alpha: 'disabled' },
          mcpServerGroups: { '["local","alpha"]': 'CallerDirLeak' },
          mcpPresets: { CallerPresetLeak: { alpha: 'disabled' } },
        }),
      ),
    ])

    // Fresh stateHome has no preferences.json yet; organization must not create directories or lock files.
    const callerScopeDir = callerDir.startsWith('/') ? callerDir : `/${callerDir.replaceAll('\\', '/')}`
    const fresh = await f.organization(callerScopeDir, ['alpha'])

    expect(fresh).toEqual({
      version: 1,
      rows: [{ path: '', name: 'alpha' }],
      presets: [],
      defaults: [],
    })
    expect(await readdir(join(f.stateHome, 'opencode'))).toEqual([])

    // Remote workspaceID prevents adopting local service.json.
    await f.writeService({ url: 'http://127.0.0.1:43210', password: 'SECRET', pid: process.pid })
    await f.writePreferences({
      global: {},
      worktrees: {},
      user: {
        mcpServerGroups: { '["http://127.0.0.1:43210","alpha"]': 'LocalServiceLeak' },
      },
    })
    const remoteWs = await f.organization('/nonexistent/caller/path', ['alpha'])

    expect(remoteWs.rows).toEqual([{ path: '', name: 'alpha' }])
    expect(JSON.stringify(remoteWs)).not.toContain('LocalServiceLeak')
    expect(JSON.stringify(remoteWs)).not.toContain(f.sandbox)

    // Corrupted preferences.json fails closed without leaking local filesystem paths.
    await writeFile(join(f.stateHome, 'opencode', 'opencode-mcp-deck', 'preferences.json'), '{"global":')
    let failure = ''

    try {
      await f.organization(callerScopeDir, ['alpha'])
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
    }
    expect(failure).toBe('MCP Deck preferences are unavailable.')
    expect(failure).not.toContain(f.stateHome)
    expect(failure).not.toContain('preferences.json')
  } finally {
    await f.dispose()
  }
})

test('sessionPicker:false omits organization RPC registration and rejects direct invocations while keeping native preferences active', async () => {
  const f = await createFixture({ hostOptions: { sessionPicker: false } })

  try {
    expect(f.registeredMethods()).not.toContain('organization')
    expect(f.handlers.organization).toBeUndefined()

    // Direct call fails closed without touching preferences or creating state directories.
    await Promise.resolve(
      expect(organizationRequest(f.host, { directory: '/workspace/app', names: ['alpha'] })).rejects.toThrow(
        'disabled',
      ),
    )
    expect(await readdir(join(f.stateHome, 'opencode'))).toEqual([])

    // Native preference RPC methods remain registered and usable.
    const state = await f.call('state', { scopeKey: 'global', preferenceScope: 'global' })

    expect(state).toMatchObject({ scopeKey: 'global', persistMcp: true, mcpServerGroups: {} })
  } finally {
    await f.dispose()
  }
})

test('organization stays within cold (<200ms) and warm (<100ms) latency budgets for 1000 rows', async () => {
  const f = await createFixture()

  try {
    const count = 1000
    const names: string[] = []
    const mcpServerGroups: Record<string, string> = {}
    const mcpRowOrder: string[] = []
    const mcpGroupAfterRow: Record<string, string> = {}
    const worktreeMcp: Record<string, 'enabled' | 'disabled'> = {}
    const presetA: Record<string, 'enabled' | 'disabled'> = {}
    const presetB: Record<string, 'enabled' | 'disabled'> = {}

    for (let index = 0; index < count; index += 1) {
      const name = `mcp_${String(index).padStart(4, '0')}`

      names.push(name)
      const scoped = JSON.stringify(['local', name])

      mcpRowOrder.push(scoped)
      const groupIndex = Math.floor(index / 10)

      if (index % 5 !== 0) {
        const sub = index % 2 === 0 ? `Group_${groupIndex}` : `Group_${groupIndex}/Sub_${index % 4}`

        mcpServerGroups[scoped] = sub
      }

      worktreeMcp[name] = index % 2 === 0 ? 'enabled' : 'disabled'
      presetA[name] = index % 3 === 0 ? 'enabled' : 'disabled'
      presetB[name] = index % 4 === 0 ? 'disabled' : 'enabled'
    }

    for (let groupIndex = 0; groupIndex < 50; groupIndex += 1) {
      const anchor = JSON.stringify(['local', `mcp_${String(groupIndex * 10 + 2).padStart(4, '0')}`])

      mcpGroupAfterRow[`Group_${groupIndex}/Sub_1`] = anchor
    }

    await f.writePreferences({
      global: { behavior: { persistMcp: true } },
      worktrees: { '/workspace/scale': { mcp: worktreeMcp } },
      user: {
        mcpServerGroups,
        mcpRowOrder,
        mcpGroupAfterRow,
        mcpPresets: { ScaleA: presetA, ScaleB: presetB },
      },
    })

    const coldStart = performance.now()
    const cold = await f.organization('/workspace/scale', names)
    const coldMs = performance.now() - coldStart

    const warmStart = performance.now()
    const warm = await f.organization('/workspace/scale', names)
    const warmMs = performance.now() - warmStart

    const serviceRows = cold.rows.filter((row): row is { path: string; name: string } => 'name' in row)

    expect(serviceRows).toHaveLength(count)
    expect(cold.defaults).toHaveLength(count)
    expect(cold.presets).toHaveLength(2)
    expect(warm).toEqual(cold)
    expect(coldMs).toBeLessThan(200)
    expect(warmMs).toBeLessThan(100)
  } finally {
    await f.dispose()
  }
})

test('organization stays stable under canonical serverId even when a second Desktop overwrites desktopPresentation', async () => {
  const f = await createFixture()

  try {
    const canonicalId = 'srv:a7a1bb6c-c5a8-4764-85b1-883d89b0610d'
    const remoteDir = '/workspace/ubuntu'

    await f.writePreferences({
      global: { behavior: { persistMcp: true } },
      worktrees: {
        [remoteDir]: { mcp: { browse: 'disabled' } },
        [JSON.stringify([canonicalId, remoteDir])]: { mcp: { browse: 'enabled' } },
      },
      user: { serverId: canonicalId, mcpServerGroups: { [JSON.stringify([canonicalId, 'browse'])]: 'main' } },
    })
    expect((await f.organization(remoteDir, ['browse'])).defaults).toEqual([{ name: 'browse', enabled: false }])
    await f.writePreferences({
      global: { behavior: { persistMcp: true } },
      worktrees: { [JSON.stringify([canonicalId, remoteDir])]: { mcp: { browse: 'enabled' } } },
      user: { serverId: canonicalId },
    })
    await f.call('desktopPresentation', { server: 'ssh:first', name: 'First', language: 'en' })
    expect((await f.organization(remoteDir, ['browse'])).defaults).toEqual([{ name: 'browse', enabled: true }])
    await f.writePreferences({
      global: { behavior: { persistMcp: true } },
      worktrees: {
        [JSON.stringify([canonicalId, remoteDir])]: { mcp: { browse: 'enabled', thunderbird: 'disabled' } },
      },
      user: {
        serverId: canonicalId,
        mcpServerGroupPaths: ['main'],
        mcpServerGroups: {
          [JSON.stringify([canonicalId, 'browse'])]: 'main',
          [JSON.stringify([canonicalId, 'thunderbird'])]: 'main',
        },
      },
    })

    // A second Desktop connects with a completely different client-local SSH UUID.
    await f.call('desktopPresentation', {
      server: 'ssh:d6a14847-4c74-469a-b092-d6dfb9e6865f',
      name: 'ubuntu-mac',
      language: 'zh',
    })

    const snapshot = await f.organization(remoteDir, ['browse', 'thunderbird'])

    expect(snapshot.rows).toEqual([
      { path: 'main' },
      { path: 'main', name: 'browse' },
      { path: 'main', name: 'thunderbird' },
    ])
    expect(snapshot.defaults).toEqual([
      { name: 'browse', enabled: true },
      { name: 'thunderbird', enabled: false },
    ])
  } finally {
    await f.dispose()
  }
})

test('v2 distinguishes scoped roots, preserves interleaving and isolates names across scopes', async () => {
  const f = await createFixture()

  try {
    const names = ['shared', 'first', 'second', 'child', 'shared', 'bad\u{0}name']

    for (const position of [0, 1, 2]) {
      const order = ['Work', 'Other']

      order.splice(position, 0, '@server/local')
      await f.writePreferences({
        user: {
          mcpServerGroups: {
            '["local","shared"]': 'Work',
            '["local","child"]': '@server/local/Work',
            '["local","other"]': 'Other',
            '["peer","second"]': 'Private',
            second: 'TUI',
          },
          mcpServerGroupOrder: { '': order },
          mcpGroupAfterRow: { '@server/local/Work': '["local","first"]' },
        },
      })
      const read = await f.call('organization', { version: 2, scope: 'session', names: [...names, 'other'] })

      expect(read.rejected).toBe(1)
      const rows: Record<string, string | null>[] = [
        { kind: 'shared', id: 'shared/Work', label: 'Work', parent: null },
        { kind: 'service', name: 'shared', parent: 'shared/Work' },
        { kind: 'shared', id: 'shared/Other', label: 'Other', parent: null },
        { kind: 'service', name: 'other', parent: 'shared/Other' },
      ]

      rows.splice(
        position * 2,
        0,
        { kind: 'server', id: 'server', label: 'Server', parent: null },
        { kind: 'service', name: 'first', parent: 'server' },
        { kind: 'serverGroup', id: 'server/Work', label: 'Work', parent: 'server' },
        { kind: 'service', name: 'child', parent: 'server/Work' },
        { kind: 'service', name: 'second', parent: 'server' },
      )
      expect(read.rows).toEqual(rows)
    }
    const long = 'x'.repeat(5000)
    const many = Array.from({ length: 5001 }, (_, i) => `item-${i}`)
    const result = await f.call('organization', { version: 2, directory: '/workspace', names: [long, ...many] })

    expect(result.rows).toHaveLength(5003)
    expect(result.rows.at(-1).name).toBe(long)
    await Promise.resolve(
      expect(f.call('organization', { version: 3, scope: 'session', names })).rejects.toMatchObject({
        code: 'organization.invalid',
      }),
    )
  } finally {
    await f.dispose()
  }
})
