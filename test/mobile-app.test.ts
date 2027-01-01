import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'

import { protocol } from '../scripts/mobile/protocol'
import {
  SessionUnavailableError,
  changeConnection,
  localApi,
  localInventory,
  reviews,
  sanitize,
  switchable,
} from '../src/features/mobile/backend'
import { servePanel } from '../src/features/mobile/endpoint'
import { BoundedLru } from '../src/features/mobile/lru'

const app = readFileSync('scripts/mobile/panel.html', 'utf8')
const folder = resolve('Synthetic + 工作')
const sid = 'ses_mobileFixture'
const uri = 'ui://deck/panel.html'
const mime = 'text/html;profile=mcp-app'

function panel(platform: 'mobile' | 'desktop', maxHeight: number) {
  const fields = new Map<string, any>()
  const styles = new Map<string, string>()
  const attributes = new Map<string, boolean>()
  const dataset: Record<string, string> = {}

  const switches: any[] = []
  let activeElement: any = null

  function createElement() {
    const node: any = {
      dataset: {},
      style: { setProperty() {} },
      value: '',
      children: [] as unknown[],
      append(child: unknown) {
        node.children.push(child)
      },
      replaceChildren() {
        node.children.length = switches.length = 0
      },
      setAttribute(name: string, value: string) {
        if (name === 'role' && value === 'switch') switches.push(node)

        Object.assign(node, { [name]: value })
      },
      focus() {
        activeElement = node
      },
      blur() {
        if (activeElement === node) activeElement = null
      },
      querySelectorAll: () => switches,
      getBoundingClientRect: () => ({ height: 100 }),
    }

    return node
  }
  function element(id: string) {
    if (!fields.has(id)) fields.set(id, createElement())

    return fields.get(id)
  }
  const windowListeners = new Map<string, ((event: unknown) => void)[]>()
  const dispatchWindow = (type: string, event: unknown) => {
    const listeners = windowListeners.get(type) ?? []

    for (const listener of listeners) listener(event)
  }
  const calls: unknown[] = []
  const parent = {
    postMessage(packet: { method: string; params: unknown }) {
      if (packet.method === 'tools/call') calls.push(packet.params)
    },
  }
  const window = {
    parent,
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      const list = windowListeners.get(type) ?? []

      list.push(listener)
      windowListeners.set(type, list)
    },
  }
  const document = {
    get activeElement() {
      return activeElement
    },
    set activeElement(value: unknown) {
      activeElement = value
    },
    documentElement: {
      dataset,
      style: {
        setProperty: (key: string, value: string) => styles.set(key, value),
        removeProperty: (key: string) => styles.delete(key),
      },
      toggleAttribute: (key: string, on: boolean) => attributes.set(key, on),
      hasAttribute: (key: string) => attributes.get(key),
    },
    getElementById: element,
    createElement,
    querySelector: element,
  }
  const script = app.slice(app.indexOf('<script>') + 8, app.indexOf('</script>'))

  const timers: { id: number; fn: () => void; ms: number; cleared: boolean }[] = []
  let timerSeq = 0

  // Only the checked-in panel script runs here; fixtures arrive later via the bridge.
  // oxlint-disable-next-line sonarjs/code-eval
  runInNewContext(script, {
    CSS: { supports: (prop: string, value: string) => prop === 'color' && value.startsWith('#') },
    window,
    document,
    setTimeout(fn: () => void, ms: number) {
      const id = ++timerSeq

      timers.push({ id, fn, ms, cleared: false })

      return id
    },
    clearTimeout(id: number) {
      const entry = timers.find((item) => item.id === id)

      if (entry) entry.cleared = true
    },
  })
  const reply = (id: number, result: unknown) =>
    dispatchWindow('message', { source: parent, data: { jsonrpc: '2.0', id, result } })
  const replyError = (id: number, error: unknown) =>
    dispatchWindow('message', { source: parent, data: { jsonrpc: '2.0', id, error } })

  reply(1, {
    hostContext: { locale: 'zh-CN', platform, containerDimensions: { maxHeight } },
    hostCapabilities: { serverTools: {} },
  })

  const latestTimer = (predicate: (entry: (typeof timers)[number]) => boolean) => {
    let match: (typeof timers)[number] | undefined

    for (const entry of timers) if (predicate(entry)) match = entry

    return match
  }

  const context = (params: unknown) =>
    dispatchWindow('message', {
      source: parent,
      data: { jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params },
    })

  return {
    element,
    reply,
    replyError,
    dispatchWindow,
    styles,
    dataset,
    switches,
    calls,
    timers,
    latestTimer,
    document,
    context,
  }
}

test('mobile search blur exits editing mode and inventory errors trigger bounded visible jittered retries', () => {
  const { element, reply, dataset, calls, timers, document } = panel('mobile', 480)

  // Initial inventory error schedules retry 1 (400..800ms) with visible retry status.
  expect(calls).toEqual([{ name: 'inventory', arguments: {} }])
  reply(2, { isError: true })
  expect(element('message').dataset.key).toBe('retrying')
  expect(element('message').textContent).toBe('正在自动重试… (1/2)')
  const retry1 = timers.find((entry) => !entry.cleared && entry.ms >= 400 && entry.ms <= 800)

  expect(retry1).toBeDefined()
  retry1?.fn()
  expect(calls).toHaveLength(2)
  expect(calls[1]).toEqual({ name: 'inventory', arguments: {} })

  // Second failure schedules retry 2 (1000..1600ms) with visible retry status.
  reply(3, { isError: true })
  expect(element('message').dataset.key).toBe('retrying')
  expect(element('message').textContent).toBe('正在自动重试… (2/2)')
  const retry2 = timers.find((entry) => !entry.cleared && entry.ms >= 1000 && entry.ms <= 1600)

  expect(retry2).toBeDefined()
  retry2?.fn()
  expect(calls).toHaveLength(3)

  reply(4, {
    structuredContent: {
      directory: folder,
      name: 'wsl',
      token: 'one',
      entries: [{ name: 'orbit', depth: 0, status: 'connected', action: 'disconnect' }],
    },
  })

  // Focusing search enters editing mode; tapping outside rows blurs and exits editing mode.
  const search = element('search')

  ;(document as unknown as { activeElement?: unknown }).activeElement = search
  search.onfocus()
  expect(dataset.editing).toBe('')
  // Tapping list container (e.g. search bar itself) must not trap blur in editing mode.
  expect(element('list').onpointerdown).toBeUndefined()
  search.onblur({ relatedTarget: null })
  expect(dataset.editing).toBeUndefined()
})

test('a tap on either switch submits one change directly and keeps the list in place', () => {
  const { element, reply, switches, calls } = panel('mobile', 480)
  const inventory = {
    directory: folder,
    name: 'wsl',
    token: 'one',
    entries: [
      { name: 'wsl', depth: 0, group: 'g0', count: 1, connected: 1, action: 'disconnect' },
      { name: 'orbit', depth: 1, status: 'connected', action: 'disconnect' },
    ],
  }

  reply(2, { structuredContent: inventory })
  switches[0].onclick()
  expect(switches.every((toggle) => toggle.disabled)).toBe(true)
  expect(element('list').hidden).toBe(false)
  switches[1].onclick()
  expect(calls).toHaveLength(2)
  expect(calls[1]).toEqual({ name: 'change', arguments: { group: 'g0', action: 'disconnect', token: 'one' } })
  reply(3, { structuredContent: { ...inventory, token: 'two' } })
  switches[1].onclick()
  expect(calls[2]).toEqual({ name: 'change', arguments: { name: 'orbit', action: 'disconnect', token: 'two' } })
  expect(app).not.toContain('id="confirm"')
})

