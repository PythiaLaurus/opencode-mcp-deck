import { randomUUID, timingSafeEqual } from 'node:crypto'
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'

import html from '../../../scripts/mobile/panel.html' with { type: 'text' }
import { protocol } from '../../../scripts/mobile/protocol'
import { panelOwners } from '../sidebar-settings/server/desktop'

import { appController } from './inventory'

import type { Context } from '@opencode/plugin/promise/plugin'

function secretsMatch(actual: string | undefined, expected: string) {
  if (typeof actual !== 'string') return false

  const left = Buffer.from(actual, 'utf8')
  const right = Buffer.from(expected, 'utf8')

  if (left.length !== right.length) return false

  return timingSafeEqual(left, right)
}

// One unpooled transport per Location. The WebView talks only to OpenCode,
// which supplies the session ID and checks deck_inventory / deck_change.
export function servePanel(host: Context) {
  let stopped = false
  let owner = false
  let negotiated = false
  let registering: Promise<void> | undefined
  let registration: { dispose: () => Promise<void> } | undefined
  const secret = `Bearer ${randomUUID()}`
  const secretHeader = secret
  const ready = () => !stopped && owner && negotiated
  const backend = appController(host, undefined, undefined, ready)
  const handler = () =>
    protocol(String(html), backend, (enabled) => {
      negotiated = enabled
    })
  let handle = handler()

  const transport = createServer((req, res) => {
    void respond(req, res)
  })

  transport.headersTimeout = 15_000
  transport.requestTimeout = 30_000
  transport.on('error', () => {
    // Keep runtime socket errors from surfacing as unhandled EventEmitter exceptions.
  })

  async function respond(req: IncomingMessage, res: ServerResponse) {
    const fail = (code: number, close = false) => {
      res.writeHead(code, close ? { Connection: 'close' } : undefined)
      res.end()
    }

    if (
      stopped ||
      !owner ||
      req.url !== '/mcp' ||
      req.headers.host !== `127.0.0.1:${req.socket.localPort}` ||
      req.headers.origin !== undefined ||
      !secretsMatch(req.headers.authorization, secretHeader)
    )
      return fail(403)

    if (req.method !== 'POST') return fail(405)

    try {
      req.setEncoding('utf8')
      let raw = ''

      for await (const chunk of req) {
        raw += chunk

        if (raw.length > 1_048_576) {
          fail(413, true)
          req.destroy()

          return
        }
      }
      const packet = JSON.parse(raw)

      if (packet?.jsonrpc !== '2.0') return fail(400)

      if (packet.method === 'initialize' && (typeof packet.id === 'string' || typeof packet.id === 'number')) {
        const nextHandle = handler()
        const response = await nextHandle(packet)

        handle = nextHandle

        if (!response) return fail(202)

        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify(response))

        return
      }

      const response = await handle(packet)

      if (!response) return fail(202)

      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(response))
    } catch {
      fail(400)
    }
  }

  async function register() {
    let listening = false

    try {
      if (!transport.listening) {
        await new Promise<void>((resolve, reject) => {
          const onError = (error: Error) => {
            transport.off('listening', onListening)
            reject(error)
          }
          const onListening = () => {
            transport.off('error', onError)
            resolve()
          }

          transport.once('error', onError)
          transport.once('listening', onListening)
          transport.listen(0, '127.0.0.1')
        })
        listening = true
        transport.unref()
      }

      const address = transport.address()

      if (!address || typeof address === 'string' || stopped) throw new Error('MCP Deck unavailable')

      registration = await host.mcp.transform((editor) => {
        owner = !editor.get('deck')

        panelOwners.delete(host)

        if (!owner || stopped) return

        panelOwners.add(host)

        editor.set('deck', {
          type: 'remote',
          url: `http://127.0.0.1:${address.port}/mcp`,
          headers: { Authorization: secretHeader },
          oauth: false,
          protocol: 'legacy',
          pool: false,
          codemode: false,
        })
      })
    } catch (error) {
      registering = undefined

      if (listening) {
        transport.close()
        transport.closeAllConnections()
      }

      throw error
    }
  }

  // During setup OpenCode stages the transform until the plugin is active.
  // Only check ownership and connection status when the command runs.
  async function prepare() {
    if (stopped) throw new Error('MCP Deck unavailable')

    registering ??= register()
    await registering
  }

  async function start() {
    await prepare()
    for (let i = 0; i < 50 && !stopped; i++) {
      let list: Awaited<ReturnType<Context['mcp']['list']>>

      try {
        list = await host.mcp.list()
      } catch {
        await delay(100)
        continue
      }

      if (!owner) throw new Error('MCP server name “deck” is in use')

      const status = list.data.find((row) => row.name === 'deck')?.status.status

      if (status === 'connected') return

      if (status && status !== 'pending') break

      await delay(100)
    }
    throw new Error('MCP Deck disconnected')
  }

  async function dispose() {
    stopped = true
    panelOwners.delete(host)
    backend.dispose()
    await registering?.catch(() => {})
    transport.close()
    transport.closeAllConnections()
    await registration?.dispose()
  }

  return { prepare, start, ready, owned: () => owner, dispose }
}
