import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'

import metadata from '../../package.json'

function manifestValue(source: string, key: string) {
  const match = new RegExp(String.raw`^${key}\s*=\s*(.+)$`, 'mu').exec(source)

  return match?.[1]
}

test('the package exports the Psychoscript GUI manifest and ships the GUI folder', async () => {
  const manifest = await readFile(new URL('../../gui/plugin.toml', import.meta.url), 'utf8')
  const versionSource = await readFile(new URL('../../gui/version.js', import.meta.url), 'utf8')

  expect(metadata.exports['./gui-experimental']).toBe('./gui/plugin.toml')
  expect(metadata.files).toContain('gui')
  expect(metadata.peerDependencies['@opencode/plugin']).toMatch(/^\^2\.6\./)
  expect(metadata.engines.opencode).toContain(metadata.peerDependencies['@opencode/plugin'])
  expect(manifest).not.toMatch(/^description\s*=/mu)
  expect(manifestValue(manifest, 'id')).toBe('"opencode-mcp-deck"')
  expect(manifestValue(manifest, 'version')).toBe(JSON.stringify(metadata.version))
  expect(manifestValue(manifest, 'contract')).toBe('"1.21"')
  expect(manifestValue(manifest, 'app')).toBe('"app.js"')
  expect(manifestValue(manifest, 'capabilities')).toBe('["server-write"]')
  expect(manifestValue(manifest, 'license')).toBe(JSON.stringify(metadata.license))
  expect(manifestValue(manifest, 'homepage')).toBe(JSON.stringify(metadata.homepage))
  expect(manifestValue(manifest, 'authors')).toBe(JSON.stringify([metadata.author]))
  expect(versionSource).toContain(`module.exports = '${metadata.version}'`)
  expect((await readFile(new URL('../../gui/init.js', import.meta.url), 'utf8')).trim()).toContain(
    'plugin.defineWindow',
  )
})
