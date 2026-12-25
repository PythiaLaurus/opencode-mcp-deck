import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import metadata from '../package.json'

test('both install commands resolve to one package with matching builds and distinct GUI exports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-packages-'))
  const output = join(directory, 'archives')
  const tar = Bun.which('tar')!

  try {
    execFileSync(process.execPath, ['scripts/release/pack.ts', output])
    for (const tag of ['latest', 'no-gui']) {
      const full = tag === 'latest'
      const version = full ? metadata.version : `${metadata.version}-no-gui`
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

        expect(await readFile(join(installed, file))).toEqual(await readFile(file))
      }
    }
    for (const doc of ['README.md', 'CHANGELOG.md']) {
      const text = await readFile(doc, 'utf8')

      expect(text).toMatch(/opencode plugin add opencode-mcp-deck(?:`|\n)/u)
      expect(text).toContain('opencode plugin add opencode-mcp-deck@no-gui')
      expect(text).toContain('2.6.6')
      expect(text).toContain('2.6.7')
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 30_000)