test('mobile group headings render counts inside a rounded-rectangle badge beside the name', () => {
  const { element, reply } = panel('mobile', 480)

  reply(2, {
    structuredContent: {
      directory: folder,
      name: 'wsl',
      token: 'one',
      entries: [
        { name: 'Tools', depth: 0, group: 'g0', count: 2, connected: 1, action: 'connect', automatic: true },
        { name: 'orbit', depth: 1, status: 'connected', action: 'disconnect' },
      ],
    },
  })
  const [groupRow] = element('rows').children as {
    children: { className?: string; textContent?: string; children: { className?: string; textContent?: string }[] }[]
  }[]
  const [groupButton] = groupRow.children

  expect(groupButton.className).toBe('group')
  expect(groupButton.children.map((child) => ({ text: child.textContent, cls: child.className }))).toEqual([
    { text: 'Tools', cls: '' },
    { text: '2', cls: 'count' },
    { text: '服务器', cls: '' },
  ])
  expect(app).toContain('.group .count')
  expect(app).toContain('border: 1px solid var(--line);')
  expect(app).toContain('border-radius: 5px;')
  expect(app).toContain('font-variant-numeric: tabular-nums;')
})

test('mobile panel recovers from init failure, renders inline retry-failed action, and handles dynamic MCP titles', async () => {
  // 1. Dynamic serverInfo.title appearing on connect does not abort remaining group members.
  const rows: { name: string; title?: string; status: string; action: 'connect' | 'disconnect' }[] = [
    { name: 'alpha', status: 'disabled', action: 'connect' },
    { name: 'beta', status: 'disabled', action: 'connect' },
  ]
  const backend = reviews(folder, async () => ({
    rows: structuredClone(rows),
    server: 'local',
    name: 'Host',
    layout: {},
    revision: 'r1',
    write: async (row) => {
      const target = rows.find((item) => item.name === row.name)!

      target.status = 'connected'
      target.action = 'disconnect'
      target.title = `${row.name} Title`
    },
  }))
  const opened = await backend.list(sid)
  const switched = await backend.change(sid, { token: opened.token, group: opened.entries[0].group, action: 'connect' })

  expect(switched).toMatchObject({ verified: true, completed: 2, total: 2 })

  // 2. Retrying only failed members via `names` succeeds without toggling healthy siblings.
  const retryRows: { name: string; status: string; action: 'connect' | 'disconnect' }[] = [
    { name: 'bad', status: 'disabled', action: 'connect' },
    { name: 'good', status: 'disabled', action: 'connect' },
  ]
  let failBad = true
  const writeNames: string[] = []
  const retryBackend = reviews(folder, async () => ({
    rows: structuredClone(retryRows),
    server: 'local',
    name: 'Host',
    layout: {},
    revision: 'r1',
    write: async (row) => {
      writeNames.push(row.name)

      if (row.name === 'bad' && failBad) throw new Error('transient')

      const target = retryRows.find((item) => item.name === row.name)!

      target.status = 'connected'
      target.action = 'disconnect'
    },
  }))
  const first = await retryBackend.list(sid)
  const partial = await retryBackend.change(sid, {
    token: first.token,
    group: first.entries[0].group,
    action: 'connect',
  })

  expect(partial).toMatchObject({ verified: false, completed: 1, total: 2, failed: ['bad'], failedAction: 'connect' })
  failBad = false
  writeNames.length = 0
  const retried = await retryBackend.change(sid, {
    token: partial.token,
    names: partial.failed,
    action: partial.failedAction,
  })

  expect(retried).toMatchObject({ verified: true, completed: 1, total: 1 })
  expect(writeNames).toEqual(['bad'])

  // 3. Panel inline Retry failed action submits only failed names.
  const { element, reply, calls } = panel('mobile', 480)

  reply(2, {
    structuredContent: {
      directory: folder,
      name: 'Host',
      token: 'tok-partial',
      verified: false,
      completed: 1,
      total: 2,
      failed: ['bad'],
      failedAction: 'connect',
      entries: [
        {
          name: 'Host',
          depth: 0,
          group: 'g0',
          count: 2,
          connected: 1,
          checked: true,
          action: 'disconnect',
          changes: ['good'],
        },
        {
          name: 'bad',
          depth: 1,
          status: 'disabled',
          checked: true,
          result: 'failed',
          action: 'disconnect',
          changes: ['bad'],
        },
        { name: 'good', depth: 1, status: 'connected', checked: true, action: 'disconnect', changes: ['good'] },
      ],
    },
  })
  expect(element('action').hidden).toBe(false)
  element('action').onclick()
  expect(calls.at(-1)).toEqual({
    name: 'change',
    arguments: { names: ['bad'], action: 'connect', token: 'tok-partial' },
  })
})

test('mobile search filters live during composition, omits Done button, and preserves the query on Enter or blur', () => {
  const { element, reply, dataset, document } = panel('mobile', 480)

  expect(app).not.toContain('id="done"')
  reply(2, {
    structuredContent: {
      directory: folder,
      name: 'Host',
      token: 'tok-search',
      entries: [
        { name: 'alpha-service', depth: 0, status: 'connected', action: 'disconnect' },
        { name: 'beta-worker', depth: 0, status: 'disabled', action: 'connect' },
      ],
    },
  })
  const search = element('search')

  document.activeElement = search
  search.onfocus()
  search.oncompositionstart()
  search.value = 'beta'
  // Live filtering runs immediately even while Android/IME composition is active.
  search.oninput({ isComposing: true })
  expect(element('rows').children).toHaveLength(1)
  const [matchedRow] = element('rows').children
  const [matchedCopy] = matchedRow.children
  const [matchedLabel] = matchedCopy.children

  expect(matchedLabel.textContent).toBe('beta-worker')
  // Pressing Enter while composing keeps compact editing mode open.
  search.onkeydown({ key: 'Enter', isComposing: true })
  expect(dataset.editing).toBeDefined()
  search.oncompositionend()
  search.onkeydown({ key: 'Enter', isComposing: false })
  expect(dataset.editing).toBeUndefined()
  expect(search.value).toBe('beta')
  // Re-focusing and blurring outside exits editing mode without clearing query.
  document.activeElement = search
  search.onfocus()
  expect(dataset.editing).toBeDefined()
  document.activeElement = null
  search.onblur({ relatedTarget: null })
  expect(dataset.editing).toBeUndefined()
  expect(search.value).toBe('beta')
})

test('mobile panel omits duplicate banner Refresh button, skips retry on permission denial, and auto-refreshes stale switches without replaying writes', () => {
  const { element, reply, replyError, switches, calls, timers, latestTimer } = panel('mobile', 480)

  expect(app).toContain(".banner[data-active='true']")
  expect(app).toContain('margin-bottom: 8px;')
  reply(2, {
    structuredContent: {
      directory: folder,
      name: 'Host',
      token: 'tok-banner',
      entries: [
        { name: 'alpha', depth: 0, status: 'connected', checked: true, action: 'disconnect', changes: ['alpha'] },
      ],
    },
  })
  expect(element('banner').dataset.active).toBe('')
  expect(element('action').hidden).toBe(true)

  // Stale switch token triggers read-only inventory refresh (never replaying change) and shows a clear notice.
  switches[0].onclick()
  expect(calls.at(-1)).toEqual({
    name: 'change',
    arguments: { name: 'alpha', action: 'disconnect', token: 'tok-banner' },
  })
  reply(3, { isError: true, content: [{ type: 'text', text: 'Refresh required.' }] })
  expect(calls.at(-1)).toEqual({ name: 'inventory', arguments: {} })
  reply(4, {
    structuredContent: {
      directory: folder,
      name: 'Host',
      token: 'tok-fresh',
      entries: [
        { name: 'alpha', depth: 0, status: 'connected', checked: true, action: 'disconnect', changes: ['alpha'] },
      ],
    },
  })
  expect(element('message').dataset.key).toBe('staleRefreshed')
  expect(element('message').dataset.error).toBe('false')
  expect(switches[0].disabled).toBe(false)

  // Exhausting bounded retries on post-init inventory shows error without duplicating header #load refresh.
  element('load').onclick()
  reply(5, { isError: true })
  expect(element('message').dataset.key).toBe('retrying')
  const retry1 = latestTimer((entry) => !entry.cleared && entry.ms >= 400 && entry.ms <= 800)

  retry1?.fn()
  reply(6, { isError: true })
  expect(element('message').dataset.key).toBe('retrying')
  const retry2 = latestTimer((entry) => !entry.cleared && entry.ms >= 1000 && entry.ms <= 1600)

  retry2?.fn()
  reply(7, { isError: true })
  expect(element('message').dataset.key).toBe('unavailable')
  expect(element('message').dataset.error).toBe('true')
  expect(element('banner').dataset.active).toBe('true')
  expect(element('action').hidden).toBe(true)
  expect(element('load').disabled).toBe(false)

  // Explicit host permission denial fails immediately without auto-retrying.
  const timersBeforeDenied = timers.length

  element('load').onclick()
  replyError(8, { code: 403, message: 'Permission denied' })
  expect(element('message').dataset.key).toBe('unavailable')
  expect(timers.slice(timersBeforeDenied).some((entry) => !entry.cleared && entry.ms <= 2000)).toBe(false)
})

