import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'

import { protocol } from '../scripts/mobile/protocol'
import { controller, localApi, sanitize } from '../src/features/mobile/backend'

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

  function createElement() {
    const node = {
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
      querySelectorAll: () => switches,
      getBoundingClientRect: () => ({ height: 100 }),
    }

    return node
  }
  function element(id: string) {
    if (!fields.has(id)) fields.set(id, createElement())

    return fields.get(id)
  }
  let receive!: (event: unknown) => void
  const calls: unknown[] = []
  const parent = {
    postMessage(packet: { method: string; params: unknown }) {
      if (packet.method === 'tools/call') calls.push(packet.params)
    },
  }
  const window = {
    parent,
    addEventListener: (_: string, listener: typeof receive) => {
      receive = listener
    },
  }
  const document = {
    documentElement: {
      dataset,
      style: { setProperty: (key: string, value: string) => styles.set(key, value) },
      toggleAttribute: (key: string, on: boolean) => attributes.set(key, on),
      hasAttribute: (key: string) => attributes.get(key),
    },
    getElementById: element,
    createElement,
    querySelector: element,
  }
  const script = app.slice(app.indexOf('<script>') + 8, app.indexOf('</script>'))

  // Only the checked-in panel script runs here; fixtures arrive later via the bridge.
  // oxlint-disable-next-line sonarjs/code-eval
  runInNewContext(script, {
    window,
    document,
    setTimeout() {},
    clearTimeout() {},
  })
  const reply = (id: number, result: unknown) => receive({ source: parent, data: { jsonrpc: '2.0', id, result } })

  reply(1, {
    hostContext: { locale: 'zh-CN', platform, containerDimensions: { maxHeight } },
    hostCapabilities: { serverTools: {} },
  })

  return { element, reply, styles, dataset, switches, calls }
}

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

test('mobile search stays compact during composition and preserves the query on Done or Enter', () => {
  const { element, dataset } = panel('mobile', 480)
  const search = element('search')

  search.onfocus()
  search.value = '服务'
  search.onkeydown({ key: 'Enter', isComposing: true })
  expect(dataset.editing).toBeDefined()
  search.onkeydown({ key: 'Enter', isComposing: false })
  expect(dataset.editing).toBeUndefined()
  search.onfocus()
  expect(dataset.editing).toBeDefined()
  element('done').onclick()
  expect(dataset.editing).toBeUndefined()
  expect(search.value).toBe('服务')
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
  const state = { now: 0, folder, status: 'disabled', archived: false, duplicate: false, deny: false, stuck: false }
  const attempts: string[] = []
  const writes: string[] = []
  const backend = controller(
    async (path, write) => {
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
          { name: state.duplicate ? 'EXAMPLE' : 'readOnly', status: { status: 'connected' } },
        ],
      }
    },
    folder,
    writable,
    () => state.now,
  )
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

test('expired, stale, archived, ambiguous and unapproved requests fail closed', async () => {
  const cases: Record<string, (s: ReturnType<typeof fixture>['state']) => void> = {
    expired: (s) => {
      s.now = 60_000
    },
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

    if (deny) expect(result.isError).toBe(true)
    else expect(result.structuredContent.verified).toBe(false)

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
  for (const key of ['..', 'other/connect', 'deck', 'DECK']) expect(() => fixture([key])).toThrow()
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

test('Node stdio bundle embeds the sandbox and refuses app reads without a private target', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mcp-deck-stdio-'))

  try {
    const result = await Bun.build({
      entrypoints: ['scripts/mobile/stdio.ts'],
      target: 'node',
      outdir: dir,
      naming: 'deck.mjs',
    })

    expect(result.success).toBe(true)
    const lines = [
      {
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-11-25',
          capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [mime] } } },
        },
      },
      { method: 'notifications/initialized' },
      { id: 2, method: 'resources/read', params: { uri } },
      { id: 3, method: 'tools/call', params: { name: 'inventory', _meta: { 'ai.opencode/sessionID': sid } } },
    ]
      .map((m) => JSON.stringify({ jsonrpc: '2.0', ...m }))
      .join('\n')
    const output = execFileSync(Bun.which('node')!, [join(dir, 'deck.mjs')], {
      cwd: dir,
      encoding: 'utf8',
      input: `${lines}\n`,
      timeout: 4000,
    })
    const replies = output
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))

    expect(replies.map((r) => r.id)).toEqual([1, 2, 3])
    expect(replies[1].result.contents[0].text).toBe(app)
    expect(replies[2].result.isError).toBe(true)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
