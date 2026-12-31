/** @jsxImportSource @opentui/solid */
import { Host } from '@opencode/plugin/host'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContext, createRoot, getOwner, onCleanup, runWithOwner, useContext } from 'solid-js'

import { createOpenCodeV2Api } from '../src/app/opencode-v2/adapter'

import type { Plugin } from '@opencode/plugin/tui'
import type { JSX } from '@opentui/solid'

type Claim = {
  append?: string
  replace?: string
  render: (input: { sessionID: string }) => JSX.Element
}

function hue(color: string) {
  return Object.fromEntries([100, 200, 300, 400, 500, 600, 700, 800, 900].map((step) => [step, color]))
}

function stateful(color: string) {
  return {
    base: color,
    disabled: color,
    pressed: color,
    focused: color,
    selected: color,
    hovered: color,
    state: () => color,
  }
}

const syntax = {
  comment: '#565f89',
  keyword: '#bb9af7',
  function: '#7aa2f7',
  variable: '#c0caf5',
  string: '#9ece6a',
  number: '#ff9e64',
  type: '#7dcfff',
  operator: '#89ddff',
  punctuation: '#a9b1d6',
}
const markdown = {
  text: '#c0caf5',
  heading: '#7aa2f7',
  link: '#7dcfff',
  linkText: '#bb9af7',
  code: '#9ece6a',
  blockQuote: '#a9b1d6',
  emphasis: '#ff9e64',
  strong: '#e0af68',
  horizontalRule: '#565f89',
  listItem: '#7aa2f7',
  listEnumeration: '#7aa2f7',
  image: '#bb9af7',
  imageText: '#c0caf5',
  codeBlock: '#9ece6a',
}
const theme = {
  hue: {
    interactive: hue('#7aa2f7'),
    accent: hue('#ff9e64'),
    neutral: hue('#565f89'),
  },
  categorical: [hue('#9d7cd8')],
  decrease: (color: string) => color,
  text: {
    base: '#c0caf5',
    muted: '#a9b1d6',
    action: {
      primary: stateful('#16161e'),
      secondary: stateful('#c0caf5'),
      destructive: stateful('#f7768e'),
    },
    feedback: {
      error: { base: '#f7768e', muted: '#f7768e' },
      warning: { base: '#e0af68', muted: '#e0af68' },
      success: { base: '#9ece6a', muted: '#9ece6a' },
      info: { base: '#7dcfff', muted: '#7dcfff' },
    },
  },
  background: {
    base: '#1a1b26',
    raised: { base: '#16161e', high: '#292e42', max: '#24283b' },
  },
  border: { base: '#565f89' },
  scrollbar: { base: '#27a1b9' },
  diff: {
    text: { added: '#9ece6a', removed: '#f7768e', context: '#a9b1d6', hunkHeader: '#7aa2f7' },
    background: { added: '#1f3a2b', removed: '#3b2028', context: '#1a1b26' },
    highlight: { added: '#2f5a3b', removed: '#5a3038' },
    lineNumber: { text: '#565f89', background: { added: '#1f3a2b', removed: '#3b2028' } },
  },
  syntax,
  markdown,
}

