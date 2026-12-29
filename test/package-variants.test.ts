import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import metadata from '../package.json'
import { checkCandidateVersion, packageVersionFor } from '../scripts/release/versions'

test('development builds and release rebuilds use only dated changelog entries', () => {
  const release = '## [2.0.1] - 2026-12-25\n\n- Shipped feature\n'
  const log = `# Changelog\n\n${release}`

  expect(() => checkCandidateVersion('2.0.0', log)).toThrow('newer')
  expect(() => checkCandidateVersion('2.0.1', log)).not.toThrow()
  expect(() => checkCandidateVersion('2.1.0', log)).not.toThrow()

  for (const draft of ['## Unreleased', '## Unreleased\n\n- New feature', '## [UNRELEASED]', '## 未发布', '## Next']) {
    expect(() => checkCandidateVersion('2.1.0', `# Changelog\n\n${draft}\n\n${release}`)).toThrow()
    expect(() => checkCandidateVersion('2.1.0', `${log}\n${draft}\n`)).toThrow()
  }
  expect(() => checkCandidateVersion('2.1.0', `# Changelog\n\n- Draft\n\n${release}`)).toThrow()
})

test('the no-GUI update range never receives a stable 0.0.1 or changes its prefix', () => {
  expect(() => packageVersionFor('0.0.1', 'latest')).toThrow('reserved')
  expect(() => packageVersionFor('0.0.1-other', 'latest')).toThrow()
  expect(packageVersionFor('3.1.4', 'no-gui')).toBe('0.0.1-no-gui.3.1.4')
  expect(packageVersionFor('3.1.4', 'latest')).toBe('3.1.4')
})

test('both install commands resolve to one package with matching builds and distinct GUI exports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-packages-'))
  const output = join(directory, 'archives')
  const tar = Bun.which('tar')!

  try {
    execFileSync(process.execPath, ['scripts/release/pack.ts', output])
    for (const tag of ['latest', 'no-gui']) {
      const full = tag === 'latest'
      const version = full ? metadata.version : `0.0.1-no-gui.${metadata.version}`
      const installed = join(directory, tag)

      await mkdir(installed)
      execFileSync(tar, [
        '-xzf',
        join(output, `${metadata.name}-${version}.tgz`),
        '-C',
        installed,
        '--strip-components=1',
      ])
      const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'))

      for (const file of ['README.md', 'specs/mobile.md', 'dist/server.js', 'package.json']) {
        const content = await readFile(join(installed, file), 'utf8')

        expect(content).not.toMatch(/mobile(?:Writable|Settings|ServerKey|ServerName|Language)|scripts\/mobile\/stdio/u)
      }

      const rpc = await import(join(installed, 'dist/rpc.js'))

      expect(Object.keys(rpc).sort()).toEqual(['McpDeckDefaultsRpc', 'McpDeckPreferencesRpc', 'NativeMcpConfigRpc'])
      expect(rpc.McpDeckDefaultsRpc.id).toBe('opencode-mcp-deck.defaults')
      expect(rpc.McpDeckPreferencesRpc.id).toBe('opencode-mcp-deck.preferences')
      expect(rpc.NativeMcpConfigRpc.id).toBe('opencode-mcp-deck.native-config')
      expect(Object.keys(rpc.McpDeckDefaultsRpc.methods)).toEqual(['defaults'])
      expect(Object.keys(rpc.McpDeckPreferencesRpc.methods)).toEqual(
        expect.arrayContaining([
          'state',
          'groupLayout',
          'mergeGroups',
          'moveGroup',
          'undoGroup',
          'setGroup',
          'createGroup',
          'deleteGroup',
          'setGroupOrder',
          'setPersistMcp',
          'savePreset',
          'updatePreset',
          'renamePreset',
          'deletePreset',
          'clearMcpStates',
          'setDesiredMcpState',
          'setDesiredMcpStates',
          'organization',
        ]),
      )
      expect(rpc.McpDeckPreferencesRpc.events.groupsChanged).toBeDefined()
      expect(Object.keys(rpc.NativeMcpConfigRpc.methods)).toEqual(expect.arrayContaining(['state', 'preview', 'save']))
      expect(Object.keys(pkg.bin)).toEqual(['opencode-mcp-deck-font'])
      expect(pkg.name).toBe(metadata.name)
      expect(pkg.version).toBe(version)
      expect(pkg.private).not.toBe(true)
      expect(pkg.publishConfig.access).toBe('public')
      expect(pkg.publishConfig.tag ?? 'latest').toBe(tag)
      expect(pkg.files.includes('gui')).toBe(full)
      expect(await Bun.file(join(installed, 'gui/plugin.toml')).exists()).toBe(full)
      const expected = { ...metadata.exports }

      if (!full) Reflect.deleteProperty(expected, './gui-experimental')

      expect(pkg.exports).toEqual(expected)
      for (const entry of ['tui', 'rpc', 'server']) {
        const file = join('dist', `${entry}.js`)

        const bundle = await readFile(join(installed, file), 'utf8')

        expect(bundle).toEqual(await readFile(file, 'utf8'))

        if (entry === 'server') {
          expect(bundle).toContain(`appInfo: { name: 'MCP Deck', version: '${metadata.version}' }`)
          expect(bundle).toContain(`serverInfo: { name: "MCP Deck", version:`)
          expect(bundle).toContain(`"${metadata.version}"`)
        }

        expect(bundle.replace('opencode-mcp-deck.todo-server', '')).not.toMatch(
          /todo|subagent|skill|quota|copilot|codex|navigator|toolbar|quickAction|onboarding|projectProfile|codeModeActivity/iu,
        )
      }
    }
    for (const doc of ['README.md', 'CHANGELOG.md']) {
      const text = await readFile(doc, 'utf8')

      expect(text).toMatch(/opencode plugin add opencode-mcp-deck(?:`|\n)/u)
      expect(text).toContain('opencode plugin add opencode-mcp-deck@no-gui')
      expect(text).toContain('opencode plugin add opencode-mcp-deck@latest')
      expect(text).toContain('opencode plugin add "opencode-mcp-deck@^0.0.1-no-gui"')
      expect(text).toContain('2.6.6')
      expect(text).toContain('2.6.7')
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 30_000)
