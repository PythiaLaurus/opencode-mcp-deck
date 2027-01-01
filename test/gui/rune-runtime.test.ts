import { afterAll, expect, test } from 'bun:test'
import { createRequire } from 'node:module'

// oxlint-disable-next-line typescript/no-require-imports
const require = createRequire(import.meta.url)
const { createRuntime } = require('../../gui/runtime.js') as {
  createRuntime: (ctx: unknown) => Runtime
}
const { formatMessage } = require('../../gui/i18n.js') as {
  formatMessage: (template: string, args?: Record<string, unknown>) => string
}
const en = require('../../gui/locales/en.json') as Record<string, string>
const zh = require('../../gui/locales/zh.json') as Record<string, string>

type Runtime = {
  state: {
    target?: { sessionID: string; serverId: string; directory: string; scopeKey: string; isLocal: boolean }
    preferenceScope: string
    prefs?: Record<string, unknown> & {
      mcpPresets: Record<string, Record<string, string>>
      mcpServerGroups: Record<string, string>
      mcpGroupPaths: string[]
      mcpGroupOrder: Record<string, string[]>
      persistMcp: boolean
      selectedPersistMcp: boolean
      folderOverrides?: { persistMcp: boolean }
      desiredMcpStates: Record<string, string>
    }
    prefsError: string
    prefsLoading: boolean
    mcp: {
      items: { name: string; status: string; title?: string; error?: string }[]
      loading: boolean
      error: string
      loadedKey: string
      pending: Set<string>
      actionErrors: Record<string, string>
      mutating: number
      bulk?: { status: string; completed: number; total: number; failed: string[]; action?: string }
    }
    settings: { status: string; statusError: boolean; busy: boolean }
    groupFilter?: string
    hoveredGroup: string
    collapsedGroups: string[]
    dragging: string
    nativeConfig: {
      loading: boolean
      loadedKey: string
      error: string
      groups: {
        key: string
        name: string
        label: string
        isLocal: boolean
        mcpApps?: boolean
        error: string
        servers: {
          name: string
          type: string
          source?: string
          scope?: string
          editable: boolean
          reason?: string
          fields: Record<string, unknown>
          explicitFields?: Record<string, unknown>
          runtime?: { name: string; status: string }
        }[]
        warnings: string[]
      }[]
      servers: {
        name: string
        type: string
        source?: string
        scope?: string
        editable: boolean
        reason?: string
        fields: Record<string, unknown>
        explicitFields?: Record<string, unknown>
      }[]
      warnings: string[]
    }
    dialog: {
      info: { name: string; status: string; error: string }
      preset: { mode: string; name: string; error: string; busy: boolean; targetKey: string }
      nativeConfig: {
        mode: string
        server: string
        source: string
        scope?: string
        original?: Record<string, unknown>
        explicit?: Record<string, unknown>
        draft?: Record<string, unknown>
        error: string
        targetKey: string
      }
    }
  }
  editors: {
    filter: Editor
    groupSearch: Editor
    presetName: Editor
    presetFilter: Editor
    nativeStartup: Editor
    nativeCatalog: Editor
    nativeExecution: Editor
  }
  t: (key: string, args?: Record<string, unknown>) => string
  isCjk: () => boolean
  version: () => string
  folderPath: () => string
  folderName: () => string
  scopeLabel: (scope?: string) => string
  start: () => void
  refreshAll: (restore?: boolean) => Promise<void>
  reloadFromFile: () => Promise<boolean>
  reloadPreferences: () => Promise<boolean>
  toggleServer: (item: { name: string; status: string }) => Promise<void>
  retryServer: (target: Runtime['state']['target'], name: string, result: string) => Promise<void>
  hoverRetry: (name: string, entered: boolean) => void
  toggleGroup: (group: string, items: { name: string; status: string }[], label?: string) => Promise<void>
  retryBulk: () => Promise<void>
  openInfo: (item: { name: string; status: string; error: string }) => void
  openPresets: () => void
  previewPreset: (name: string) => void
  presetDialogState: () => {
    dialog: Runtime['state']['dialog']['preset']
    blocked: string
    preview?: { changes: { name: string; action: string }[] }
    preset?: Record<string, string>
  }
  applyPresetPreview: () => Promise<void>
  presetBackToMenu: () => void
  setPreferenceScope: (scope: string) => void
  setPersistMcp: (value: boolean) => Promise<void>
  setMcpApps: (server: string, value: boolean) => Promise<boolean>
  clearMcpStates: () => Promise<void>
  savePresetFromCurrent: () => Promise<void>
  renamePreset: (name: string) => Promise<void>
  updatePreset: (name: string) => Promise<void>
  deletePreset: (name: string) => Promise<void>
  selectGroup: (serverKey: string, name: string, value: string) => Promise<boolean>
  deleteGroup: (path: string) => Promise<boolean>
  promptNewGroup: (parentPath?: string) => Promise<boolean>
  groupFilter: () => string
  checkSettingsServer: () => void
  setGroupFilter: (value: string) => void
  setHoveredGroup: (value: string) => void
  setDragging: (value: string) => void
  toggleGroupCollapsed: (key: string) => void
  dropMcpIntoGroup: (
    data: string,
    targetServerKey: string,
    groupPath: string,
    anchor?: string,
    placement?: string,
  ) => Promise<boolean>
  reorderGroup: (source: string, target: string, placement?: string, afterRow?: string) => Promise<boolean>
  panelView: () => {
    filtered: { name: string }[]
    visible: { name: string }[]
    buckets: { name: string; allItems: { name: string }[]; visibleItems: { name: string }[] }[]
  }
  openPanel: (sessionId?: string) => void
  openSettings: () => void
  closeDialog: () => void
  canWrite: () => boolean
  refreshNativeConfig: () => Promise<boolean>
  openNativeConfig: (name?: string) => void
  closeNativeConfig: () => void
  updateNativeDraft: (field: string, value: unknown) => void
  nativeConfigDialogState: () => {
    dialog: Runtime['state']['dialog']['nativeConfig']
    blocked: string
    validation: {
      patch: Record<string, unknown>
      changes: { field: string; before: unknown; after: unknown }[]
      errors: { field: string; message: string }[]
    }
  }
}

type Editor = {
  Text: () => string
  SetText: (value: string) => void
  Version: () => number
  Changed: TestSignal
  Submitted: TestSignal
  FocusChanged: TestSignal
}
type Listener = (...args: unknown[]) => void

type TestSignal = {
  Fire: (...args: unknown[]) => void
  Version: () => number
  Connect: (callback: Listener) => { Connected: boolean; Disconnect: () => void }
  Once: (callback: Listener) => { Connected: boolean; Disconnect: () => void }
  Wait: () => Promise<unknown>
}

function signal(): TestSignal {
  let version = 0
  const listeners = new Set<Listener>()

  return {
    Fire(...args) {
      version++
      for (const listener of listeners) listener(...args)
    },
    Version: () => version,
    Connect(callback) {
      listeners.add(callback)

      return { Connected: true, Disconnect: () => listeners.delete(callback) }
    },
    Once(callback) {
      const once = (...args: unknown[]) => {
        listeners.delete(once)
        callback(...args)
      }

      listeners.add(once)

      return { Connected: true, Disconnect: () => listeners.delete(once) }
    },
    Wait: () => new Promise((resolve) => listeners.add(() => resolve(undefined))),
  }
}

function editor(initial = ''): Editor {
  let text = initial
  let version = 0
  const changed = signal()
  const submitted = signal()
  const focusChanged = signal()

  return {
    Text: () => text,
    SetText(value) {
      text = value
      version++
    },
    Version: () => version,
    Changed: changed,
    Submitted: submitted,
    FocusChanged: focusChanged,
  }
}

function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })

  return { promise, resolve, reject }
}

const originalTask = (globalThis as { task?: unknown }).task
const taskQueue: Promise<unknown>[] = []

Object.assign(globalThis, {
  task: {
    spawn(callback: () => unknown) {
      // oxlint-disable-next-line unicorn-js/prefer-promise-try
      const promise = Promise.resolve().then(callback)

      taskQueue.push(promise)

      return { cancel() {} }
    },
    defer(callback: () => unknown) {
      // oxlint-disable-next-line unicorn-js/prefer-promise-try
      const promise = Promise.resolve().then(callback)

      taskQueue.push(promise)

      return { cancel() {} }
    },
    delay(seconds: number, callback: () => unknown) {
      const promise = new Promise((resolve) => setTimeout(resolve, seconds * 1000)).then(callback)

      taskQueue.push(promise)

      return { cancel() {} }
    },
    cancel() {},
  },
})

afterAll(() => {
  if (originalTask === undefined) delete (globalThis as { task?: unknown }).task
  else Object.assign(globalThis, { task: originalTask })
})

type FixtureNativeServer = {
  name: string
  type?: string
  source?: string
  scope?: string
  editable?: boolean
  reason?: string
  fields?: Record<string, unknown>
  explicitFields?: Record<string, unknown>
}

type FixtureNativePreview = { serverKey: string; server: string; path: string; changes: Record<string, unknown> }

type FixtureNativeBucket = { entries?: unknown[]; servers?: FixtureNativeServer[]; warnings?: string[] }

function applyNativeChanges(server: FixtureNativeServer, changes: Record<string, unknown>) {
  const fields = structuredClone(server.fields ?? {})
  const timeoutChange = changes.timeout

  if (timeoutChange && typeof timeoutChange === 'object') {
    const timeout = { ...((fields.timeout ?? {}) as Record<string, unknown>) }

    for (const [key, value] of Object.entries(timeoutChange)) {
      if (value === null) delete timeout[key]
      else timeout[key] = value
    }

    if (Object.keys(timeout).length > 0) fields.timeout = timeout
    else delete fields.timeout
  }

  for (const [key, value] of Object.entries(changes)) {
    if (key === 'timeout') continue

    if (value === null) delete fields[key]
    else fields[key] = value
  }

  server.fields = fields
}

function nativeBucket(
  state: {
    defaultServerKey: string
    nativeServers: FixtureNativeServer[]
    nativeWarnings: string[]
    nativeEntries: unknown[]
    nativeByServer: Record<string, FixtureNativeBucket>
  },
  serverKey: string,
) {
  const configured = state.nativeByServer[serverKey]

  if (configured) return configured

  if (serverKey === state.defaultServerKey)
    return { entries: state.nativeEntries, servers: state.nativeServers, warnings: state.nativeWarnings }

  return { entries: [], servers: [], warnings: [] }
}

function handleNativeRpc(
  state: {
    defaultServerKey: string
    nativeServers: FixtureNativeServer[]
    nativeWarnings: string[]
    nativeEntries: unknown[]
    nativeByServer: Record<string, FixtureNativeBucket>
  },
  previews: Map<string, FixtureNativePreview>,
  method: string,
  input: Record<string, unknown>,
  serverKey = state.defaultServerKey,
) {
  if (method === 'state') {
    const bucket = nativeBucket(state, serverKey)

    return {
      ok: true,
      json: {
        output: JSON.stringify({
          servers: structuredClone(bucket.servers ?? []),
          warnings: structuredClone(bucket.warnings ?? []),
        }),
      },
    }
  }

  if (method === 'preview') {
    const token = [
      'native',
      ...(serverKey === state.defaultServerKey ? [] : [serverKey]),
      String(input.server),
      String(input.path),
    ].join('-')

    previews.set(token, {
      serverKey,
      server: String(input.server),
      path: String(input.path),
      changes: JSON.parse(String(input.changes)) as Record<string, unknown>,
    })

    return {
      ok: true,
      json: { output: { token, path: String(input.path) } },
    }
  }

  if (method === 'save') {
    const preview = previews.get(String(input.token))

    if (!preview) return { ok: false, status: 400, json: { message: 'Native MCP configuration preview expired.' } }

    const targetBucket = nativeBucket(state, preview.serverKey)
    const targetServer = targetBucket.servers?.find((candidate) => candidate.name === preview.server)

    if (!targetServer) return { ok: false, status: 400, json: { message: 'MCP server was not found.' } }

    applyNativeChanges(targetServer, preview.changes)
    previews.delete(String(input.token))

    return { ok: true, json: { output: { file: preview.path } } }
  }

  throw new Error(`Unexpected native MCP method ${method}`)
}

function fixtureServerScope(path: string) {
  if (!path.startsWith('@server/')) return

  const segments = path.split('/').filter(Boolean)

  if (segments.length < 2) return

  let serverKey: string

  try {
    serverKey = decodeURIComponent(segments[1])
  } catch {
    return
  }

  return { root: `@server/${segments[1]}`, serverKey, relative: segments.slice(2).join('/') }
}

function fixtureAddGroupPaths(paths: Set<string>, path: string) {
  const scope = fixtureServerScope(path)

  if (scope) {
    const segments = path.split('/').filter(Boolean).slice(2)

    for (let index = 1; index <= segments.length; index += 1) {
      paths.add([scope.root, ...segments.slice(0, index)].join('/'))
    }

    return
  }

  const segments = path.split('/').filter(Boolean)

  for (let index = 1; index <= segments.length; index += 1) {
    paths.add(segments.slice(0, index).join('/'))
  }
}

function fixtureGroupReplacement(
  value: string,
  target: string,
  targetPath: string,
  parentPath: string,
  directReplacement: string,
) {
  const normalized = value.trim()

  if (normalized === target) return directReplacement

  if (normalized.length > target.length && normalized.startsWith(`${target}/`)) {
    const suffix = normalized.slice(targetPath.length + 1)

    return parentPath ? `${parentPath}/${suffix}` : ''
  }

  return null
}

function fixtureRewriteGroupOrder(
  order: Record<string, string[]>,
  target: string,
  targetPath: string,
  parentPath: string,
  segment: string,
) {
  const oldEntries = Object.entries(order)
  let parentKey = parentPath

  for (const [key] of oldEntries) {
    if (key === parentPath) parentKey = key
  }

  let children: string[] = []
  const nextOrder: Record<string, string[]> = {}

  for (const [key, list] of oldEntries) {
    if (key === target) {
      children = list
      continue
    }

    if (key.startsWith(`${target}/`)) {
      if (!parentPath) continue

      const nextKey = `${parentPath}/${key.slice(targetPath.length + 1)}`

      nextOrder[nextKey] = [...(nextOrder[nextKey] ?? []), ...list]
      continue
    }

    nextOrder[key] = list
  }

  const parentList = [...(nextOrder[parentKey] ?? [])]
  const moved = parentPath ? children.filter((name) => name !== segment) : []
  const index = parentList.indexOf(segment)

  if (index === -1) parentList.push(...moved)
  else parentList.splice(index, 1, ...moved)

  if (parentList.length > 0) nextOrder[parentKey] = parentList
  else delete nextOrder[parentKey]

  return nextOrder
}

function applyBackendDeleteGroup(
  backend: {
    mcpServerGroups: Record<string, string>
    mcpGroupPaths: string[]
    mcpGroupOrder: Record<string, string[]>
  },
  group: string,
) {
  const targetPath = group.trim()
  const target = targetPath
  const slash = targetPath.lastIndexOf('/')
  const parentPath = slash === -1 ? '' : targetPath.slice(0, slash)
  const parentScope = fixtureServerScope(parentPath)
  const parentIsScopeRoot = Boolean(parentScope && !parentScope.relative)
  const directReplacement = parentIsScopeRoot ? '' : parentPath
  const segment = slash === -1 ? targetPath : targetPath.slice(slash + 1)
  const replace = (value: string) => fixtureGroupReplacement(value, target, targetPath, parentPath, directReplacement)

  for (const key of Object.keys(backend.mcpServerGroups)) {
    const next = replace(backend.mcpServerGroups[key])

    if (next === null) continue

    if (next) backend.mcpServerGroups[key] = next
    else delete backend.mcpServerGroups[key]
  }

  const nextPaths = new Set<string>()

  for (const path of backend.mcpGroupPaths) {
    const next = replace(path)

    if (next === null) nextPaths.add(path)
    else if (next) fixtureAddGroupPaths(nextPaths, next)
  }

  if (parentPath && !parentIsScopeRoot) fixtureAddGroupPaths(nextPaths, parentPath)

  backend.mcpGroupPaths = [...nextPaths]
  backend.mcpGroupOrder = fixtureRewriteGroupOrder(backend.mcpGroupOrder, target, targetPath, parentPath, segment)
}

