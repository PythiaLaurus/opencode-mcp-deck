import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

// oxlint-disable-next-line import-x-js/extensions -- Node executes this script directly.
import { smokeHostVersion } from './host-versions.mjs'

const root = process.cwd()
const variant = process.env.MCP_DECK_VARIANT ?? 'full'

assert.ok(['full', 'no-gui'].includes(variant))
const full = variant === 'full'
const endpoint = process.env.MCP_DECK_HOST_ENDPOINT ?? 'latest'
const hostVersion = smokeHostVersion('v2', endpoint)
// oxlint-disable-next-line sonarjs/publicly-writable-directories -- mkdtemp creates an isolated temporary smoke directory.
const artifacts = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'mcp-deck-rune-smoke-'))
const keepArtifacts = process.env.MCP_DECK_SMOKE_KEEP_ARTIFACTS === '1'

function parseVersion(output) {
  const token = output.trim().split(/\s+/u).at(-1) ?? ''
  const value = token.startsWith('v') ? token.slice(1) : token

  return /^\d+\.\d+\.\d+$/u.test(value) ? value : undefined
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: options.timeout ?? 300_000,
    ...options,
  })

  if (result.error) throw result.error

  if (result.status !== 0)
    throw new Error(`${command} exited ${result.status}\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)

  return result.stdout ?? ''
}

async function resolveBinary() {
  const candidates = [
    process.env.OPENCODE_V2_SMOKE_BIN,
    '/opt/homebrew/opt/opencode-v2/bin/opencode',
    run('sh', ['-c', 'command -v opencode2 || command -v opencode || true']).trim(),
  ].filter(Boolean)

  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['--version'], { encoding: 'utf8' })

    if (result.status === 0 && parseVersion(result.stdout) === hostVersion) return candidate
  }

  const prefix = join(artifacts, 'opencode-cli')

  run('npm', [
    'install',
    '--prefix',
    prefix,
    '--no-package-lock',
    '--no-save',
    '--silent',
    `@opencode/cli@${hostVersion}`,
  ])

  return join(prefix, 'node_modules', '.bin', 'opencode2')
}

let child
let failed = false

try {
  const archives = join(artifacts, 'archives')
  const filenames = run('bun', ['scripts/release/pack.ts', archives]).trim().split(/\s+/u)

  assert.equal(filenames.length, 2)
  const archive = join(archives, filenames[full ? 0 : 1])
  const packedFiles = new Set(
    run('tar', ['-tzf', archive])
      .trim()
      .split('\n')
      .map((name) => name.slice('package/'.length)),
  )

  assert.equal(
    [...packedFiles].some((name) => name.startsWith('gui/')),
    full,
  )
  for (const name of [
    'dist/tui.js',
    'dist/server.js',
    'dist/rpc.js',
    ...(full
      ? [
          'gui/plugin.toml',
          'gui/init.js',
          'gui/panel.js',
          'gui/picker.js',
          'gui/picker-dialog.js',
          'gui/picker-presets.js',
          'gui/runtime-target.js',
          'gui/settings.js',
          'gui/dialogs.js',
          'gui/runtime.js',
          'gui/rpc.js',
          'gui/mcp-logic.js',
          'gui/ui-helpers.js',
          'gui/version.js',
        ]
      : []),
  ]) {
    assert.ok(packedFiles.has(name), `The packed MCP Deck package is missing ${name}; build before packing.`)
  }

  const installed = join(artifacts, 'plugin')

  await mkdir(installed, { recursive: true })
  run('tar', ['-xzf', archive, '-C', installed, '--strip-components=1'])

  const workspace = join(artifacts, 'workspace')

  for (const directory of [
    'bin',
    'cache',
    'config/opencode',
    'data',
    'home',
    'state',
    join('workspace', '.opencode'),
  ]) {
    await mkdir(join(artifacts, directory), { recursive: true })
  }
  const password = randomBytes(24).toString('base64url')
  const credentials = Buffer.from(`opencode:${password}`).toString('base64')
  const authorization = `Basic ${credentials}`

  await writeFile(
    join(artifacts, 'config/opencode/opencode.json'),
    JSON.stringify({
      $schema: 'https://opencode.ai/config.json',
      plugins: [installed],
      policies: [{ action: 'provider.use', resource: '*', effect: 'deny' }],
    }),
  )
  const env = {
    ...process.env,
    HOME: join(artifacts, 'home'),
    XDG_CACHE_HOME: join(artifacts, 'cache'),
    XDG_CONFIG_HOME: join(artifacts, 'config'),
    XDG_DATA_HOME: join(artifacts, 'data'),
    XDG_STATE_HOME: join(artifacts, 'state'),
    OPENCODE_CONFIG_DIR: join(artifacts, 'config/opencode'),
    OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_LSP_DOWNLOAD: 'true',
    OPENCODE_DISABLE_MODELS_FETCH: 'true',
    OPENCODE_PASSWORD: password,
    OPENCODE_SERVER_PASSWORD: password,
    NO_PROXY: '127.0.0.1,localhost',
    NO_COLOR: '1',
  }

  for (const key of [
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_CONTENT',
    'OPENCODE_TUI_CONFIG',
    'OPENCODE_TUI_CONFIG_CONTENT',
    'OPENCODE_CLI_CONFIG',
  ])
    delete env[key]

  const binary = await resolveBinary()
  const version = parseVersion(spawnSync(binary, ['--version'], { encoding: 'utf8' }).stdout)

  assert.equal(version, hostVersion, 'Resolved OpenCode V2 executable has the wrong version')

  child = spawn(
    binary,
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0', '--print-logs', '--log-level', 'warn'],
    {
      cwd: workspace,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  )
  let stderr = ''

  child.stderr.on('data', (data) => {
    stderr += data.toString()
  })
  const lines = createInterface({ input: child.stdout })
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`OpenCode ${hostVersion} did not start\n${stderr}`)), 20_000)

    lines.on('line', (line) => {
      try {
        const value = JSON.parse(line)

        if (value.url) {
          clearTimeout(timer)
          resolve(value.url)
        }
      } catch {
        // Ignore non-JSON log lines while waiting for the server URL.
      }
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      reject(new Error(`OpenCode ${hostVersion} exited ${code}\n${stderr}`))
    })
  })
  const headers = { authorization, 'content-type': 'application/json' }
  const pluginID = 'opencode-mcp-deck.todo-server'

  if (full) {
    let manifest

    for (let attempt = 0; attempt < 50; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 300))
      const response = await fetch(new URL(`/api/plugin/gui?id=${pluginID}`, url), { headers })

      if (response.ok) {
        manifest = await response.json()
        break
      }
    }
    assert.ok(manifest, `The packaged plugin did not expose a Psychoscript GUI manifest\n${stderr}`)
    assert.equal(manifest.data.directory, join(installed, 'gui'))
    assert.equal(manifest.data.manifest, join(installed, 'gui', 'plugin.toml'))

    // Desktop 2.6.6–2.6.7 reads local files directly and requests inline files from a peer.
    if (hostVersion === '2.6.6' || hostVersion === '2.6.7') {
      const response = await fetch(new URL(`/api/plugin/gui?id=${pluginID}&include=files`, url), { headers })

      assert.equal(response.status, 200)
      const { data } = await response.json()

      assert.equal(data.filesError, undefined)
      const files = new Map(data.files.map(({ path, content }) => [path, content]))

      const guiFiles = [...packedFiles].filter((file) => file.startsWith('gui/'))

      for (const name of guiFiles) {
        assert.equal(files.get(name.slice(4)), await readFile(join(installed, name), 'utf8'), name)
      }
    }
  }

  const rpc = async (method, input) => {
    let last = ''

    for (let attempt = 0; attempt < 40; attempt++) {
      const response = await fetch(new URL(`/api/rpc/opencode-mcp-deck.preferences/${method}`, url), {
        method: 'POST',
        headers,
        body: JSON.stringify({ input }),
      })

      last = await response.text()

      if (response.ok) return JSON.parse(JSON.parse(last).output)

      if (response.status !== 500 && !last.includes('rpc.unavailable')) break

      await new Promise((resolve) => setTimeout(resolve, 300))
    }
    throw new Error(`Preferences RPC ${method} failed:\n${last}\n${stderr}`)
  }
  const scope = { scopeKey: 'global', preferenceScope: 'global' }
  const initial = await rpc('state', scope)

  if (!full) {
    const response = await fetch(new URL(`/api/plugin/gui?id=${pluginID}`, url), { headers })

    assert.equal(response.status, 404, await response.text())
  }

  assert.deepEqual(initial.mcpServerGroups, {})
  assert.equal(initial.persistMcp, true)
  const grouped = await rpc('setGroup', { ...scope, server: 'synthetic-server', group: 'Tools' })

  assert.deepEqual(grouped.mcpServerGroups, { 'synthetic-server': 'Tools' })
  const stored = JSON.parse(
    await readFile(join(artifacts, 'state', 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
  )

  assert.deepEqual(stored.user.mcpServerGroups, { 'synthetic-server': 'Tools' })
  const mcpResponse = await fetch(new URL(`/api/mcp?location[directory]=${encodeURIComponent(workspace)}`, url), {
    headers,
  })

  assert.equal(mcpResponse.status, 200)
  const mcpBody = await mcpResponse.json()

  assert.ok(Array.isArray(mcpBody.data))

  console.log(
    `Packaged OpenCode ${hostVersion} ${variant} archive and preferences smoke passed; plugin=${pluginID}; artifacts=${artifacts}`,
  )
} catch (error) {
  failed = true
  console.error(`MCP Deck Rune smoke failed; artifacts: ${artifacts}`)
  throw error
} finally {
  if (child && !child.killed) {
    child.kill('SIGTERM')
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 2000)

      child.once('close', () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }

  if (!keepArtifacts && !failed) await rm(artifacts, { recursive: true, force: true })
}
