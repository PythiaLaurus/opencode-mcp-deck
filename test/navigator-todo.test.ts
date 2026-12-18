import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type NavigatorTodoState, createManagedTodos } from '../src/entities/todo/server'
import server from '../src/server'

import type { Plugin } from '@opencode/plugin'

test('Navigator Todo persists isolated session lists and serializes simultaneous changes', async () => {
  const stored = new Map<string, NavigatorTodoState>()
  const events: { sessionID: string; state: NavigatorTodoState }[] = []
  const storage = {
    get: async (key: string) => stored.get(key),
    set: async (key: string, value: NavigatorTodoState) => {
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
  const root = await mkdtemp(join(tmpdir(), 'navigator-mcp-defaults-'))
  const calls: string[] = []
  let handlers!: Record<string, (input: unknown, context: { signal: AbortSignal }) => Promise<string>>
  let directory = root
  const host = {
    location: { directory: root },
    options: {},
    rpc: {
      register: async (definition: { id: string; methods: object }, value: typeof handlers) => {
        expect(definition.id).toBe('opencode-navigator.profiles')
        expect(Object.keys(definition.methods)).toEqual(['defaults'])
        handlers = value
        calls.push('rpc.register')

        return {
          dispose: async () => {
            calls.push('rpc.dispose')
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
      join(root, '.opencode', 'navigator.json'),
      JSON.stringify({
        mcpServerGroups: { synthetic: 'Test group' },
        mcpPresets: { 'Test preset': { synthetic: 'enabled' } },
      }),
    )
    expect(server.id).toBe('opencode-navigator.todo-server')
    const cleanup = await server.setup(host)
    const context = { signal: new AbortController().signal }
    const result = JSON.parse(await handlers.defaults({ sessionID: 'synthetic' }, context))

    expect(result.defaults.mcpServerGroups.synthetic).toBe('Test group')
    expect(result.defaults.mcpPresets['Test preset'].synthetic).toBe('enabled')
    directory = '/synthetic/stale'
    await Promise.resolve(
      expect(handlers.defaults({ sessionID: 'synthetic' }, context)).rejects.toThrow('location changed'),
    )
    await cleanup?.()
    expect(calls).toEqual(['rpc.register', 'rpc.dispose'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