function createFixture(
  options: {
    session?: { id: string; serverId: string; directory: string }
    items?: { name: string; status: string; title?: string; error?: string }[]
    presets?: Record<string, Record<string, string>>
    persistMcp?: boolean
    localLayout?: { mcpGroupPaths: string[]; mcpServerGroups: Record<string, string> }
    preferencesFailures?: number
    onList?: () => void
    onRequest?: (method: string, path: string, body: unknown, requestOptions: unknown) => Promise<unknown> | unknown
    onRpc?: (
      id: string,
      method: string,
      input: Record<string, unknown>,
      requestOptions: unknown,
    ) => Promise<unknown> | unknown
    preferenceError?: string
    nativeEntries?: unknown[]
    nativeServers?: FixtureNativeServer[]
    nativeByServer?: Record<string, FixtureNativeBucket>
    servers?: { key: string; name: string; label?: string; isLocal: boolean; current?: boolean }[]
  } = {},
) {
  const session = options.session ?? { id: 'ses_demo', serverId: 'local', directory: '/synthetic/work' }
  const defaultServerKey = 'local'
  const state = {
    defaultServerKey,
    servers: options.servers ?? [{ key: 'local', name: 'Local', isLocal: true, current: true }],
    nativeByServer: options.nativeByServer ?? {},
    routed: session as { id: string; serverId: string; directory: string } | undefined,
    sessions: [session],
    canWrite: true,
    apps: new Map<string, boolean>(),
    missingFlags: new Set<string>(),
    appsOverride: false,
    denyConfig: false,
    items: options.items ?? [
      { name: 'alpha', status: 'connected', title: 'Alpha' },
      { name: 'beta', status: 'disabled', error: 'not ready' },
    ],
    nativeEntries: options.nativeEntries ?? ([] as unknown[]),
    nativeServers: options.nativeServers ?? [],
    nativeWarnings: [] as string[],
    prefs: {
      scopeKey: session.directory,
      preferenceScope: 'global',
      canUseWorktreeScope: true,
      mcpServerGroups: {} as Record<string, string>,
      mcpRowOrder: [] as string[],
      mcpGroupPaths: [] as string[],
      mcpGroupOrder: {} as Record<string, string[]>,
      mcpPresets: options.presets ?? {},
      persistMcp: options.persistMcp ?? true,
      selectedPersistMcp: options.persistMcp ?? true,
      folderOverrides: { persistMcp: false },
      desiredMcpStates: {} as Record<string, string>,
      warnings: [] as string[],
    },
  }
  const calls = {
    rpc: [] as { id: string; method: string; input: Record<string, unknown>; options: unknown }[],
    requests: [] as { method: string; path: string; body: unknown; options: unknown }[],
    posts: [] as { name: string; action: string; options: unknown }[],
    toasts: [] as { title?: string; description?: string; variant?: string }[],
    prompts: [] as Record<string, unknown>[],
    confirms: [] as Record<string, unknown>[],
    openedPanels: [] as unknown[],
    openedSettings: [] as unknown[],
    openedDialogs: [] as string[],
    closedDialogs: 0,
    events: [] as unknown[][],
  }
  let postGate: ReturnType<typeof deferred> | undefined
  let postFailure: string | undefined
  let listError: string | undefined
  let preferencesFailures = options.preferencesFailures ?? 0
  let openDialog: string | undefined
  const prompts: (() => Promise<string | null>)[] = []
  const confirmations: (() => Promise<boolean>)[] = []
  const signals = {
    routedChanged: signal(),
    sessionsChanged: signal(),
    tabsChanged: signal(),
    serversChanged: signal(),
    groupEvent: signal(),
    connected: signal(),
    mcpEvent: signal(),
    configEvent: signal(),
  }
  const backend = state.prefs
  const nativePreviews = new Map<string, FixtureNativePreview>()
  const runtimeSignals = { server: signal(), sessions: signal(), tabs: signal(), theme: signal() }

  function snapshot(input: Record<string, unknown>) {
    return {
      ...structuredClone(backend),
      scopeKey: typeof input.scopeKey === 'string' && input.scopeKey !== 'global' ? input.scopeKey : 'global',
      preferenceScope:
        input.preferenceScope === 'worktree' && typeof input.scopeKey === 'string' && input.scopeKey !== 'global'
          ? 'worktree'
          : 'global',
      canUseWorktreeScope: typeof input.scopeKey === 'string' && input.scopeKey !== 'global',
    }
  }

  function mobileRequest(method: string, path: string, body: unknown, requestOptions: unknown) {
    const key = (requestOptions as { server?: string } | undefined)?.server ?? state.defaultServerKey

    if (method === 'GET' && path === '/api/experimental/flag') {
      if (state.missingFlags.has(key)) return { ok: false, status: 404 }

      return { ok: true, json: { data: { mcp_apps: state.apps.get(key) } } }
    }

    if (method === 'PATCH' && path === '/api/experimental/config') {
      if (state.denyConfig) return { ok: false, status: 403 }

      if (!state.appsOverride)
        state.apps.set(key, (body as { experimental: { mcp_apps: boolean } }).experimental.mcp_apps)

      return { ok: true, status: 204 }
    }
  }
  const server = {
    CanWrite: () => state.canWrite,
    Connected: runtimeSignals.server,
    OnEvent: (...args: unknown[]) => {
      const key = (args[1] as { server?: string } | undefined)?.server

      if (key && state.servers.every((entry) => entry.key !== key))
        throw new Error('Remote plugin cannot subscribe to events from another server')

      calls.events.push(args)

      if (args[0] === 'rpc.opencode-mcp-deck.preferences.groupsChanged')
        return { Connect: (callback: Listener) => signals.groupEvent.Connect((event) => callback(event)) }

      return args[0] === 'config.updated' ? signals.configEvent : signals.mcpEvent
    },
    async RpcAsync(id: string, method: string, input: Record<string, unknown>, requestOptions: unknown) {
      calls.rpc.push({ id, method, input, options: requestOptions })

      const intercepted = await options.onRpc?.(id, method, input, requestOptions)

      if (intercepted !== undefined) return intercepted

      if (id === 'opencode-mcp-deck.native-config') {
        const serverKey = (requestOptions as { server?: string } | undefined)?.server ?? state.defaultServerKey

        return handleNativeRpc(state, nativePreviews, method, input, serverKey)
      }

      if (options.localLayout && (requestOptions as { server?: string })?.server === 'local') {
        const local = { ...snapshot(input), ...options.localLayout, persistMcp: true }

        if (method === 'setGroup') local.mcpServerGroups[String(input.server)] = String(input.group)

        return { ok: true, json: { output: JSON.stringify(local) } }
      }

      if (method === 'state') {
        if (preferencesFailures > 0) {
          preferencesFailures--

          return { ok: false, status: 400, json: { message: options.preferenceError ?? 'Preferences RPC unavailable' } }
        }

        return { ok: true, json: { output: JSON.stringify(snapshot(input)) } }
      }

      switch (method) {
        case 'setGroup': {
          const name = String(input.server)

          if (typeof input.order === 'string') backend.mcpRowOrder = JSON.parse(input.order)

          if (typeof input.group === 'string' && input.group.trim()) backend.mcpServerGroups[name] = input.group
          else delete backend.mcpServerGroups[name]

          break
        }

        case 'createGroup': {
          const parent = String(input.parent ?? '').trim()
          const name = String(input.name).trim()
          const path = parent ? `${parent}/${name}` : name
          const paths = new Set(backend.mcpGroupPaths)

          fixtureAddGroupPaths(paths, path)
          backend.mcpGroupPaths = [...paths]

          break
        }

        case 'setGroupOrder': {
          const parent = String(input.parent ?? '')
          const order = JSON.parse(String(input.order)) as string[]

          if (order.length > 0) backend.mcpGroupOrder = { ...backend.mcpGroupOrder, [parent]: order }
          else {
            const next = { ...backend.mcpGroupOrder }

            delete next[parent]
            backend.mcpGroupOrder = next
          }

          break
        }

        case 'deleteGroup': {
          applyBackendDeleteGroup(backend, String(input.group ?? ''))

          break
        }

        case 'setPersistMcp': {
          backend.persistMcp = Boolean(input.value)
          backend.selectedPersistMcp = Boolean(input.value)

          break
        }

        case 'savePreset': // falls through

        case 'updatePreset': {
          backend.mcpPresets[String(input.name).trim()] = JSON.parse(String(input.states)) as Record<string, string>

          break
        }

        case 'renamePreset': {
          const current = String(input.name)
          const next = String(input.next).trim()

          backend.mcpPresets[next] = backend.mcpPresets[current]
          delete backend.mcpPresets[current]

          break
        }

        case 'deletePreset': {
          delete backend.mcpPresets[String(input.name)]

          break
        }

        case 'clearMcpStates': {
          backend.desiredMcpStates = {}

          break
        }

        case 'setDesiredMcpState': {
          backend.desiredMcpStates[String(input.server)] = String(input.state)

          break
        }

        case 'setDesiredMcpStates': {
          Object.assign(backend.desiredMcpStates, JSON.parse(String(input.states)) as Record<string, string>)

          break
        }
        // No default
      }

      return { ok: true, json: { output: JSON.stringify(snapshot(input)) } }
    },
    async RequestAsync(method: string, path: string, body: unknown, requestOptions: unknown) {
      calls.requests.push({ method, path, body, options: requestOptions })

      const intercepted = await options.onRequest?.(method, path, body, requestOptions)

      if (intercepted !== undefined) return intercepted

      const apps = mobileRequest(method, path, body, requestOptions)

      if (apps) return apps

      if (method === 'GET' && path === '/api/mcp') {
        options.onList?.()

        if (listError) return { ok: false, status: 503, json: { message: listError } }

        return { ok: true, status: 200, json: { data: structuredClone(state.items) } }
      }

      if (method === 'GET' && path === '/api/config') {
        const serverKey = (requestOptions as { server?: string } | undefined)?.server ?? state.defaultServerKey

        return { ok: true, status: 200, json: structuredClone(nativeBucket(state, serverKey).entries ?? []) }
      }

      if (method === 'POST') {
        if (postGate) await postGate.promise

        if (postFailure) return { ok: false, status: 500, json: { message: postFailure } }

        const match = /^\/api\/experimental\/mcp\/([^/]+)\/(connect|disconnect)$/u.exec(path)

        if (!match) throw new Error(`Unexpected path ${path}`)

        const name = decodeURIComponent(match[1])
        const action = match[2]
        const item = state.items.find((candidate) => candidate.name === name)

        if (item) {
          item.status = action === 'connect' ? 'connected' : 'disabled'

          if (action === 'connect') delete item.error
        }

        calls.posts.push({ name, action, options: requestOptions })

        return { ok: true, status: 200, json: {} }
      }

      throw new Error(`Unexpected request ${method} ${path}`)
    },
  }
  const sessions = {
    Routed: () => state.routed ?? null,
    Get: (id: string) => state.sessions.find((candidate) => candidate.id === id) ?? null,
    Open: () => state.sessions,
    RoutedChanged: runtimeSignals.sessions,
    Changed: runtimeSignals.sessions,
  }
  const tabs = {
    List: () => [
      {
        id: 'tab-demo',
        kind: 'session',
        sessionId: state.routed?.id,
        server: state.routed?.serverId,
        directory: state.routed?.directory,
        active: true,
      },
    ],
    Changed: runtimeSignals.tabs,
  }
  const servers = {
    List: () => state.servers,
    Current: () => state.routed?.serverId ?? state.servers.find((entry) => entry.current)?.key ?? state.servers[0]?.key,
    Changed: signals.serversChanged,
  }
  const layout = {
    OpenPanel: (id: string, panelOptions: unknown) => calls.openedPanels.push({ id, options: panelOptions }),
    OpenSettings: (id: string) => calls.openedSettings.push(id),
  }
  const dialog = {
    IsOpen: (id: string) => openDialog === id,
    Open: (id: string) => {
      openDialog = id
      calls.openedDialogs.push(id)
    },
    Close: () => {
      openDialog = undefined
      calls.closedDialogs++
    },
    ConfirmAsync: (spec: Record<string, unknown>) => {
      calls.confirms.push(spec)

      return (confirmations.shift() ?? (() => Promise.resolve(false)))()
    },
    PromptAsync: (spec: Record<string, unknown>) => {
      calls.prompts.push(spec)

      return (prompts.shift() ?? (() => Promise.resolve(null)))()
    },
  }
  const toast = {
    Show: (spec: { title?: string; description?: string; variant?: string }) => calls.toasts.push(spec),
  }
  const theme = { IsDark: () => true, Changed: runtimeSignals.theme }

  const ctx = {
    CreateSignal: () => signal(),
    CreateEditor: (initial?: string) => editor(initial),
    GetService: (name: string) => {
      if (name === 'Sessions') return sessions

      if (name === 'Tabs') return tabs

      if (name === 'Servers') return servers

      if (name === 'Server') return server

      if (name === 'Layout') return layout

      if (name === 'Dialog') return dialog

      if (name === 'Toast') return toast

      if (name === 'Theme') return theme

      throw new Error(`Unknown service ${name}`)
    },
  }
  let localeId = 'en'
  const localeChanged = signal()
  const catalogs = { en, zh } as Record<string, Record<string, string>>
  const i18n = {
    Locale: () => ({ id: localeId, tag: localeId === 'zh' ? 'zh-CN' : 'en-US', name: localeId, direction: 'ltr' }),
    Changed: localeChanged,
    Has: (key: string) => Object.hasOwn(catalogs[localeId] ?? {}, key) || Object.hasOwn(en, key),
    T: (key: string, args?: Record<string, unknown>) =>
      formatMessage((catalogs[localeId] ?? en)[key] ?? en[key] ?? key, args),
  }
  const ctxWithI18n = { ...ctx, GetService: (name: string) => (name === 'I18n' ? i18n : ctx.GetService(name)) }
  const runtime = createRuntime(ctxWithI18n)

  async function drain() {
    for (let round = 0; round < 8; round++) {
      const queued = [...taskQueue]

      taskQueue.length = 0

      if (queued.length > 0) await Promise.allSettled(queued)

      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  async function waitFor(predicate: () => boolean, message = 'condition', limit = 200) {
    for (let attempt = 0; attempt < limit; attempt++) {
      if (predicate()) return

      await new Promise((resolve) => setTimeout(resolve, 1))
    }

    throw new Error(`Timed out waiting for ${message}`)
  }

  return {
    runtime,
    state,
    calls,
    backend,
    signals,
    prompts,
    confirmations,
    setSession(next: { id: string; serverId: string; directory: string } | undefined) {
      state.routed = next

      if (next && state.sessions.every((candidate) => candidate.id !== next.id)) state.sessions.push(next)

      runtimeSignals.sessions.Fire()
    },
    setPostGate() {
      postGate = deferred()

      return postGate
    },
    clearPostGate() {
      postGate = undefined
    },
    setPostFailure(message: string | undefined) {
      postFailure = message
    },
    setListError(message: string | undefined) {
      listError = message
    },
    failPreferences(count: number) {
      preferencesFailures = count
    },
    setLocale(next: 'en' | 'zh') {
      localeId = next
      localeChanged.Fire(i18n.Locale())
    },
    setCanWrite(value: boolean) {
      state.canWrite = value
    },
    fireConnected(value: boolean) {
      runtimeSignals.server.Fire(value)
    },
    queuePrompt(value: string | null | (() => Promise<string | null>)) {
      prompts.push(typeof value === 'function' ? value : () => Promise.resolve(value))
    },
    queueConfirm(value: boolean | (() => Promise<boolean>)) {
      confirmations.push(typeof value === 'function' ? value : () => Promise.resolve(value))
    },
    drain,
    waitFor,
  }
}

test('MCP Apps only edits the selected server flag', async () => {
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'Local', isLocal: true, current: true },
      { key: 'ssh:peer', name: 'Peer', isLocal: false },
    ],
  })
  const { state, runtime, calls } = fixture
  const writes = () => calls.requests.filter((req) => req.method !== 'GET')

  state.apps.set('ssh:peer', false)
  runtime.start()
  await fixture.drain()
  expect(writes()).toEqual([])
  expect(await runtime.setMcpApps('local', true)).toBe(false)
  expect(await runtime.setMcpApps('missing', true)).toBe(false)
  fixture.setCanWrite(false)
  expect(await runtime.setMcpApps('ssh:peer', true)).toBe(false)
  fixture.setCanWrite(true)
  expect(writes()).toEqual([])
  expect(await runtime.setMcpApps('ssh:peer', true)).toBe(true)
  expect(writes()).toEqual([
    {
      method: 'PATCH',
      path: '/api/experimental/config',
      options: { server: 'ssh:peer' },
      body: { experimental: { mcp_apps: true } },
    },
  ])
  expect(runtime.state.nativeConfig.groups[1].mcpApps).toBe(true)
  expect(calls.confirms).toEqual([])
})

test('a retired experimental switch cannot write a stale value or hide other servers', async () => {
  const { state, runtime, calls } = createFixture({
    servers: [
      { key: 'local', name: 'Local', isLocal: true, current: true },
      { key: 'ssh:peer', name: 'Peer', isLocal: false },
    ],
  })

  state.apps.set('local', false)
  state.apps.set('ssh:peer', false)
  await runtime.refreshAll()
  state.apps.delete('local')
  expect(await runtime.setMcpApps('local', true)).toBe(false)
  expect(runtime.state.nativeConfig.groups[0].mcpApps).toBeUndefined()
  expect(runtime.state.settings.busy).toBe(false)
  expect(calls.requests.filter((r) => r.method !== 'GET')).toEqual([])
  state.missingFlags.add('local')
  await runtime.refreshAll()
  expect(runtime.state.nativeConfig.groups[0].mcpApps).toBeUndefined()
  expect(runtime.state.nativeConfig.groups[0].error).toBe('')
  expect(runtime.state.nativeConfig.groups[1].mcpApps).toBe(false)
  expect(await runtime.setMcpApps('ssh:peer', true)).toBe(true)
  expect(state.apps.has('local')).toBe(false)
  expect(state.apps.get('ssh:peer')).toBe(true)
})

test('MCP Apps fails safely on denied writes and when a server override wins', async () => {
  const { state, runtime } = createFixture()

  state.apps.set('local', true)
  await runtime.refreshAll()
  state.denyConfig = true
  expect(await runtime.setMcpApps('local', false)).toBe(false)
  expect(runtime.state.settings.status).toContain('Could not save')
  state.denyConfig = false
  state.appsOverride = true
  expect(await runtime.setMcpApps('local', false)).toBe(false)
  expect(runtime.state.settings.status).toContain('overrides')
  expect(runtime.state.nativeConfig.groups[0].mcpApps).toBe(true)
  state.appsOverride = false
  expect(await runtime.setMcpApps('local', false)).toBe(true)
  expect(runtime.state.nativeConfig.groups[0].mcpApps).toBe(false)
})

test('language changes refresh runtime version and translated messages', async () => {
  const fixture = createFixture()

  fixture.runtime.start()
  await fixture.drain()
  const before = fixture.runtime.version()

  expect(fixture.runtime.isCjk()).toBe(false)
  fixture.setLocale('zh')
  expect(fixture.runtime.version()).not.toBe(before)
  expect(fixture.runtime.version()).toContain('zh')
  expect(fixture.runtime.isCjk()).toBe(true)
  expect(fixture.runtime.t('All folders')).toBe('所有文件夹')
  expect(fixture.runtime.t('Folder: {{folder}}', { folder: 'work' })).toBe('文件夹：work')
})

test('Desktop localizes preference errors and configuration warnings while preserving server text', async () => {
  const fixture = createFixture({ preferencesFailures: 6, preferenceError: 'Group path is too long' })

  fixture.setLocale('zh')
  fixture.runtime.start()
  await fixture.drain()
  expect(fixture.runtime.state.prefsError).toBe('分组路径过长。')

  fixture.backend.warnings = [
    'User MCP Deck defaults could not be loaded. Check its JSON and permissions, then reload MCP Deck preferences.',
    'External diagnostic: xyz',
  ]
  fixture.failPreferences(0)
  await fixture.runtime.refreshAll()
  expect(fixture.calls.toasts).toContainEqual(
    expect.objectContaining({ description: expect.stringContaining('无法加载用户级 MCP Deck 默认设置') }),
  )
  expect(fixture.calls.toasts).toContainEqual(expect.objectContaining({ description: 'External diagnostic: xyz' }))
})

test('preferences startup failures retry and restore remembered MCP states', async () => {
  const fixture = createFixture({ preferencesFailures: 2 })

  fixture.backend.desiredMcpStates = { alpha: 'disabled', beta: 'enabled' }
  fixture.runtime.start()
  await fixture.drain()

  expect(
    fixture.calls.rpc.filter((call) => call.id === 'opencode-mcp-deck.preferences' && call.method === 'state'),
  ).toHaveLength(3)
  expect(fixture.calls.events).toEqual([
    ['rpc.opencode-mcp-deck.preferences.groupsChanged', { server: 'local' }],
    ['mcp.status.changed', { server: 'local' }],
    ['config.updated', { server: 'local' }],
  ])
  expect(fixture.runtime.state.prefsError).toBe('')
  expect(fixture.runtime.state.prefsLoading).toBe(false)
  expect(fixture.calls.posts.map((post) => `${post.name}:${post.action}`).sort()).toEqual([
    'alpha:disconnect',
    'beta:connect',
  ])
  expect(fixture.runtime.state.mcp.items.find((item) => item.name === 'alpha')?.status).toBe('disabled')
  expect(fixture.runtime.state.mcp.items.find((item) => item.name === 'beta')?.status).toBe('connected')
})

test('remembered disabled states are enforced after MCP statuses finish connecting', async () => {
  const fixture = createFixture()

  fixture.backend.desiredMcpStates = { beta: 'disabled' }
  fixture.runtime.start()
  await fixture.drain()
  expect(fixture.calls.posts).toHaveLength(0)

  const beta = fixture.state.items.find((item) => item.name === 'beta')!

  beta.status = 'connected'
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.drain()

  expect(fixture.calls.posts.map((post) => `${post.name}:${post.action}`)).toEqual(['beta:disconnect'])
  expect(fixture.runtime.state.mcp.items.find((item) => item.name === 'beta')?.status).toBe('disabled')
  expect(fixture.backend.desiredMcpStates).toEqual({ beta: 'disabled' })
})

test('MCP switches do not silently drop remembered changes while preferences are unavailable', async () => {
  const fixture = createFixture({ preferencesFailures: 1 })

  fixture.runtime.start()
  expect(fixture.runtime.state.prefs).toBeUndefined()

  await fixture.runtime.toggleServer({ name: 'beta', status: 'connected' })
  expect(fixture.calls.posts).toHaveLength(0)
  expect(fixture.calls.toasts.at(-1)).toMatchObject({ title: 'MCP Deck', variant: 'error' })
  expect(fixture.calls.toasts.at(-1)?.description).toContain('Settings are still loading')

  await fixture.drain()
  expect(fixture.runtime.state.prefs).toBeDefined()
  expect(fixture.runtime.state.prefsError).toBe('')
})

