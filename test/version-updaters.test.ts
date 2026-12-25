import { expect, test } from 'bun:test'
import { fileURLToPath } from 'node:url'

import { createOpenCodeV1VersionUpdater, createOpenCodeV2VersionUpdater } from '../src/app/version-updaters'

import type * as McpDeckUpdates from '../src/mcp-deck-updates'
import type { TuiPluginApi, TuiPluginMeta } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

test('OpenCode 1 updates through the current executable and preserves the global plugin scope', async () => {
  const hostTarget = '1.3.0'
  const packageTarget = '1.2.4'
  const projectTarget = '1.3.0'
  const commands: (readonly string[])[] = []
  const installs: { spec: string; global?: boolean }[] = []
  const api = {
    app: { version: '1.2.3' },
    state: { path: { config: '/workspace/.opencode/tui.json', worktree: '/workspace' } },
    plugins: {
      install: async (spec: string, options: { global?: boolean }) => {
        installs.push({ spec, ...options })

        return { ok: true as const, dir: '/plugins', tui: true }
      },
    },
  } as unknown as TuiPluginApi
  const meta = { source: 'npm', spec: 'opencode-mcp-deck' } as TuiPluginMeta
  const updater = createOpenCodeV1VersionUpdater(
    api,
    meta,
    async (command) => {
      commands.push(command)
    },
    async (path) => (path.includes('/.config/opencode/') ? { plugin: ['opencode-mcp-deck'] } : undefined),
  )

  await updater.openCode(hostTarget)
  await updater.mcpDeck(packageTarget)

  expect(commands).toEqual([[process.execPath, 'upgrade', hostTarget]])
  expect(installs).toEqual([{ spec: `opencode-mcp-deck@${packageTarget}`, global: true }])

  const projectUpdater = createOpenCodeV1VersionUpdater(
    api,
    meta,
    async () => {},
    async (path) => (path.startsWith('/workspace/') ? { plugin: ['opencode-mcp-deck'] } : undefined),
  )

  await projectUpdater.mcpDeck(projectTarget)
  expect(installs.at(-1)).toEqual({ spec: `opencode-mcp-deck@${projectTarget}`, global: false })

  const localUpdater = createOpenCodeV1VersionUpdater(api, { ...meta, source: 'file' }, async () => {})

  await Promise.resolve(
    expect(localUpdater.mcpDeck(projectTarget)).rejects.toThrow('Unrecognized local MCP Deck source'),
  )
})

test('OpenCode 1 advances a recognized pinned local wrapper without changing its config source', async () => {
  const target = '1.2.4'
  const commands: (readonly string[])[] = []
  const api = {} as TuiPluginApi
  const meta = {
    source: 'file',
    spec: 'file:///snapshots/opencode-mcp-deck/tui.js',
  } as TuiPluginMeta
  const updater = createOpenCodeV1VersionUpdater(api, meta, async (command) => {
    commands.push(command)
  })

  await updater.mcpDeck(target)
  expect(commands).toHaveLength(1)
  expect(commands[0][0]).toBe('node')
  expect(commands[0][1].endsWith('/scripts/update-local-snapshot.mjs')).toBe(true)
  expect(commands[0].slice(2)).toEqual(['/snapshots/opencode-mcp-deck/tui.js', target])
})

test('OpenCode 2 updates the current package target and rejects local MCP Deck sources', async () => {
  const target = '1.2.4'
  const updates: unknown[] = []
  let source: 'package' | 'local' = 'package'
  let spec = 'opencode-mcp-deck'
  const context = {
    location: '/workspace',
    client: {
      plugin: {
        list: async () => ({
          data: [
            {
              id: 'opencode-mcp-deck',
              source:
                source === 'package'
                  ? { type: 'package', target: spec, version: '1.2.3', path: '/plugins' }
                  : { type: 'local', path: '/workspace/plugin.ts' },
            },
          ],
          location: '/workspace',
        }),
        update: async (input: unknown) => {
          updates.push(input)
        },
      },
    },
  } as unknown as Plugin.Context
  const updater = createOpenCodeV2VersionUpdater(context)

  await updater.mcpDeck(target)
  expect(updates).toEqual([{ location: '/workspace', targets: ['opencode-mcp-deck'] }])

  for (const selector of ['opencode-mcp-deck@no-gui', 'opencode-mcp-deck@^0.0.1-no-gui', 'opencode-mcp-deck@latest']) {
    spec = selector
    await updater.mcpDeck(target)
    expect(updates.at(-1)).toEqual({ location: '/workspace', targets: [selector] })
  }

  source = 'local'
  await Promise.resolve(expect(updater.mcpDeck(target)).rejects.toThrow('Unrecognized local MCP Deck source'))
})