test('the packaged plugin mounts through the OpenCode 2.x contract', async () => {
  const stateDirectory = await mkdtemp(join(tmpdir(), 'mcp-deck-v2-plugin-'))
  const previousStateHome = process.env.XDG_STATE_HOME

  process.env.XDG_STATE_HOME = stateDirectory
  const loaded = (await Host.load(fileURLToPath(new URL('../dist/tui.js', import.meta.url)))) as {
    default: Plugin.Definition & { tui: unknown }
  }
  const plugin = loaded.default
  const claims: Claim[] = []
  const slotCleanups: string[] = []
  const rendererSubscriptions: string[] = []
  let dialogShows = 0
  const session = {
    id: 'session-v2',
    projectID: 'project',
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: 1, updated: 2 },
    title: 'OpenCode 2 session',
    location: { directory: '/workspace' },
  }
  let context!: Plugin.Context
  const KeymapContext = createContext<boolean>()

  function Harness() {
    const renderer = useRenderer()
    const originalOn = renderer.on.bind(renderer)
    const layers = new Set<() => { commands?: { id?: string; run(): unknown }[] }>()
    const hostOwner = getOwner()

    context = {
      options: {},
      location: { directory: '/workspace' },
      renderer: Object.assign(renderer, {
        on(name: string, listener: (...args: any[]) => void) {
          rendererSubscriptions.push(name)

          return originalOn(name, listener)
        },
      }),
      client: {
        file: { read: async () => new TextEncoder().encode('{}') },
        experimental: {
          mcp: { connect: async () => {}, disconnect: async () => {} },
        },
        mcp: {
          list: async () => ({
            location: { directory: '/workspace' },
            data: [{ name: 'docs', status: { status: 'connected' } }],
          }),
          connect: async () => {},
          disconnect: async () => {},
        },
      },
      data: {
        on: () => () => {},
        listen: () => () => {},
        session: {
          list: () => [session],
          get: (sessionID: string) => (sessionID === session.id ? session : undefined),
          status: () => 'idle',
          sync: async () => {},
        },
        location: {
          default: () => ({ directory: '/workspace' }),
          mcp: {
            server: {
              list: () => [{ name: 'docs', status: { status: 'connected' } }],
              sync: async () => {},
              invalidate() {},
            },
          },
        },
      },
      theme,
      themeMode: 'dark',
      markdown: {},
      keymap: {
        layer: (factory: any) => {
          const currentOwner = getOwner()

          createRoot(
            (dispose) => {
              if (!useContext(KeymapContext)) throw new Error('Keymap.Provider is missing')

              layers.add(factory)
              onCleanup(() => layers.delete(factory))

              if (currentOwner) runWithOwner(currentOwner, () => onCleanup(dispose))
            },
            currentOwner ?? hostOwner ?? undefined,
          )
        },
        dispatch: (id: string) => {
          ;[...layers]
            .flatMap((factory) => factory().commands ?? [])
            .find((command) => command.id === id)
            ?.run()
        },
        commands: () => [...layers].flatMap((factory) => factory().commands ?? []),
        pending: () => [],
        active: () => [],
        mode: { current: () => 'base', push: () => () => {} },
      },
      ui: {
        dialog: {
          show: () => {
            dialogShows++
          },
          set: () => {},
          clear: () => {},
          prompt: async () => {},
        },
        toast: { show: () => {} },
        router: {
          current: () => ({ type: 'session', sessionID: session.id }),
          navigate: () => {},
        },
        slot(claim: Claim) {
          claims.push(claim)

          return () => slotCleanups.push(claim.append ?? claim.replace ?? '')
        },
      },
    } as unknown as Plugin.Context

    return <box />
  }

  const bootstrap = await testRender(
    () => (
      <KeymapContext.Provider value={true}>
        <Harness />
      </KeymapContext.Provider>
    ),
    { width: 50, height: 40 },
  )
  let app: Awaited<ReturnType<typeof testRender>> | undefined
  let sidebar: Awaited<ReturnType<typeof testRender>> | undefined

  try {
    await bootstrap.renderOnce()
    const cleanup = await plugin.setup(context)

    expect(plugin.id).toBe('opencode-mcp-deck')
    expect(typeof plugin.tui).toBe('function')
    expect(typeof cleanup).toBe('function')

    if (!cleanup) throw new Error('OpenCode 2 setup did not return cleanup')

    expect(claims.map((claim) => claim.append ?? claim.replace)).toEqual(['app', 'sidebar.content'])

    const appClaim = claims.find((claim) => claim.append === 'app')!

    app = await testRender(
      () => <KeymapContext.Provider value={true}>{appClaim.render({ sessionID: session.id })}</KeymapContext.Provider>,
      { width: 50, height: 40 },
    )
    await app.flush()
    dialogShows = 0
    bootstrap.renderer.stdin.emit('data', Buffer.from('\u{1B}[44;5u'))
    await app.renderOnce()
    expect(dialogShows).toBe(1)

    const sidebarClaim = claims.find((claim) => claim.replace === 'sidebar.content')!

    sidebar = await testRender(
      () => (
        <KeymapContext.Provider value={true}>{sidebarClaim.render({ sessionID: session.id })}</KeymapContext.Provider>
      ),
      { width: 50, height: 40 },
    )
    await sidebar.flush()
    await Bun.sleep(20)
    await sidebar.flush()

    const frame = sidebar.captureCharFrame()

    expect(frame).not.toContain('OpenCode 2 session')
    expect(frame).toContain('MCP')
    expect(frame).toContain('Settings')
    expect(frame).not.toMatch(/mcp-picker|mcp-target|External session/iu)
    for (const removed of ['TODO', 'LIMITS', 'SUBAGENTS', 'SKILLS', 'QUICK ACTIONS', 'LSP'])
      expect(frame).not.toContain(removed)
    expect(rendererSubscriptions).toContain('focused_renderable')

    await cleanup()
    expect(slotCleanups).toEqual(['sidebar.content', 'app'])
  } finally {
    if (previousStateHome === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previousStateHome

    sidebar?.renderer.destroy()
    app?.renderer.destroy()
    bootstrap.renderer.destroy()
    await rm(stateDirectory, { recursive: true, force: true })
  }
})

