import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import manifestInfo from '../../package.json'

import { checkCandidateVersion, packageVersionFor } from './versions'

const destination = process.argv[2]

if (!destination) throw new Error('Usage: bun scripts/release/pack.ts <new-directory>')

const output = resolve(destination)
const staging = join(output, 'staging')

const npm = Bun.which('npm')
const windowsTar = join(process.env.SystemRoot ?? String.raw`C:\Windows`, 'System32', 'tar.exe')
const tar = process.platform === 'win32' && existsSync(windowsTar) ? windowsTar : Bun.which('tar')

assert.ok(npm && tar)
type PackResult = { name: string; filename: string; version: string; files: { path: string }[] }

function pack(cwd: string): PackResult {
  // npm 11 returns an array; npm 12 keys each result by package name.
  const results = JSON.parse(
    execFileSync(npm!, ['pack', '--ignore-scripts', '--pack-destination', output, '--json'], {
      cwd,
      encoding: 'utf8',
      shell: process.platform === 'win32',
    }),
  ) as PackResult[] | Record<string, PackResult>
  const packages = Object.values(results)

  assert.equal(packages.length, 1, 'Expected exactly one npm pack result')
  const [result] = packages

  assert.equal(result.name, 'opencode-mcp-deck')
  assert.equal(result.filename, `${result.name}-${result.version}.tgz`)

  return result
}

checkCandidateVersion(manifestInfo.version, await readFile('CHANGELOG.md', 'utf8'))
const guiVersion = await readFile('gui/version.js', 'utf8')

assert.equal(guiVersion.trim(), `module.exports = '${manifestInfo.version}'`, 'gui/version.js version mismatch')
const [tuiBundle, serverBundle] = await Promise.all([
  readFile('dist/tui.js', 'utf8'),
  readFile('dist/server.js', 'utf8'),
])

assert.ok(
  tuiBundle.includes(JSON.stringify(manifestInfo.version)),
  `dist/tui.js does not contain embedded version ${manifestInfo.version}`,
)
assert.ok(
  serverBundle.includes(JSON.stringify(manifestInfo.version)) &&
    serverBundle.includes(`appInfo: { name: 'MCP Deck', version: '${manifestInfo.version}' }`),
  `dist/server.js does not contain embedded version ${manifestInfo.version}`,
)
await mkdir(output)
const full = pack(process.cwd())
const noGuiVersion = packageVersionFor(full.version, 'no-gui')
const files = full.files.map((entry) => entry.path)

assert.deepEqual(files.filter((path) => path.startsWith('dist/')).sort(), [
  'dist/rpc.js',
  'dist/server.js',
  'dist/tui.js',
])
assert.deepEqual(
  files.filter((path) => path.startsWith('scripts/')),
  ['scripts/install-font.mjs'],
)

for (const name of ['gui/plugin.toml', 'dist/server.js', 'dist/rpc.js', 'dist/tui.js']) {
  assert.ok(files.includes(name), `Missing ${name}; build before packing`)
}

// Derive the second archive from the exact files npm selected for this release.
await mkdir(staging)
try {
  execFileSync(tar, ['-xzf', join(output, full.filename), '-C', staging, '--strip-components=1'])
  const manifest = join(staging, 'package.json')
  const metadata = JSON.parse(await readFile(manifest, 'utf8'))

  assert.equal(metadata.name, 'opencode-mcp-deck')
  assert.equal(metadata.exports['./gui-experimental'], './gui/plugin.toml')
  metadata.version = noGuiVersion
  metadata.publishConfig.tag = 'no-gui'
  metadata.description = 'MCP Deck for remote OpenCode servers and the TUI, without the Desktop GUI'
  delete metadata.exports['./gui-experimental']
  metadata.files = metadata.files.filter((file: string) => file !== 'gui')
  await rm(join(staging, 'gui'), { recursive: true })
  await writeFile(manifest, `${JSON.stringify(metadata, null, 2)}\n`)
  const remote = pack(staging)

  assert.equal(remote.version, noGuiVersion)
  assert.deepEqual(
    remote.files.map((entry) => entry.path).sort(),
    files.filter((path) => !path.startsWith('gui/')).sort(),
  )
  console.log(full.filename, remote.filename)
} finally {
  await rm(staging, { recursive: true, force: true })
}
