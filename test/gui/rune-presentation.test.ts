import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
// oxlint-disable-next-line typescript/no-require-imports
const { watchPresentation } = require('../../gui/presentation.js') as {
  watchPresentation: (ctx: unknown, scheduler: unknown, repeat: unknown) => void
}

test('Desktop sends each visible server only its own current presentation and retries unavailable peers', async () => {
  const peer = { key: 'ssh:work', state: 'ready', name: 'Work' }
  const local = { key: 'local', state: 'ready', name: 'Home' }
  const servers = [
    local,
    peer,
    { key: 'other', state: 'ready', name: 'No plugin' },
    { key: 'https://u:p@host', state: 'ready', name: 'Private' },
  ]
  const tasks: (() => Promise<void>)[] = []
  const calls: unknown[] = []
  let changed!: () => void
  let repeat!: () => void
  let locale = 'en'
  let unavailable = true
  const signal = {
    Connect(callback: () => void) {
      changed = callback
    },
  }
  const services = {
    Servers: { List: () => servers, Changed: signal },
    I18n: { Locale: () => ({ id: locale }), Changed: signal },
    Server: {
      RequestAsync: async (_: string, path: string, _body: unknown, target: { server: string }) => {
        expect(path).toBe('/api/plugin')

        return {
          ok: true,
          json: {
            data:
              target.server === 'other' ? [] : [{ id: 'opencode-mcp-deck.todo-server', state: { status: 'active' } }],
          },
        }
      },
      RpcAsync: async (_: string, method: string, input: unknown, target: { server: string }) => {
        expect(method).toBe('desktopPresentation')
        calls.push([target.server, input])

        if (target.server === peer.key && unavailable) return { ok: false, status: 404 }

        return { ok: true, json: 'true' }
      },
    },
  }

  watchPresentation(
    { GetService: (name: keyof typeof services) => services[name] },
    { spawn: (fn: () => Promise<void>) => tasks.push(fn) },
    (callback: () => void) => {
      repeat = callback
    },
  )
  async function flush() {
    while (tasks.length > 0) await tasks.shift()?.()
  }
  await flush()
  expect(calls).toEqual([
    ['local', { server: 'local', name: 'Home', language: 'en' }],
    [peer.key, { server: peer.key, name: 'Work', language: 'en' }],
  ])
  unavailable = false
  repeat()
  await flush()
  expect(calls).toHaveLength(3)
  changed()
  await flush()
  expect(calls).toHaveLength(3)
  peer.name = 'Renamed'
  changed()
  peer.name = '最新版'
  changed()
  await flush()
  expect(calls.at(-1)).toEqual([peer.key, { server: peer.key, name: '最新版', language: 'en' }])
  peer.state = 'stopped'
  locale = 'zh-CN'
  changed()
  await flush()
  expect(calls.at(-1)).toEqual(['local', { server: 'local', name: 'Home', language: 'zh' }])
  peer.state = 'ready'
  changed()
  await flush()
  expect(calls.at(-1)).toEqual([peer.key, { server: peer.key, name: '最新版', language: 'zh' }])
})
