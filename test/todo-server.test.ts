import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type McpDeckTodoState, createManagedTodos } from '../src/entities/todo/server'
import server from '../src/server'

import type { Plugin } from '@opencode/plugin'

test('MCP Deck Todo persists isolated session lists and serializes simultaneous changes', async () => {
  const stored = new Map<string, McpDeckTodoState>()
  const events: { sessionID: string; state: McpDeckTodoState }[] = []
  const storage = {
    get: async (key: string) => stored.get(key),
    set: async (key: string, value: McpDeckTodoState) => {
      await Promise.resolve()
      stored.set(key, value)
    },
  }
  const todos = createManagedTodos(storage, async (sessionID, state) => {
    events.push({ sessionID, state })
  })

  expect(await todos.list('ses_one')).toEqual({ todos: [], guidance: false })
  await Promise.all([
    todos.replace('ses_one', [{ content: 'Review', status: 'in_progress' }]),
    todos.guidance('ses_one', true),
  ])
  await todos.replace('ses_two', [{ content: 'Publish', status: 'pending' }])

  expect(await createManagedTodos(storage, async () => {}).list('ses_one')).toEqual({
    todos: [{ content: 'Review', status: 'in_progress' }],
    guidance: true,
  })
  expect((await todos.list('ses_two')).guidance).toBe(false)
  expect(events.map((event) => event.sessionID)).toEqual(['ses_one', 'ses_one', 'ses_two'])
})

test('the MCP-only server restores read-only defaults without Todo, quota or write hooks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-mcp-defaults-'))
  const calls: string[] = []
  const registrations = new Map<
    string,
    Record<string, (input: unknown, context: { signal: AbortSignal }) => Promise<string>>
  >()
  let directory = root
  const host = {
    location: { directory: root },
    options: {},
    rpc: {
      register: async (
        definition: { id: string; methods: object },
        value: Record<string, (input: unknown, context: { signal: AbortSignal }) => Promise<string>>,
      ) => {
        registrations.set(definition.id, value)
        calls.push(`register:${definition.id}`)

        return {
          dispose: async () => {
            calls.push(`dispose:${definition.id}`)
          },
        }
      },
    },
    session: {
      get: async () => ({ location: { directory } }),
      hook: async () => {
        throw new Error('Removed hooks must not be registered')
      },
    },
    storage: {
      set: async () => {
        throw new Error('Defaults must not write storage')
      },
    },
  } as unknown as Plugin.Context

  try {
    await mkdir(join(root, '.opencode'))
    await writeFile(
      join(root, '.opencode', 'mcp-deck.json'),
      JSON.stringify({
        mcpServerGroups: { synthetic: 'Test group' },
        mcpPresets: { 'Test preset': { synthetic: 'enabled' } },
      }),
    )
    expect(server.id).toBe('opencode-mcp-deck.todo-server')
    const cleanup = await server.setup(host)
    const context = { signal: new AbortController().signal }

    expect([...registrations.keys()].sort()).toEqual([
      'opencode-mcp-deck.native-config',
      'opencode-mcp-deck.preferences',
      'opencode-mcp-deck.profiles',
    ])
    const defaults = registrations.get('opencode-mcp-deck.profiles')!
    const preferences = registrations.get('opencode-mcp-deck.preferences')!
    const nativeConfig = registrations.get('opencode-mcp-deck.native-config')!

    expect(Object.keys(nativeConfig).sort()).toEqual(['preview', 'save', 'state'])
    expect(Object.keys(defaults)).toEqual(['defaults'])
    expect(Object.keys(preferences).sort()).toEqual([
      'clearMcpStates',
      'createGroup',
      'deleteGroup',
      'deletePreset',
      'groupLayout',
      'mergeGroups',
      'moveGroup',
      'renamePreset',
      'savePreset',
      'setDesiredMcpState',
      'setDesiredMcpStates',
      'setGroup',
      'setGroupOrder',
      'setPersistMcp',
      'state',
      'toggleFavorite',
      'undoGroup',
      'updatePreset',
    ])
    const result = JSON.parse(await defaults.defaults({ sessionID: 'synthetic' }, context))

    expect(result.defaults.mcpServerGroups.synthetic).toBe('Test group')
    expect(result.defaults.mcpPresets['Test preset'].synthetic).toBe('enabled')
    directory = '/synthetic/stale'
    await Promise.resolve(
      expect(defaults.defaults({ sessionID: 'synthetic' }, context)).rejects.toThrow('location changed'),
    )
    await cleanup?.()
    expect(calls.sort()).toEqual([
      'dispose:opencode-mcp-deck.native-config',
      'dispose:opencode-mcp-deck.preferences',
      'dispose:opencode-mcp-deck.profiles',
      'register:opencode-mcp-deck.native-config',
      'register:opencode-mcp-deck.preferences',
      'register:opencode-mcp-deck.profiles',
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
