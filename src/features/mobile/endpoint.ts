import { randomUUID } from 'node:crypto'
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'

import html from '../../../scripts/mobile/panel.html' with { type: 'text' }
import { protocol } from '../../../scripts/mobile/protocol'
import { panelOwners } from '../sidebar-settings/server/desktop'

import { appController } from './inventory'

import type { Context } from '@opencode/plugin/promise/plugin'

// One unpooled transport per Location. The WebView talks only to OpenCode,
// which supplies the session ID and checks deck_inventory / deck_change.
export function servePanel(host: Context) {
  let stopped = false
  let owner = false
  let negotiated = false
  let registering: Promise<void> | undefined
  let registration: { dispose: () => Promise<void> } | undefined
  const secret = `Bearer ${randomUUID()}`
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

  async function respond(req: IncomingMessage, res: ServerResponse) {
    const fail = (code: number) => {
      res.writeHead(code)
      res.end()
    }

    if (
      stopped ||
      !owner ||
      req.url !== '/mcp' ||
      req.headers.host !== `127.0.0.1:${req.socket.localPort}` ||
      req.headers.origin !== undefined ||
      req.headers.authorization !== secret
    )
      return fail(403)

    if (req.method !== 'POST') return fail(405)

    try {
      req.setEncoding('utf8')
      let raw = ''

      for await (const chunk of req) {
        raw += chunk

        if (raw.length > 1_048_576) return fail(413)
      }
      const packet = JSON.parse(raw)

      if (packet?.jsonrpc !== '2.0') return fail(400)

      if (packet.method === 'initialize') {
        negotiated = false
        handle = handler()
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
    await new Promise<void>((resolve, reject) => {
      transport.once('error', reject)
      transport.listen(0, '127.0.0.1', resolve)
    })
    transport.unref()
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
        headers: { Authorization: secret },
        oauth: false,
        protocol: 'legacy',
        pool: false,
        codemode: false,
      })
    })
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
      const list = await host.mcp.list()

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