test('concurrent same-session inventory reads completing in order all succeed for multi-card sessions', async () => {
  const resolvers: (() => void)[] = []
  let calls = 0
  const backend = reviews(folder, async () => {
    if (calls++ < 3) {
      await new Promise<void>((done) => {
        resolvers.push(done)
      })
    }

    return {
      rows: [{ name: 'alpha', status: 'connected', action: 'disconnect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: 'r1',
      write: async () => {},
    }
  })

  const first = backend.list(sid)
  const second = backend.list(sid)
  const third = backend.list(sid)

  expect(resolvers).toHaveLength(3)
  resolvers[0]()
  const r1 = await first

  resolvers[1]()
  const r2 = await second

  resolvers[2]()
  const r3 = await third

  expect(r1.name).toBe('Host')
  expect(r2.name).toBe('Host')
  expect(r3.name).toBe('Host')
  expect(r3.token).toBeTruthy()
  expect(r3.token).not.toBe(r1.token)
  // Newest card's token works for writes; older superseded tokens fail closed.
  await Promise.resolve(
    expect(backend.change(sid, { token: r1.token, name: 'alpha', action: 'disconnect' })).rejects.toThrow(
      'Refresh required',
    ),
  )
  const changed = await backend.change(sid, { token: r3.token, name: 'alpha', action: 'disconnect' })

  expect(changed.total).toBe(1)
})

test('servePanel isolates MCP session negotiation so non-UI clients cannot clobber an active UI session', async () => {
  let registered: { url: string; headers?: Record<string, string> } | undefined
  const host = {
    location: { directory: folder },
    mcp: {
      async transform(
        fn: (editor: { get: (name: string) => unknown; set: (name: string, config: any) => void }) => void,
      ) {
        fn({
          get: () => {},
          set: (_name, config) => {
            registered = config
          },
        })

        return { async dispose() {} }
      },
      async list() {
        return {
          location: { directory: folder },
          data: [{ name: 'alpha', status: { status: 'connected' } }],
        }
      },
    },
    session: {
      async get({ sessionID }: { sessionID: string }) {
        return { id: sessionID, location: { directory: folder }, time: {} }
      },
    },
    storage: {
      async get() {},
      async set() {},
      async remove() {},
      async scan() {
        return { entries: [] }
      },
    },
  } as any

  const panelEndpoint = servePanel(host)

  try {
    await panelEndpoint.prepare()
    expect(registered).toBeDefined()
    const auth = registered!.headers?.Authorization ?? ''
    const post = async (body: unknown, sessionId?: string) => {
      const response = await fetch(registered!.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: auth,
          ...(sessionId && { 'Mcp-Session-Id': sessionId }),
        },
        body: JSON.stringify(body),
      })

      return {
        status: response.status,
        sessionId: response.headers.get('mcp-session-id'),
        body: response.status === 200 ? await response.json() : undefined,
      }
    }

    // 1. Non-UI client first leaves panel unready and exposes no tools.
    const earlyNonUi = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25', capabilities: {} },
    })

    expect(earlyNonUi.status).toBe(200)
    expect(earlyNonUi.sessionId).toBeTruthy()
    expect(panelEndpoint.ready()).toBe(false)
    expect((await post({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })).body.result.tools).toEqual([])

    // 2. Host negotiates MCP Apps UI capability.
    const uiInit = await post({
      jsonrpc: '2.0',
      id: 3,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [mime] } } },
      },
    })

    expect(uiInit.status).toBe(200)
    expect(uiInit.sessionId).toBeTruthy()
    expect(panelEndpoint.ready()).toBe(true)

    // 3. Burst of non-UI clients (e.g., bridged ACP client) initialize without UI capability.
    let plainSessionId = ''

    for (let i = 0; i < 40; i++) {
      const plainInit = await post({
        jsonrpc: '2.0',
        id: 10 + i,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {} },
      })

      expect(plainInit.status).toBe(200)
      plainSessionId = plainInit.sessionId!
    }

    // Non-UI session gets empty tools and fails closed on resources/read.
    const plainTools = await post({ jsonrpc: '2.0', id: 60, method: 'tools/list', params: {} }, plainSessionId)

    expect(plainTools.body.result.tools).toEqual([])
    const plainRes = await post({ jsonrpc: '2.0', id: 61, method: 'resources/read', params: { uri } }, plainSessionId)

    expect(plainRes.body.error).toBeDefined()

    // Active UI session survives intact (both with its Mcp-Session-Id and without header).
    expect(panelEndpoint.ready()).toBe(true)
    const uiResWithId = await post(
      { jsonrpc: '2.0', id: 62, method: 'resources/read', params: { uri } },
      uiInit.sessionId!,
    )

    expect(uiResWithId.body.result.contents[0].uri).toBe(uri)
    const uiResDefault = await post({ jsonrpc: '2.0', id: 63, method: 'resources/read', params: { uri } })

    expect(uiResDefault.body.result.contents[0].uri).toBe(uri)

    // Unknown Mcp-Session-Id returns 404.
    const missing = await post({ jsonrpc: '2.0', id: 64, method: 'tools/list', params: {} }, 'unknown-session-id')

    expect(missing.status).toBe(404)

    // Terminating a non-UI session via DELETE returns 204 and leaves the active UI session intact.
    const delPlain = await fetch(registered!.url, {
      method: 'DELETE',
      headers: { Authorization: auth, 'Mcp-Session-Id': plainSessionId },
    })

    expect(delPlain.status).toBe(204)
    expect(panelEndpoint.ready()).toBe(true)
    const uiResAfterPlainDel = await post(
      { jsonrpc: '2.0', id: 65, method: 'resources/read', params: { uri } },
      uiInit.sessionId!,
    )

    expect(uiResAfterPlainDel.body.result.contents[0].uri).toBe(uri)

    // Unknown Mcp-Session-Id on DELETE returns 404.
    const delUnknown = await fetch(registered!.url, {
      method: 'DELETE',
      headers: { Authorization: auth, 'Mcp-Session-Id': 'unknown-session-id' },
    })

    expect(delUnknown.status).toBe(404)
  } finally {
    await panelEndpoint.dispose()
  }
})

