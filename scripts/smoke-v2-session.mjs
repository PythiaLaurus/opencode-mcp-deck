import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const controller = new AbortController()
const timeout = setTimeout(() => controller.abort(), 35_000)
const password = randomBytes(24).toString('base64url')
const credentials = Buffer.from(`opencode:${password}`).toString('base64')
const authorization = `Basic ${credentials}`
const server = spawn(process.argv[2], ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: { ...process.env, OPENCODE_PASSWORD: password, OPENCODE_SERVER_PASSWORD: password },
})
const exited = once(server, 'close')
const lines = createInterface({ input: server.stdout })

async function request(url, path, content) {
  const response = await fetch(new URL(path, url), {
    method: 'POST',
    headers: { authorization, 'content-type': 'application/json' },
    body: JSON.stringify(content),
    signal: controller.signal,
  })
  const value = await response.json()

  return { response, value }
}

try {
  const [line] = await once(lines, 'line', { signal: controller.signal })
  const { url } = JSON.parse(line)

  assert.equal(new URL(url).hostname, '127.0.0.1')
  const workspace = process.env.OPENCODE_V2_SMOKE_WORKSPACE

  assert.ok(workspace, 'The smoke workspace path is required')
  const session = await request(url, '/api/session', { title: 'OpenCode MCP Deck 2.x smoke' })
  const id = session.value.data?.id ?? session.value.id

  assert.ok(session.response.ok && id, JSON.stringify(session.value))

  // The MCP-only fork loads preferences and defaults from its packaged server
  // plugin. Retrying an unavailable RPC proves plugin activation, not just boot.
  let state
  let last = ''

  for (;;) {
    const { response, value } = await request(url, '/api/rpc/opencode-mcp-deck.preferences/state', {
      input: { sessionID: id, scopeKey: workspace, preferenceScope: 'global' },
    })

    last = JSON.stringify(value)

    if (response.ok) {
      const output = value.output

      state = typeof output === 'string' ? JSON.parse(output) : output
      break
    }

    if (value?.type !== 'rpc.unavailable' && response.status < 500)
      assert.fail(`Preferences RPC failed: ${response.status} ${last}`)

    await delay(100, undefined, { signal: controller.signal })
  }

  assert.deepEqual(state.mcpServerGroups, { docs: 'Documentation' })
  assert.deepEqual(state.mcpPresets, { Work: { docs: 'enabled' } })
  assert.equal(state.persistMcp, false)
  assert.ok(Array.isArray(state.mcpGroupPaths), `Unexpected group paths: ${last}`)
  assert.ok(Array.isArray(state.warnings), `Unexpected preferences warnings: ${last}`)

  const mcp = await fetch(new URL(`/api/mcp?location[directory]=${encodeURIComponent(workspace)}`, url), {
    headers: { authorization },
    signal: controller.signal,
  })

  assert.equal(mcp.status, 200)
  const mcpBody = await mcp.json()

  assert.ok(Array.isArray(mcpBody.data))
  console.log(id)
} finally {
  clearTimeout(timeout)
  lines.close()
  server.stdin.end()
  const stop = setTimeout(() => server.kill('SIGTERM'), 5000)

  try {
    await exited
  } finally {
    clearTimeout(stop)
  }
}
