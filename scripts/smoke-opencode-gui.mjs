import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { createInterface } from 'node:readline'
import { Script } from 'node:vm'

// oxlint-disable-next-line import-x-js/extensions -- Node executes this script directly.
import { smokeHostVersion } from './host-versions.mjs'
// oxlint-disable-next-line import-x-js/extensions -- Node executes this script directly.
import { removeSmokeSession } from './smoke-session.mjs'

const root = process.cwd()
const variant = process.env.MCP_DECK_VARIANT ?? 'full'

assert.ok(['full', 'no-gui'].includes(variant))
const full = variant === 'full'
const endpoint = process.env.MCP_DECK_HOST_ENDPOINT ?? 'latest'
const hostVersion = smokeHostVersion('v2', endpoint)
const isWindows = process.platform === 'win32'
const windowsTar = join(process.env.SystemRoot ?? String.raw`C:\Windows`, 'System32', 'tar.exe')
const tarBin = isWindows && existsSync(windowsTar) ? windowsTar : 'tar'
// oxlint-disable-next-line sonarjs/publicly-writable-directories -- mkdtemp creates an isolated temporary smoke directory.
const tempRoot = process.env.TMPDIR ?? tmpdir()
const rawArtifacts = await mkdtemp(join(tempRoot, 'mcp-deck-rune-smoke-'))
const artifacts = await realpath(rawArtifacts)
const keepArtifacts = process.env.MCP_DECK_SMOKE_KEEP_ARTIFACTS === '1'
const mcpFixture = join(root, 'scripts', 'smoke-mcp-server.mjs')

function parseVersion(output) {
  const token = (output ?? '').trim().split(/\s+/u).at(-1) ?? ''
  const value = token.startsWith('v') ? token.slice(1) : token

  return /^\d+\.\d+\.\d+$/u.test(value) ? value : undefined
}