test('startup scopes MCP to the routed location and guards against duplicate requests while pending', async () => {
  const fixture = createFixture()
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()

  expect(runtime.state.target).toMatchObject({
    sessionID: 'ses_demo',
    serverId: 'local',
    directory: '/synthetic/work',
    scopeKey: '/synthetic/work',
    isLocal: true,
  })
  expect(runtime.state.mcp.items.map((item) => item.name)).toEqual(['alpha', 'beta'])
  expect(runtime.state.mcp.loadedKey).toBe(
    runtime.state.target && JSON.stringify(['ses_demo', 'local', '/synthetic/work', '/synthetic/work']),
  )
  expect(fixture.calls.requests[0]).toMatchObject({
    method: 'GET',
    path: '/api/mcp',
    options: { server: 'local', directory: '/synthetic/work' },
  })
  expect(runtime.panelView().buckets.map((bucket) => bucket.name)).toEqual(['Local'])

  runtime.editors.filter.SetText('alpha')
  expect(runtime.panelView().filtered.map((item) => item.name)).toEqual(['alpha'])
  runtime.editors.filter.SetText('')

  const gate = fixture.setPostGate()
  const pending = runtime.toggleServer(runtime.state.mcp.items[1])

  await fixture.waitFor(() => runtime.state.mcp.pending.has('beta'), 'pending beta')
  expect(runtime.state.mcp.pending.has('beta')).toBe(true)
  expect(runtime.state.mcp.mutating).toBe(1)
  expect(fixture.backend.desiredMcpStates.beta).toBe('enabled')
  gate.resolve()
  fixture.clearPostGate()
  await pending

  expect(runtime.state.mcp.pending.has('beta')).toBe(false)
  expect(runtime.state.mcp.mutating).toBe(0)
  expect(runtime.state.mcp.items.find((item) => item.name === 'beta')?.status).toBe('connected')
  expect(fixture.calls.posts.at(-1)).toMatchObject({
    name: 'beta',
    action: 'connect',
    options: { server: 'local', directory: '/synthetic/work' },
  })

  fixture.setCanWrite(false)
  expect(runtime.canWrite()).toBe(false)
  const blocked = runtime.toggleServer(runtime.state.mcp.items[0])

  await blocked
  expect(fixture.calls.posts).toHaveLength(1)
})

test('a stale mutation cannot leak its pending state or error into the newly routed target', async () => {
  const fixture = createFixture()
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  const gate = fixture.setPostGate()

  fixture.setPostFailure('stale failure')
  const action = runtime.toggleServer(runtime.state.mcp.items[0])

  await fixture.waitFor(() => runtime.state.mcp.pending.has('alpha'), 'pending alpha')
  fixture.backend.desiredMcpStates = {}
  const next = { id: 'ses_other', serverId: 'local', directory: '/synthetic/other' }

  fixture.setSession(next)
  fixture.signals.routedChanged.Fire()
  await fixture.drain()
  expect(runtime.state.target?.sessionID).toBe('ses_other')
  gate.resolve()
  fixture.clearPostGate()
  await action
  await fixture.drain()

  expect(runtime.state.mcp.pending.has('alpha')).toBe(false)
  expect(runtime.state.mcp.actionErrors).toEqual({})
  expect(runtime.state.mcp.items.map((item) => item.name)).toEqual(['alpha', 'beta'])
  expect(
    fixture.calls.rpc.findLast((call) => call.id === 'opencode-mcp-deck.preferences' && call.method === 'state'),
  ).toMatchObject({
    method: 'state',
    input: { sessionID: 'ses_other', scopeKey: '/synthetic/other' },
  })
})

test('preset preview blocks on capabilities and applies one reviewed set of changes', async () => {
  const fixture = createFixture({
    items: [
      { name: 'alpha', status: 'disabled' },
      { name: 'beta', status: 'connected' },
    ],
    presets: { Daily: { alpha: 'enabled', beta: 'disabled' } },
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  runtime.openPresets()
  expect(fixture.calls.openedDialogs.at(-1)).toBe('mcp-deck-presets')
  runtime.previewPreset('Daily')
  await fixture.drain()
  const preview = runtime.presetDialogState()

  expect(preview.blocked).toBe('')
  expect(preview.preview?.changes).toEqual([
    { name: 'alpha', action: 'connect' },
    { name: 'beta', action: 'disconnect' },
  ])
  expect(runtime.presetDialogState().preset).toEqual({ alpha: 'enabled', beta: 'disabled' })

  await runtime.applyPresetPreview()
  await fixture.drain()
  expect(fixture.calls.posts.map((post) => `${post.name}:${post.action}`).sort()).toEqual([
    'alpha:connect',
    'beta:disconnect',
  ])
  expect(fixture.backend.desiredMcpStates).toEqual({ alpha: 'enabled', beta: 'disabled' })
  expect(runtime.state.dialog.preset.busy).toBe(false)
  expect(fixture.calls.closedDialogs).toBeGreaterThan(0)

  runtime.openPresets()
  runtime.previewPreset('Daily')
  await fixture.drain()
  fixture.setCanWrite(false)
  expect(runtime.presetDialogState().blocked).toContain('does not allow MCP connection changes')
  await runtime.applyPresetPreview()
  expect(fixture.calls.posts).toHaveLength(2)

  runtime.openPresets()
  runtime.previewPreset('Daily')
  await fixture.drain()
  fixture.setCanWrite(true)
  runtime.presetBackToMenu()
  expect(runtime.state.dialog.preset.mode).toBe('menu')
  expect(runtime.presetDialogState().preview).toBeUndefined()
})

test('settings actions scope, prompt, confirm, preserve stale guards and update presets and groups', async () => {
  const fixture = createFixture({ presets: { Daily: { alpha: 'enabled', beta: 'disabled' } } })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  runtime.openSettings()
  expect(fixture.calls.openedSettings).toEqual(['settings'])

  runtime.setPreferenceScope('worktree')
  await fixture.drain()
  expect(runtime.state.preferenceScope).toBe('worktree')
  expect(runtime.state.prefs?.scopeKey).toBe('/synthetic/work')

  await runtime.setPersistMcp(false)
  expect(runtime.state.prefs?.selectedPersistMcp).toBe(false)
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'setPersistMcp',
    input: { sessionID: 'ses_demo', scopeKey: '/synthetic/work', preferenceScope: 'worktree', value: false },
  })

  runtime.setPreferenceScope('worktree')
  await fixture.drain()
  fixture.queueConfirm(true)
  await runtime.clearMcpStates()
  expect(fixture.backend.desiredMcpStates).toEqual({})
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)
  expect(fixture.calls.confirms.at(-1)).toMatchObject({
    title: 'Clear remembered MCP states?',
    body: 'This clears remembered choices for This folder — work. Current connections will not change.',
  })

  runtime.editors.presetName.SetText('Fresh')
  await runtime.savePresetFromCurrent()
  expect(Object.keys(fixture.backend.mcpPresets)).toEqual(['Daily', 'Fresh'])
  expect(runtime.editors.presetName.Text()).toBe('')
  expect(runtime.state.settings.status).toBe('')

  fixture.queueConfirm(true)
  await runtime.updatePreset('Daily')
  expect(fixture.backend.mcpPresets.Daily).toEqual({ alpha: 'enabled', beta: 'disabled' })
  expect(runtime.state.settings.status).toBe('')

  fixture.queuePrompt('Renamed')
  await runtime.renamePreset('Daily')
  expect(Object.keys(fixture.backend.mcpPresets).sort()).toEqual(['Fresh', 'Renamed'])
  expect(runtime.state.settings.status).toBe('')

  fixture.queueConfirm(true)
  await runtime.deletePreset('Fresh')
  expect(Object.keys(fixture.backend.mcpPresets)).toEqual(['Renamed'])
  expect(runtime.state.settings.status).toBe('')

  const beforeGroup = Number(runtime.version().split(':', 1)[0])

  const alphaKey = JSON.stringify(['local', 'alpha'])
  const betaKey = JSON.stringify(['local', 'beta'])

  expect(await runtime.selectGroup('local', 'alpha', 'Core')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({ [alphaKey]: 'Core' })
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)
  expect(Number(runtime.version().split(':', 1)[0]) - beforeGroup).toBe(1)
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'setGroup',
    input: { sessionID: 'ses_demo', server: alphaKey, group: 'Core' },
  })

  expect(await runtime.selectGroup('local', 'alpha', '')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({})
  expect(await runtime.selectGroup('local', 'beta', 'Tools')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({ [betaKey]: 'Tools' })

  await runtime.reloadFromFile()
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)
})

test('panel uses the server name as its default group and resolves server-scoped overrides', async () => {
  const fixture = createFixture({
    servers: [{ key: 'local', name: 'WSL', label: 'Local', isLocal: true, current: true }],
  })
  const { runtime } = fixture

  fixture.backend.mcpServerGroups = { [JSON.stringify(['local', 'beta'])]: 'Tools' }
  runtime.start()
  await fixture.drain()

  const panel = runtime.panelView()

  expect(panel.buckets.map((bucket) => bucket.name)).toEqual(['Tools', 'WSL'])
  expect(panel.buckets.find((bucket) => bucket.name === 'Tools')?.allItems.map((item) => item.name)).toEqual(['beta'])
  expect(panel.buckets.find((bucket) => bucket.name === 'WSL')?.allItems.map((item) => item.name)).toEqual(['alpha'])
  runtime.editors.filter.SetText('WSL')
  expect(runtime.panelView().filtered.map((item) => item.name)).toEqual(['alpha'])
})

test('name-only TUI groups do not affect the panel or create duplicate names in Settings', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture

  backend.mcpServerGroups = { alpha: 'Tools', offline: 'Legacy', [JSON.stringify(['other', 'alpha'])]: 'Elsewhere' }
  runtime.start()
  await fixture.drain()
  expect(runtime.panelView().buckets.map((bucket) => bucket.name)).toEqual(['Local'])
  fixture.queuePrompt('Tools')
  expect(await runtime.promptNewGroup()).toBe(true)
  expect(backend.mcpGroupPaths).toEqual(['Tools'])
  expect(backend.mcpServerGroups.alpha).toBe('Tools')
})

test('new MCP groups are created from section or parent group dimensions without slash names', async () => {
  const fixture = createFixture()
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()

  fixture.queuePrompt('Work')
  expect(await runtime.promptNewGroup('')).toBe(true)
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work'])
  expect(fixture.calls.prompts.at(-1)).toMatchObject({
    title: 'New MCP group',
    body: 'Group names are shared across all folders.',
    placeholder: 'Group name',
    confirmLabel: 'Save',
  })

  fixture.queuePrompt('Core')
  expect(await runtime.promptNewGroup('Work')).toBe(true)
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work', 'Work/Core'])
  expect(fixture.calls.prompts.at(-1)).toMatchObject({ title: 'New group in Work' })

  fixture.queuePrompt('Work')
  fixture.queuePrompt('Other')
  expect(await runtime.promptNewGroup('')).toBe(true)
  expect(fixture.calls.prompts.at(-1)).toMatchObject({
    title: 'New MCP group',
    body: 'A group with this name already exists.',
  })
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work', 'Work/Core', 'Other'])

  fixture.queuePrompt('Bad/Name')
  fixture.queuePrompt('Good')
  expect(await runtime.promptNewGroup('')).toBe(true)
  expect(fixture.calls.prompts.at(-1)).toMatchObject({ body: 'Group names cannot contain /.' })
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work', 'Work/Core', 'Other', 'Good'])

  const beforeCancel = fixture.calls.rpc.length

  fixture.queuePrompt(null)
  expect(await runtime.promptNewGroup('')).toBe(false)
  expect(fixture.calls.rpc).toHaveLength(beforeCancel)
})

test('MCP group filter follows the active session server by default and can be overridden', async () => {
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'WSL', isLocal: true, current: true },
      { key: 'ssh:ubuntu', name: 'ubuntu', label: 'SSH', isLocal: false },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('local')

  runtime.setGroupFilter('all')
  expect(runtime.groupFilter()).toBe('all')

  fixture.setSession({ id: 'ses_other', serverId: 'ssh:ubuntu', directory: '/srv/work' })
  fixture.signals.routedChanged.Fire()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('all')

  runtime.state.groupFilter = undefined
  expect(runtime.groupFilter()).toBe('ssh:ubuntu')
})

test('Home clears session filters and resets them only when the Home server changes', async () => {
  const fixture = createFixture({
    session: { id: 'ses_remote', serverId: 'ssh:ubuntu', directory: '/srv/work' },
    servers: [
      { key: 'local', name: 'Windows', isLocal: true, current: false },
      { key: 'ssh:ubuntu', name: 'Ubuntu', isLocal: false, current: true },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  runtime.setGroupFilter('local')
  runtime.editors.groupSearch.SetText('alpha')
  fixture.setSession(undefined)
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('all')
  expect(runtime.editors.groupSearch.Text()).toBe('')

  runtime.setGroupFilter('ssh:ubuntu')
  runtime.editors.groupSearch.SetText('beta')
  fixture.signals.serversChanged.Fire()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('ssh:ubuntu')
  expect(runtime.editors.groupSearch.Text()).toBe('beta')

  for (const server of fixture.state.servers) server.current = server.isLocal
  fixture.signals.serversChanged.Fire()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('all')
  expect(runtime.editors.groupSearch.Text()).toBe('')
  expect(runtime.state.nativeConfig.groups.map((group) => group.key)).toEqual(['local', 'ssh:ubuntu'])

  // Desktop can switch the Home project without changing the server inventory.
  runtime.setGroupFilter('local')
  runtime.editors.groupSearch.SetText('beta')
  runtime.checkSettingsServer()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('local')

  for (const server of fixture.state.servers) server.current = !server.isLocal
  runtime.checkSettingsServer()
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('all')
  expect(runtime.editors.groupSearch.Text()).toBe('')

  runtime.setGroupFilter('local')
  fixture.setSession({ id: 'ses_remote', serverId: 'ssh:ubuntu', directory: '/srv/work' })
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('ssh:ubuntu')
})

test('a scoped remote window starts, reloads its own group edits and tracks changes in visible servers', async () => {
  const remote = { key: 'ssh:ubuntu', name: 'Ubuntu', isLocal: false, current: true }
  const fixture = createFixture({ servers: [remote] })
  const { runtime, signals, calls } = fixture

  fixture.setSession(undefined)
  runtime.start()
  await fixture.drain()
  expect(runtime.state.nativeConfig.groups.map((group) => group.key)).toEqual([remote.key])
  fixture.backend.mcpGroupPaths = ['Updated']
  signals.groupEvent.Fire({ serverId: remote.key })
  await fixture.drain()
  expect(runtime.state.prefs?.mcpGroupPaths).toEqual(['Updated'])

  fixture.state.servers.push({ key: 'local', name: 'Desktop', isLocal: true })
  signals.serversChanged.Fire()
  signals.serversChanged.Fire()
  await fixture.drain()
  expect(calls.events.filter(([name]) => name === 'rpc.opencode-mcp-deck.preferences.groupsChanged')).toEqual([
    ['rpc.opencode-mcp-deck.preferences.groupsChanged', { server: remote.key }],
    ['rpc.opencode-mcp-deck.preferences.groupsChanged', { server: 'local' }],
  ])
  fixture.state.servers.pop()
  signals.serversChanged.Fire()
  await fixture.drain()
  fixture.backend.mcpGroupPaths = ['Reconnected']
  signals.groupEvent.Fire({ serverId: remote.key })
  await fixture.drain()
  expect(runtime.state.prefs?.mcpGroupPaths).toEqual(['Reconnected'])
  expect(runtime.state.nativeConfig.groups.map((group) => group.key)).toEqual([remote.key])
})

test('remote Home reads and edits the Desktop layout without moving server preferences', async () => {
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'Windows', isLocal: true },
      { key: 'ssh:ubuntu', name: 'Ubuntu', isLocal: false, current: true },
    ],
    localLayout: { mcpGroupPaths: ['Desktop'], mcpServerGroups: { alpha: 'Desktop' } },
  })
  const { runtime } = fixture

  fixture.backend.mcpGroupPaths = ['Ubuntu']
  fixture.setSession(undefined)
  runtime.start()
  await fixture.drain()
  expect(runtime.state.prefs?.mcpGroupPaths).toEqual(['Desktop'])
  expect(runtime.state.prefs?.mcpServerGroups).toEqual({ alpha: 'Desktop' })
  expect(runtime.state.prefs?.persistMcp).toBe(true)

  await runtime.setPersistMcp(false)
  expect(fixture.calls.rpc.findLast((call) => call.method === 'setPersistMcp')?.options).toEqual({
    server: 'ssh:ubuntu',
  })
  expect(runtime.state.prefs?.mcpGroupPaths).toEqual(['Desktop'])
  expect(runtime.state.prefs?.persistMcp).toBe(false)

  expect(await runtime.dropMcpIntoGroup(JSON.stringify(['local', 'alpha']), '', 'Desktop')).toBe(true)
  expect(runtime.state.prefs?.mcpServerGroups[JSON.stringify(['local', 'alpha'])]).toBe('Desktop')
  expect(fixture.calls.rpc.findLast((call) => call.method === 'setGroup')?.options).toEqual({ server: 'local' })
  expect(runtime.state.prefs?.persistMcp).toBe(false)
})

test('dragging an MCP onto custom groups updates its group and server defaults clear it', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const payload = JSON.stringify(['local', 'alpha'])

  runtime.start()
  await fixture.drain()

  expect(await runtime.dropMcpIntoGroup(payload, '', 'Core')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({ [alphaKey]: 'Core' })
  expect(await runtime.dropMcpIntoGroup(payload, 'other', 'Other')).toBe(false)
  expect(await runtime.dropMcpIntoGroup(payload, 'local', '')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({})
  expect(await runtime.dropMcpIntoGroup('bad', '', 'Core')).toBe(false)

  runtime.toggleGroupCollapsed('Work')
  expect(runtime.state.collapsedGroups).toEqual(['Work'])
  runtime.toggleGroupCollapsed('Work')
  expect(runtime.state.collapsedGroups).toEqual([])
})

test('deleting a custom group confirms and removes it with subgroups and assignments', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const betaKey = JSON.stringify(['local', 'beta'])

  fixture.backend.mcpServerGroups = { [alphaKey]: 'Work/Core', [betaKey]: 'Other' }
  fixture.backend.mcpGroupPaths = ['Work', 'Work/Core', 'Other']
  fixture.backend.mcpGroupOrder = { '': ['Work', 'Other'], Work: ['Core'] }
  runtime.start()
  await fixture.drain()

  fixture.queueConfirm(false)
  expect(await runtime.deleteGroup('Work')).toBe(false)
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work', 'Work/Core', 'Other'])
  expect(fixture.backend.mcpServerGroups).toEqual({ [alphaKey]: 'Work/Core', [betaKey]: 'Other' })

  fixture.queueConfirm(true)
  expect(await runtime.deleteGroup('Work')).toBe(true)
  expect(fixture.calls.confirms.at(-1)).toMatchObject({
    title: 'Delete group Work?',
    body: 'This deletes Work and its subgroups. MCPs in them return to their server default group.',
    confirmLabel: 'Delete group',
    destructive: true,
  })
  expect(fixture.backend.mcpGroupPaths).toEqual(['Other'])
  expect(fixture.backend.mcpServerGroups).toEqual({ [betaKey]: 'Other' })
  expect(fixture.backend.mcpGroupOrder).toEqual({ '': ['Other'] })
})

