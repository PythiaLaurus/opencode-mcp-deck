import { expect, test } from 'bun:test'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('the built plugin registers its lifecycle and sidebar slots', async () => {
  // @ts-expect-error The package intentionally publishes JavaScript without declarations.
  const entry = await import('../dist/tui.js')
  const plugin = entry.default

  expect(Object.keys(entry)).toEqual(['default'])
  const disposers: (() => void | Promise<void>)[] = []
  const subscriptions: string[] = []
  const rendererSubscriptions: string[] = []
  const registrations: { order: number; slots: Record<string, unknown> }[] = []
  const api = {
    state: { path: { state: '/tmp/opencode-mcp-deck-test' } },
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
    for (let index = disposers.length - 1; index >= 0; index--) await disposers[index]()
  }
})
