#!/usr/bin/env node
import { createInterface } from 'node:readline'

const serverName = process.env.SMOKE_MCP_NAME || 'docs'
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

lines.on('line', (line) => {
  const trimmed = line.trim()

  if (!trimmed) return

  let request

  try {
    request = JSON.parse(trimmed)
  } catch {
    return
  }

  const { id, method } = request

  if (method === 'notifications/initialized' || id === undefined) return

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: request.params?.protocolVersion ?? '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: serverName, version: '1.0.0' },
      },
    })

    return
  }

  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} })

    return
  }

  if (method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'smoke_ping',
            description: `Synthetic smoke tool for ${serverName}`,
            inputSchema: { type: 'object', properties: {} },
          },
        ],
      },
    })

    return
  }

  if (method === 'tools/call') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: `ok:${serverName}` }],
      },
    })

    return
  }

  send({
    jsonrpc: '2.0',
    id,
    error: { code: -32_601, message: `Method not found: ${method}` },
  })
})
