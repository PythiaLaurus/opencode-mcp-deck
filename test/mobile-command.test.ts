import { expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import server from '../src/app/opencode-v2/server-plugin'
import { setupDeckCommand } from '../src/features/mobile/command'

import type { Context } from '@opencode/plugin/promise/plugin'

type Form = {
  id: string
  sessionID: string
  metadata: { message: string }
  fields: {
    key: string
    type: string
    required: boolean
    custom: boolean
    title: string
    description: string
    options: { value: string; label: string }[]
  }[]
}
type Command = { name: string; execute: (input: { sessionID: string; prompt: { text: string } }) => Promise<void> }
type Event = { type: string; data: { sessionID: string; id: string; answer: { choice: string } } }
const sid = 'ses_deck_test'

async function fixture(mode = 'read') {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-command-'))
  const file = join(directory, 'private.json')
  const state = { directory, connected: false, deny: '', archived: false, stale: false, disposed: false, stuck: false }
  const settings = async (writable: string[]) =>
    writeFile(file, JSON.stringify({ directory, writable, password: 'PRIVATE' }))

  await settings(['example'])
  const actions: string[] = [],
    writes: string[] = [],
    cancelled: string[] = [],
    reads: string[] = []
  const answers = new Map<string, string>()
  const shown: Form[] = []
  let post!: (event: Event) => void
  let registered: Command | undefined
  let created: ((form: Form) => void) | undefined
  const listing = () => ({
    location: { directory },
    data: [
      { name: 'example', status: { status: state.connected ? 'connected' : 'disabled', error: 'PRIVATE' } },
      { name: 'other', status: { status: 'failed', error: 'PRIVATE' } },
    ],
  })
  const host = {
    options: { mobileSettings: mode === 'write' ? file : undefined, deckCommand: mode !== 'disabled' },
    location: { directory },
    command: {
      list: async () => ({ data: mode === 'conflict' ? [{ name: 'deck' }] : [] }),
      transform: async (add: (editor: { add: (c: Command) => void }) => void) => {
        add({
          add: (c) => {
            registered = c
          },
        })

        return {
          dispose: async () => {
            state.disposed = true
          },
        }
      },
    },
    permission: {
      assert: async ({ action }: { action: string }) => {
        actions.push(action)

        if (state.deny === action) throw new Error('PRIVATE')
      },
    },
    mcp: { list: async () => listing() },
    event: {
      subscribe: ({ signal }: { signal: AbortSignal }) =>
        new ReadableStream<Event>({
          start(stream) {
            post = (e) => stream.enqueue(e)
            signal.addEventListener('abort', () => stream.close())
          },
        }),
    },
    session: {
      get: async ({ sessionID }: { sessionID: string }) => ({
        id: sessionID,
        location: { directory: state.directory },
        time: state.archived ? { archived: 1 } : {},
      }),
      form: {
        create: async (form: Form) => {
          shown.push(form)
          created?.(form)
          created = undefined

          return form
        },
        get: async ({ formID, sessionID }: { formID: string; sessionID: string }) => ({
          id: formID,
          sessionID,
          state: { status: 'answered', answer: { choice: answers.get(formID) } },
        }),
        cancel: async ({ formID }: { formID: string }) => {
          cancelled.push(formID)
        },
      },
    },
  }
  const cleanup = await setupDeckCommand(host as unknown as Context, () => async (path, write) => {
    if (write) {
      writes.push(path)

      if (!state.stuck) state.connected = path.includes('/connect?')

      return null
    }

    reads.push(path)

    if (path.startsWith('/api/session/'))
      return { data: { id: sid, location: { directory: state.stale ? 'other' : directory }, time: {} } }

    return listing()
  })
  const open = async () => {
    await registered!.execute({ sessionID: sid, prompt: { text: 'connect example' } })

    return shown.at(-1)!
  }

  function send(form: Form, choice: string, sessionID = sid, type = 'form.replied') {
    answers.set(form.id, choice)
    post({ type, data: { id: form.id, sessionID, answer: { choice: 'apply' } } })
  }
  function answer(form: Form, choice: string) {
    const next = new Promise<Form>((resolve) => {
      created = resolve
    })

    send(form, choice)

    return next
  }

  return {
    open,
    answer,
    send,
    state,
    shown,
    actions,
    reads,
    writes,
    cancelled,
    settings,
    registered,
    async dispose() {
      await cleanup()
      await rm(directory, { recursive: true, force: true })
    },
  }
}

test('/deck reads native status without a model, tools, HTTP or write opt-in', async () => {
  const f = await fixture()

  try {
    expect(f.registered?.name).toBe('deck')
    const form = await f.open()

    expect(form.fields[0].title).toContain('只读')
    expect(form.fields[0].options[0].label).toContain('example')
    expect(form.fields[0].description).toBe(f.state.directory)
    const details = await f.answer(form, '0')

    expect(details.fields[0].title).toContain('example')
    const next = await f.answer(details, 'refresh')

    expect(next.id).not.toBe(form.id)
    expect(f.actions).toEqual(['deck_inventory', 'deck_inventory'])
    expect(f.reads).toEqual([])
    expect(f.writes).toEqual([])
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    await f.dispose()
  }
  expect(f.state.disposed).toBe(true)
  expect(f.cancelled).toEqual([f.shown.at(-1)!.id])
})

test('a matching second form plus host approval changes one reviewed server and verifies its state', async () => {
  const f = await fixture('write')

  try {
    const list = await f.open()

    f.send(list, '0', 'ses_other')
    const review = await f.answer(list, '0')

    expect(review.fields[0].title).toContain('Connect example')
    expect(f.writes).toEqual([])
    const pending = f.answer(review, 'apply')

    f.send(review, 'apply')
    const result = await pending

    expect(result.fields[0].title).toContain('Connected')
    const again = await f.answer(result, 'refresh')
    const back = await f.answer(again, '0')

    expect(back.fields[0].title).toContain('Disconnect example')
    const off = await f.answer(back, 'apply')

    expect(off.fields[0].title).toContain('Off')
    for (const screen of f.shown) {
      expect(screen.metadata).toEqual({ message: f.state.directory })
      expect(screen.fields).toHaveLength(1)
      expect(screen.fields[0]).toMatchObject({ key: 'choice', type: 'string', required: true, custom: false })
      expect(new Set(screen.fields[0].options.map((option) => option.value)).size).toBe(screen.fields[0].options.length)
    }
    expect(f.writes).toEqual(
      ['connect', 'disconnect'].map(
        (a) => `/api/experimental/mcp/example/${a}?location[directory]=${encodeURIComponent(f.state.directory)}`,
      ),
    )
    expect(f.actions).toEqual(['deck_inventory', 'deck_change', 'deck_inventory', 'deck_change'])
    expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
  } finally {
    await f.dispose()
  }
})

test('fresh invocation replaces its own form, never accepting a stale or forged action', async () => {
  const f = await fixture('write')

  try {
    const first = await f.open()
    const review = await f.answer(first, '0')
    const current = await f.open()

    expect(f.cancelled).toEqual([review.id])
    f.send(review, 'apply')
    const next = await f.answer(current, '1')

    expect(next.fields[0].title).toContain('other')
    f.send(next, 'apply', sid, 'form.cancelled')
    const last = await f.open()
    const confirm = await f.answer(last, '0')

    f.send(confirm, 'close')
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(f.writes).toEqual([])
    expect(f.actions).not.toContain('deck_change')
  } finally {
    await f.dispose()
  }
})

test('permission denial, stale endpoint, changed list, revoked scope and uncertain readback fail safely', async () => {
  type Fixture = Awaited<ReturnType<typeof fixture>>
  const cases: Record<string, (f: Fixture) => void | Promise<void>> = {
    deny: (f) => {
      f.state.deny = 'deck_change'
    },
    stale: (f) => {
      f.state.stale = true
    },
    list: (f) => {
      f.state.connected = true
    },
    scope: (f) => f.settings([]),
    stuck: (f) => {
      f.state.stuck = true
    },
  }

  for (const [reason, change] of Object.entries(cases)) {
    const f = await fixture('write')

    try {
      const review = await f.answer(await f.open(), '0')

      await change(f)
      const result = await f.answer(review, 'apply')

      expect(result.fields[0].title).toContain('Unverified')
      expect(f.writes).toHaveLength(reason === 'stuck' ? 1 : 0)

      if (reason === 'deny') expect(f.reads).toEqual([])

      expect(JSON.stringify(f.shown)).not.toContain('PRIVATE')
    } finally {
      await f.dispose()
    }
  }
})

test('no form for denied, archived or moved sessions; explicit opt-out and command collisions are respected', async () => {
  const f = await fixture()

  try {
    f.state.deny = 'deck_inventory'
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    f.state.archived = true
    f.state.deny = ''
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    f.state.archived = false
    f.state.directory = 'other'
    await Promise.resolve(expect(f.open()).rejects.toThrow('MCP Deck'))
    expect(f.shown).toEqual([])
  } finally {
    await f.dispose()
  }
  for (const mode of ['disabled', 'conflict']) {
    const other = await fixture(mode)

    expect(other.registered).toBeUndefined()
    await other.dispose()
  }
})

test('a failed optional command leaves all desktop RPCs available and disposable', async () => {
  for (const failure of ['list', 'transform']) {
    const registered: string[] = []
    const disposed: string[] = []
    const attempts: string[] = []
    const host = {
      location: { directory: '/isolated' },
      rpc: {
        register: async ({ id }: { id: string }) => {
          registered.push(id)

          return {
            dispose: async () => {
              disposed.push(id)
            },
          }
        },
      },
      command: {
        list: async () => {
          attempts.push('list')

          if (failure === 'list') throw new Error('unavailable')

          return { data: [] }
        },
        transform: async () => {
          attempts.push('transform')
          throw new Error('unavailable')
        },
      },
      session: { form: { create: Object, get: Object, cancel: Object } },
      event: { subscribe: Object },
      permission: { assert: Object },
      mcp: { list: Object },
    }
    const dispose = await server.setup(host as unknown as Context)

    expect(attempts).toEqual(failure === 'list' ? ['list'] : ['list', 'transform'])
    expect(registered).toEqual([
      'opencode-mcp-deck.defaults',
      'opencode-mcp-deck.preferences',
      'opencode-mcp-deck.native-config',
    ])
    expect(disposed).toEqual([])
    await dispose?.()
    expect(disposed).toEqual(registered)
  }
})