test('servePanel disposes MCP registration before closing transport so DELETE session termination succeeds cleanly', async () => {
  let registered: { url: string; headers?: Record<string, string> } | undefined
  let deleteStatusDuringDispose = 0
  let uiSessionId = ''
  const host = {
    location: { directory: folder },
    mcp: {
      async transform(
        fn: (editor: { get: (name: string) => unknown; set: (name: string, config: any) => void }) => void,
      ) {
        fn({
          get: () => {},
          set: (_name, config) => {
            registered = config
          },
        })

        return {
          async dispose() {
            const response = await fetch(registered!.url, {
              method: 'DELETE',
              headers: {
                Authorization: registered!.headers?.Authorization ?? '',
                'Mcp-Session-Id': uiSessionId,
              },
            })

            deleteStatusDuringDispose = response.status
          },
        }
      },
      async list() {
        return { location: { directory: folder }, data: [] }
      },
    },
    session: {
      async get({ sessionID }: { sessionID: string }) {
        return { id: sessionID, location: { directory: folder }, time: {} }
      },
    },
    storage: {
      async get() {},
      async set() {},
      async remove() {},
      async scan() {
        return { entries: [] }
      },
    },
  } as any

  const panelEndpoint = servePanel(host)

  await panelEndpoint.prepare()
  const initRes = await fetch(registered!.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: registered!.headers?.Authorization ?? '' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [mime] } } },
      },
    }),
  })

  uiSessionId = initRes.headers.get('mcp-session-id') ?? ''
  expect(uiSessionId).toBeTruthy()
  await panelEndpoint.dispose()
  expect(deleteStatusDuringDispose).toBe(204)
})

test('desktop can reach the host wheel capture height and keeps its search layout', () => {
  const { element, dataset, styles } = panel('desktop', 640)

  expect(styles.get('--panel-height')).toBe('640px')
  element('search').onfocus()
  expect(dataset.editing).toBeUndefined()
})

test('the embedded panel labels search with the current Desktop folder and locale', () => {
  const { element, reply } = panel('mobile', 480)
  const cases = [
    ['zh', 'C:\\Work\\测试\\', '测试'],
    ['en', '/home/example/My $& project/', 'My $& project'],
    ['en', '/', '/'],
    ['zh', '', ''],
  ]

  for (const [index, [language, directory, folderName]] of cases.entries()) {
    if (index) element('load').onclick()

    reply(index + 2, { structuredContent: { language, directory, name: 'Server', token: 'test', entries: [] } })
    const catalog = JSON.parse(readFileSync(`gui/locales/${language}.json`, 'utf8'))
    const expected = folderName
      ? catalog['Search in {{folder}}'].replace('{{folder}}', () => folderName)
      : catalog['Search MCP servers or groups']

    expect(element('search').placeholder).toBe(expected)
    expect(element('search')['aria-label']).toBe(expected)
  }
})

test('pending and unknown statuses stay read-only even with write access', () => {
  for (const status of ['pending', 'unknown']) {
    const [row] = sanitize([{ name: 'orbit', status: { status } }], new Set(['orbit']))

    expect(row.status).toBe(status)
    expect(row.action).toBeUndefined()
  }
})

function fixture(writable = ['example']) {
  const state = { folder, status: 'disabled', archived: false, duplicate: false, deny: false, stuck: false }
  const attempts: string[] = []
  const writes: string[] = []
  const api: ReturnType<typeof localApi> = async (path, write) => {
    attempts.push(path)

    if (path.startsWith('/api/session/'))
      return {
        data: {
          id: path.split('/').at(-1),
          time: state.archived ? { archived: 1 } : {},
          location: { directory: state.folder },
          title: 'PRIVATE',
        },
      }

    if (write) {
      writes.push(path)

      if (state.deny) throw new Error('PRIVATE')

      if (!state.stuck) state.status = path.includes('/connect?') ? 'connected' : 'disabled'

      return null
    }

    return {
      location: { directory: folder },
      data: [
        { name: 'deck', status: { status: 'connected' } },
        { name: 'example', status: { status: state.status, error: 'PRIVATE' }, command: 'PRIVATE' },
        { name: state.duplicate ? 'example' : 'readOnly', status: { status: 'connected' } },
      ],
    }
  }
  const backend = reviews(folder, async (session) => {
    const { rows } = await localInventory(api, folder, session, new Set(writable))

    return {
      rows,
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: (row) => changeConnection(api, folder, row),
    }
  })
  const handler = protocol(app, backend)
  let id = 0

  async function rpc(method: string, params: unknown = {}) {
    const result = (await handler({ jsonrpc: '2.0', id: ++id, method, params })) as {
      result?: any
      error?: { code: number }
    }

    expect(JSON.stringify(result)).not.toContain('PRIVATE')

    return result
  }
  const initialize = (enabled = true) =>
    rpc('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: { extensions: enabled ? { 'io.modelcontextprotocol/ui': { mimeTypes: [mime] } } : {} },
    })
  const call = async (name: string, args: unknown = {}, session = sid) =>
    (await rpc('tools/call', { name, arguments: args, _meta: { 'ai.opencode/sessionID': session } })).result

  return { initialize, call, rpc, state, attempts, writes }
}