test('deleting a nested group merges its MCPs and subgroups into its parent', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const betaKey = JSON.stringify(['local', 'beta'])
  const gammaKey = JSON.stringify(['local', 'gamma'])

  fixture.backend.mcpServerGroups = {
    [alphaKey]: 'Work/Core',
    [betaKey]: 'Work/Core/Deep',
    [gammaKey]: 'Other',
  }
  fixture.backend.mcpGroupPaths = ['Work', 'Work/Core', 'Work/Core/Deep', 'Work/Keep', 'Other']
  fixture.backend.mcpGroupOrder = { '': ['Work', 'Other'], Work: ['Core', 'Keep'], 'Work/Core': ['Deep'] }
  runtime.start()
  await fixture.drain()

  fixture.queueConfirm(true)
  expect(await runtime.deleteGroup('Work/Core')).toBe(true)
  expect(fixture.calls.confirms.at(-1)).toMatchObject({
    title: 'Delete group Work/Core?',
    body: 'This deletes Work/Core. Its MCPs and subgroups move to Work.',
  })
  expect(fixture.backend.mcpGroupPaths).toEqual(['Work', 'Work/Deep', 'Work/Keep', 'Other'])
  expect(fixture.backend.mcpServerGroups).toEqual({
    [alphaKey]: 'Work',
    [betaKey]: 'Work/Deep',
    [gammaKey]: 'Other',
  })
  expect(fixture.backend.mcpGroupOrder).toEqual({ '': ['Work', 'Other'], Work: ['Deep', 'Keep'] })
})

test('creating groups under a server uses its unique key and checks duplicate names per parent', async () => {
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'Same', isLocal: true, current: true },
      { key: 'ssh:other', name: 'Same', label: 'SSH', isLocal: false },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()

  fixture.queuePrompt('Core')
  expect(await runtime.promptNewGroup('@server/local')).toBe(true)
  expect(fixture.backend.mcpGroupPaths).toEqual(['@server/local/Core'])
  expect(fixture.calls.prompts.at(-1)).toMatchObject({ title: 'New group in Same' })
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'createGroup',
    input: { parent: '@server/local', name: 'Core' },
  })

  fixture.queuePrompt('Core')
  expect(await runtime.promptNewGroup('@server/ssh%3Aother')).toBe(true)
  expect(fixture.backend.mcpGroupPaths).toEqual(['@server/local/Core', '@server/ssh%3Aother/Core'])
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'createGroup',
    input: { parent: '@server/ssh%3Aother', name: 'Core' },
  })

  fixture.queuePrompt('Core')
  fixture.queuePrompt('core')
  expect(await runtime.promptNewGroup('@server/local')).toBe(true)
  expect(fixture.calls.prompts.at(-1)).toMatchObject({ body: 'A group with this name already exists.' })
  expect(fixture.backend.mcpGroupPaths).toEqual([
    '@server/local/Core',
    '@server/ssh%3Aother/Core',
    '@server/local/core',
  ])

  fixture.queuePrompt('@server')
  fixture.queuePrompt(null)
  expect(await runtime.promptNewGroup('')).toBe(false)
  expect(fixture.calls.prompts.at(-1)).toMatchObject({ body: 'This group name is reserved.' })
})

test('dragging an MCP into a scoped group rejects another server and the outer root returns it to its server group', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const payload = JSON.stringify(['local', 'alpha'])

  runtime.start()
  await fixture.drain()

  expect(await runtime.dropMcpIntoGroup(payload, '', '@server/local/Core')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({ [alphaKey]: '@server/local/Core' })
  expect(await runtime.dropMcpIntoGroup(payload, '', '@server/ssh%3Aubuntu/Other')).toBe(false)
  expect(await runtime.dropMcpIntoGroup(payload, 'ssh:ubuntu', '')).toBe(false)
  expect(await runtime.dropMcpIntoGroup(payload, '', '')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({})
})

test('deleting a group directly under a server returns its MCPs to the server default and promotes its subgroups', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const betaKey = JSON.stringify(['local', 'beta'])
  const gammaKey = JSON.stringify(['local', 'gamma'])

  fixture.backend.mcpServerGroups = {
    [alphaKey]: '@server/local/Core',
    [betaKey]: '@server/local/Core/Deep',
    [gammaKey]: '@server/local/Keep',
  }
  fixture.backend.mcpGroupPaths = ['@server/local/Core', '@server/local/Core/Deep', '@server/local/Keep']
  fixture.backend.mcpGroupOrder = {
    '@server/local': ['Core', 'Keep'],
    '@server/local/Core': ['Deep'],
  }
  runtime.start()
  await fixture.drain()

  expect(await runtime.deleteGroup('@server/local')).toBe(false)
  expect(fixture.calls.confirms).toHaveLength(0)

  fixture.queueConfirm(true)
  expect(await runtime.deleteGroup('@server/local/Core')).toBe(true)
  expect(fixture.calls.confirms.at(-1)).toMatchObject({
    title: 'Delete group Local/Core?',
    body: 'This deletes Local/Core. Its MCPs and subgroups move to Local.',
    confirmLabel: 'Delete group',
    destructive: true,
  })
  expect(fixture.backend.mcpServerGroups).toEqual({
    [betaKey]: '@server/local/Deep',
    [gammaKey]: '@server/local/Keep',
  })
  expect(fixture.backend.mcpGroupPaths).toEqual(['@server/local/Deep', '@server/local/Keep'])
  expect(fixture.backend.mcpGroupOrder).toEqual({ '@server/local': ['Deep', 'Keep'] })
})

test('panel keeps custom groups separate from server names and nests scoped custom groups', async () => {
  const fixture = createFixture()
  const { runtime } = fixture
  const betaKey = JSON.stringify(['local', 'beta'])

  fixture.backend.mcpServerGroups = { [betaKey]: 'Local' }
  runtime.start()
  await fixture.drain()

  const collision = runtime.panelView().groupTree
  const custom = collision.find((node) => node.path === 'Local')!
  const server = collision.find((node) => node.path === '@server/local')!

  expect(collision.map((node) => node.name)).toEqual(['Local', 'Local'])
  expect(custom).toMatchObject({ name: 'Local', path: 'Local', kind: 'custom', count: 1 })
  expect(custom.bucket?.allItems.map((item) => item.name)).toEqual(['beta'])
  expect(server).toMatchObject({ name: 'Local', path: '@server/local', kind: 'server', count: 1 })
  expect(server.bucket?.allItems.map((item) => item.name)).toEqual(['alpha'])

  fixture.backend.mcpServerGroups = { [betaKey]: '@server/local/Local' }
  await runtime.refreshAll()
  await fixture.drain()

  const nested = runtime.panelView().groupTree

  expect(nested.map((node) => node.path)).toEqual(['@server/local'])
  expect(nested[0]).toMatchObject({ kind: 'server', count: 2 })
  expect(nested[0]?.children[0]).toMatchObject({
    name: 'Local',
    path: '@server/local/Local',
    kind: 'custom',
    count: 1,
  })
  expect(nested[0]?.children[0]?.bucket?.allItems.map((item) => item.name)).toEqual(['beta'])
})

test('reordering custom MCP sibling groups saves the parent order through preferences', async () => {
  const fixture = createFixture({
    items: [
      { name: 'alpha', status: 'connected' },
      { name: 'beta', status: 'disabled' },
      { name: 'gamma', status: 'connected' },
    ],
  })
  const { runtime } = fixture
  const alphaKey = JSON.stringify(['local', 'alpha'])
  const betaKey = JSON.stringify(['local', 'beta'])
  const gammaKey = JSON.stringify(['local', 'gamma'])

  fixture.backend.mcpServerGroups = {
    [alphaKey]: 'Work',
    [betaKey]: 'Work/Core',
    [gammaKey]: 'Work/Tools',
  }
  fixture.backend.mcpGroupPaths = ['Work', 'Work/Core', 'Work/Tools']
  fixture.backend.mcpGroupOrder = { '': ['Work'], Work: ['Core', 'Tools'] }
  runtime.start()
  await fixture.drain()

  expect(runtime.panelView().groupTree[0]?.children.map((child) => child.name)).toEqual(['Core', 'Tools'])
  expect(await runtime.reorderGroup('Work', 'Work/Core', 'inside')).toBe(false)
  expect(await runtime.reorderGroup('Work/Core', 'Work', 'inside', alphaKey)).toBe(true)
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'moveGroup',
    input: { group: 'Work/Core', destination: 'Work/Core', afterRow: alphaKey },
  })
  expect(await runtime.reorderGroup('Work/Core', 'Work', 'before')).toBe(true)
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'moveGroup',
    input: { group: 'Work/Core', destination: 'Core', anchor: 'Work', after: false },
  })
  expect(await runtime.reorderGroup('Work/Tools', 'Work/Core', 'inside')).toBe(true)
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'moveGroup',
    input: { group: 'Work/Tools', destination: 'Work/Core/Tools' },
  })
  expect(await runtime.reorderGroup('Work/Tools', 'Work/Core', 'before')).toBe(true)
  expect(fixture.backend.mcpGroupOrder.Work).toEqual(['Tools', 'Core'])
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'setGroupOrder',
    input: { parent: 'Work', order: JSON.stringify(['Tools', 'Core']) },
  })
  expect(runtime.panelView().groupTree[0]?.children.map((child) => child.name)).toEqual(['Tools', 'Core'])
})

test('reordering subgroup siblings under a server keeps a server-scoped parent order', async () => {
  const fixture = createFixture()
  const { runtime } = fixture

  fixture.backend.mcpServerGroups = {
    [JSON.stringify(['local', 'alpha'])]: '@server/local/Work/Core',
    [JSON.stringify(['local', 'beta'])]: '@server/local/Work/Tools',
  }
  fixture.backend.mcpGroupPaths = ['@server/local/Work/Core', '@server/local/Work/Tools']
  fixture.backend.mcpGroupOrder = { '@server/local/Work': ['Core', 'Tools'] }
  runtime.start()
  await fixture.drain()

  expect(await runtime.reorderGroup('@server/local/Work/Tools', '@server/local/Work/Core', 'before')).toBe(true)
  expect(fixture.backend.mcpGroupOrder).toEqual({ '@server/local/Work': ['Tools', 'Core'] })
  expect(fixture.calls.rpc.at(-1)).toMatchObject({
    method: 'setGroupOrder',
    input: { parent: '@server/local/Work', order: JSON.stringify(['Tools', 'Core']) },
  })
})

test('panel exposes nested group paths as a tree with virtual parent folders', async () => {
  const fixture = createFixture({
    items: [
      { name: 'alpha', status: 'connected' },
      { name: 'beta', status: 'disabled' },
      { name: 'gamma', status: 'connected' },
    ],
  })
  const { runtime } = fixture

  fixture.backend.mcpServerGroups = {
    [JSON.stringify(['local', 'alpha'])]: 'Work/Core',
    [JSON.stringify(['local', 'gamma'])]: 'Work/Core/Deep',
  }
  runtime.start()
  await fixture.drain()

  const tree = runtime.panelView().groupTree
  const work = tree[0]!
  const core = work.children.at(0)!
  const deep = core.children.at(0)!

  expect(tree.map((node) => node.name)).toEqual(['Work', 'Local'])
  expect(work).toMatchObject({ name: 'Work', path: 'Work', bucket: null, count: 2 })
  expect(core).toMatchObject({
    name: 'Core',
    path: 'Work/Core',
    count: 2,
    bucket: { name: 'Work/Core' },
  })
  expect(deep).toMatchObject({
    name: 'Deep',
    path: 'Work/Core/Deep',
    count: 1,
    bucket: { name: 'Work/Core/Deep' },
  })
  expect(core.bucket.allItems.map((item) => item.name)).toEqual(['alpha'])
  expect(deep.bucket.allItems.map((item) => item.name)).toEqual(['gamma'])
  expect(tree[1].bucket.allItems.map((item) => item.name)).toEqual(['beta'])
})

test('row and server moves preserve hidden siblings and share ordering with the panel', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture
  const a = JSON.stringify(['local', 'alpha'])
  const b = JSON.stringify(['local', 'beta'])

  backend.mcpGroupPaths = ['Empty']
  backend.mcpGroupOrder = { '': ['Empty', '@server/offline', '@server/local'] }
  runtime.start()
  await fixture.drain()
  expect(await runtime.dropMcpIntoGroup(b, '', '@server/local', a, 'inside')).toBe(true)
  expect(backend.mcpRowOrder).toEqual([b, a])
  expect(runtime.panelView().visible.map((item) => item.name)).toEqual(['beta', 'alpha'])
  expect(await runtime.dropMcpIntoGroup(b, '', '@server/local', a, 'after')).toBe(true)
  expect(backend.mcpRowOrder).toEqual([a, b])
  expect(await runtime.dropMcpIntoGroup(b, '', '@server/remote', a, 'before')).toBe(false)
  expect(await runtime.reorderGroup('@server/local', 'Empty', 'before')).toBe(true)
  expect(backend.mcpGroupOrder['']?.slice(0, 3)).toEqual(['@server/local', 'Empty', '@server/offline'])
  expect(runtime.panelView().groupTree.map((node) => node.path)).toEqual(['@server/local'])
  expect(backend.mcpGroupPaths).toContain('Empty')
})

test('clearing a scoped group returns to the server and leaves TUI assignments untouched', async () => {
  const fixture = createFixture()
  const alphaKey = JSON.stringify(['local', 'alpha'])

  fixture.backend.mcpServerGroups = { alpha: 'Legacy', [alphaKey]: 'Core' }
  fixture.runtime.start()
  await fixture.drain()
  expect(await fixture.runtime.selectGroup('local', 'alpha', '')).toBe(true)
  expect(fixture.backend.mcpServerGroups).toEqual({ alpha: 'Legacy' })
  expect(fixture.runtime.panelView().buckets.map((bucket) => bucket.name)).toEqual(['Local'])

  const calls = fixture.calls.rpc.filter((call) => call.method === 'setGroup')

  expect(calls.map((call) => call.input.server)).toEqual([alphaKey])
})

test('home settings stay global and folder scope resets when the routed folder changes', async () => {
  const fixture = createFixture({ presets: { Work: { alpha: 'enabled' } } })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  runtime.setPreferenceScope('worktree')
  await fixture.drain()
  expect(runtime.scopeLabel()).toBe('This folder — work')

  fixture.setSession({ id: 'ses_other', serverId: 'local', directory: '/synthetic/other' })
  fixture.signals.routedChanged.Fire()
  await fixture.drain()
  expect(runtime.state.target?.directory).toBe('/synthetic/other')
  expect(runtime.state.preferenceScope).toBe('global')
  expect(runtime.scopeLabel()).toBe('All folders')

  runtime.setPreferenceScope('worktree')
  await fixture.drain()
  fixture.setSession(undefined)
  fixture.signals.routedChanged.Fire()
  await fixture.drain()
  expect(runtime.state.target).toBeUndefined()
  expect(runtime.state.preferenceScope).toBe('global')
  expect(runtime.folderPath()).toBe('')
  expect(runtime.folderName()).toBe('')
  expect(runtime.state.prefs?.scopeKey).toBe('global')

  await runtime.setPersistMcp(false)
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)

  await runtime.savePresetFromCurrent()
  expect(runtime.state.settings.statusError).toBe(true)
  expect(runtime.state.settings.status).toContain('Open a session')

  fixture.queuePrompt('Renamed Work')
  await runtime.renamePreset('Work')
  expect(runtime.state.settings.status).toBe('')
  expect(runtime.state.settings.statusError).toBe(false)
  expect(Object.keys(fixture.backend.mcpPresets)).toEqual(['Renamed Work'])
})

test('MCP failures keep retry and information dialogs explicit', async () => {
  const fixture = createFixture()

  fixture.setListError('MCP endpoint offline')
  fixture.runtime.start()
  await fixture.drain()

  await fixture.waitFor(() => !fixture.runtime.state.mcp.loading, 'inventory retry exhaustion', 2500)

  expect(fixture.runtime.state.mcp.error).toBe('MCP endpoint offline')

  fixture.setListError(undefined)
  await fixture.runtime.refreshAll()
  await fixture.drain()
  expect(fixture.runtime.state.mcp.error).toBe('')
  expect(fixture.runtime.state.mcp.items).toHaveLength(2)

  const item = fixture.runtime.state.mcp.items.find((candidate) => candidate.name === 'beta')!

  fixture.runtime.openInfo({ ...item, error: 'transport failed' })
  expect(fixture.runtime.state.dialog.info).toEqual({ name: 'beta', status: 'disabled', error: 'transport failed' })
  expect(fixture.calls.openedDialogs.at(-1)).toBe('mcp-deck-info')
  fixture.runtime.closeDialog()
  expect(fixture.calls.closedDialogs).toBeGreaterThan(0)

  const group = fixture.runtime.state.mcp.items.map((entry) => ({ name: entry.name, status: entry.status }))

  await fixture.runtime.toggleGroup('Ungrouped', group)
  await fixture.drain()
  expect(fixture.calls.posts.map((post) => post.name)).toEqual(['beta'])
  expect(fixture.calls.posts[0].action).toBe('connect')
})

test('native MCP configuration loads and edits global servers without an open session', async () => {
  const source = '/synthetic/work/opencode.jsonc'
  const entries = [
    {
      type: 'document',
      path: source,
      info: {
        mcp: {
          servers: {
            alpha: { type: 'local', command: ['synthetic'], disabled: true },
          },
        },
      },
    },
  ]
  const fixture = createFixture({
    nativeEntries: entries,
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source,
        editable: true,
        fields: { disabled: true },
      },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  fixture.setSession(undefined)
  fixture.signals.routedChanged.Fire()
  await fixture.drain()

  expect(runtime.state.target).toBeUndefined()
  const loadedGroup = runtime.state.nativeConfig.groups.find((group) => group.key === 'local')

  expect(loadedGroup).toMatchObject({ key: 'local', name: 'Local', isLocal: true, error: '' })
  expect(loadedGroup?.servers.find((server) => server.name === 'alpha')).toMatchObject({
    name: 'alpha',
    editable: true,
    source,
    fields: { disabled: true },
    runtime: { name: 'alpha', status: 'connected' },
  })

  const configRequest = fixture.calls.requests.findLast((call) => call.method === 'GET' && call.path === '/api/config')

  expect(configRequest?.options).toEqual({ server: 'local' })

  runtime.openNativeConfig('local', 'alpha')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  runtime.updateNativeDraft('disabled', false)
  await fixture.drain()

  expect(fixture.state.nativeServers[0].fields.disabled).toBe(false)
  expect(runtime.state.nativeConfig.groups[0].servers[0].fields.disabled).toBe(false)

  const previewCall = fixture.calls.rpc.findLast((call) => call.method === 'preview')!

  expect(previewCall.input).toMatchObject({ sessionID: '', server: 'alpha' })
  expect(previewCall.options).toEqual({ server: 'local' })
  expect(runtime.state.dialog.nativeConfig.error).toBe('')
})

test('native MCP configuration groups all servers independently of the active session', async () => {
  const source = '/synthetic/work/opencode.jsonc'
  const entries = [
    {
      type: 'document',
      path: source,
      info: {
        mcp: {
          servers: {
            alpha: { type: 'local', command: ['synthetic'], disabled: true },
          },
        },
      },
    },
  ]
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'WSL', label: 'Local', isLocal: true, current: true },
      { key: 'ssh:ubuntu', name: 'ubuntu', label: 'SSH', isLocal: false },
    ],
    nativeByServer: {
      local: {
        entries,
        servers: [{ name: 'alpha', type: 'local', source, editable: true, fields: { disabled: true } }],
      },
      'ssh:ubuntu': {
        entries,
        servers: [
          {
            name: 'alpha',
            type: 'remote',
            source: '/srv/opencode.json',
            editable: true,
            fields: {},
          },
        ],
      },
    },
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  fixture.setSession(undefined)
  fixture.signals.routedChanged.Fire()
  await fixture.drain()

  expect(runtime.state.target).toBeUndefined()
  const localGroup = runtime.state.nativeConfig.groups.find((group) => group.key === 'local')
  const remoteGroup = runtime.state.nativeConfig.groups.find((group) => group.key === 'ssh:ubuntu')

  expect(localGroup).toMatchObject({ key: 'local', name: 'WSL', label: 'Local', isLocal: true })
  expect(localGroup?.servers.find((server) => server.name === 'alpha')).toMatchObject({
    name: 'alpha',
    source: '/synthetic/work/opencode.jsonc',
  })
  expect(remoteGroup).toMatchObject({ key: 'ssh:ubuntu', name: 'ubuntu', label: 'SSH', isLocal: false })
  expect(remoteGroup?.servers.find((server) => server.name === 'alpha')).toMatchObject({
    name: 'alpha',
    source: '/srv/opencode.json',
  })
  const configRequests = fixture.calls.requests.filter((call) => call.method === 'GET' && call.path === '/api/config')

  expect(configRequests.map((call) => call.options)).toEqual(
    expect.arrayContaining([{ server: 'local' }, { server: 'ssh:ubuntu' }]),
  )

  runtime.openNativeConfig('ssh:ubuntu', 'alpha')
  expect(runtime.state.dialog.nativeConfig).toMatchObject({
    mode: 'edit',
    serverKey: 'ssh:ubuntu',
    server: 'alpha',
    serverName: 'ubuntu',
    serverLabel: 'SSH',
    serverIsLocal: false,
  })
  runtime.updateNativeDraft('disabled', true)
  await fixture.drain()

  expect(fixture.state.nativeByServer['ssh:ubuntu']?.servers?.[0].fields.disabled).toBe(true)
  expect(fixture.state.nativeByServer.local?.servers?.[0].fields.disabled).toBe(true)
  const previewCall = fixture.calls.rpc.findLast((call) => call.method === 'preview')!

  expect(previewCall.input).toMatchObject({ sessionID: '', server: 'alpha' })
  expect(previewCall.options).toEqual({ server: 'ssh:ubuntu' })
})

