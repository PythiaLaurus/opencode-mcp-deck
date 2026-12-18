import { expect, test } from 'bun:test'

import packageJSON from '../package.json' with { type: 'json' }

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('the built plugin registers its lifecycle and sidebar slots', async () => {
  // @ts-expect-error The package intentionally publishes JavaScript without declarations.
  const { default: plugin } = await import('../dist/tui.js')
  const disposers: (() => void | Promise<void>)[] = []
  const subscriptions: string[] = []
  const rendererSubscriptions: string[] = []
  const registrations: { order: number; slots: Record<string, unknown> }[] = []
  const originalFetch = globalThis.fetch

  globalThis.fetch = Object.assign(() => Promise.resolve(Response.json({ version: packageJSON.version })), {
    preconnect() {},
  })
  const api = {
    app: { version: packageJSON.devDependencies['@opencode-ai/plugin'] },
    state: { path: { state: '/tmp/opencode-pretty-sidebar-test' } },
    event: {
      on(name: string) {
        subscriptions.push(name)

        return () => {}
      },
    },
    lifecycle: {
      onDispose(dispose: () => void | Promise<void>) {
        disposers.push(dispose)
      },
    },
    keymap: { registerLayer: () => () => {} },
    renderer: {
      currentFocusedRenderable: null,
      on(name: string) {
        rendererSubscriptions.push(name)
      },
      off() {},
    },
    slots: {
      register(value: (typeof registrations)[number]) {
        registrations.push(value)
      },
    },
  } as unknown as TuiPluginApi

  try {
    await plugin.tui(api, {})

    expect(subscriptions).toEqual(['mcp.tools.changed', 'server.connected'])
    expect(rendererSubscriptions).toEqual(['focused_renderable'])
    expect(registrations.map((registration) => registration.order)).toEqual([100])
    expect(registrations.map((registration) => Object.keys(registration.slots))).toEqual([['app', 'sidebar_content']])
    expect(disposers.length).toBeGreaterThan(0)
  } finally {
    globalThis.fetch = originalFetch
  }
})