test('OpenCode 2.x adapter tracks routed directory dynamically, isolates disposer failures, and guards ui.dialog.clear', async () => {
  let currentSessionID = 'ses-1'
  let hostClearCalls = 0
  let hostShowClose: (() => void) | undefined
  const sessions: Record<string, { id: string; location: { directory: string; workspaceID?: string } }> = {
    'ses-1': { id: 'ses-1', location: { directory: '/repo-one', workspaceID: 'ws-one' } },
    'ses-2': { id: 'ses-2', location: { directory: '/repo-two', workspaceID: 'ws-two' } },
  }
  const adapter = createOpenCodeV2Api({
    options: {},
    location: { directory: '/repo-one' },
    renderer: { keyInput: { on() {}, off() {} }, currentFocusedRenderable: null },
    client: { mcp: {} },
    data: {
      on: () => () => {},
      session: {
        list: () => Object.values(sessions),
        get: (id: string) => sessions[id],
      },
      location: {
        default: () => ({ directory: '/repo-one' }),
        mcp: { server: { list: () => [], sync: async () => {}, invalidate() {} } },
      },
    },
    theme,
    keymap: {
      layer: () => {},
      commands: () => [],
      dispatch: () => {},
    },
    ui: {
      router: { current: () => ({ type: 'session', sessionID: currentSessionID }) },
      toast: { show() {} },
      dialog: {
        show: (_render: unknown, onClose?: () => void) => {
          hostShowClose = onClose
        },
        set() {},
        clear: () => {
          hostClearCalls += 1
        },
      },
    },
    slots: { claim: () => () => {} },
  } as unknown as Plugin.Context)

  expect(adapter.api.state.path.worktree).toBe('/repo-one')
  expect(adapter.api.state.session.get('ses-2')).toMatchObject({ directory: '/repo-two', workspaceID: 'ws-two' })

  currentSessionID = 'ses-2'
  expect(adapter.api.state.path.worktree).toBe('/repo-two')
  expect(adapter.api.state.path.directory).toBe('/repo-two')

  // ui.dialog.clear must not clobber external dialogs when MCP Deck's dialog is already closed.
  adapter.api.ui.dialog.clear()
  expect(hostClearCalls).toBe(0)
  adapter.api.ui.dialog.replace(() => null)
  expect(adapter.api.ui.dialog.open).toBe(true)
  hostShowClose?.()
  expect(adapter.api.ui.dialog.open).toBe(false)
  adapter.api.ui.dialog.clear()
  expect(hostClearCalls).toBe(0)

  // dispose() runs all remaining disposers even if one throws.
  const order: string[] = []

  adapter.api.lifecycle.onDispose(() => {
    order.push('first')
  })
  adapter.api.lifecycle.onDispose(() => {
    order.push('throwing')
    throw new Error('boom')
  })
  await adapter.dispose()
  expect(order).toEqual(['throwing', 'first'])
})