test('native MCP configuration loads safe entries and applies each change immediately', async () => {
  const source = '/synthetic/work/opencode.jsonc'
  const entries = [
    {
      type: 'document',
      path: source,
      info: {
        mcp: {
          servers: {
            alpha: {
              type: 'local',
              command: ['synthetic'],
              environment: { TOKEN: 'secret' },
              disabled: false,
              timeout: { catalog: 2000 },
            },
            beta: { type: 'remote', headers: { Authorization: 'secret' } },
          },
        },
      },
    },
  ]
  const nativeServers = [
    {
      name: 'alpha',
      type: 'local',
      source,
      editable: true,
      fields: { disabled: false, codemode: true, timeout: { catalog: 2000 } },
    },
    {
      name: 'beta',
      type: 'remote',
      source,
      editable: false,
      reason: 'No editable configuration file defines this server.',
      fields: {},
    },
  ]
  const fixture = createFixture({ nativeEntries: entries, nativeServers })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  expect(runtime.state.nativeConfig.error).toBe('')
  for (const expected of nativeServers) {
    expect(runtime.state.nativeConfig.groups[0].servers.find((server) => server.name === expected.name)).toMatchObject(
      expected,
    )
  }
  const stateCall = fixture.calls.rpc.find(
    (call) => call.id === 'opencode-mcp-deck.native-config' && call.method === 'state',
  )!

  expect(stateCall.options).toEqual({ server: 'local' })
  expect(JSON.parse(String(stateCall.input.entries))).toEqual([
    {
      path: source,
      servers: {
        alpha: { type: 'local', disabled: false, timeout: { catalog: 2000 } },
        beta: { type: 'remote' },
      },
    },
  ])
  expect(String(stateCall.input.entries)).not.toContain('secret')

  runtime.openNativeConfig('local', 'beta')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('closed')
  runtime.openNativeConfig('local', 'alpha')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(runtime.state.dialog.nativeConfig.draft).toEqual({
    disabled: false,
    codemode: 'on',
    pool: 'default',
    protocol: 'default',
  })
  expect(runtime.editors.nativeCatalog.Text()).toBe('2000')
  expect(fixture.calls.openedDialogs.at(-1)).toBe('mcp-deck-native-config')

  runtime.updateNativeDraft('disabled', true)
  await fixture.drain()
  expect(fixture.state.nativeServers.find((server) => server.name === 'alpha')?.fields.disabled).toBe(true)
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(runtime.state.dialog.nativeConfig.original?.disabled).toBe(true)
  expect(fixture.calls.toasts).toHaveLength(0)

  runtime.updateNativeDraft('codemode', 'off')
  await fixture.drain()
  expect(fixture.state.nativeServers.find((server) => server.name === 'alpha')?.fields.codemode).toBe(false)

  runtime.updateNativeDraft('protocol', 'legacy')
  await fixture.drain()
  const saved = fixture.state.nativeServers.find((server) => server.name === 'alpha')?.fields

  expect(saved).toMatchObject({ disabled: true, codemode: false, protocol: 'legacy' })
  const previewCalls = fixture.calls.rpc.filter((call) => call.method === 'preview')
  const saveCalls = fixture.calls.rpc.filter((call) => call.method === 'save')

  expect(previewCalls).toHaveLength(3)
  expect(saveCalls).toHaveLength(3)
  expect(previewCalls[0].options).toEqual({ server: 'local' })
  expect(previewCalls[0].input).toMatchObject({
    sessionID: '',
    path: source,
    server: 'alpha',
    changes: JSON.stringify({ disabled: true }),
  })

  runtime.editors.nativeExecution.SetText('abc')
  runtime.editors.nativeExecution.Submitted.Fire('abc')
  await fixture.drain()
  expect(runtime.nativeConfigDialogState().validation.errors).toEqual([
    {
      field: 'timeout.execution',
      message: 'Enter a positive whole number of milliseconds or leave it empty.',
    },
  ])
  expect(fixture.calls.rpc.filter((call) => call.method === 'preview')).toHaveLength(3)

  runtime.editors.nativeExecution.SetText('')
  runtime.editors.nativeStartup.SetText('1500')
  runtime.editors.nativeCatalog.SetText('')
  runtime.editors.nativeStartup.Submitted.Fire('1500')
  await fixture.drain()
  expect(fixture.state.nativeServers.find((server) => server.name === 'alpha')?.fields).toEqual({
    disabled: true,
    codemode: false,
    protocol: 'legacy',
    timeout: { startup: 1500 },
  })
  expect(runtime.state.nativeConfig.groups[0].servers.find((server) => server.name === 'alpha')?.fields).toEqual({
    disabled: true,
    codemode: false,
    protocol: 'legacy',
    timeout: { startup: 1500 },
  })
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(runtime.state.dialog.nativeConfig.error).toBe('')
})

test('native MCP configuration applies changes immediately and closes without confirmation', async () => {
  const fixture = createFixture({
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source: '/synthetic/work/opencode.jsonc',
        scope: 'project',
        editable: true,
        fields: { codemode: false },
        explicitFields: {},
      },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  expect(runtime.state.dialog.nativeConfig.mode).toBe('closed')
  runtime.openNativeConfig('local', 'alpha')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(runtime.state.dialog.nativeConfig.scope).toBe('project')
  expect(runtime.state.dialog.nativeConfig.targetKey).toContain('local')

  runtime.updateNativeDraft('codemode', 'default')
  await fixture.drain()
  expect(runtime.nativeConfigDialogState().validation.errors).toEqual([
    {
      field: 'codemode',
      message: 'Inherited value cannot be cleared here. Enter an explicit value to override it.',
    },
  ])
  expect(fixture.calls.rpc.filter((call) => call.method === 'preview')).toHaveLength(0)

  runtime.updateNativeDraft('codemode', 'on')
  await fixture.drain()
  expect(fixture.state.nativeServers[0].fields.codemode).toBe(true)
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')

  runtime.editors.nativeCatalog.SetText('2500')
  runtime.closeNativeConfig()
  await fixture.drain()
  expect(fixture.state.nativeServers[0].fields.timeout).toEqual({ catalog: 2500 })
  expect(runtime.state.dialog.nativeConfig.mode).toBe('closed')
  expect(fixture.calls.confirms).toHaveLength(0)
})

test('native MCP configuration refreshes all groups on config.updated and stays open across session changes', async () => {
  const fixture = createFixture({
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source: '/synthetic/work/opencode.jsonc',
        editable: true,
        fields: { pool: true },
      },
    ],
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()
  runtime.openNativeConfig('local', 'alpha')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')

  fixture.state.nativeServers[0].fields = { pool: false }
  fixture.signals.configEvent.Fire({ serverId: 'other', directory: '/elsewhere' })
  await fixture.drain()
  expect(runtime.state.nativeConfig.groups[0].servers[0].fields).toEqual({ pool: false })

  const next = { id: 'ses_other', serverId: 'local', directory: '/synthetic/other' }

  fixture.setSession(next)
  fixture.signals.routedChanged.Fire()
  await fixture.drain()
  expect(runtime.state.target?.sessionID).toBe('ses_other')
  expect(runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(runtime.state.dialog.nativeConfig.serverKey).toBe('local')
  expect(runtime.nativeConfigDialogState().blocked).toBe('')
})

test('10-second undo window restarts without an older timer hiding a newer edit', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture

  runtime.start()
  await fixture.drain()
  const scheduler = (globalThis as unknown as { task: { delay: (seconds: number, cb: () => void) => void } }).task
  const delay = scheduler.delay
  const timers: (() => void)[] = []

  try {
    scheduler.delay = (seconds, cb) => {
      if (Math.round(seconds * 1000) === 2200) return

      if (timers.length < 2) expect(seconds).toBeCloseTo(9.6)
      else expect(seconds).toBeCloseTo((timers.length - 1) / 30)

      timers.push(cb)
    }
    for (const groupUndo of ['first', 'second']) {
      Object.assign(backend, { groupUndo })
      expect(await runtime.selectGroup('local', 'beta', groupUndo)).toBe(true)
    }
    timers[0]()
    expect(runtime.state).toMatchObject({ groupUndo: 'second' })
    timers[1]()
    expect(timers).toHaveLength(14)
    timers[7]()
    expect(runtime.state).toMatchObject({ groupUndo: 'second', undoOpacity: 0.5 })
    timers[13]()
    expect(runtime.state).toMatchObject({ groupUndo: undefined })
  } finally {
    scheduler.delay = delay
  }
})

test('only empty sidebar groups get a short notice, even when searching and moving between nested groups', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture
  const a = JSON.stringify(['local', 'alpha'])
  const b = JSON.stringify(['local', 'beta'])

  backend.mcpServerGroups = { [a]: 'Work', [b]: 'Work/Core' }
  runtime.start()
  await fixture.drain()
  const scheduler = (globalThis as unknown as { task: { delay: (seconds: number, cb: () => void) => void } }).task
  const delay = scheduler.delay
  const timers: (() => void)[] = []

  try {
    scheduler.delay = (seconds, cb) => {
      expect(seconds).toBeCloseTo(2.2)
      timers.push(cb)
    }
    runtime.editors.filter.SetText('alpha')
    expect(await runtime.dropMcpIntoGroup(a, '', 'Tools')).toBe(true)
    expect(timers).toHaveLength(0)
    runtime.editors.filter.SetText('')
    expect(await runtime.dropMcpIntoGroup(b, '', 'Work')).toBe(true)
    expect(runtime.state).toMatchObject({ hiddenGroup: { name: 'Core' } })
    expect(runtime.panelView().groupTree.find((node) => node.path === 'Work')?.children).toMatchObject([
      { path: 'Work/Core', notice: 'Core', count: 0 },
    ])
    runtime.editors.filter.SetText('beta')
    expect(runtime.panelView().groupTree[0]?.children).toEqual([])
    runtime.editors.filter.SetText('')
    expect(await runtime.dropMcpIntoGroup(a, '', 'Work')).toBe(true)
    timers[0]()
    expect(runtime.state).toMatchObject({ hiddenGroup: { name: 'Tools' } })
    expect(runtime.panelView().groupTree[0]).toMatchObject({ path: 'Tools', notice: 'Tools' })
    timers[1]()
    expect(runtime.panelView().groupTree.map((node) => node.path)).not.toContain('Tools')
    expect(runtime.state).toMatchObject({ hiddenGroup: undefined })
  } finally {
    scheduler.delay = delay
  }
})

test('without a picker, Home and routed sessions keep distinct same-name rows and synchronized groups', async () => {
  const keys = ['local', 'remote-a', 'remote-b']
  const fixture = createFixture({
    servers: keys.map((key) => ({ key, name: 'Host', isLocal: key === 'local', current: key === 'local' })),
    nativeByServer: Object.fromEntries(
      keys.map((key) => [
        key,
        {
          entries: [
            {
              type: 'document',
              path: `/${key}/config`,
              info: { mcp: { servers: { alpha: { type: 'local', command: ['fixture'] } } } },
            },
          ],
          servers: [{ name: 'alpha', type: 'local', source: `/${key}/config`, editable: true, fields: {} }],
        },
      ]),
    ),
    presets: { Work: { alpha: 'enabled' } },
  })
  const { runtime, backend } = fixture

  backend.mcpGroupPaths = ['Tools', 'tools', 'Empty']
  backend.mcpServerGroups[JSON.stringify(['remote-b', 'alpha'])] = 'Tools'
  backend.folderOverrides.persistMcp = true
  const before = structuredClone(backend)

  fixture.setSession(undefined)
  runtime.start()
  await fixture.drain()
  expect(runtime.state.nativeConfig.groups.map((group) => [group.key, group.servers[0]?.source])).toEqual(
    keys.map((key) => [key, `/${key}/config`]),
  )
  fixture.setSession({ id: 'session-b', serverId: 'remote-b', directory: '/b' })
  await fixture.drain()
  runtime.setPreferenceScope('worktree')
  await fixture.drain()
  expect(runtime.groupFilter()).toBe('remote-b')
  expect(runtime.state.prefs?.folderOverrides?.persistMcp).toBe(true)
  expect(runtime.panelView().buckets.map((bucket) => bucket.name)).toContain('Tools')
  expect(backend).toEqual(before)
  backend.mcpServerGroups[JSON.stringify(['remote-b', 'alpha'])] = 'tools'
  fixture.signals.groupEvent.Fire({ serverId: 'remote-b' })
  await fixture.drain()
  expect(runtime.panelView().buckets.map((bucket) => bucket.name)).toContain('tools')
  expect(runtime.state.prefs?.mcpGroupPaths).toEqual(before.mcpGroupPaths)
  expect(runtime.state.prefs?.mcpPresets).toEqual(before.mcpPresets)
  expect(fixture.calls.posts).toEqual([])
})

test.each([true, false])(
  'reversing rejected switches never repeats the rejected request (persist: %s)',
  async (persistMcp) => {
    const fixture = createFixture({ persistMcp })
    const { runtime, backend, calls } = fixture

    runtime.start()
    await fixture.drain()
    fixture.setPostFailure('Rejected')
    for (const [name, intent, reverse] of [
      ['beta', 'enabled', 'disabled'],
      ['alpha', 'disabled', 'enabled'],
    ]) {
      const item = runtime.state.mcp.items.find((row) => row.name === name)!
      const before = calls.requests.filter((request) => request.method === 'POST').length

      await Promise.all([runtime.toggleServer(item), runtime.toggleServer(item)])
      expect(calls.requests.filter((request) => request.method === 'POST')).toHaveLength(before + 1)
      expect(backend.desiredMcpStates[name]).toBe(persistMcp ? intent : undefined)
      expect(runtime.state.mcp.actionErrors[name]).toBeTruthy()
      await runtime.toggleServer(item)
      expect(calls.requests.filter((request) => request.method === 'POST')).toHaveLength(before + 1)
      expect(backend.desiredMcpStates[name]).toBe(persistMcp ? reverse : undefined)
      expect(runtime.state.mcp.actionErrors[name]).toBeUndefined()
    }
    await runtime.refreshAll()
    expect(calls.requests.filter((request) => request.method === 'POST')).toHaveLength(2)
  },
)

test.each([true, false])(
  'row retry repeats just the failed action and leaves the choice unchanged (persist: %s)',
  async (persistMcp) => {
    const f = createFixture({ persistMcp })
    const { runtime, backend, calls } = f

    runtime.start()
    await f.drain()
    const target = runtime.state.target

    for (const [name, result, action, status] of [
      ['beta', 'failed', 'connect', 'connected'],
      ['alpha', 'disconnect_failed', 'disconnect', 'disabled'],
    ]) {
      f.setPostFailure('Rejected')
      await runtime.toggleServer(runtime.state.mcp.items.find((row) => row.name === name)!)
      const before = structuredClone(backend.desiredMcpStates)
      const writes = calls.rpc.filter(({ method }) => method === 'setDesiredMcpState').length

      runtime.hoverRetry(name, true)
      expect(runtime.state.mcp).toMatchObject({ hoveredRetry: name })
      runtime.hoverRetry(name, false)
      expect(runtime.state.mcp).toMatchObject({ hoveredRetry: undefined })
      await runtime.retryServer(target, name, result)
      expect(runtime.state.mcp.actionErrors[name]).toBeTruthy()
      f.setPostFailure(undefined)
      await Promise.all([runtime.retryServer(target, name, result), runtime.retryServer(target, name, result)])
      expect(calls.posts.filter((post) => post.name === name)).toMatchObject([{ name, action }])
      expect(runtime.state.mcp.items.find((row) => row.name === name)?.status).toBe(status)
      expect(runtime.state.mcp.actionErrors[name]).toBeUndefined()
      expect(runtime.state.mcp).toMatchObject({ transient: new Map() })
      expect(backend.desiredMcpStates).toEqual(before)
      expect(calls.rpc.filter(({ method }) => method === 'setDesiredMcpState')).toHaveLength(writes)
    }
  },
)

test('row retry ignores a reversed choice, a stale target and a read-only server', async () => {
  const f = createFixture()
  const { runtime } = f

  runtime.start()
  await f.drain()
  const target = runtime.state.target

  f.backend.desiredMcpStates.beta = 'enabled'
  f.state.canWrite = false
  await runtime.retryServer(target, 'beta', 'failed')
  f.state.canWrite = true
  f.backend.desiredMcpStates.beta = 'disabled'
  await runtime.retryServer(target, 'beta', 'failed')
  f.setSession({ id: 'next', serverId: 'local', directory: '/next' })
  await f.drain()
  f.backend.desiredMcpStates.beta = 'enabled'
  await runtime.retryServer(target, 'beta', 'failed')
  expect(f.calls.posts).toEqual([])
})

test('a host event reads fresh folder preferences before enforcing a remembered disconnect', async () => {
  const f = createFixture()

  f.backend.desiredMcpStates = { beta: 'disabled' }
  f.runtime.start()
  await f.drain()
  f.backend.desiredMcpStates.beta = 'enabled'
  f.state.items[1].status = 'connected'
  f.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await f.drain()
  expect(f.runtime.state.prefs?.desiredMcpStates.beta).toBe('enabled')
  expect(f.calls.posts).toEqual([])
})

test('a transform first applied during inventory cannot expose the embedded transport to restore', async () => {
  const f = createFixture({
    items: [{ name: 'deck', status: 'connected' }],
    onList: () => Object.assign(f.backend, { ownsDeck: true }),
  })

  f.backend.desiredMcpStates = { deck: 'disabled' }
  f.runtime.start()
  await f.drain()
  expect(f.calls.posts).toEqual([])
  expect(f.runtime.state.mcp.items).toEqual([])
})