function versionAtLeast(actual, target) {
  const left = actual.split('.').map(Number)
  const right = target.split('.').map(Number)

  for (let index = 0; index < 3; index++) {
    if ((left[index] ?? 0) !== (right[index] ?? 0)) return (left[index] ?? 0) > (right[index] ?? 0)
  }

  return true
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: options.timeout ?? 300_000,
    shell: options.shell ?? (isWindows && (command === 'npm' || command.endsWith('.cmd'))),
    ...options,
  })

  if (result.error) throw result.error

  if (result.status !== 0)
    throw new Error(`${command} exited ${result.status}\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)

  return result.stdout ?? ''
}

function findOnPath(name) {
  const result = spawnSync(isWindows ? 'where' : 'sh', isWindows ? [name] : ['-c', `command -v ${name} || true`], {
    encoding: 'utf8',
  })

  if (result.status !== 0) return ''

  return (
    (result.stdout ?? '')
      .split(/\r?\n/u)
      .find((line) => line.trim())
      ?.trim() ?? ''
  )
}

function resolveBunInvocation() {
  const bunPath = findOnPath('bun')

  if (bunPath) return { command: bunPath, prefixArgs: [], env: {} }

  const opencodePath = findOnPath('opencode')

  if (opencodePath) return { command: opencodePath, prefixArgs: [], env: { BUN_BE_BUN: '1' } }

  throw new Error('Could not resolve bun executable for packing smoke archives')
}

async function resolveBinary() {
  const candidates = [
    process.env.OPENCODE_V2_SMOKE_BIN,
    isWindows ? undefined : '/opt/homebrew/opt/opencode-v2/bin/opencode',
    findOnPath('opencode2'),
    findOnPath('opencode'),
  ].filter(Boolean)

  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['--version'], {
      encoding: 'utf8',
      shell: isWindows && candidate.toLowerCase().endsWith('.cmd'),
    })

    if (result.status === 0 && parseVersion(result.stdout) === hostVersion) return candidate
  }

  const prefix = join(artifacts, 'opencode-cli')

  run('npm', [
    'install',
    '--prefix',
    prefix,
    '--no-package-lock',
    '--no-save',
    '--silent',
    `@opencode/cli@${hostVersion}`,
  ])

  const scopeDir = join(prefix, 'node_modules', '@opencode')
  const binName = isWindows ? 'opencode.exe' : 'opencode'

  if (existsSync(scopeDir)) {
    for (const entry of readdirSync(scopeDir)) {
      if (!entry.startsWith('cli-')) continue

      const candidate = join(scopeDir, entry, 'bin', binName)

      if (existsSync(candidate)) {
        const check = spawnSync(candidate, ['--version'], { encoding: 'utf8' })

        if (check.status === 0 && parseVersion(check.stdout) === hostVersion) return candidate
      }
    }
  }

  return join(prefix, 'node_modules', '.bin', isWindows ? 'opencode2.cmd' : 'opencode2')
}

async function startIsolatedServer({ binary, baseDir, pluginDir, enableMcpApps }) {
  const workspace = join(baseDir, 'workspace')

  for (const directory of [
    'bin',
    'cache',
    'config/opencode',
    'data',
    'home',
    'state',
    join('workspace', '.opencode'),
  ]) {
    await mkdir(join(baseDir, directory), { recursive: true })
  }

  const password = randomBytes(24).toString('base64url')
  const credentials = Buffer.from(`opencode:${password}`).toString('base64')
  const authorization = `Basic ${credentials}`
  const configPath = join(baseDir, 'config', 'opencode', 'opencode.json')
  const configDoc = {
    $schema: 'https://opencode.ai/config.json',
    plugins: [pluginDir],
    policies: [{ action: 'provider.use', resource: '*', effect: 'deny' }],
    mcp: {
      servers: {
        docs: {
          type: 'local',
          command: [process.execPath, mcpFixture],
        },
      },
    },
    ...(enableMcpApps && { experimental: { mcp_apps: true } }),
  }

  await writeFile(configPath, `${JSON.stringify(configDoc, null, 2)}\n`)

  const env = {
    ...process.env,
    HOME: join(baseDir, 'home'),
    USERPROFILE: join(baseDir, 'home'),
    XDG_CACHE_HOME: join(baseDir, 'cache'),
    XDG_CONFIG_HOME: join(baseDir, 'config'),
    XDG_DATA_HOME: join(baseDir, 'data'),
    XDG_STATE_HOME: join(baseDir, 'state'),
    OPENCODE_CONFIG_DIR: join(baseDir, 'config', 'opencode'),
    OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_LSP_DOWNLOAD: 'true',
    OPENCODE_DISABLE_MODELS_FETCH: 'true',
    OPENCODE_PASSWORD: password,
    OPENCODE_SERVER_PASSWORD: password,
    NO_PROXY: '127.0.0.1,localhost',
    no_proxy: '127.0.0.1,localhost',
    NO_COLOR: '1',
  }

  for (const key of [
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_CONTENT',
    'OPENCODE_TUI_CONFIG',
    'OPENCODE_TUI_CONFIG_CONTENT',
    'OPENCODE_CLI_CONFIG',
  ])
    delete env[key]

  const child = spawn(
    binary,
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0', '--print-logs', '--log-level', 'warn'],
    {
      cwd: workspace,
      env,
      shell: isWindows && binary.toLowerCase().endsWith('.cmd'),
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  )
  let stderr = ''

  child.stderr.on('data', (data) => {
    stderr += data.toString()
  })
  const lines = createInterface({ input: child.stdout })
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`OpenCode ${hostVersion} did not start\n${stderr}`)), 25_000)

    lines.on('line', (line) => {
      try {
        const value = JSON.parse(line)

        if (value.url) {
          clearTimeout(timer)
          resolve(value.url)
        }
      } catch {
        // Ignore non-JSON log lines while waiting for the server URL.
      }
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      reject(new Error(`OpenCode ${hostVersion} exited ${code}\n${stderr}`))
    })
  })

  const headers = { authorization, 'content-type': 'application/json' }
  const rpc = async (plugin, method, input, directory) => {
    let last = ''
    const query = directory ? `?location[directory]=${encodeURIComponent(directory)}` : ''

    for (let attempt = 0; attempt < 40; attempt++) {
      const response = await fetch(new URL(`/api/rpc/${plugin}/${method}${query}`, url), {
        method: 'POST',
        headers,
        body: JSON.stringify({ input }),
      })

      last = await response.text()

      if (response.ok) {
        const parsed = JSON.parse(last)

        return typeof parsed.output === 'string' ? JSON.parse(parsed.output) : parsed.output
      }

      if (response.status !== 500 && !last.includes('rpc.unavailable')) break

      await new Promise((resolve) => setTimeout(resolve, 300))
    }

    throw new Error(`RPC ${plugin}/${method} failed:\n${last}\n${stderr}`)
  }

  const request = async (method, path, body, directory) => {
    const targetUrl = new URL(path, url)

    if (directory) targetUrl.searchParams.set('location[directory]', directory)

    const response = await fetch(targetUrl, {
      method,
      headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
    const text = await response.text()
    let json

    try {
      json = text ? JSON.parse(text) : undefined
    } catch {
      json = undefined
    }

    return { ok: response.ok, status: response.status, text, json }
  }

  const stop = async () => {
    lines.close()

    if (!child.killed) {
      child.kill('SIGTERM')
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL')
          resolve()
        }, 3000)

        child.once('close', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
  }

  return {
    url,
    workspace,
    configPath,
    stateDir: join(baseDir, 'state'),
    headers,
    rpc,
    request,
    stop,
    getStderr: () => stderr,
  }
}

function createSignal() {
  const listeners = new Set()

  return {
    Fire(...args) {
      for (const listener of listeners) listener(...args)
    },
    Connect(callback) {
      listeners.add(callback)

      return { Connected: true, Disconnect: () => listeners.delete(callback) }
    },
    Once(callback) {
      const once = (...args) => {
        listeners.delete(once)
        callback(...args)
      }

      listeners.add(once)

      return { Connected: true, Disconnect: () => listeners.delete(once) }
    },
  }
}

function createEditor(initial = '') {
  let text = initial
  let version = 0

  return {
    Text: () => text,
    SetText(value) {
      text = value
      version++
    },
    Version: () => version,
    Changed: createSignal(),
    Submitted: createSignal(),
    FocusChanged: createSignal(),
  }
}

const noop = () => false
const makeNode = () => ({})

function makeUiRecorder() {
  const texts = []
  const recordText = (value) => {
    if (typeof value === 'string' && value.trim()) texts.push(value)
  }
  const proxyView = new Proxy({}, { get: () => visit })

  function visit(spec, children) {
    if (spec && typeof spec === 'object') {
      recordText(spec.text)
      recordText(spec.label)
      recordText(spec.title)
      recordText(spec.name)
    } else {
      recordText(spec)
    }

    if (typeof children === 'function') children(proxyView)

    return makeNode()
  }
  const ui = new Proxy(
    {},
    {
      get(_target, prop) {
        return (spec, children) => {
          visit(spec, children)

          return { type: String(prop), props: spec }
        }
      },
    },
  )

  return { view: proxyView, ui, texts }
}

function createGuiLoader(guiDir) {
  const cache = new Map()

  function load(specifier, fromDir = guiDir) {
    let target = resolvePath(fromDir, specifier)

    if (!target.endsWith('.js') && !target.endsWith('.json')) {
      try {
        readFileSync(`${target}.js`, 'utf8')
        target += '.js'
      } catch {
        target += '.json'
      }
    }

    if (cache.has(target)) return cache.get(target).exports

    if (target.endsWith('.json')) {
      const parsed = JSON.parse(readFileSync(target, 'utf8'))

      cache.set(target, { exports: parsed })

      return parsed
    }

    const mod = { exports: {} }

    cache.set(target, mod)
    const source = readFileSync(target, 'utf8')
    const wrapper = `(function(require, module, exports, __filename, __dirname) {\n${source}\n})`
    // oxlint-disable-next-line sonarjs/code-eval -- Executes the repository's own packed CommonJS gui/*.js modules.
    const compiled = new Script(wrapper, { filename: target }).runInThisContext()

    compiled((child) => load(child, dirname(target)), mod, mod.exports, target, dirname(target))

    return mod.exports
  }

  return load
}

async function verifyPackedGuiAgainstRealServers({ installedGuiDir, localServer, remoteServer, expectOwnsDeck }) {
  const loadGui = createGuiLoader(installedGuiDir)
  const { createRuntime } = loadGui('./runtime.js')
  const { renderPanel } = loadGui('./panel.js')
  const { renderSettingsPage } = loadGui('./settings.js')
  const { formatMessage } = loadGui('./i18n.js')
  const en = loadGui('./locales/en.json')
  const zh = loadGui('./locales/zh.json')

  const serverMap = {
    local: localServer,
    'ssh:remote': remoteServer,
  }
  let sessionID
  const previousTask = globalThis.task
  const pendingTasks = []

  Object.assign(globalThis, {
    task: {
      spawn(callback) {
        const promise = Promise.try(callback)

        pendingTasks.push(promise)

        return { cancel: noop }
      },
      defer(callback) {
        const promise = Promise.try(callback)

        pendingTasks.push(promise)

        return { cancel: noop }
      },
      delay(seconds, callback) {
        const promise = new Promise((resolve) => setTimeout(resolve, seconds * 1000)).then(callback)

        pendingTasks.push(promise)

        return { cancel: noop }
      },
      cancel: noop,
    },
  })

  try {
    const serverEntries = [
      { key: 'local', name: 'local', isLocal: true, current: true, state: 'ready' },
      { key: 'ssh:remote', name: 'remote-peer', isLocal: false, current: false, state: 'ready' },
    ]
    const sessionRes = await localServer.request('POST', '/api/session', { title: 'MCP Deck live GUI smoke' })

    assert.ok(sessionRes.ok, `Could not create session on local server: ${sessionRes.status} ${sessionRes.text}`)
    sessionID = sessionRes.json?.data?.id ?? sessionRes.json?.id

    assert.ok(sessionID)

    const resolveTargetServer = (options) => serverMap[options?.server ?? 'local'] ?? localServer
    const serverService = {
      CanWrite: () => true,
      RequestAsync: async (method, path, body, options) => {
        const srv = resolveTargetServer(options)

        return srv.request(method, path, body, options?.directory)
      },
      RpcAsync: async (id, method, input, options) => {
        const srv = resolveTargetServer(options)
        const query = options?.directory ? `?location[directory]=${encodeURIComponent(options.directory)}` : ''
        const res = await srv.request('POST', `/api/rpc/${id}/${method}${query}`, { input })

        return res
      },
      OnEvent: () => createSignal(),
      Connected: createSignal(),
      Event: createSignal(),
      Changed: createSignal(),
      StatusChanged: createSignal(),
    }
    const routedSession = { id: sessionID, serverId: 'local', directory: localServer.workspace }
    const sessionsService = {
      Routed: () => routedSession,
      Current: () => routedSession,
      Open: () => [routedSession],
      List: () => [routedSession],
      Get: (id) => (id === sessionID ? routedSession : null),
      RoutedChanged: createSignal(),
      Changed: createSignal(),
      CurrentChanged: createSignal(),
    }
    const tabsService = {
      List: () => [
        {
          id: 'tab-live',
          kind: 'session',
          sessionId: sessionID,
          server: 'local',
          directory: localServer.workspace,
          active: true,
        },
      ],
      Changed: createSignal(),
    }
    const serversService = {
      List: () => serverEntries,
      Current: () => 'local',
      Changed: createSignal(),
    }
    let localeId = 'en'
    const localeChanged = createSignal()
    const catalogs = { en, zh }
    const i18nService = {
      Locale: () => ({ id: localeId, tag: localeId === 'zh' ? 'zh-CN' : 'en-US', name: localeId, direction: 'ltr' }),
      Date: () => '',
      Changed: localeChanged,
      Has: (key) => Object.hasOwn(catalogs[localeId] ?? {}, key) || Object.hasOwn(en, key),
      T: (key, args) => formatMessage((catalogs[localeId] ?? en)[key] ?? en[key] ?? key, args),
    }
    const toasts = []
    const services = {
      Server: serverService,
      Servers: serversService,
      Sessions: sessionsService,
      Tabs: tabsService,
      Layout: { OpenPanel: noop, OpenSettings: noop },
      Dialog: {
        IsOpen: () => false,
        Open: noop,
        Close: noop,
        ConfirmAsync: async () => false,
        PromptAsync: async () => null,
      },
      Toast: {
        Show: (toast) => {
          toasts.push(toast)
        },
      },
      Theme: { IsDark: () => true, Changed: createSignal() },
      I18n: i18nService,
    }
    const ctx = {
      CreateSignal: () => createSignal(),
      CreateEditor: (initial) => createEditor(initial),
      GetService(name) {
        if (Object.hasOwn(services, name)) return services[name]

        throw new Error(`Unexpected Rune service request: ${name}`)
      },
    }

    const runtime = createRuntime(ctx)

    runtime.start()
    await runtime.loadNativeConfig?.()

    const deadline = Date.now() + 15_000

    while (Date.now() < deadline) {
      const queued = [...pendingTasks]

      pendingTasks.length = 0

      if (queued.length > 0) await Promise.allSettled(queued)

      if (
        runtime.state.mcp.items.some((item) => item.name === 'docs') &&
        runtime.state.nativeConfig.groups.length === 2 &&
        runtime.state.nativeConfig.groups.every((group) => group.servers.some((item) => item.name === 'docs'))
      )
        break

      await new Promise((resolve) => setTimeout(resolve, 100))
    }

    assert.ok(
      runtime.state.mcp.items.some((item) => item.name === 'docs' && item.status === 'connected'),
      `Packed GUI runtime did not load real connected 'docs' MCP: ${JSON.stringify(runtime.state.mcp)}`,
    )
    assert.equal(runtime.state.nativeConfig.groups.length, 2, 'Expected both local (full) and remote (no-gui) servers')

    for (const group of runtime.state.nativeConfig.groups) {
      assert.ok(
        group.servers.some((item) => item.name === 'docs'),
        `Native config group '${group.key}' missing real 'docs' server`,
      )

      if (expectOwnsDeck) {
        assert.ok(
          group.servers.every((item) => item.name !== 'deck'),
          `Deck-owned internal 'deck' transport leaked into Settings group '${group.key}'!`,
        )
      }
    }

    // Render panel & settings in both en and zh locales against real server state.
    for (const nextLocale of ['en', 'zh']) {
      localeId = nextLocale
      localeChanged.Fire()
      const panelRec = makeUiRecorder()

      renderPanel(panelRec.view, runtime, panelRec.ui, 340)
      assert.ok(panelRec.texts.includes('docs'), `Panel render (${nextLocale}) missing 'docs'`)

      const settingsRec = makeUiRecorder()

      renderSettingsPage(settingsRec.view, runtime, settingsRec.ui, {})
      assert.ok(settingsRec.texts.includes('docs'), `Settings render (${nextLocale}) missing 'docs'`)
      assert.ok(!settingsRec.texts.includes('deck'), `Settings render (${nextLocale}) leaked internal 'deck'`)
    }

    // Real OpenCode 2.7 location eviction + immediate GUI runtime reload without pre-warming:
    // verifies gui/runtime.js absorbs transient HTTP 400 rpc.unavailable during plugin reboot with zero error toasts.
    if (expectOwnsDeck) {
      toasts.length = 0
      const evicted = await localServer.request(
        'DELETE',
        `/api/debug/location?directory=${encodeURIComponent(localServer.workspace)}`,
      )

      if (evicted.status === 200 || evicted.status === 204) {
        const [prefsReloaded, nativeReloaded] = await Promise.all([
          runtime.reloadPreferences({ quiet: true }),
          runtime.loadNativeConfig(true),
        ])

        assert.equal(prefsReloaded, true, 'Quiet preferences reload failed after real OpenCode location eviction')
        assert.equal(nativeReloaded, true, 'Native config reload failed after real OpenCode location eviction')
        const errorToasts = toasts.filter((toast) => toast?.variant === 'error')

        assert.equal(
          errorToasts.length,
          0,
          `Unexpected error toast(s) after location eviction wakeup: ${JSON.stringify(errorToasts)}`,
        )
      }
    }

    // Real 2-server group sync E2E: assign remote 'docs' into 'main', sync local <-> remote via startGroupSync,
    // and assert 'main' is preserved on both servers without demotion to @server/remote.
    const { startGroupSync } = loadGui('./group-sync.js')
    const storeValues = new Map()
    const syncStoreService = {
      Value: (key, fallback) => ({
        Get: () => (storeValues.has(key) ? storeValues.get(key) : fallback),
        Set: (val) => {
          storeValues.set(key, val)
        },
        Changed: createSignal(),
      }),
      Memory: (key, fallback) => ({
        Get: () => (storeValues.has(key) ? storeValues.get(key) : fallback),
        Set: (val) => {
          storeValues.set(key, val)
        },
        Changed: createSignal(),
      }),
    }
    const syncAbort = new AbortController()
    const remoteScopedDocs = JSON.stringify(['ssh:remote', 'docs'])
    const setGroupRes = await localServer.rpc(
      'opencode-mcp-deck.preferences',
      'setGroup',
      { server: remoteScopedDocs, group: 'main' },
      localServer.workspace,
    )

    assert.equal(setGroupRes.mcpServerGroups[remoteScopedDocs], 'main')

    const syncTasks = []
    const syncCtx = {
      GetService(name) {
        if (name === 'Store') return syncStoreService

        if (name === 'Servers') return serversService

        if (name === 'Server') return serverService

        return { Now: () => Date.now() }
      },
    }

    startGroupSync(
      syncCtx,
      {
        signal: syncAbort.signal,
        spawn: (fn) => {
          syncTasks.push(Promise.try(fn))
        },
        defer: (fn) => {
          syncTasks.push(Promise.try(fn))
        },
      },
      () => 0,
    )

    const syncDeadline = Date.now() + 10_000

    while (Date.now() < syncDeadline) {
      const batch = [...syncTasks]

      syncTasks.length = 0

      if (batch.length > 0) await Promise.allSettled(batch)

      if ((storeValues.get('groupSyncReady') ?? []).includes('ssh:remote')) break

      await new Promise((resolve) => setTimeout(resolve, 50))
    }

    syncAbort.abort()
    assert.ok(
      (storeValues.get('groupSyncReady') ?? []).includes('ssh:remote'),
      `Real 2-server group sync did not converge: reasons=${JSON.stringify(storeValues.get('groupSyncReasons'))}`,
    )
    const remoteAfterSync = await remoteServer.rpc('opencode-mcp-deck.preferences', 'state', {}, remoteServer.workspace)

    assert.ok(
      typeof remoteAfterSync.serverId === 'string' && remoteAfterSync.serverId.startsWith('srv:'),
      `Remote server did not expose a canonical srv: serverId: ${JSON.stringify(remoteAfterSync)}`,
    )
    const canonicalRemoteDocs = JSON.stringify([remoteAfterSync.serverId, 'docs'])

    assert.equal(
      remoteAfterSync.mcpServerGroups[canonicalRemoteDocs],
      'main',
      `Remote server lost 'main' assignment after real 2-server group sync: ${JSON.stringify(remoteAfterSync.mcpServerGroups)}`,
    )
    const localAfterSync = await localServer.rpc('opencode-mcp-deck.preferences', 'state', {}, localServer.workspace)

    assert.equal(
      localAfterSync.mcpServerGroups[canonicalRemoteDocs],
      'main',
      `Local coordinator did not migrate legacy transport key to canonical serverId: ${JSON.stringify(localAfterSync.mcpServerGroups)}`,
    )
    assert.equal(
      localAfterSync.mcpServerGroups[remoteScopedDocs],
      undefined,
      `Legacy transport key was left behind on coordinator after migration: ${JSON.stringify(localAfterSync.mcpServerGroups)}`,
    )

    // Real second-Desktop convergence E2E: another Desktop with a DIFFERENT client-local SSH transport key
    // connects to the SAME remoteServer and must immediately receive 'docs' -> 'main' under the canonical serverId.
    const secondTransport = 'ssh:second-desktop-client-uuid'
    const secondServerList = [
      { key: 'local', name: 'local-peer', isLocal: true, current: true, state: 'ready' },
      { key: secondTransport, name: 'remote-peer', isLocal: false, current: false, state: 'ready' },
    ]
    const secondServersService = {
      List: () => secondServerList,
      Current: () => 'local',
      Changed: createSignal(),
    }
    const secondServerService = {
      CanWrite: () => true,
      Connected: createSignal(),
      OnEvent: (_name, options) => {
        const key = options?.server ?? 'local'

        if (secondServerList.every((entry) => entry.key !== key)) throw new Error('Unlisted server')

        return createSignal()
      },
      RequestAsync: (method, path, body, options) =>
        serverService.RequestAsync(method, path, body, {
          ...options,
          server: options?.server === secondTransport ? 'ssh:remote' : options?.server,
        }),
      RpcAsync: (id, method, input, options) =>
        serverService.RpcAsync(id, method, input, {
          ...options,
          server: options?.server === secondTransport ? 'ssh:remote' : options?.server,
        }),
    }
    const secondStoreValues = new Map()
    const secondStoreService = {
      Value: (key, fallback) => ({
        Get: () => (secondStoreValues.has(key) ? secondStoreValues.get(key) : fallback),
        Set: (val) => {
          secondStoreValues.set(key, val)
        },
        Changed: createSignal(),
      }),
      Memory: (key, fallback) => ({
        Get: () => (secondStoreValues.has(key) ? secondStoreValues.get(key) : fallback),
        Set: (val) => {
          secondStoreValues.set(key, val)
        },
        Changed: createSignal(),
      }),
    }
    const secondAbort = new AbortController()
    const secondTasks = []

    startGroupSync(
      {
        GetService(name) {
          if (name === 'Store') return secondStoreService

          if (name === 'Servers') return secondServersService

          if (name === 'Server') return secondServerService

          return { Now: () => Date.now() }
        },
      },
      {
        signal: secondAbort.signal,
        spawn: (fn) => {
          secondTasks.push(Promise.try(fn))
        },
        defer: (fn) => {
          secondTasks.push(Promise.try(fn))
        },
      },
      () => 0,
    )

    const secondDeadline = Date.now() + 10_000

    while (Date.now() < secondDeadline) {
      const batch = [...secondTasks]

      secondTasks.length = 0

      if (batch.length > 0) await Promise.allSettled(batch)

      if ((secondStoreValues.get('groupSyncReady') ?? []).includes(secondTransport)) break

      await new Promise((resolve) => setTimeout(resolve, 50))
    }

    secondAbort.abort()
    assert.ok(
      (secondStoreValues.get('groupSyncReady') ?? []).includes(secondTransport),
      `Second Desktop with distinct transport key did not converge: reasons=${JSON.stringify(secondStoreValues.get('groupSyncReasons'))}`,
    )
    const secondBaseline = JSON.parse(secondStoreValues.get(`serverGroupSyncBase:${remoteAfterSync.serverId}`) ?? '{}')

    assert.equal(
      secondBaseline.groups?.[canonicalRemoteDocs],
      'main',
      `Second Desktop did not converge to canonical remote group assignment: ${JSON.stringify(secondBaseline)}`,
    )
  } finally {
    if (previousTask === undefined) Reflect.deleteProperty(globalThis, 'task')
    else Object.assign(globalThis, { task: previousTask })

    if (sessionID) await removeSmokeSession(localServer.request, sessionID)
  }
}

const servers = []
let failed = false

try {
  const archives = join(artifacts, 'archives')
  const bunInvocation = resolveBunInvocation()
  const filenames = run(bunInvocation.command, [...bunInvocation.prefixArgs, 'scripts/release/pack.ts', archives], {
    env: { ...process.env, ...bunInvocation.env },
  })
    .trim()
    .split(/\s+/u)

  assert.equal(filenames.length, 2)
  const fullArchive = join(archives, filenames[0])
  const noGuiArchive = join(archives, filenames[1])
  const archive = full ? fullArchive : noGuiArchive
  const packedFiles = new Set(
    run(tarBin, ['-tzf', archive])
      .trim()
      .split(/\r?\n/u)
      .map((name) => name.slice('package/'.length)),
  )

  assert.equal(
    [...packedFiles].some((name) => name.startsWith('gui/')),
    full,
  )
  for (const name of [
    'dist/tui.js',
    'dist/server.js',
    'dist/rpc.js',
    ...(full
      ? [
          'gui/plugin.toml',
          'gui/init.js',
          'gui/organization.js',
          'gui/panel.js',
          'gui/settings.js',
          'gui/dialogs.js',
          'gui/runtime.js',
          'gui/rpc.js',
          'gui/mcp-logic.js',
          'gui/ui-helpers.js',
          'gui/version.js',
        ]
      : []),
  ]) {
    assert.ok(packedFiles.has(name), `The packed MCP Deck package is missing ${name}; build before packing.`)
  }

  const installed = join(artifacts, 'plugin')

  await mkdir(installed, { recursive: true })
  run(tarBin, ['-xzf', archive, '-C', installed, '--strip-components=1'])

  const binary = await resolveBinary()
  const version = parseVersion(
    spawnSync(binary, ['--version'], {
      encoding: 'utf8',
      shell: isWindows && binary.toLowerCase().endsWith('.cmd'),
    }).stdout,
  )

  assert.equal(version, hostVersion, 'Resolved OpenCode V2 executable has the wrong version')

  const supportsMcpApps = versionAtLeast(hostVersion, '2.6.7')
  const serverA = await startIsolatedServer({
    binary,
    baseDir: join(artifacts, 'server-a'),
    pluginDir: installed,
    enableMcpApps: supportsMcpApps,
  })

  servers.push(serverA)

  const pluginID = 'opencode-mcp-deck.todo-server'

  if (full) {
    let manifest

    for (let attempt = 0; attempt < 50; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 300))
      const response = await serverA.request('GET', `/api/plugin/gui?id=${pluginID}`)

      if (response.ok) {
        manifest = response.json
        break
      }
    }
    assert.ok(manifest, `The packaged plugin did not expose a Psychoscript GUI manifest\n${serverA.getStderr()}`)
    assert.equal(manifest.data.directory, join(installed, 'gui'))
    assert.equal(manifest.data.manifest, join(installed, 'gui', 'plugin.toml'))

    if (versionAtLeast(hostVersion, '2.6.6')) {
      const response = await serverA.request('GET', `/api/plugin/gui?id=${pluginID}&include=files`)

      assert.equal(response.status, 200)
      assert.equal(response.json.data.filesError, undefined)
      const files = new Map(response.json.data.files.map(({ path, content }) => [path, content]))
      const guiFiles = [...packedFiles].filter((file) => file.startsWith('gui/'))

      for (const name of guiFiles) {
        assert.equal(files.get(name.slice(4)), await readFile(join(installed, name), 'utf8'), name)
      }
    }
  }

  // 1. Preferences RPC + persistence on disk.
  const scope = { scopeKey: 'global', preferenceScope: 'global' }
  const initial = await serverA.rpc('opencode-mcp-deck.preferences', 'state', scope)

  if (!full) {
    const response = await serverA.request('GET', `/api/plugin/gui?id=${pluginID}`)

    assert.equal(response.status, 404, response.text)
  }

  assert.deepEqual(initial.mcpServerGroups, {})
  assert.equal(initial.persistMcp, true)
  const org = { scope: 'session', names: ['docs'] }
  const v1 = await serverA.rpc('opencode-mcp-deck.preferences', 'organization', org)
  const v2 = await serverA.rpc('opencode-mcp-deck.preferences', 'organization', { ...org, version: 2 })

  assert.equal(v1.version, 1)
  assert.equal(v2.version, 2)
  assert.deepEqual(v2.rows, [
    { kind: 'server', id: 'server', parent: null, label: 'Server' },
    { kind: 'service', parent: 'server', name: 'docs' },
  ])
  const grouped = await serverA.rpc('opencode-mcp-deck.preferences', 'setGroup', {
    ...scope,
    server: 'docs',
    group: 'Tools',
  })

  assert.deepEqual(grouped.mcpServerGroups, { docs: 'Tools' })
  const stored = JSON.parse(
    await readFile(join(serverA.stateDir, 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
  )

  assert.deepEqual(stored.user.mcpServerGroups, { docs: 'Tools' })

  // 2. Real stdio MCP server 'docs' connected in /api/mcp.
  let mcpList = []

  for (let attempt = 0; attempt < 30; attempt++) {
    const mcpResponse = await serverA.request('GET', '/api/mcp', undefined, serverA.workspace)

    assert.equal(mcpResponse.status, 200)
    mcpList = mcpResponse.json.data ?? []

    if (mcpList.some((item) => item.name === 'docs' && item.status?.status === 'connected')) break

    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  assert.ok(
    mcpList.some((item) => item.name === 'docs' && item.status?.status === 'connected'),
    `Real stdio MCP 'docs' did not connect: ${JSON.stringify(mcpList)}`,
  )

  // 3. Real native-config RPC (state + ownsDeck + preview + save + disk verification).
  const cfgRes = await serverA.request('GET', '/api/config', undefined, serverA.workspace)

  assert.equal(cfgRes.status, 200)
  const { nativeConfigEntries } = createGuiLoader(join(root, 'gui'))('./native-config.js')
  const sanitizedEntries = nativeConfigEntries(cfgRes.json)
  const nativeState = await serverA.rpc(
    'opencode-mcp-deck.native-config',
    'state',
    { entries: JSON.stringify(sanitizedEntries) },
    serverA.workspace,
  )
  const docsNative = nativeState.servers.find((item) => item.name === 'docs')

  assert.ok(docsNative && docsNative.editable, `Native config missing editable 'docs': ${JSON.stringify(nativeState)}`)

  if (supportsMcpApps) {
    assert.equal(nativeState.ownsDeck, true, `Expected ownsDeck=true on ${hostVersion}`)
  }

  const previewDisable = await serverA.rpc(
    'opencode-mcp-deck.native-config',
    'preview',
    { path: docsNative.source, server: 'docs', changes: JSON.stringify({ disabled: true }) },
    serverA.workspace,
  )

  assert.ok(previewDisable.token)
  await serverA.rpc('opencode-mcp-deck.native-config', 'save', { token: previewDisable.token }, serverA.workspace)
  const afterDisable = JSON.parse(await readFile(serverA.configPath, 'utf8'))

  assert.equal(afterDisable.mcp.servers.docs.disabled, true, 'Native config save did not persist disabled=true')

  const previewEnable = await serverA.rpc(
    'opencode-mcp-deck.native-config',
    'preview',
    { path: docsNative.source, server: 'docs', changes: JSON.stringify({ disabled: false }) },
    serverA.workspace,
  )

  await serverA.rpc('opencode-mcp-deck.native-config', 'save', { token: previewEnable.token }, serverA.workspace)
  const afterEnable = JSON.parse(await readFile(serverA.configPath, 'utf8'))

  assert.equal(afterEnable.mcp.servers.docs.disabled, false, 'Native config save did not restore disabled=false')

  // 4. For full variant, spin up a second real server (no-gui) and execute the packed gui/*.js runtime live!
  if (full) {
    const installedNoGui = join(artifacts, 'plugin-no-gui')

    await mkdir(installedNoGui, { recursive: true })
    run(tarBin, ['-xzf', noGuiArchive, '-C', installedNoGui, '--strip-components=1'])

    const serverB = await startIsolatedServer({
      binary,
      baseDir: join(artifacts, 'server-b'),
      pluginDir: installedNoGui,
      enableMcpApps: supportsMcpApps,
    })

    servers.push(serverB)

    // Wait for remote no-gui server's preferences RPC & real 'docs' MCP.
    await serverB.rpc('opencode-mcp-deck.preferences', 'state', scope)
    const remoteGui = await serverB.request('GET', `/api/plugin/gui?id=${pluginID}`)

    assert.equal(remoteGui.status, 404, 'Remote no-gui peer must not expose GUI manifest')

    await verifyPackedGuiAgainstRealServers({
      installedGuiDir: join(installed, 'gui'),
      localServer: serverA,
      remoteServer: serverB,
      expectOwnsDeck: supportsMcpApps,
    })

    // Verify experimental.mcp_apps flag toggle on hosts supporting it.
    if (supportsMcpApps) {
      const flagBefore = await serverA.request('GET', '/api/experimental/flag')

      if (flagBefore.status === 200 && typeof flagBefore.json?.data?.mcp_apps === 'boolean') {
        const patchOff = await serverA.request('PATCH', '/api/experimental/config', {
          experimental: { mcp_apps: false },
        })

        assert.ok(patchOff.ok, `PATCH mcp_apps=false failed: ${patchOff.status} ${patchOff.text}`)
        const flagOff = await serverA.request('GET', '/api/experimental/flag')

        assert.equal(flagOff.json?.data?.mcp_apps, false)
        const patchOn = await serverA.request('PATCH', '/api/experimental/config', {
          experimental: { mcp_apps: true },
        })

        assert.ok(patchOn.ok, `PATCH mcp_apps=true failed: ${patchOn.status} ${patchOn.text}`)
        const flagOn = await serverA.request('GET', '/api/experimental/flag')

        assert.equal(flagOn.json?.data?.mcp_apps, true)
      }
    }
  }

  console.log(
    `Packaged OpenCode ${hostVersion} ${variant} archive, native-config, and live multi-server GUI smoke passed; plugin=${pluginID}`,
  )
} catch (error) {
  failed = true
  console.error(`MCP Deck Rune smoke failed; artifacts: ${artifacts}`)
  throw error
} finally {
  for (const srv of servers) await srv.stop()

  if (!keepArtifacts && !failed) await rm(artifacts, { recursive: true, force: true })
}