test('only the launcher tool has model visibility; reading HTML alone performs no host reads', async () => {
  const { initialize, rpc, call, attempts } = fixture()

  await initialize()
  const { tools } = (await rpc('tools/list')).result

  expect(tools.map((tool: any) => [tool.name, tool._meta.ui.visibility])).toEqual([
    ['open', ['model']],
    ['inventory', ['app']],
    ['change', ['app']],
  ])
  expect(tools[0]._meta.ui.resourceUri).toBe(uri)
  expect((await call('open')).structuredContent).toBeUndefined()
  expect((await call('open', { action: 'connect' })).isError).toBe(true)
  const { contents } = (await rpc('resources/read', { uri })).result

  expect(contents[0]).toMatchObject({ mimeType: mime, text: app, uri })
  expect(app).toContain('ui/notifications/initialized')
  expect(app).not.toMatch(/innerHTML|fetch\(|localStorage|ui\/message|update-model-context/u)
  expect((await rpc('resources/read', { uri: 'ui://other' })).error).toBeDefined()
  expect(attempts).toEqual([])
})

test('without negotiated UI, a second initialize cannot expose any app calls', async () => {
  const { initialize, rpc, call, attempts } = fixture()

  await initialize(false)
  expect((await initialize()).error).toBeDefined()
  expect((await rpc('tools/list')).result.tools.map((tool: any) => tool.name)).toEqual([])
  expect((await call('open')).isError).toBe(true)
  expect((await call('inventory')).isError).toBe(true)
  expect((await call('change')).isError).toBe(true)
  expect((await rpc('resources/read', { uri })).error).toBeDefined()
  expect(attempts).toEqual([])
})

test('host metadata, local approval and a fresh, one-use review gate each runtime change', async () => {
  const { initialize, rpc, call, attempts, writes } = fixture()

  await initialize()
  expect((await rpc('tools/call', { name: 'inventory' })).result.isError).toBe(true)
  expect((await call('inventory', { sessionID: sid })).isError).toBe(true)
  expect((await call('inventory', {}, '../other')).isError).toBe(true)
  expect(attempts).toEqual([])
  const { token, entries } = (await call('inventory')).structuredContent

  expect(
    entries.filter((e: any) => !e.group).map(({ name, status, action }: any) => ({ name, status, action })),
  ).toEqual([
    { name: 'example', status: 'disabled', action: 'connect' },
    { name: 'readOnly', status: 'connected' },
  ])
  const input = { token, name: 'example', action: 'connect' }

  expect((await call('change', input, 'ses_other')).isError).toBe(true)
  expect(writes).toEqual([])
  const [first, replay] = await Promise.all([call('change', input), call('change', input)])

  expect(first.structuredContent.verified).toBe(true)
  expect(replay.isError).toBe(true)
  const back = await call('change', { ...input, token: first.structuredContent.token, action: 'disconnect' })

  expect(back.structuredContent.verified).toBe(true)
  expect(writes).toEqual(
    ['connect', 'disconnect'].map(
      (op) => `/api/experimental/mcp/example/${op}?location[directory]=${encodeURIComponent(folder)}`,
    ),
  )
})

test('stale, archived, ambiguous and unapproved requests fail closed', async () => {
  const cases: Record<string, (s: ReturnType<typeof fixture>['state']) => void> = {
    moved: (s) => {
      s.folder += '2'
    },
    status: (s) => {
      s.status = 'pending'
    },
    archived: (s) => {
      s.archived = true
    },
    duplicate: (s) => {
      s.duplicate = true
    },
    readOnly: () => {},
    deck: () => {},
  }

  for (const [name, change] of Object.entries(cases)) {
    const { initialize, call, state, writes } = fixture()

    await initialize()
    const { token } = (await call('inventory')).structuredContent

    change(state)
    const bad = ['readOnly', 'deck'].includes(name)

    expect(
      (await call('change', { token, name: bad ? name : 'example', action: bad ? 'disconnect' : 'connect' })).isError,
      name,
    ).toBe(true)
    expect(writes).toEqual([])
  }
})

test('rejection and uncertain readback never trigger retries or expose raw errors', async () => {
  for (const deny of [true, false]) {
    const { initialize, call, state, writes } = fixture()

    await initialize()
    const { token } = (await call('inventory')).structuredContent

    state.deny = deny
    state.stuck = true
    const input = { token, name: 'example', action: 'connect' }
    const result = await call('change', input)

    expect(result.structuredContent.verified).toBe(false)
    expect(result.structuredContent.entries.find((row: any) => row.name === 'example')).toMatchObject({
      checked: true,
      action: 'disconnect',
      result: 'failed',
    })
    const reverse = await call('change', {
      token: result.structuredContent.token,
      name: 'example',
      action: 'disconnect',
    })

    expect(reverse.structuredContent.verified).toBe(true)

    expect((await call('change', input)).isError).toBe(true)
    expect(writes).toHaveLength(1)
  }
})

test('local-only API and read-only default reject arbitrary hosts, paths and writes', async () => {
  for (const origin of [
    'http://127.0.0.1:80/other',
    'https://192.0.2.1:80',
    'http://user:secret@127.0.0.1:80',
    'https://example.com',
  ])
    expect(() => localApi({ origin })).toThrow()
  for (const key of ['..', 'other/connect', 'deck', 'DECK']) expect(switchable(key)).toBe(false)
  const { initialize, call, writes } = fixture([])

  await initialize()
  const { entries, token } = (await call('inventory')).structuredContent

  expect(entries.every((row: any) => !row.action)).toBe(true)
  expect((await call('change', { name: 'example', action: 'connect', token })).isError).toBe(true)
  expect(writes).toEqual([])
})

test('wrong UI MIME and unknown tools cannot reach the local host', async () => {
  const { rpc, call, attempts } = fixture()

  await rpc('initialize', {
    capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html'] } } },
  })
  expect((await rpc('tools/list')).result.tools).toHaveLength(0)
  expect((await call('inventory')).isError).toBe(true)
  expect((await call('connect')).isError).toBe(true)
  expect(attempts).toEqual([])
})

test('refresh supersedes previous reviews and changes accept only the reviewed action', async () => {
  const { initialize, call, writes } = fixture()

  await initialize()
  const load = async () => (await call('inventory')).structuredContent.token
  const old = await load()
  const fresh = await load()

  expect(fresh).not.toBe(old)
  expect((await call('change', { name: 'example', action: 'connect', token: old })).isError).toBe(true)
  expect((await call('change', { name: 'example', action: 'disconnect', token: await load() })).isError).toBe(true)
  expect(
    (await call('change', { name: 'example', action: 'connect', token: await load(), directory: folder })).isError,
  ).toBe(true)
  expect(writes).toEqual([])
})

test('an unrelated session cannot evict an unchanged panel and large inventories retain exact names', async () => {
  const { initialize, call } = fixture()

  await initialize()
  const { token } = (await call('inventory')).structuredContent

  for (let i = 0; i < 70; i++) await call('inventory', {}, `ses_other_${i}`)

  const result = await call('change', { token, name: 'example', action: 'connect' })

  expect(result.structuredContent.verified).toBe(true)
  const long = '资料'.repeat(200)
  const servers = Array.from({ length: 1100 }, (_, i) => ({ name: `${long}${i}`, status: { status: 'disabled' } }))

  expect(sanitize(servers, { has: switchable }).at(-1)).toMatchObject({ name: `${long}1099`, action: 'connect' })
})

test('a rejected disconnect stays off and can be reversed without reconnecting a live MCP', async () => {
  const { initialize, call, state, writes } = fixture()

  await initialize()
  state.status = 'connected'
  state.deny = true
  const { token } = (await call('inventory')).structuredContent
  const off = await call('change', { token, name: 'example', action: 'disconnect' })
  const row = off.structuredContent.entries.find((item: any) => item.name === 'example')

  expect(row).toMatchObject({ checked: false, result: 'disconnect_failed', action: 'connect' })
  const on = await call('change', { token: off.structuredContent.token, name: 'example', action: 'connect' })

  expect(on.structuredContent.verified).toBe(true)
  expect(writes).toHaveLength(1)
})

test('the mobile panel keeps the selected position during connection, after failure and on reversal', () => {
  const { element, reply, switches, calls } = panel('mobile', 480)
  const row = { name: 'docs', depth: 0, status: 'disabled', checked: false, action: 'connect', changes: ['docs'] }
  const inventory = { name: 'Host', directory: folder, entries: [row], token: 'one' }
  const text = () =>
    element('rows')
      .children.at(0)
      .children.at(0)
      .children.map((item: any) => item.textContent)

  reply(2, { structuredContent: inventory })
  switches[0].onclick()
  expect(switches[0]['aria-checked']).toBe(true)
  expect(text()).toContain('正在连接')
  reply(3, {
    structuredContent: {
      ...inventory,
      token: 'two',
      verified: false,
      total: 1,
      entries: [{ ...row, checked: true, result: 'failed', action: 'disconnect' }],
    },
  })
  expect(text()).toContain('连接失败')
  expect(switches[0].disabled).toBe(false)
  expect(switches[0]['aria-checked']).toBe(true)
  switches[0].onclick()
  expect(calls.at(-1)).toMatchObject({ arguments: { action: 'disconnect', token: 'two' } })
  reply(4, { structuredContent: { ...inventory, verified: true, token: 'three' } })
  expect(switches[0]['aria-checked']).toBe(false)
  expect(text()).toEqual(['docs'])
  expect(element('message').textContent).toBe('')
  switches[0].onclick()
  reply(5, { isError: true })
  expect(element('list').hidden).toBe(false)
  expect(switches[0].disabled).toBe(true)
  expect(element('load').disabled).toBe(false)
})

test('same-session reversed list completion preserves the newer ticket and rejects stale UI payloads', async () => {
  let releaseFirst!: () => void
  const waitFirst = new Promise<void>((done) => {
    releaseFirst = done
  })
  let callCount = 0
  let status = 'disabled'
  const writes: string[] = []
  const backend = reviews(folder, async () => {
    const current = ++callCount

    if (current === 1) {
      await waitFirst

      return {
        rows: [{ name: 'demo', status: 'failed', action: 'connect' as const }],
        layout: {},
        name: 'Stale',
        server: 'local',
        revision: 'old',
        write: async () => {
          writes.push('stale')
        },
      }
    }

    return {
      rows: [{ name: 'demo', status, action: status === 'connected' ? ('disconnect' as const) : ('connect' as const) }],
      layout: {},
      name: 'Fresh',
      server: 'local',
      revision: 'new',
      write: async (row) => {
        writes.push(`${row.name}:${row.action}`)
        status = row.action === 'connect' ? 'connected' : 'disabled'
      },
    }
  })
  const handler = protocol(app, backend)
  let rpcId = 0
  const rpc = (method: string, params: unknown = {}) =>
    handler({ jsonrpc: '2.0', id: ++rpcId, method, params }) as Promise<{ result?: any }>

  await rpc('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [mime] } } },
  })
  const call = (name: string, args: unknown = {}, session = sid) =>
    rpc('tools/call', { name, arguments: args, _meta: { 'ai.opencode/sessionID': session } }).then((r) => r.result)

  const earlier = call('inventory')
  const latest = await call('inventory')

  expect(latest.isError).toBeUndefined()
  expect(latest.structuredContent.name).toBe('Fresh')

  releaseFirst()
  const stale = await earlier

  // Stale completion fails closed so it cannot replace current UI or overwrite the newer ticket.
  expect(stale.isError).toBe(true)
  expect(stale.structuredContent).toBeUndefined()

  const changed = await call('change', { token: latest.structuredContent.token, name: 'demo', action: 'connect' })

  expect(changed.structuredContent.verified).toBe(true)
  expect(writes).toEqual(['demo:connect'])
  expect(backend.stats().inFlight).toBe(0)
})