test('preview is read-only and only Deck-owned transports are excluded from restore, groups and presets', async () => {
  const items = [
    { name: 'deck', status: 'connected' },
    { name: 'docs', status: 'connected' },
  ]
  const f = createFixture({ items, presets: { Off: { deck: 'disabled', docs: 'disabled' } } })

  Object.assign(f.backend, { ownsDeck: true, desiredMcpStates: { deck: 'disabled' } })
  f.runtime.start()
  await f.drain()
  expect(f.runtime.state.mcp.items.map((row) => row.name)).toEqual(['docs'])
  f.backend.desiredMcpStates = { docs: 'disabled' }
  f.runtime.previewPreset('Off')
  await f.drain()
  expect(f.calls.posts).toHaveLength(0)
  expect(f.runtime.presetDialogState().preset).toEqual({ docs: 'disabled' })
  await f.runtime.applyPresetPreview()
  expect(f.calls.posts.map((row) => row.name)).toEqual(['docs'])
  await f.runtime.toggleGroup('Local', items)
  expect(f.calls.posts.every((row) => row.name !== 'deck')).toBe(true)
  expect(f.backend.desiredMcpStates.deck).toBeUndefined()

  const native = createFixture({ items })

  native.runtime.start()
  await native.drain()
  expect(native.runtime.state.mcp.items.some((row) => row.name === 'deck')).toBe(true)
})

test('same-source mcp.status.changed bursts coalesce without scanning unrelated servers or config', async () => {
  const fixture = createFixture({
    persistMcp: false,
    servers: Array.from({ length: 4 }, (_, index) => ({
      key: index ? `p${index}` : 'local',
      name: `host${index}`,
      isLocal: index === 0,
      current: index === 0,
    })),
  })

  fixture.runtime.start()
  await fixture.drain()
  fixture.calls.requests.length = 0
  fixture.calls.rpc.length = 0

  for (let index = 0; index < 5; index++)
    fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })

  await fixture.drain()

  const requestPaths = fixture.calls.requests.map((call) => call.path)

  expect(requestPaths.filter((path) => path === '/api/config')).toHaveLength(0)
  expect(requestPaths.filter((path) => path === '/api/experimental/flag')).toHaveLength(0)
  expect(requestPaths.filter((path) => path === '/api/mcp')).toHaveLength(2)
  expect(fixture.calls.requests.every((call) => (call.options as { server?: string })?.server === 'local')).toBe(true)
  expect(fixture.calls.rpc).toHaveLength(1)
  expect(fixture.calls.rpc[0]).toMatchObject({ id: 'opencode-mcp-deck.preferences', method: 'state' })
})

