/** @jsxImportSource @opentui/solid */
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { sectionIcon } from '../src/shared/ui'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { JSX } from '@opentui/solid'

type SlotRegistration = {
  order: number
  slots: {
    app?: () => JSX.Element
    sidebar_title?: (context: unknown, props: { session_id: string; title: string }) => JSX.Element
    sidebar_content?: (context: unknown, props: { session_id: string }) => JSX.Element
    sidebar_footer?: (context: unknown, props: { session_id: string }) => JSX.Element
  }
}

const theme = {
  primary: '#7aa2f7',
  secondary: '#bb9af7',
  accent: '#ff9e64',
  error: '#f7768e',
  warning: '#e0af68',
  success: '#9ece6a',
  info: '#7dcfff',
  text: '#c0caf5',
  textMuted: '#a9b1d6',
  selectedListItemText: '#16161e',
  background: '#1a1b26',
  backgroundPanel: '#16161e',
  backgroundElement: '#292e42',
  backgroundMenu: '#24283b',
  border: '#565f89',
  borderActive: '#7aa2f7',
  borderSubtle: '#3b4261',
}

test('the packaged plugin mounts every slot and aborts in-flight work on disposal', async () => {
  // @ts-expect-error The package intentionally publishes JavaScript without declarations.
  const { default: plugin } = await import('../dist/tui.js')
  const stateDirectory = await mkdtemp(join(tmpdir(), 'opencode-mcp-deck-smoke-'))
  const lifecycle = new AbortController()
  const disposers: (() => void | Promise<void>)[] = []
  const requestSignals: AbortSignal[] = []
  const registrations: SlotRegistration[] = []

  function pending(_input: unknown, options?: { signal?: AbortSignal }) {
    const signal = options?.signal

    if (signal) requestSignals.push(signal)

    return new Promise<never>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
    })
  }

  let api!: TuiPluginApi

  function Harness() {
    const renderer = useRenderer()
    const keymap = createDefaultOpenTuiKeymap(renderer)
    const registerLayer = keymap.registerLayer.bind(keymap)

    keymap.registerLayer = (layer) => {
      // OpenCode supplies the mode extension; this fixture uses a raw OpenTUI keymap.
      const copy = { ...layer }

      Reflect.deleteProperty(copy, 'mode')

      return registerLayer(copy)
    }
    const values = new Map<string, unknown>()

    api = {
      renderer,
      keymap,
      keys: { formatBindings: () => {} },
      route: {
        current: { name: 'session', params: { sessionID: 'session' } },
        navigate: () => {},
      },
      state: {
        ready: true,
        path: {
          state: stateDirectory,
          config: stateDirectory,
          worktree: '/workspace',
          directory: '/workspace',
        },
        session: {
          get: () => ({ id: 'session', directory: '/workspace', title: 'Smoke session' }),
          status: () => ({ type: 'idle' }),
        },
        mcp: () => [],
      },
      kv: {
        ready: true,
        get: (key: string) => values.get(key),
        set: (key: string, value: unknown) => values.set(key, value),
      },
      client: {
        mcp: { status: pending },
      },
      event: { on: () => () => {} },
      lifecycle: {
        signal: lifecycle.signal,
        onDispose(dispose: () => void | Promise<void>) {
          disposers.push(dispose)

          return () => {}
        },
      },
      slots: {
        register(value: SlotRegistration) {
          registrations.push(value)

          return 'opencode-mcp-deck'
        },
      },
      theme: { current: theme },
      ui: {
        toast: () => {},
        dialog: { replace: () => {}, setSize: () => {}, clear: () => {} },
      },
    } as unknown as TuiPluginApi

    return <></>
  }

  const bootstrap = await testRender(() => <Harness />, { width: 50, height: 40 })
  let sidebar: Awaited<ReturnType<typeof testRender>> | undefined

  try {
    await bootstrap.renderOnce()
    await plugin.tui(api, {})
    expect(registrations).toHaveLength(1)

    const slots = Object.assign({}, ...registrations.map((registration) => registration.slots))

    sidebar = await testRender(
      () => (
        <box>
          {slots.app?.()}
          {slots.sidebar_content?.({}, { session_id: 'session' })}
        </box>
      ),
      { width: 50, height: 40 },
    )
    await sidebar.flush()
    for (let attempt = 0; attempt < 20 && requestSignals.length === 0; attempt++) {
      await Bun.sleep(10)
      await sidebar.flush()
    }

    const frame = sidebar.captureCharFrame()

    expect(frame).toContain('MCP Deck')
    expect(frame).toContain(`${sectionIcon('mcp')} MCP`)
    expect(frame).toContain('Settings')
    expect(frame).not.toMatch(/mcp-picker|mcp-target|External session/iu)
    for (const removed of ['TODO', 'SKILLS', 'QUICK ACTIONS', 'LSP', 'SUBAGENTS', 'LIMITS'])
      expect(frame).not.toContain(removed)
    expect(requestSignals.length).toBeGreaterThanOrEqual(1)

    lifecycle.abort()
    await Promise.all(disposers.map(async (dispose) => dispose()))
    await Promise.resolve()
    expect(requestSignals.every((signal) => signal.aborted)).toBe(true)
  } finally {
    sidebar?.renderer.destroy()
    bootstrap.renderer.destroy()
    await rm(stateDirectory, { recursive: true, force: true })
  }
})