test('concurrent refresh cannot interfere with an in-flight write, cross-session grants or transient intent', async () => {
  let releaseWrite!: () => void
  const writeStarted = new Promise<void>((done) => {
    releaseWrite = done
  })
  let finishWrite!: () => void
  const allowWrite = new Promise<void>((done) => {
    finishWrite = done
  })
  let failNext = true
  let status = 'disabled'
  const backend = reviews(folder, async () => ({
    rows: [{ name: 'demo', status, action: status === 'connected' ? ('disconnect' as const) : ('connect' as const) }],
    layout: {},
    name: 'Host',
    server: 'local',
    revision: '',
    write: async () => {
      releaseWrite()
      await allowWrite

      if (failNext) throw new Error('denied')

      status = 'connected'
    },
  }))

  const first = await backend.list(sid)
  const other = await backend.list('ses_other')

  // Cross-session token reuse fails closed without consuming the legitimate owner's ticket.
  await Promise.resolve(
    expect(backend.change('ses_other', { token: first.token, name: 'demo', action: 'connect' })).rejects.toThrow(
      'Refresh required',
    ),
  )

  const pendingChange = backend.change(sid, { token: first.token, name: 'demo', action: 'connect' })

  await writeStarted

  // Concurrent refresh during an active write is rejected and cannot clobber the write or transient intent.
  await Promise.resolve(expect(backend.list(sid)).rejects.toThrow('Refresh required'))
  await Promise.resolve(expect(backend.list('ses_other')).rejects.toThrow('Refresh required'))
  await Promise.resolve(
    expect(backend.change('ses_other', { token: other.token, name: 'demo', action: 'connect' })).rejects.toThrow(
      'Refresh required',
    ),
  )

  finishWrite()
  const failed = await pendingChange

  expect(failed.verified).toBe(false)
  expect(failed.entries.find((row) => row.name === 'demo')).toMatchObject({
    checked: true,
    result: 'failed',
    action: 'disconnect',
  })

  // Concurrent overlapping refreshes preserve transient failure intent rather than dropping it.
  let releaseSlow!: () => void
  const slowWait = new Promise<void>((done) => {
    releaseSlow = done
  })
  let holdNext = true
  const backend2 = reviews(folder, async () => {
    if (holdNext) {
      holdNext = false
      await slowWait
    }

    return {
      rows: [{ name: 'demo', status: 'disabled', action: 'connect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {
        throw new Error('denied')
      },
    }
  })

  holdNext = false
  const initial = await backend2.list(sid)
  const failed2 = await backend2.change(sid, { token: initial.token, name: 'demo', action: 'connect' })

  expect(failed2.entries.find((row) => row.name === 'demo')).toMatchObject({ result: 'failed', checked: true })
  holdNext = true
  const slowRefresh = backend2.list(sid)
  const fastRefresh = await backend2.list(sid)

  expect(fastRefresh.entries.find((row) => row.name === 'demo')).toMatchObject({
    result: 'failed',
    checked: true,
    action: 'disconnect',
  })
  releaseSlow()
  await Promise.resolve(expect(slowRefresh).rejects.toThrow('Stale inventory'))
  // Reversing the failed choice still works with the newer ticket.
  const reversed = await backend2.change(sid, { token: fastRefresh.token, name: 'demo', action: 'disconnect' })

  expect(reversed.verified).toBe(true)
  expect(backend2.stats().transients).toBe(0)
  failNext = false
  expect(failNext).toBe(false)
})

test('empty and read-only inventories retain zero tickets while dead tickets prune without expiring live sessions', async () => {
  const emptyBackend = reviews(folder, async () => ({
    rows: [],
    layout: {},
    name: 'Host',
    server: 'local',
    revision: '',
    write: async () => {},
  }))

  for (let i = 0; i < 500; i++) {
    const result = await emptyBackend.list(`ses_empty_${i}`)

    expect(result.token).toBe('')
  }

  expect(emptyBackend.stats()).toMatchObject({ tickets: 0, highWaterTickets: 0, transients: 0, inFlight: 0 })

  const readOnlyBackend = reviews(folder, async () => ({
    rows: [{ name: 'readonly', status: 'connected' }],
    layout: {},
    name: 'Host',
    server: 'local',
    revision: '',
  }))

  for (let i = 0; i < 500; i++) {
    const result = await readOnlyBackend.list(`ses_ro_${i}`)

    expect(result.token).toBe('')
  }

  expect(readOnlyBackend.stats()).toMatchObject({ tickets: 0, highWaterTickets: 0, transients: 0, inFlight: 0 })

  // Liveness-checked pruning removes confirmed dead sessions without silently expiring live authorizations.
  const alive = new Set<string>(['ses_live'])
  const pruned = reviews(
    folder,
    async () => ({
      rows: [{ name: 'demo', status: 'disabled', action: 'connect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {},
    }),
    {
      ticketPruneThreshold: 4,
      isAlive: async (session) => alive.has(session),
    },
  )

  const live = await pruned.list('ses_live')

  for (let i = 0; i < 4; i++) await pruned.list(`ses_dead_${i}`)

  // Allow the coalesced background liveness prune to settle.
  await new Promise((done) => setTimeout(done, 20))
  expect(pruned.stats().tickets).toBe(1)

  // A burst of abandoned sessions stays bounded at or below the threshold while keeping live tickets intact.
  for (let i = 0; i < 12; i++) await pruned.list(`ses_burst_${i}`)

  await new Promise((done) => setTimeout(done, 20))
  expect(pruned.stats().tickets).toBeLessThanOrEqual(4)
  const changed = await pruned.change('ses_live', { token: live.token, name: 'demo', action: 'connect' })

  expect(changed.verified).toBe(false)

  // Explicit forget/dispose invalidates in-flight refreshes so forgotten sessions cannot resurrect state.
  let releaseInFlight!: () => void
  const inFlightWait = new Promise<void>((done) => {
    releaseInFlight = done
  })
  const racing = reviews(folder, async () => {
    await inFlightWait

    return {
      rows: [{ name: 'demo', status: 'disabled', action: 'connect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {},
    }
  })

  const pending = racing.list('ses_gone')

  racing.forget('ses_gone')
  releaseInFlight()
  await Promise.resolve(expect(pending).rejects.toThrow('Stale inventory'))
  expect(racing.stats()).toMatchObject({ tickets: 0, transients: 0, inFlight: 0 })

  racing.dispose()
  await Promise.resolve(expect(racing.list('ses_after')).rejects.toThrow('Refresh required'))
})

test('bounded LRU enforces entry and byte budgets with recency promotion and disposal reasons', () => {
  const events: string[] = []
  const cache = new BoundedLru<string, string>({
    max: 3,
    maxSize: 10,
    sizeCalculation: (value) => value.length,
    dispose: (_value, key, reason) => events.push(`${reason}:${key}`),
  })

  expect(cache.set('a', '1234')).toBe(true)
  expect(cache.set('b', '1234')).toBe(true)
  expect(cache.get('a')).toBe('1234')
  // Exceeds maxSize (8 + 4 > 10), so oldest ('b') is evicted while recently-used 'a' remains.
  expect(cache.set('c', '1234')).toBe(true)
  expect(cache.has('b')).toBe(false)
  expect(cache.has('a')).toBe(true)
  // Oversized single entry is rejected and disposed rather than overflowing maxSize.
  expect(cache.set('huge', '12345678901')).toBe(false)
  expect(cache.has('huge')).toBe(false)
  expect(cache.delete('a')).toBe(true)
  cache.clear()
  expect(cache.size).toBe(0)
  expect(cache.calculatedSize).toBe(0)
  expect(events).toEqual(['evict:b', 'evict:huge', 'delete:a', 'clear:c'])
})

test('group changes reuse validated snapshots safely, verify fresh before every write, and preserve partial failure', async () => {
  for (const [size, expectedInspects] of [
    [1, 2],
    [10, 11],
    [50, 51],
  ] as const) {
    const rows = Array.from({ length: size }, (_, i) => ({
      name: `example${i}`,
      action: 'connect' as const,
      status: 'disabled',
    }))
    const log: string[] = []
    const backend = reviews(folder, async (_session, verify) => {
      log.push(verify ? 'verify' : 'read')

      return {
        rows: structuredClone(rows),
        server: 'local',
        name: 'local',
        layout: {},
        revision: '',
        write: async (row) => {
          log.push(`write:${row.name}`)
          Object.assign(
            rows.find((item) => item.name === row.name)!,
            {
              action: 'disconnect',
              status: 'connected',
            },
          )
        },
      }
    })
    const first = await backend.list(sid)

    log.length = 0
    const result = await backend.change(sid, {
      token: first.token,
      action: 'connect',
      group: first.entries[0].group,
    })

    const inspects = log.filter((entry) => entry === 'verify' || entry === 'read')
    const writes = log.filter((entry) => entry.startsWith('write:'))

    expect(result).toMatchObject({ verified: true, completed: size, total: size })
    expect(writes).toHaveLength(size)
    expect(inspects).toHaveLength(expectedInspects)
    // Every write is immediately preceded by a fresh verify=true inspection.
    for (let i = 0; i < log.length; i++) {
      if (log[i].startsWith('write:')) expect(log[i - 1]).toBe('verify')
    }
    expect(log.at(-1)).toBe('read')
  }

  // Mid-group external fingerprint change stops before the next write and reports partial progress.
  const rows = Array.from({ length: 6 }, (_, i) => ({
    name: `svc${i}`,
    action: 'connect' as const,
    status: 'disabled',
  }))
  let revision = 'v1'
  let writes = 0
  let inspects = 0
  const backend = reviews(folder, async () => {
    inspects++

    return {
      rows: structuredClone(rows),
      server: 'local',
      name: 'local',
      layout: {},
      revision,
      write: async (row) => {
        writes++
        Object.assign(
          rows.find((item) => item.name === row.name)!,
          { action: 'disconnect', status: 'connected' },
        )

        if (writes === 2) revision = 'v2'
      },
    }
  })

  const first = await backend.list(sid)

  inspects = 0
  const partial = await backend.change(sid, { token: first.token, action: 'connect', group: first.entries[0].group })

  expect(partial).toMatchObject({ verified: false, completed: 2, total: 6 })
  expect(writes).toBe(2)
  expect(inspects).toBe(3)
})

test('superseded list errors, stale prune results, all-live growth, microtask yield and divergent non-final failures stay safe', async () => {
  // 1. An obsolete list rejecting with a definitive SessionUnavailableError cannot clear a newer ticket or transient intent.
  let releaseObsolete!: () => void
  const obsoleteWait = new Promise<void>((done) => {
    releaseObsolete = done
  })
  let failObsolete = false
  let demoStatus = 'disabled'
  let failWrite = true
  const backend = reviews(folder, async () => {
    if (failObsolete) {
      failObsolete = false
      await obsoleteWait
      throw new SessionUnavailableError('Unavailable session', true)
    }

    return {
      rows: [
        {
          name: 'demo',
          status: demoStatus,
          action: demoStatus === 'connected' ? ('disconnect' as const) : ('connect' as const),
        },
      ],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async (row) => {
        if (failWrite) throw new Error('denied')

        demoStatus = row.action === 'connect' ? 'connected' : 'disabled'
      },
    }
  })

  const start = await backend.list(sid)
  const failed = await backend.change(sid, { token: start.token, name: 'demo', action: 'connect' })

  expect(failed.entries.find((row) => row.name === 'demo')).toMatchObject({ result: 'failed', checked: true })
  failObsolete = true
  const obsoleteList = backend.list(sid)
  const newerList = await backend.list(sid)

  releaseObsolete()
  await Promise.resolve(expect(obsoleteList).rejects.toThrow('Unavailable session'))
  expect(backend.stats()).toMatchObject({ tickets: 1, transients: 1, inFlight: 0 })
  failWrite = false
  const reversed = await backend.change(sid, { token: newerList.token, name: 'demo', action: 'disconnect' })

  expect(reversed.verified).toBe(true)

  // 2. Prune snapshot identity prevents a slow definitive-false probe from deleting a refreshed newer ticket.
  let releaseProbe!: (alive: boolean) => void
  const probeStarted = new Promise<void>((done) => {
    releaseProbe = () => {
      done()
    }
  })
  let finishProbe!: (alive: boolean) => void
  const probeResult = new Promise<boolean>((done) => {
    finishProbe = done
  })
  const racePrune = reviews(
    folder,
    async () => ({
      rows: [{ name: 'demo', status: 'disabled', action: 'connect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {},
    }),
    {
      ticketPruneThreshold: 2,
      isAlive: async (session) => {
        if (session === 'ses_race') {
          releaseProbe(false)

          return probeResult
        }

        return true
      },
    },
  )

  await racePrune.list('ses_race')
  await racePrune.list('ses_keep_1')
  await racePrune.list('ses_keep_2')
  await probeStarted
  const refreshedRace = await racePrune.list('ses_race')

  finishProbe(false)
  await new Promise((done) => setTimeout(done, 20))
  expect(racePrune.stats().tickets).toBe(3)
  const afterRace = await racePrune.change('ses_race', { token: refreshedRace.token, name: 'demo', action: 'connect' })

  expect(afterRace.verified).toBe(false)

  // 3. Sustained all-live growth stays sub-quadratic (bounded batch + geometric backoff) and keeps every live ticket.
  let probeCalls = 0
  const allLive = reviews(
    folder,
    async () => ({
      rows: [{ name: 'demo', status: 'disabled', action: 'connect' as const }],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {},
    }),
    {
      ticketPruneThreshold: 4,
      maxPruneBatch: 8,
      isAlive: async () => {
        probeCalls++

        return true
      },
    },
  )

  const earliest = await allLive.list('ses_live_0')

  for (let i = 1; i < 500; i++) await allLive.list(`ses_live_${i}`)

  await new Promise((done) => setTimeout(done, 20))
  expect(allLive.stats().tickets).toBe(500)
  expect(probeCalls).toBeLessThan(100)
  expect((await allLive.change('ses_live_0', { token: earliest.token, name: 'demo', action: 'connect' })).total).toBe(1)

  // 4. Absent remember does not insert an extra microtask yield between pre-write inspect and the first write.
  const order: string[] = []
  let firstDone = false
  let resolveVerify!: (snapshot: any) => void
  const noYield = reviews(folder, (_session, verify) => {
    const snapshot = {
      rows: [
        {
          name: 'demo',
          status: firstDone ? 'connected' : 'disabled',
          action: firstDone ? ('disconnect' as const) : ('connect' as const),
        },
      ],
      layout: {},
      name: 'Host',
      server: 'local',
      revision: '',
      write: async () => {
        order.push('write')
        firstDone = true
      },
    }

    if (!verify) return Promise.resolve(snapshot)

    return new Promise((done) => {
      resolveVerify = done
      queueMicrotask(() => {
        resolveVerify(snapshot)
        // Queued strictly after resolveVerify enqueues change()'s resumption microtask.
        queueMicrotask(() => order.push('extra-yield'))
      })
    })
  })
  const noYieldFirst = await noYield.list(sid)
  const noYieldResult = await noYield.change(sid, { token: noYieldFirst.token, name: 'demo', action: 'connect' })

  expect(noYieldResult.verified).toBe(true)
  expect(order[0]).toBe('write')
})

test('mobile panel exits data-editing on non-button taps and outside pointerup, restores switch focus, and scales change timeout', () => {
  const { element, reply, dispatchWindow, dataset, switches, latestTimer, document } = panel('mobile', 480)
  const inventory = {
    directory: folder,
    name: 'Host',
    token: 'tok-1',
    entries: [
      {
        name: 'Tools',
        depth: 0,
        group: 'g0',
        count: 3,
        connected: 0,
        checked: false,
        action: 'connect',
        changes: ['a', 'b', 'c'],
      },
      { name: 'a', depth: 1, status: 'disabled', checked: false, action: 'connect', changes: ['a'] },
      { name: 'readonly', depth: 1, status: 'connected', checked: true },
    ],
  }

  reply(2, { structuredContent: inventory })
  const search = element('search')
  const rows = element('rows')

  // 1. Tapping non-button .copy text or disabled switch inside #rows exits data-editing on blur.
  const [, firstRow] = rows.children as { children: unknown[] }[]
  const [copyTarget] = firstRow.children
  const disabledSwitch = switches[2]

  for (const target of [copyTarget, firstRow, disabledSwitch]) {
    document.activeElement = search
    search.onfocus()
    expect(dataset.editing).toBe('')
    rows.onpointerdown({ target })
    document.activeElement = null
    search.onblur({ relatedTarget: null })
    expect(dataset.editing).toBeUndefined()
  }

  // 2. Pressing an enabled switch keeps data-editing until click, and releasing outside without click exits after 150ms.
  document.activeElement = search
  search.onfocus()
  expect(dataset.editing).toBe('')
  rows.onpointerdown({ target: switches[1] })
  document.activeElement = null
  search.onblur({ relatedTarget: null })
  expect(dataset.editing).toBe('')
  dispatchWindow('pointerup', {})
  const clearTimer = latestTimer((entry) => !entry.cleared && entry.ms === 150)

  expect(clearTimer).toBeDefined()
  clearTimer?.fn()
  expect(dataset.editing).toBeUndefined()

  // 3. Pressing an enabled switch and receiving pointercancel after blur exits data-editing cleanly.
  document.activeElement = search
  search.onfocus()
  rows.onpointerdown({ target: switches[1] })
  document.activeElement = null
  search.onblur({ relatedTarget: null })
  expect(dataset.editing).toBe('')
  dispatchWindow('pointercancel', {})
  expect(dataset.editing).toBeUndefined()

  // 4. Toggling a focused switch restores keyboard focus once the response re-enables switches, and scales timeout budget.
  switches[0].focus()
  expect(document.activeElement).toBe(switches[0])
  switches[0].onclick()
  // Simulate browser dropping activeElement when switches are disabled while change is in flight.
  document.activeElement = null
  const changeTimer = latestTimer((entry) => !entry.cleared && entry.ms >= 90_000)

  expect(changeTimer?.ms).toBe(3 * 65_000)
  reply(3, { structuredContent: { ...inventory, token: 'tok-2' } })
  expect(document.activeElement).toBe(switches[0])
  expect(switches[0].disabled).toBe(false)
})

test('mobile backend reports all skipped unattempted siblings in failed on early break so retry-failed recovers them', async () => {
  // 1. Mid-group external fingerprint change populates failed with every skipped sibling.
  const rows = Array.from({ length: 4 }, (_, i) => ({
    name: `svc${i}`,
    action: 'connect' as const,
    status: 'disabled',
  }))
  let revision = 'v1'
  let writes = 0
  const fpBackend = reviews(folder, async () => ({
    rows: structuredClone(rows),
    server: 'local',
    name: 'Host',
    layout: {},
    revision,
    write: async (row) => {
      writes++
      Object.assign(
        rows.find((item) => item.name === row.name)!,
        { action: 'disconnect', status: 'connected' },
      )

      if (writes === 1) revision = 'v2'
    },
  }))
  const opened = await fpBackend.list(sid)
  const partial = await fpBackend.change(sid, {
    token: opened.token,
    group: opened.entries[0].group,
    action: 'connect',
  })

  expect(partial).toMatchObject({
    verified: false,
    completed: 1,
    total: 4,
    failed: ['svc1', 'svc2', 'svc3'],
    failedAction: 'connect',
  })

  const retried = await fpBackend.change(sid, {
    token: partial.token,
    names: partial.failed,
    action: partial.failedAction,
  })

  expect(retried).toMatchObject({ verified: true, completed: 3, total: 3 })

  // 2. Divergent non-final readback (!verifiedNext) includes both the failed item and skipped siblings in failed.
  const divRows = [
    { name: 'bad', action: 'connect' as const, status: 'disabled' },
    { name: 'skip1', action: 'connect' as const, status: 'disabled' },
    { name: 'skip2', action: 'connect' as const, status: 'disabled' },
  ]
  let diverge = true
  const divBackend = reviews(folder, async (_session, verify) => {
    if (verify && diverge && writes > 0) throw new Error('diverged')

    return {
      rows: structuredClone(divRows),
      server: 'local',
      name: 'Host',
      layout: {},
      revision: 'r1',
      write: async (row) => {
        writes++

        if (row.name === 'bad' && diverge) throw new Error('connect failed')

        Object.assign(
          divRows.find((item) => item.name === row.name)!,
          { action: 'disconnect', status: 'connected' },
        )
      },
    }
  })

  writes = 0
  const divOpen = await divBackend.list(sid)
  const divPartial = await divBackend.change(sid, {
    token: divOpen.token,
    group: divOpen.entries[0].group,
    action: 'connect',
  })

  expect(divPartial).toMatchObject({
    verified: false,
    completed: 0,
    total: 3,
    failed: ['bad', 'skip1', 'skip2'],
    failedAction: 'connect',
  })
  diverge = false
  const divRetried = await divBackend.change(sid, {
    token: divPartial.token,
    names: divPartial.failed,
    action: divPartial.failedAction,
  })

  expect(divRetried).toMatchObject({ verified: true, completed: 3, total: 3 })
})

test('embedded backgrounds follow the host without inheriting stale or invalid CSS', () => {
  const { context, styles, dataset } = panel('mobile', 480)
  const key = '--color-background-primary'

  context({ theme: 'dark', styles: { variables: { [key]: '#191919' } } })
  expect(dataset.theme).toBe('dark')
  expect(styles.get(key)).toBe('#191919')
  context({ locale: 'en' })
  expect(styles.get(key)).toBe('#191919')
  context({ theme: 'light' })
  expect(styles.has(key)).toBe(false)
  context({ styles: { variables: { [key]: 'url(invalid)' } } })
  expect(styles.has(key)).toBe(false)
  expect(app).toContain('--fallback-bg: #161616')
  expect(app).toMatch(/html,\s*body\s*\{\s*background-color: var\(--color-background-primary/u)
})