test('in-flight event burst runs strictly one active flight plus one trailing read', async () => {
  let gate: ReturnType<typeof deferred> | undefined
  let blocked = false
  const fixture = createFixture({
    persistMcp: false,
    servers: [
      { key: 'local', name: 'Local', isLocal: true, current: true },
      { key: 'p1', name: 'Peer 1', isLocal: false },
      { key: 'p2', name: 'Peer 2', isLocal: false },
      { key: 'p3', name: 'Peer 3', isLocal: false },
    ],
    onRequest: async (method, path, _body, requestOptions) => {
      const opts = requestOptions as { server?: string; directory?: string } | undefined

      if (method === 'GET' && path === '/api/mcp' && opts?.directory && gate) {
        const current = gate

        gate = undefined
        blocked = true
        const snapshot = structuredClone(fixture.state.items)

        await current.promise

        return { ok: true, status: 200, json: { data: snapshot } }
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()
  fixture.calls.requests.length = 0
  fixture.calls.rpc.length = 0

  const firstGate = deferred()

  gate = firstGate
  fixture.state.items = [{ name: 'alpha', status: 'disabled' }]
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(() => blocked, 'first event flight active')

  fixture.state.items = [{ name: 'alpha', status: 'connected' }]
  for (let index = 0; index < 4; index++)
    fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })

  await new Promise((resolve) => setTimeout(resolve, 10))
  const sessionReads = () =>
    fixture.calls.requests.filter(
      (call) => call.path === '/api/mcp' && Boolean((call.options as { directory?: string })?.directory),
    )

  expect(sessionReads()).toHaveLength(1)

  firstGate.resolve()
  await fixture.drain()

  expect(sessionReads()).toHaveLength(2)
  expect(fixture.calls.requests.filter((call) => call.path === '/api/config')).toHaveLength(0)
  expect(fixture.calls.requests.filter((call) => call.path === '/api/experimental/flag')).toHaveLength(0)
  expect(fixture.calls.requests.every((call) => (call.options as { server?: string })?.server === 'local')).toBe(true)
  expect(fixture.runtime.state.mcp.items).toEqual([{ name: 'alpha', status: 'connected' }])
})

test('older async MCP success, failure and loading cannot overwrite newer state', async () => {
  const gates: { gate: ReturnType<typeof deferred>; response: unknown }[] = []
  const fixture = createFixture({
    persistMcp: false,
    onRequest: async (method, path, _body, requestOptions) => {
      const opts = requestOptions as { directory?: string } | undefined

      if (method === 'GET' && path === '/api/mcp' && opts?.directory && gates.length > 0) {
        const entry = gates.shift()!

        await entry.gate.promise

        return entry.response
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  // 1) Older slow success cannot overwrite newer fast success.
  const staleSuccess = deferred()

  gates.push({
    gate: staleSuccess,
    response: { ok: true, status: 200, json: { data: [{ name: 'alpha', status: 'disabled' }] } },
  })
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(() => gates.length === 0, 'stale success in flight')

  fixture.state.items = [{ name: 'alpha', status: 'connected' }]
  await fixture.runtime.refreshAll(false)
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('connected')
  expect(fixture.runtime.state.mcp.loading).toBe(false)

  staleSuccess.resolve()
  await fixture.drain()
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('connected')
  expect(fixture.runtime.state.mcp.error).toBe('')
  expect(fixture.runtime.state.mcp.loading).toBe(false)

  // 2) Older slow failure cannot overwrite newer fast success.
  const staleFailure = deferred()

  gates.push({
    gate: staleFailure,
    response: { ok: false, status: 503, json: { message: 'stale mcp failure' } },
  })
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(() => gates.length === 0, 'stale failure in flight')

  fixture.state.items = [{ name: 'alpha', status: 'connected' }]
  await fixture.runtime.refreshAll(false)
  expect(fixture.runtime.state.mcp.error).toBe('')

  staleFailure.resolve()
  await fixture.drain()
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('connected')
  expect(fixture.runtime.state.mcp.error).toBe('')
  expect(fixture.runtime.state.mcp.loading).toBe(false)

  // 3) Older fast completion cannot clear loading of a newer in-flight read.
  const olderFast = deferred()
  const newerSlow = deferred()

  gates.push(
    { gate: olderFast, response: { ok: true, status: 200, json: { data: [{ name: 'alpha', status: 'disabled' }] } } },
    { gate: newerSlow, response: { ok: true, status: 200, json: { data: [{ name: 'alpha', status: 'connected' }] } } },
  )
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(() => gates.length === 1, 'older MCP read in flight')

  const refreshPromise = fixture.runtime.refreshAll(false)

  await fixture.waitFor(() => gates.length === 0, 'newer refresh read in flight')
  expect(fixture.runtime.state.mcp.loading).toBe(true)

  olderFast.resolve()
  await new Promise((resolve) => setTimeout(resolve, 10))
  expect(fixture.runtime.state.mcp.loading).toBe(true)

  newerSlow.resolve()
  await refreshPromise
  expect(fixture.runtime.state.mcp.loading).toBe(false)
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('connected')
})

test('navigation A -> B -> A and Home server switches suppress stale completions from prior selections', async () => {
  let staleVisitGate: ReturnType<typeof deferred> | undefined
  let homePrefsGate: ReturnType<typeof deferred> | undefined
  const fixture = createFixture({
    persistMcp: false,
    servers: [
      { key: 'local', name: 'Local', isLocal: true, current: true },
      { key: 'p1', name: 'Peer 1', isLocal: false },
    ],
    onRequest: async (method, path, _body, requestOptions) => {
      const opts = requestOptions as { server?: string; directory?: string } | undefined

      if (method === 'GET' && path === '/api/mcp' && opts?.directory === '/synthetic/work' && staleVisitGate) {
        const gate = staleVisitGate

        staleVisitGate = undefined
        await gate.promise

        return { ok: true, status: 200, json: { data: [{ name: 'alpha', status: 'disabled' }] } }
      }
    },
    onRpc: async (id, method, _input, requestOptions) => {
      const opts = requestOptions as { server?: string } | undefined

      if (
        id === 'opencode-mcp-deck.preferences' &&
        method === 'state' &&
        (!opts?.server || opts.server === 'local') &&
        homePrefsGate
      ) {
        const gate = homePrefsGate

        homePrefsGate = undefined
        await gate.promise

        return {
          ok: true,
          json: {
            output: JSON.stringify({
              ...structuredClone(fixture.backend),
              mcpGroupPaths: ['StaleHome'],
            }),
          },
        }
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  const visitGate = deferred()

  staleVisitGate = visitGate
  fixture.signals.mcpEvent.Fire({ serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(() => staleVisitGate === undefined, 'visit A1 read in flight')

  // Navigate A -> B -> A while A1 is still in flight.
  fixture.setSession({ id: 'ses_b', serverId: 'p1', directory: '/srv/b' })
  await fixture.waitFor(() => fixture.runtime.state.target?.sessionID === 'ses_b', 'target B active')
  fixture.state.items = [{ name: 'alpha', status: 'connected' }]
  fixture.setSession({ id: 'ses_demo', serverId: 'local', directory: '/synthetic/work' })
  await fixture.waitFor(
    () =>
      fixture.runtime.state.target?.sessionID === 'ses_demo' &&
      !fixture.runtime.state.mcp.loading &&
      fixture.runtime.state.mcp.items[0]?.status === 'connected',
    'visit A2 loaded',
  )

  visitGate.resolve()
  await fixture.drain()
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('connected')

  // Switch Home servers while a prior Home preferences read is in flight.
  fixture.setSession(undefined)
  await fixture.drain()
  const staleHomeGate = deferred()

  homePrefsGate = staleHomeGate
  const staleHomeReload = fixture.runtime.reloadPreferences()

  await fixture.waitFor(() => homePrefsGate === undefined, 'stale Home prefs in flight')
  fixture.state.servers[0].current = false
  fixture.state.servers[1].current = true
  fixture.backend.mcpGroupPaths = ['PeerHome']
  fixture.runtime.checkSettingsServer()
  await fixture.waitFor(
    () => fixture.runtime.state.prefs?.mcpGroupPaths?.includes('PeerHome') ?? false,
    'PeerHome prefs loaded',
  )

  staleHomeGate.resolve()
  await staleHomeReload
  await fixture.drain()
  expect(fixture.runtime.state.prefs?.mcpGroupPaths).toEqual(['PeerHome'])
})

test('older preference reads and failures cannot overwrite scope switches or newer preference edits', async () => {
  let prefsGate: ReturnType<typeof deferred> | undefined
  let prefsGateResponse: unknown
  const fixture = createFixture({
    persistMcp: true,
    onRpc: async (id, method) => {
      if (id !== 'opencode-mcp-deck.preferences' || method !== 'state' || !prefsGate) return

      const gate = prefsGate

      prefsGate = undefined
      await gate.promise

      return prefsGateResponse
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  // Stale global prefs failure must not overwrite a newer worktree scope load.
  const scopeGate = deferred()

  prefsGate = scopeGate
  prefsGateResponse = { ok: false, status: 500, json: { message: 'stale global error' } }
  const olderReload = fixture.runtime.reloadPreferences()

  await fixture.waitFor(() => prefsGate === undefined, 'older global reload in flight')
  fixture.runtime.setPreferenceScope('worktree')
  await fixture.drain()
  expect(fixture.runtime.state.prefs?.preferenceScope).toBe('worktree')
  expect(fixture.runtime.state.prefsError).toBe('')
  expect(fixture.runtime.state.prefsLoading).toBe(false)

  scopeGate.resolve()
  await olderReload
  expect(fixture.runtime.state.prefs?.preferenceScope).toBe('worktree')
  expect(fixture.runtime.state.prefsError).toBe('')
  expect(fixture.runtime.state.prefsLoading).toBe(false)

  // Stale prefs read returning persistMcp=true must not overwrite a newer setPersistMcp(false) edit.
  const editGate = deferred()

  prefsGate = editGate
  prefsGateResponse = {
    ok: true,
    json: {
      output: JSON.stringify({ ...structuredClone(fixture.backend), persistMcp: true, selectedPersistMcp: true }),
    },
  }
  const staleBeforeEdit = fixture.runtime.reloadPreferences()

  await fixture.waitFor(() => prefsGate === undefined, 'stale reload before edit in flight')
  await fixture.runtime.setPersistMcp(false)
  expect(fixture.runtime.state.prefs?.persistMcp).toBe(false)

  editGate.resolve()
  await staleBeforeEdit
  expect(fixture.runtime.state.prefs?.persistMcp).toBe(false)
})

test('scoped and unscoped config/status events, native generation suppression, edits and reconciliation', async () => {
  const nativeConfigGates = new Map<string, { gate: ReturnType<typeof deferred>; fail?: string; pool?: boolean }>()
  let failP2Config = true
  const makeServer = (pool: boolean) => [
    {
      name: 'alpha',
      type: 'local',
      source: '/synthetic/opencode.jsonc',
      editable: true,
      fields: { pool },
    },
  ]
  const fixture = createFixture({
    persistMcp: false,
    servers: [
      { key: 'local', name: 'Local', isLocal: true, current: true },
      { key: 'p1', name: 'Peer 1', isLocal: false },
      { key: 'p2', name: 'Peer 2', isLocal: false },
      { key: 'p3', name: 'Peer 3', isLocal: false },
    ],
    nativeByServer: {
      local: { entries: [], servers: makeServer(true) },
      p1: { entries: [], servers: makeServer(true) },
      p2: { entries: [], servers: makeServer(true) },
      p3: { entries: [], servers: makeServer(true) },
    },
    onRequest: async (method, path, _body, requestOptions) => {
      const serverKey = (requestOptions as { server?: string } | undefined)?.server ?? 'local'

      if (method === 'GET' && path === '/api/config') {
        if (serverKey === 'p2' && failP2Config)
          return { ok: false, status: 500, json: { message: 'p2 config offline' } }

        const gated = nativeConfigGates.get(serverKey)

        if (gated) {
          nativeConfigGates.delete(serverKey)
          await gated.gate.promise

          if (gated.fail) return { ok: false, status: 503, json: { message: gated.fail } }

          if (gated.pool !== undefined && fixture.state.nativeByServer[serverKey]?.servers?.[0])
            fixture.state.nativeByServer[serverKey].servers[0].fields = { pool: gated.pool }
        }
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'p2')?.error).toBe('p2 config offline')

  // 1) Scoped config.updated burst refreshes ONLY the targeted server and coalesces to 1 load.
  fixture.calls.requests.length = 0
  fixture.calls.rpc.length = 0
  fixture.state.nativeByServer.p1.servers![0].fields = { pool: false }
  for (let index = 0; index < 5; index++) fixture.signals.configEvent.Fire({ serverId: 'p1' })

  await fixture.drain()
  expect(fixture.calls.requests.every((call) => (call.options as { server?: string })?.server === 'p1')).toBe(true)
  expect(fixture.calls.requests.filter((call) => call.path === '/api/config')).toHaveLength(1)
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'p1')?.servers[0]?.fields).toEqual({
    pool: false,
  })

  // 2) Fallback reconciliation: errored server recovers via scoped mcp.status.changed once healthy.
  failP2Config = false
  fixture.calls.requests.length = 0
  fixture.signals.mcpEvent.Fire({ serverId: 'p2' })
  await fixture.drain()
  expect(fixture.calls.requests.every((call) => (call.options as { server?: string })?.server === 'p2')).toBe(true)
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'p2')?.error).toBe('')

  // 3) Unscoped mcp.status.changed refreshes runtime on all servers + active target without scanning /api/config.
  fixture.calls.requests.length = 0
  fixture.state.items = [{ name: 'alpha', status: 'disabled' }]
  fixture.signals.mcpEvent.Fire({})
  await fixture.drain()
  expect(fixture.calls.requests.filter((call) => call.path === '/api/config')).toHaveLength(0)
  expect(fixture.calls.requests.filter((call) => call.path === '/api/mcp')).toHaveLength(5)
  expect(fixture.runtime.state.mcp.items[0]?.status).toBe('disabled')

  // 4) Unscoped config.updated burst refreshes all servers once.
  fixture.calls.requests.length = 0
  for (let index = 0; index < 4; index++) fixture.signals.configEvent.Fire({})

  await fixture.drain()
  expect(fixture.calls.requests.filter((call) => call.path === '/api/config')).toHaveLength(4)

  // 5) Native config edit on p1 verifies and saves without scanning unrelated servers.
  fixture.calls.requests.length = 0
  fixture.runtime.openNativeConfig('p1', 'alpha')
  fixture.runtime.updateNativeDraft('pool', 'on')
  await fixture.drain()
  expect(fixture.calls.requests.every((call) => (call.options as { server?: string })?.server === 'p1')).toBe(true)
  expect(fixture.state.nativeByServer.p1.servers![0].fields.pool).toBe(true)

  // 6) Stale native config failure/completion cannot overwrite newer explicit refresh, and removed servers cannot reappear.
  const staleLocalGate = deferred()
  const staleP3Gate = deferred()

  nativeConfigGates.set('local', { gate: staleLocalGate, fail: 'stale local error' })
  fixture.signals.configEvent.Fire({ serverId: 'local' })
  await fixture.waitFor(() => !nativeConfigGates.has('local'), 'stale local native load in flight')

  fixture.state.nativeByServer.local.servers![0].fields = { pool: false }
  await fixture.runtime.refreshNativeConfig()
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'local')?.error).toBe('')
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'local')?.servers[0]?.fields).toEqual({
    pool: false,
  })

  staleLocalGate.resolve()
  await fixture.drain()
  expect(fixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'local')?.error).toBe('')
  expect(fixture.runtime.state.nativeConfig.loading).toBe(false)

  // Older fast native load cannot clear loading of a newer in-flight explicit refresh.
  const olderNativeGate = deferred()
  const newerNativeGate = deferred()

  nativeConfigGates.set('local', { gate: olderNativeGate })
  fixture.signals.configEvent.Fire({ serverId: 'local' })
  await fixture.waitFor(() => !nativeConfigGates.has('local'), 'older native config load in flight')
  nativeConfigGates.set('local', { gate: newerNativeGate })
  const explicitNative = fixture.runtime.refreshNativeConfig()

  await fixture.waitFor(() => !nativeConfigGates.has('local'), 'newer explicit native refresh in flight')
  expect(fixture.runtime.state.nativeConfig.loading).toBe(true)
  olderNativeGate.resolve()
  await new Promise((resolve) => setTimeout(resolve, 10))
  expect(fixture.runtime.state.nativeConfig.loading).toBe(true)
  newerNativeGate.resolve()
  await explicitNative
  expect(fixture.runtime.state.nativeConfig.loading).toBe(false)

  nativeConfigGates.set('p3', { gate: staleP3Gate })
  fixture.signals.configEvent.Fire({ serverId: 'p3' })
  await fixture.waitFor(() => !nativeConfigGates.has('p3'), 'stale p3 load in flight')
  fixture.state.servers = fixture.state.servers.filter((server) => server.key !== 'p3')
  fixture.signals.serversChanged.Fire()
  await fixture.waitFor(
    () => fixture.runtime.state.nativeConfig.groups.every((group) => group.key !== 'p3'),
    'p3 removed from native config',
  )
  staleP3Gate.resolve()
  await fixture.drain()
  expect(fixture.runtime.state.nativeConfig.groups.some((group) => group.key === 'p3')).toBe(false)

  // 7) Group sync / watchGroupEvents bursts coalesce to 1 preferences RPC, and reconnect reconciles cleanly.
  fixture.calls.rpc.length = 0
  for (let index = 0; index < 5; index++) fixture.signals.groupEvent.Fire({ serverId: 'local' })

  await fixture.drain()
  expect(fixture.calls.rpc.filter((call) => call.method === 'state')).toHaveLength(1)

  fixture.calls.requests.length = 0
  fixture.fireConnected(true)
  fixture.fireConnected(true)
  await fixture.drain()
  expect(fixture.calls.requests.filter((call) => call.path === '/api/config')).toHaveLength(3)
})

test('native config rapid A -> B switch isolates timeout snapshots, reports post-dismiss error, and supports reloadNativeConfig', async () => {
  const previewGate = deferred()
  let failServerA = false
  const fixture = createFixture({
    nativeByServer: {
      local: {
        entries: [],
        servers: [
          {
            name: 'alpha',
            type: 'local',
            source: '/synthetic/a.jsonc',
            editable: true,
            fields: { timeout: { startup: 1000 } },
          },
          {
            name: 'beta',
            type: 'local',
            source: '/synthetic/b.jsonc',
            editable: true,
            fields: { timeout: { startup: 2000 } },
          },
        ],
      },
    },
    onRpc: async (id, method, input) => {
      if (id !== 'opencode-mcp-deck.native-config' || method !== 'preview' || input.server !== 'alpha') return

      await previewGate.promise

      if (failServerA)
        return { ok: false, status: 409, json: { message: 'The configuration file changed. Try again.' } }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  // Edit alpha timeout, switch immediately to beta before alpha preview completes.
  fixture.runtime.openNativeConfig('local', 'alpha')
  fixture.runtime.editors.nativeStartup.SetText('5555')
  fixture.runtime.openNativeConfig('local', 'beta')
  expect(fixture.runtime.editors.nativeStartup.Text()).toBe('2000')
  fixture.runtime.editors.nativeStartup.SetText('8888')
  fixture.runtime.editors.nativeStartup.Submitted.Fire()

  previewGate.resolve()
  await fixture.drain()

  const alpha = fixture.state.nativeByServer.local.servers!.find((server) => server.name === 'alpha')!
  const beta = fixture.state.nativeByServer.local.servers!.find((server) => server.name === 'beta')!

  expect(alpha.fields.timeout).toEqual({ startup: 5555 })
  expect(beta.fields.timeout).toEqual({ startup: 8888 })

  // Post-dismiss failure emits an error toast instead of silently swallowing.
  failServerA = true
  fixture.runtime.openNativeConfig('local', 'alpha')
  fixture.runtime.editors.nativeStartup.SetText('9999')
  fixture.runtime.closeNativeConfig()
  await fixture.drain()
  expect(fixture.calls.toasts.some((toast) => toast.variant === 'error')).toBe(true)

  // reloadNativeConfig refreshes latest server fields into the active editor.
  failServerA = false
  fixture.runtime.openNativeConfig('local', 'beta')
  beta.fields = { timeout: { startup: 4321 }, pool: false }
  fixture.runtime.state.dialog.nativeConfig.error = 'The configuration file changed. Try again.'
  const reloaded = await (
    fixture.runtime as unknown as { reloadNativeConfig: () => Promise<boolean> }
  ).reloadNativeConfig()

  expect(reloaded).toBe(true)
  expect(fixture.runtime.state.dialog.nativeConfig.error).toBe('')
  expect(fixture.runtime.editors.nativeStartup.Text()).toBe('4321')
  expect(fixture.runtime.state.dialog.nativeConfig.draft?.pool).toBe('off')
})

test('bulk error reports actual completed count, display group label, read-only restore guard, and retryBulk recheck', async () => {
  let failNames = new Set(['alpha', 'beta'])
  const fixture = createFixture({
    persistMcp: false,
    items: [
      { name: 'alpha', status: 'disabled' },
      { name: 'beta', status: 'disabled' },
    ],
    onRequest: async (method, path) => {
      if (method !== 'POST' || !path.endsWith('/connect')) return

      const matched = [...failNames].find((name) => path.includes(`/${name}/connect`))

      if (matched) return { ok: false, status: 500, json: { message: 'boom' } }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  await fixture.runtime.toggleGroup('@server/local/Tools', fixture.runtime.state.mcp.items, 'Local/Tools')
  await fixture.drain()

  expect(fixture.runtime.state.mcp.bulk).toMatchObject({ status: 'error', completed: 0, total: 2 })
  expect(fixture.calls.toasts.at(-1)?.description).toContain('Local/Tools')
  expect(fixture.calls.toasts.at(-1)?.description).not.toContain('@server/')

  // If alpha already connected externally before retryBulk, only beta is retried.
  failNames = new Set()
  fixture.state.items[0].status = 'connected'
  fixture.calls.posts.length = 0
  await fixture.runtime.retryBulk()
  await fixture.drain()
  expect(fixture.calls.posts.map((post) => post.name)).toEqual(['beta'])
  expect(fixture.runtime.state.mcp.bulk?.status).toBe('ready')

  // Read-only server must not fire restoreDesired posts on startup.
  const readonlyFixture = createFixture({
    persistMcp: true,
    items: [{ name: 'alpha', status: 'disabled' }],
  })

  readonlyFixture.state.canWrite = false
  readonlyFixture.backend.desiredMcpStates = { alpha: 'enabled' }
  readonlyFixture.runtime.start()
  await readonlyFixture.drain()
  expect(readonlyFixture.calls.posts).toHaveLength(0)
})

test('settingsUndo survives 10s sidebar fade and supports multi-step undo while moveGroup migrates collapsedGroups', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture

  runtime.start()
  await fixture.drain()
  const scheduler = (globalThis as unknown as { task: { delay: (seconds: number, cb: () => void) => void } }).task
  const delay = scheduler.delay

  scheduler.delay = () => {}

  try {
    runtime.toggleGroupCollapsed('Work')
    runtime.toggleGroupCollapsed('Work/Core')

    Object.assign(backend, { groupUndo: 'tok-1', undoDepth: 2 })
    expect(await runtime.selectGroup('local', 'alpha', 'Work')).toBe(true)
    expect((runtime.state as unknown as { settingsUndo?: string; undoDepth?: number }).settingsUndo).toBe('tok-1')
    expect((runtime.state as unknown as { undoDepth?: number }).undoDepth).toBe(2)

    // Renaming Work -> Team migrates collapsed group keys (even if stored path had extra whitespace/slashes).
    runtime.state.collapsedGroups = ['Work', 'Work / Core']
    fixture.queuePrompt('Team')
    expect(await (runtime as unknown as { renameGroup: (path: string) => Promise<boolean> }).renameGroup('Work')).toBe(
      true,
    )
    expect(runtime.state.collapsedGroups).toEqual(['Team', 'Team/Core'])
  } finally {
    scheduler.delay = delay
  }
})

test('reversing failed MCPs via group switch or preset clears transient failures when persistMcp is off', async () => {
  let failConnect = true
  const fixture = createFixture({
    persistMcp: false,
    items: [
      { name: 'alpha', status: 'disabled' },
      { name: 'beta', status: 'connected' },
    ],
    presets: { AllOff: { alpha: 'disabled', beta: 'disabled' } },
    onRequest: async (method, path) => {
      if (method === 'POST' && path.includes('/alpha/connect') && failConnect)
        return { ok: false, status: 500, json: { message: 'connect failed' } }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  // Fail alpha connect so it sits in failed (status: disabled, transient: enabled, actionErrors.alpha).
  await fixture.runtime.toggleServer(fixture.runtime.state.mcp.items[0])
  await fixture.drain()
  expect(fixture.runtime.state.mcp.transient.get('alpha')).toBe('enabled')
  expect(fixture.runtime.state.mcp.actionErrors.alpha).toBeTruthy()

  // Turning off via group switch clears alpha's failed transient/error even though host is already disabled.
  await fixture.runtime.toggleGroup('Work', [fixture.runtime.state.mcp.items[0]], 'Work')
  await fixture.drain()
  expect(fixture.runtime.state.mcp.transient.has('alpha')).toBe(false)
  expect(fixture.runtime.state.mcp.actionErrors.alpha).toBeUndefined()

  // Repeat failure, then apply preset AllOff; alpha's transient/error must clear.
  failConnect = true
  await fixture.runtime.toggleServer(fixture.runtime.state.mcp.items[0])
  await fixture.drain()
  expect(fixture.runtime.state.mcp.transient.get('alpha')).toBe('enabled')
  fixture.runtime.previewPreset('AllOff')
  await fixture.drain()
  await fixture.runtime.applyPresetPreview()
  await fixture.drain()
  expect(fixture.runtime.state.mcp.transient.has('alpha')).toBe(false)
  expect(fixture.runtime.state.mcp.actionErrors.alpha).toBeUndefined()
})

test('multi-step undo returning prior token does not prematurely fade and server invalidation clears sidebar undo', async () => {
  const fixture = createFixture()
  const { runtime, backend } = fixture

  runtime.start()
  await fixture.drain()
  const scheduler = (globalThis as unknown as { task: { delay: (seconds: number, cb: () => void) => void } }).task
  const delay = scheduler.delay
  const scheduled: { seconds: number; cb: () => void }[] = []

  scheduler.delay = (seconds: number, cb: () => void) => {
    scheduled.push({ seconds, cb })
  }

  try {
    Object.assign(backend, { groupUndo: 'tok-1', undoDepth: 1 })
    await runtime.selectGroup('local', 'alpha', 'Work')
    const edit1Timer = scheduled.find((entry) => entry.seconds >= 9)!

    Object.assign(backend, { groupUndo: 'tok-2', undoDepth: 2 })
    await runtime.selectGroup('local', 'alpha', 'Team')

    // Multi-step undo pops tok-2 and returns tok-1 again; edit1's old fade timer must NOT clear tok-1.
    Object.assign(backend, { groupUndo: 'tok-1', undoDepth: 1 })
    await runtime.undoGroup('tok-2')
    expect(runtime.state.groupUndo).toBe('tok-1')
    scheduled.length = 0
    edit1Timer.cb()
    for (const frame of scheduled) frame.cb()
    expect(runtime.state.groupUndo).toBe('tok-1')

    // Legacy v2.2.0 server reload omitting groupUndo preserves undo tokens.
    delete (backend as Record<string, unknown>).groupUndo
    delete (backend as Record<string, unknown>).undoDepth
    await runtime.reloadPreferences()
    expect(runtime.state.groupUndo).toBe('tok-1')
    expect((runtime.state as unknown as { settingsUndo?: string }).settingsUndo).toBe('tok-1')

    // Current server reload with a newer token updates settingsUndo and clears stale compact groupUndo.
    Object.assign(backend, { groupUndo: 'tok-3', undoDepth: 2 })
    await runtime.reloadPreferences()
    expect(runtime.state.groupUndo).toBeUndefined()
    expect((runtime.state as unknown as { settingsUndo?: string }).settingsUndo).toBe('tok-3')
    expect((runtime.state as unknown as { undoDepth?: number }).undoDepth).toBe(2)

    // Current server reload with groupUndo: null clears both sidebar and settings undo.
    Object.assign(backend, { groupUndo: null, undoDepth: 0 })
    await runtime.reloadPreferences()
    expect(runtime.state.groupUndo).toBeUndefined()
    expect((runtime.state as unknown as { settingsUndo?: string }).settingsUndo).toBeUndefined()
    expect((runtime.state as unknown as { undoDepth?: number }).undoDepth).toBe(0)
  } finally {
    scheduler.delay = delay
  }
})

test('dismissed native config save updates original for follow-up queued edit and boot retries 503', async () => {
  let configAttempts = 0
  const firstSaveGate = deferred()
  let saveCount = 0
  const fixture = createFixture({
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source: '/synthetic/work/opencode.jsonc',
        editable: true,
        fields: { disabled: false, pool: false },
      },
    ],
    onRequest: async (method, path) => {
      if (method !== 'GET' || path !== '/api/config') return

      configAttempts += 1

      if (configAttempts === 1) return { ok: false, status: 503, json: { message: 'booting' } }
    },
    onRpc: async (id, method) => {
      if (id !== 'opencode-mcp-deck.native-config' || method !== 'save') return

      saveCount += 1

      if (saveCount === 1) await firstSaveGate.promise
    },
  })

  fixture.runtime.start()
  await new Promise((resolve) => setTimeout(resolve, 150))
  await fixture.drain()
  expect(configAttempts).toBeGreaterThanOrEqual(2)
  expect(fixture.runtime.state.nativeConfig.groups[0].error).toBe('')

  // Make two rapid edits and dismiss before save #1 finishes; save #2 must still succeed without false conflict.
  fixture.runtime.openNativeConfig('local', 'alpha')
  fixture.runtime.updateNativeDraft('disabled', true)
  fixture.runtime.updateNativeDraft('pool', 'on')
  fixture.runtime.closeNativeConfig()
  firstSaveGate.resolve()
  await fixture.drain()
  expect(fixture.state.nativeServers[0].fields).toMatchObject({ disabled: true, pool: true })
  expect(fixture.calls.toasts.some((toast) => toast.variant === 'error')).toBe(false)
})

test('failed group mutation notifies listeners to unfreeze dragDisabled without extra bumps on success', async () => {
  const editGate = deferred()
  let failEdit = true
  const fixture = createFixture({
    onRpc: async (id, method) => {
      if (id !== 'opencode-mcp-deck.preferences' || method !== 'setGroup') return

      await editGate.promise

      if (failEdit) return { ok: false, status: 500, json: { message: 'group save failed' } }
    },
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()

  const pending = runtime.selectGroup('local', 'alpha', 'Work')

  await fixture.waitFor(() => (runtime.state as unknown as { groupMutating: number }).groupMutating === 1, 'mutating')
  // Simulate an unrelated notify (e.g. onDragEnd) while groupMutating === 1.
  runtime.setDragging('mcp-rows')
  runtime.setDragging('')
  const versionWhileFrozen = Number(runtime.version().split(':', 1)[0])

  editGate.resolve()
  expect(await pending).toBe(false)
  expect((runtime.state as unknown as { groupMutating: number }).groupMutating).toBe(0)
  expect(Number(runtime.version().split(':', 1)[0])).toBeGreaterThan(versionWhileFrozen)

  failEdit = false
  const versionBeforeOk = Number(runtime.version().split(':', 1)[0])

  expect(await runtime.selectGroup('local', 'alpha', 'Work')).toBe(true)
  expect(Number(runtime.version().split(':', 1)[0]) - versionBeforeOk).toBe(1)
})

test('native config publishes group.loading, surfaces per-server errors, guards reloading races, and reports unconfirmed saves', async () => {
  let failConfig = false
  let configGate: ReturnType<typeof deferred> | undefined
  let saveGate: ReturnType<typeof deferred> | undefined
  let ignoreSaveWrite = false
  let remainingConfigBumps = 0
  const fixture = createFixture({
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source: '/synthetic/work/opencode.jsonc',
        editable: true,
        fields: { disabled: false, pool: false },
      },
    ],
    onRequest: async (method, path) => {
      if (method !== 'GET' || path !== '/api/config') return

      if (remainingConfigBumps > 0) {
        remainingConfigBumps -= 1
        fixture.signals.configEvent.Fire({ serverId: 'local' })
      }

      if (configGate) {
        const gate = configGate

        configGate = undefined
        await gate.promise
      }

      if (failConfig) return { ok: false, status: 500, json: { message: 'config read 500' } }
    },
    onRpc: async (id, method) => {
      if (id !== 'opencode-mcp-deck.native-config' || method !== 'save') return

      if (saveGate) {
        const gate = saveGate

        saveGate = undefined
        await gate.promise
      }

      if (ignoreSaveWrite) return { ok: true, json: { output: { file: '/synthetic/work/opencode.jsonc' } } }
    },
  })
  const { runtime } = fixture

  runtime.start()
  await fixture.drain()

  // 1) Explicit native reload publishes group.loading === true synchronously before settling.
  const loadGate = deferred()

  configGate = loadGate
  const refreshPromise = runtime.refreshNativeConfig()

  expect((runtime.state.nativeConfig.groups[0] as unknown as { loading?: boolean }).loading).toBe(true)
  loadGate.resolve()
  await refreshPromise
  expect((runtime.state.nativeConfig.groups[0] as unknown as { loading?: boolean }).loading).toBe(false)

  // 2) Load failure surfaces real group.error in verifyFreshNativeDialog and reloadNativeConfig.
  runtime.openNativeConfig('local', 'alpha')
  failConfig = true
  runtime.updateNativeDraft('disabled', true)
  await fixture.drain()
  expect(runtime.state.dialog.nativeConfig.error).toBe('config read 500')

  const reloadFailed = await (runtime as unknown as { reloadNativeConfig: () => Promise<boolean> }).reloadNativeConfig()

  expect(reloadFailed).toBe(false)
  expect(runtime.state.dialog.nativeConfig.error).toBe('config read 500')

  // 3) In-flight apply started before reloadNativeConfig cannot clobber reloaded fields or error,
  //    and draft edits are ignored while dialog.reloading is true.
  failConfig = false
  await runtime.refreshNativeConfig()
  runtime.openNativeConfig('local', 'alpha')
  const blockedSave = deferred()

  saveGate = blockedSave
  runtime.updateNativeDraft('disabled', true)
  await fixture.waitFor(() => saveGate === undefined, 'save in flight')

  const reloadGate = deferred()

  configGate = reloadGate
  fixture.state.nativeServers[0].fields = { disabled: false, pool: true }
  const reloadPromise = (runtime as unknown as { reloadNativeConfig: () => Promise<boolean> }).reloadNativeConfig()

  expect((runtime.state.dialog.nativeConfig as unknown as { reloading?: boolean }).reloading).toBe(true)
  runtime.updateNativeDraft('disabled', false)
  runtime.updateNativeDraft('pool', 'on')
  expect(runtime.state.dialog.nativeConfig.draft?.disabled).toBe(true)
  expect(runtime.state.dialog.nativeConfig.draft?.pool).toBe('off')

  reloadGate.resolve()
  expect(await reloadPromise).toBe(true)
  expect(runtime.state.dialog.nativeConfig.original).toEqual({ disabled: false, pool: true })
  expect(runtime.state.dialog.nativeConfig.draft?.pool).toBe('on')

  blockedSave.resolve()
  await fixture.drain()
  expect(runtime.state.dialog.nativeConfig.original).toEqual({ disabled: false, pool: true })
  expect(runtime.state.dialog.nativeConfig.error).toBe('')

  // 4) Unconfirmed save sets a clear error instead of silently clearing dialog.error,
  //    and config.updated bumps during loadNativeServer skip the 200ms sleep.
  fixture.state.nativeServers[0].fields = { disabled: false, pool: true }
  ignoreSaveWrite = true
  remainingConfigBumps = 30
  const started = Date.now()

  runtime.updateNativeDraft('pool', 'off')
  await fixture.drain()
  remainingConfigBumps = 0
  expect(Date.now() - started).toBeLessThan(1500)
  expect(runtime.state.dialog.nativeConfig.error).toBe('Could not refresh native MCP configuration. Try again.')
})

test('queuePreferencesReload preserves startup retries, retryBulk honors updated desiredMcpStates, preset clears failed disconnect_failed, and Servers.Changed skips offline errored servers', async () => {
  // 1) queuePreferencesReload must not cancel startup retry loop while !state.prefs && state.prefsLoading.
  const startupFixture = createFixture({ preferencesFailures: 2 })

  startupFixture.backend.desiredMcpStates = { alpha: 'disabled' }
  startupFixture.runtime.start()
  startupFixture.signals.groupEvent.Fire({ serverId: 'local' })
  await startupFixture.drain()
  expect(startupFixture.runtime.state.prefs).toBeDefined()
  expect(startupFixture.runtime.state.prefsError).toBe('')
  expect(startupFixture.calls.posts.map((post) => `${post.name}:${post.action}`)).toEqual(['alpha:disconnect'])

  // 2) retryBulk checks updated desiredMcpStates when persistMcp is true.
  let failConnect = true
  const bulkFixture = createFixture({
    persistMcp: true,
    items: [
      { name: 'alpha', status: 'disabled' },
      { name: 'beta', status: 'disabled' },
    ],
    onRequest: async (method, path) => {
      if (method === 'POST' && path.endsWith('/connect') && failConnect)
        return { ok: false, status: 500, json: { message: 'boom' } }
    },
  })

  bulkFixture.runtime.start()
  await bulkFixture.drain()
  await bulkFixture.runtime.toggleGroup('Local', bulkFixture.runtime.state.mcp.items, 'Local')
  await bulkFixture.drain()
  expect(bulkFixture.runtime.state.mcp.bulk?.status).toBe('error')

  // Another client flips alpha back to disabled before retryBulk runs.
  failConnect = false
  bulkFixture.backend.desiredMcpStates.alpha = 'disabled'
  bulkFixture.calls.posts.length = 0
  await bulkFixture.runtime.retryBulk()
  await bulkFixture.drain()
  expect(bulkFixture.calls.posts.map((post) => post.name)).toEqual(['beta'])

  // 3) applyPresetPreview clears stale disconnect_failed transient on host-failed server when preset requests enabled.
  const presetFixture = createFixture({
    persistMcp: false,
    items: [{ name: 'alpha', status: 'failed' }],
    presets: { EnableAll: { alpha: 'enabled' } },
    onRequest: async (method, path) => {
      if (method === 'POST' && path.includes('/alpha/disconnect'))
        return { ok: false, status: 500, json: { message: 'disconnect failed' } }
    },
  })

  presetFixture.runtime.start()
  await presetFixture.drain()
  await presetFixture.runtime.toggleServer(presetFixture.runtime.state.mcp.items[0])
  await presetFixture.drain()
  expect(presetFixture.runtime.state.mcp.transient.get('alpha')).toBe('disabled')
  expect(presetFixture.runtime.state.mcp.actionErrors.alpha).toBeTruthy()

  presetFixture.runtime.previewPreset('EnableAll')
  await presetFixture.drain()
  await presetFixture.runtime.applyPresetPreview()
  await presetFixture.drain()
  expect(presetFixture.runtime.state.mcp.transient.has('alpha')).toBe(false)
  expect(presetFixture.runtime.state.mcp.actionErrors.alpha).toBeUndefined()

  // 4) Servers.Changed skips offline errored servers until they transition to ready.
  let failPeerConfig = true
  const serverList = [
    { key: 'local', name: 'Local', isLocal: true, current: true, state: 'ready' },
    { key: 'peer', name: 'Peer', isLocal: false, state: 'failed' },
  ]
  const serversFixture = createFixture({
    servers: serverList,
    onRequest: async (method, path, _body, requestOptions) => {
      const key = (requestOptions as { server?: string } | undefined)?.server

      if (method === 'GET' && path === '/api/config' && key === 'peer' && failPeerConfig)
        return { ok: false, status: 500, json: { message: 'peer offline' } }
    },
  })

  serversFixture.runtime.start()
  await serversFixture.drain()
  expect(serversFixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'peer')?.error).toBe(
    'peer offline',
  )

  serversFixture.calls.requests.length = 0
  serversFixture.signals.serversChanged.Fire()
  await serversFixture.drain()
  expect(
    serversFixture.calls.requests.filter(
      (req) => req.path === '/api/config' && (req.options as { server?: string })?.server === 'peer',
    ),
  ).toHaveLength(0)

  failPeerConfig = false
  serverList[1].state = 'ready'
  serversFixture.signals.serversChanged.Fire()
  await serversFixture.drain()
  expect(serversFixture.runtime.state.nativeConfig.groups.find((group) => group.key === 'peer')?.error).toBe('')
})

test('Desktop Settings native MCP groups hide Deck-owned internal deck transport while keeping user-owned deck', async () => {
  const owned = createFixture({
    items: [
      { name: 'alpha', status: { status: 'connected' } },
      { name: 'deck', status: { status: 'connected' } },
    ],
    onRpc: async (id, method) => {
      if (id !== 'opencode-mcp-deck.native-config' || method !== 'state') return

      return {
        ok: true,
        status: 200,
        json: {
          output: JSON.stringify({
            servers: [
              {
                name: 'alpha',
                type: 'local',
                source: '/synthetic/work/opencode.jsonc',
                scope: 'global',
                editable: true,
                fields: {},
                explicitFields: {},
              },
            ],
            warnings: [],
            ownsDeck: true,
          }),
        },
      }
    },
  })

  owned.runtime.start()
  await owned.drain()
  expect(owned.runtime.state.nativeConfig.groups[0].servers.map((server: { name: string }) => server.name)).toEqual([
    'alpha',
  ])

  const external = createFixture({
    items: [
      { name: 'alpha', status: { status: 'connected' } },
      { name: 'deck', status: { status: 'connected' } },
    ],
  })

  external.runtime.start()
  await external.drain()
  expect(external.runtime.state.nativeConfig.groups[0].servers.map((server: { name: string }) => server.name)).toEqual([
    'alpha',
    'deck',
  ])
})

test('quiet preferences reload and native config reload retry OpenCode 400 rpc.unavailable without false toasts, while non-unavailable 400 fails immediately', async () => {
  let prefsReloadFailures = 0
  let prefsReloadCalls = 0
  let nativeReloadFailures = 0
  let nativeReloadCalls = 0
  let validationCalls = 0
  let mode: 'idle' | 'unavailable' | 'invalid_input' = 'idle'
  const fixture = createFixture({
    nativeServers: [
      {
        name: 'alpha',
        type: 'local',
        source: '/synthetic/work/opencode.jsonc',
        editable: true,
        fields: { disabled: false },
      },
    ],
    onRpc: async (id, method) => {
      if (id === 'opencode-mcp-deck.preferences' && method === 'state') {
        if (mode === 'unavailable') {
          prefsReloadCalls += 1

          if (prefsReloadFailures < 2) {
            prefsReloadFailures += 1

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
        } else if (mode === 'invalid_input') {
          validationCalls += 1

          return {
            ok: false,
            status: 400,
            json: {
              _tag: 'RpcError',
              type: 'rpc.invalid_input',
              message: 'Invalid preferences request',
            },
          }
        }
      }

      if (id === 'opencode-mcp-deck.native-config' && method === 'state' && mode === 'unavailable') {
        nativeReloadCalls += 1

        if (nativeReloadFailures < 2) {
          nativeReloadFailures += 1

          return {
            ok: false,
            status: 400,
            json: {
              _tag: 'RpcError',
              type: 'rpc.unavailable',
              message: 'RPC is unavailable: opencode-mcp-deck.native-config',
            },
          }
        }
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()
  expect(fixture.runtime.state.prefs).toBeTruthy()
  expect(fixture.runtime.state.nativeConfig.groups[0].error).toBe('')

  // Simulate plugin hot reload / location eviction wakeup returning HTTP 400 rpc.unavailable after already loaded.
  mode = 'unavailable'
  const [prefsOk, nativeOk] = await Promise.all([
    fixture.runtime.reloadPreferences({ quiet: true }),
    fixture.runtime.loadNativeConfig(true),
  ])

  expect(prefsOk).toBe(true)
  expect(nativeOk).toBe(true)
  expect(prefsReloadCalls).toBe(3)
  expect(nativeReloadCalls).toBe(3)
  expect(fixture.runtime.state.nativeConfig.groups[0].error).toBe('')
  expect(fixture.calls.toasts.filter((toast) => toast.variant === 'error')).toHaveLength(0)

  // Genuine HTTP 400 validation errors must NOT retry and must still surface to the user.
  mode = 'invalid_input'
  const invalidOk = await fixture.runtime.reloadPreferences({ quiet: true })

  expect(invalidOk).toBe(false)
  expect(validationCalls).toBe(1)
  expect(fixture.calls.toasts.filter((toast) => toast.variant === 'error')).toHaveLength(1)
  expect(fixture.calls.toasts.at(-1)?.description).toContain('Invalid preferences request')
})

test('GUI separates transport keys from canonical serverId across panel, settings, organization and native config', async () => {
  const transportKey = 'ssh:mac-random-uuid'
  const canonicalId = 'srv:3b7422de-a5bc-4215-8321-84200edc93f4'
  const setGroupCalls: Record<string, unknown>[] = []
  const fixture = createFixture({
    servers: [
      { key: 'local', name: 'Mac', isLocal: true, current: false },
      { key: transportKey, name: 'WSL', isLocal: false, current: true },
    ],
    session: { id: 'ses_remote', serverId: transportKey, directory: '/home/dev/repo' },
    items: [{ name: 'browse', status: 'connected' }],
    nativeByServer: {
      local: { entries: [], servers: [] },
      [transportKey]: {
        entries: [],
        servers: [
          {
            name: 'browse',
            type: 'local',
            source: '/home/dev/.config/opencode/opencode.jsonc',
            editable: true,
            fields: { pool: true },
          },
        ],
      },
    },
    onRpc: async (id, method, input, requestOptions) => {
      const serverKey = (requestOptions as { server?: string } | undefined)?.server ?? 'local'

      if (id === 'opencode-mcp-deck.native-config' && method === 'state') {
        const sid = serverKey === transportKey ? canonicalId : 'srv:mac-local'
        const servers = serverKey === transportKey ? fixture.state.nativeByServer[transportKey].servers : []

        return { ok: true, json: { output: JSON.stringify({ serverId: sid, servers, warnings: [] }) } }
      }

      if (id === 'opencode-mcp-deck.preferences' && method === 'state') {
        const sid = serverKey === transportKey ? canonicalId : 'srv:mac-local'

        return {
          ok: true,
          json: {
            output: JSON.stringify({
              ...structuredClone(fixture.backend),
              serverId: sid,
              mcpGroupPaths: ['main'],
              mcpServerGroups: { [JSON.stringify([canonicalId, 'browse'])]: 'main' },
            }),
          },
        }
      }

      if (id === 'opencode-mcp-deck.preferences' && method === 'setGroup') {
        setGroupCalls.push({ ...input, targetServer: serverKey })

        return {
          ok: true,
          json: {
            output: JSON.stringify({
              ...structuredClone(fixture.backend),
              serverId: canonicalId,
              mcpGroupPaths: ['main', 'work'],
              mcpServerGroups: { [String(input.server)]: String(input.group ?? '') },
            }),
          },
        }
      }
    },
  })

  fixture.runtime.start()
  await fixture.drain()

  expect(fixture.runtime.canonicalServerId(transportKey)).toBe(canonicalId)
  expect(fixture.runtime.panelView().buckets.map((bucket: { name: string }) => bucket.name)).toEqual(['main'])
  expect(fixture.runtime.organizationSource()).toMatchObject({ status: 'ready', serverId: canonicalId })

  // Native config editor still addresses the OpenCode server by transportKey.
  fixture.runtime.openNativeConfig(transportKey, 'browse')
  expect(fixture.runtime.state.dialog.nativeConfig.mode).toBe('edit')
  expect(fixture.runtime.state.dialog.nativeConfig.serverKey).toBe(transportKey)

  // Group edits store under canonicalId and route the RPC via transportKey.
  await fixture.runtime.selectGroup(canonicalId, 'browse', 'work')
  expect(setGroupCalls).toHaveLength(1)
  expect(setGroupCalls[0]).toMatchObject({
    targetServer: transportKey,
    server: JSON.stringify([canonicalId, 'browse']),
    legacyServer: transportKey,
    group: 'work',
  })
})

test('read-only legacy layouts project scoped paths, ranks and anchors before a canonical drop', async () => {
  const id = 'srv:stable'
  const oldRoot = '@server/local'
  const root = '@server/srv%3Astable'
  const key = (server: string, name: string) => JSON.stringify([server, name])
  const calls: Record<string, unknown>[] = []
  const fixture = createFixture({
    items: [
      { name: 'alpha', status: 'connected' },
      { name: 'beta', status: 'connected' },
    ],
    onRpc: async (rpc, method, input) => {
      if (method === 'state' && rpc === 'opencode-mcp-deck.native-config')
        return { ok: true, json: { output: JSON.stringify({ serverId: id, servers: [], warnings: [] }) } }

      if (rpc !== 'opencode-mcp-deck.preferences') return

      if (method === 'setGroup') calls.push(input)

      if (method === 'state' || method === 'setGroup')
        return {
          ok: true,
          json: {
            output: JSON.stringify({
              ...fixture.backend,
              serverId: id,
              groupBindings: true,
              legacyLayout: ['local'],
              mcpServerGroups: {
                alpha: 'TUI',
                [key('local', 'alpha')]: `${oldRoot}/Tools`,
                [key('local', 'beta')]: `${oldRoot}/Tools`,
              },
              mcpGroupPaths: [`${oldRoot}/Tools`, `${oldRoot}/Tools/Sub`],
              mcpGroupOrder: { '': [oldRoot], [oldRoot]: ['Tools'] },
              mcpRowOrder: [key('local', 'beta'), key('local', 'alpha')],
              mcpGroupAfterRow: { [`${oldRoot}/Tools/Sub`]: key('local', 'alpha') },
            }),
          },
        }
    },
  })

  fixture.state.canWrite = false
  fixture.runtime.toggleGroupCollapsed(`${oldRoot}/Tools`)
  fixture.runtime.start()
  await fixture.drain()
  const prefs = fixture.runtime.state.prefs!

  expect(prefs.mcpServerGroups).toEqual({
    alpha: 'TUI',
    [key(id, 'alpha')]: `${root}/Tools`,
    [key(id, 'beta')]: `${root}/Tools`,
  })
  expect(prefs.mcpGroupOrder).toEqual({ '': [root], [root]: ['Tools'] })
  expect(prefs.mcpGroupAfterRow).toEqual({ [`${root}/Tools/Sub`]: key(id, 'alpha') })
  expect(fixture.runtime.state.collapsedGroups).toContain(`${root}/Tools`)
  fixture.state.canWrite = true
  expect(await fixture.runtime.dropMcpIntoGroup(key(id, 'beta'), id, `${root}/Tools`, key(id, 'alpha'), 'after')).toBe(
    true,
  )
  expect(calls[0]).toMatchObject({
    server: key(id, 'beta'),
    legacyServer: 'local',
    afterRow: key(id, 'alpha'),
    bindings: JSON.stringify({ local: id }),
  })
  expect(JSON.parse(String(calls[0].order))).toEqual([key(id, 'alpha'), key(id, 'beta')])
})

test('reusing a transport after disconnection discards the old identity, including a legacy downgrade', async () => {
  const transport = 'ssh:reused'
  const servers = [
    { key: 'local', isLocal: true, current: true, name: 'Local', state: 'ready' },
    { key: transport, isLocal: false, current: false, name: 'Remote', state: 'ready' },
  ]
  let id: string | undefined = 'srv:first'
  const fixture = createFixture({
    servers,
    onRpc: async (rpc, method, _input, options) => {
      if (
        rpc === 'opencode-mcp-deck.native-config' &&
        method === 'state' &&
        (options as { server: string })?.server === transport
      )
        return { ok: true, json: { output: JSON.stringify({ serverId: id, servers: [], warnings: [] }) } }
    },
  })

  fixture.runtime.start()
  await fixture.drain()
  expect(fixture.runtime.canonicalServerId(transport)).toBe('srv:first')
  for (const next of ['srv:second', undefined]) {
    servers[1].state = 'offline'
    fixture.signals.serversChanged.Fire()
    await fixture.drain()
    expect(fixture.runtime.canonicalServerId(transport)).toBe(transport)
    id = next
    servers[1].state = 'ready'
    fixture.signals.serversChanged.Fire()
    await fixture.drain()
    expect(fixture.runtime.canonicalServerId(transport)).toBe(next ?? transport)
  }
})

test('inventory retries incomplete responses, visible preference refresh retries unavailable, and permanent failures retain inventory', async () => {
  let reads = 0
  let denied = false
  const f = createFixture({
    onRequest: async (method, path) => {
      if (method !== 'GET' || path !== '/api/mcp') return

      if (denied) return { ok: false, status: 403, json: { message: 'denied' } }

      if (++reads <= 2) return { ok: true, status: 200, json: {} }
    },
  })

  f.runtime.start()
  await f.drain()
  await f.waitFor(() => !f.runtime.state.mcp.loading)
  expect(f.runtime.state.mcp.items).toHaveLength(2)
  expect(f.runtime.state.mcp.error).toBe('')
  f.failPreferences(1)
  expect(await f.runtime.reloadPreferences()).toBe(true)
  denied = true
  await f.runtime.refreshAll()
  expect(f.runtime.state.mcp.items).toHaveLength(2)
  expect(f.runtime.state.mcp.error).toBe('denied')
})

test('startup preferences recover through four transient failures beyond 1500 ms', async () => {
  const f = createFixture({ preferencesFailures: 4 })

  f.runtime.start()
  await f.drain()
  expect(f.runtime.state.prefsLoading).toBe(false)
  expect(f.runtime.state.prefs).toBeTruthy()
  expect(f.runtime.state.prefsError).toBe('')
})

test('self migration retries a replaced location and verifies the new preferences once', async () => {
  let attempts = 0
  let migrated = false
  const fixture = createFixture({
    onRpc: async (id, method) => {
      if (id.endsWith('native-config') && method === 'state')
        return { ok: true, json: { output: JSON.stringify({ serverId: 'srv:mine', servers: [] }) } }

      if (method !== 'groupLayout') return

      if (++attempts === 1) return { ok: false, status: 400, json: { error: { type: 'location.replaced' } } }

      migrated = true
      Object.assign(fixture.backend, { legacyLayout: [] })

      return {
        ok: true,
        json: { output: JSON.stringify({ scoped: true, groups: {}, paths: [], rows: [], order: {} }) },
      }
    },
  })

  Object.assign(fixture.backend, { serverId: 'srv:mine', legacyLayout: ['local'] })
  fixture.runtime.start()
  await fixture.drain()
  expect(migrated).toBe(true)
  expect(attempts).toBe(2)
  expect(fixture.calls.rpc.filter((c) => c.method === 'state' && c.id.endsWith('preferences'))).toHaveLength(2)
})

test('incomplete preference snapshots and transient empty inventory never replace valid data', async () => {
  let faults = 0
  let empty = false
  const f = createFixture({
    onRpc: async (id, method) => {
      if (!(id.endsWith('preferences') && method === 'state' && faults > 0)) {
        return
      }

      faults--

      return { ok: true, json: { output: faults ? '{}' : '{' } }
    },
    onRequest: async (method, path) => {
      if (!(method === 'GET' && path === '/api/mcp' && empty)) {
        return
      }

      empty = false

      return { ok: true, json: { data: [] } }
    },
  })

  f.backend.mcpGroupPaths = ['Work']
  f.runtime.start()
  await f.drain()
  faults = 2
  empty = true
  const refresh = f.runtime.refreshAll()

  await f.waitFor(() => !empty)
  expect(f.runtime.state.mcp.items).toHaveLength(2)
  expect(f.runtime.state.prefs?.mcpGroupPaths).toEqual(['Work'])
  await refresh
  await f.drain()
  expect(faults).toBe(0)
  expect(f.runtime.state.prefs?.mcpGroupPaths).toEqual(['Work'])
  expect(f.runtime.state.mcp.items).toHaveLength(2)
})