test('OpenCode 2 keeps an absolute directory package source when updating a pinned snapshot', async () => {
  const target = '1.2.4'
  const calls: (readonly string[])[] = []
  const context = {
    location: { directory: '/workspace' },
    client: {
      plugin: {
        list: async () => ({
          location: { directory: '/workspace' },
          data: [{ id: 'opencode-mcp-deck', source: { type: 'package', target: '/snapshots/opencode-mcp-deck' } }],
        }),
        update: async () => {
          throw new Error('Host package updater must not run for a pinned local source')
        },
      },
    },
  } as unknown as Plugin.Context
  const updater = createOpenCodeV2VersionUpdater(context, async (command) => {
    calls.push(command)
  })

  await updater.mcpDeck(target)
  expect(calls[0].slice(2)).toEqual(['/snapshots/opencode-mcp-deck/tui.js', target])
})

test('OpenCode 2 resolves the historical server plugin ID instead of its TUI ID', async () => {
  const updates: unknown[] = []
  const updater = createOpenCodeV2VersionUpdater({
    location: { directory: '/synthetic/project' },
    client: {
      plugin: {
        list: async () => ({
          location: { directory: '/synthetic/project' },
          data: [
            {
              id: 'opencode-mcp-deck.todo-server',
              source: { type: 'package', target: 'opencode-mcp-deck', version: '1.2.3' },
            },
          ],
        }),
        update: async (value: unknown) => {
          updates.push(value)
        },
      },
    },
  } as unknown as Plugin.Context)

  await updater.mcpDeck('1.2.4')
  expect(updates).toEqual([{ location: { directory: '/synthetic/project' }, targets: ['opencode-mcp-deck'] }])
})

test('the packaged update chunk resolves the shipped pinned-snapshot installer for both hosts', async () => {
  const updates = (await import(new URL('../dist/mcp-deck-updates.js', import.meta.url).href)) as typeof McpDeckUpdates
  const calls: (readonly string[])[] = []
  const execute = async (command: readonly string[]) => {
    calls.push(command)
  }
  const wrapper = '/snapshots/opencode-mcp-deck/tui.js'
  const target = '1.2.4'
  const v1 = updates.createOpenCodeV1VersionUpdater(
    {} as TuiPluginApi,
    { source: 'file', spec: wrapper } as TuiPluginMeta,
    execute,
  )
  const v2 = updates.createOpenCodeV2VersionUpdater(
    {
      client: {
        plugin: {
          list: async () => ({ data: [{ id: 'opencode-mcp-deck', source: { type: 'local', path: wrapper } }] }),
        },
      },
    } as unknown as Plugin.Context,
    execute,
  )

  await v1.mcpDeck(target)
  await v2.mcpDeck(target)
  const installer = fileURLToPath(new URL('../scripts/update-local-snapshot.mjs', import.meta.url))

  expect(calls).toEqual([
    ['node', installer, wrapper, target],
    ['node', installer, wrapper, target],
  ])
  expect(await Bun.file(installer).exists()).toBe(true)
})

test.each([
  { host: '1.2.3', target: '2.0.0', accepted: '1.3.0', v2: false },
  { host: '2.0.21', target: '3.0.0', accepted: '2.1.0', v2: true },
])('host $host updates cannot cross the major-version boundary', async ({ host, target, accepted, v2 }) => {
  const commands: (readonly string[])[] = []
  const execute = async (command: readonly string[]) => {
    commands.push(command)
  }
  const updater = v2
    ? createOpenCodeV2VersionUpdater({ app: { version: host } } as Plugin.Context, execute)
    : createOpenCodeV1VersionUpdater({ app: { version: host } } as TuiPluginApi, {} as TuiPluginMeta, execute)

  await Promise.resolve(expect(updater.openCode(target)).rejects.toThrow('current major version'))
  expect(commands).toHaveLength(0)
  await updater.openCode(accepted)
  expect(commands).toEqual([[process.execPath, 'upgrade', accepted]])
})
