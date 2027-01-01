import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

import metadata from '../../package.json'

function manifestValue(source: string, key: string) {
  const match = new RegExp(String.raw`^${key}\s*=\s*(.+)$`, 'mu').exec(source)

  return match?.[1]
}

test('the full package exposes Desktop, terminal and server entry points on every host', () => {
  expect(metadata.exports).toMatchObject({
    './gui-experimental': './gui/plugin.toml',
    './server': { import: './dist/server.js' },
    './rpc': { import: './dist/rpc.js' },
    './tui': { import: './dist/tui.js' },
  })
  expect(metadata.files).toEqual(expect.arrayContaining(['gui', 'dist']))
  for (const hook of ['preinstall', 'install', 'postinstall']) expect(metadata.scripts).not.toHaveProperty(hook)
})

test('the package exports the Psychoscript GUI manifest and ships the GUI folder', async () => {
  const manifest = await readFile(new URL('../../gui/plugin.toml', import.meta.url), 'utf8')
  const versionSource = await readFile(new URL('../../gui/version.js', import.meta.url), 'utf8')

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

test('Desktop replaces translated command labels without duplicating registrations or closing the active dialog', async () => {
  const source = await readFile(new URL('../../gui/init.js', import.meta.url), 'utf8')
  let language = 'zh'
  const commands = new Map<string, string>()
  const dialogs = new Map<string, string>()
  let changed!: () => void

  function register(entries: Map<string, string>) {
    return ({ id, title }: { id: string; title: string }) => {
      expect(entries.has(id)).toBe(false)
      entries.set(id, title)

      return { Withdraw: () => entries.delete(id) }
    }
  }
  const services: Record<string, unknown> = {
    Dialog: { IsOpen: (id: string) => id === 'mcp-deck-native-config' },
    I18n: {
      Changed: {
        Connect: (cb: () => void) => {
          changed = cb
        },
      },
    },
  }
  const context = {
    GetService: (name: string) => services[name],
    AddCommand: register(commands),
    AddDialog: register(dialogs),
    AddSettingsPage: () => {},
    AddPanel: () => {},
  }
  const modules: Record<string, unknown> = {
    '@opencode/plugin': { defineWindow: (init: (ctx: unknown) => void) => init(context) },
    './runtime': { createRuntime: () => ({ start: () => {}, t: (key: string) => `${language}:${key}` }) },
    './organization': { registerOrganization: () => {} },
  }

  // oxlint-disable-next-line sonarjs/code-eval -- Only the checked-in GUI entry runs against the host fixture.
  runInNewContext(source, { module: {}, require: (key: string) => modules[key] ?? {} })
  expect(commands.get('open')).toBe('zh:Open MCP Deck')
  language = 'en'
  changed()
  changed()
  expect(commands.size).toBe(3)
  expect(commands.values().every((label) => label.startsWith('en:'))).toBe(true)
  expect(dialogs.get('mcp-deck-presets')).toBe('en:MCP presets')
  expect(dialogs.get('mcp-deck-native-config')).toBe('zh:MCP settings')
})
