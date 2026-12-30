import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { setupDeckCommand } from '../src/features/mobile/command'

import type { Context } from '@opencode/plugin/promise/plugin'

const sessionID = 'ses_syntheticDeck'
const location = { directory: '/fixture' }

async function host(mode = 'ok') {
  const hooks: Record<string, (event: any) => unknown> = {}
  const registration = { dispose: async () => {} }
  const hook = async (name: string, handler: (event: any) => unknown) => {
    hooks[name] = handler

    return registration
  }
  let staged: (() => void) | undefined
  const prompts: any[] = []
  const history: any[] = []
  const config: any = {}
  const command: any = {}
  const model: any = { id: '', providerID: 'fixture' }
  let mobileOption: boolean | undefined

  if (mode === 'early') mobileOption = true
  else if (mode === 'mobile-off') mobileOption = false

  const ctx = {
    location,
    options: {
      deckCommand: mode !== 'off',
      mobile: mobileOption,
    },
    storage: { get: async () => {}, set: async () => {}, scan: async () => ({ entries: [] }), remove: async () => {} },
    command: {
      list: async () => ({ data: mode === 'taken' ? [{ name: 'deck' }] : [] }),
      transform: async (fn: any) => {
        fn({ add: (item: any) => Object.assign(command, item) })

        return registration
      },
    },
    aisdk: { hook },
    model: {
      transform: async (fn: any) => {
        fn({
          provider: { list: () => [{ provider: { id: 'fixture' } }] },
          get: () => {},
          update: (_: string, id: string, edit: any) => {
            model.id = id
            edit(model)
          },
        })

        return registration
      },
    },
    session: {
      hook,
      context: async () => history,
      get: async () => ({ id: sessionID, location, time: mode === 'busy' ? { busy: 2, idle: 1 } : {} }),
      prompt: async (input: any) => {
        prompts.push(input)
      },
      wait: () => new Promise(() => {}),
    },
    mcp: {
      transform: async (fn: any) => {
        const apply = () =>
          fn({
            get: () => mode === 'collision',
            set: (key: string, value: any) => {
              expect(key).toBe('deck')
              Object.assign(config, value)
            },
          })

        if (mode === 'early') staged = apply
        else apply()

        return registration
      },
      list: async () => {
        if (config.url) {
          const extensions =
            mode === 'unsupported' ? {} : { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } }
          const response = await fetch(config.url, {
            method: 'POST',
            headers: { Authorization: config.headers.Authorization },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'initialize',
              params: { capabilities: { extensions } },
            }),
          })

          expect(response.status).toBe(200)
          await response.text()
        }

        return { data: [{ name: 'deck', status: { status: 'connected' } }] }
      },
    },
  }
  const dispose = await setupDeckCommand(ctx as unknown as Context)

  staged?.()
  const execute = () => command.execute({ sessionID, prompt: { text: 'ignored argument' } })

  return { dispose, execute, hooks, model, command, config, history, prompts }
}

test('command collisions and opt-out leave the host alone; unsupported, busy or occupied launches submit nothing', async () => {
  for (const mode of ['off', 'mobile-off', 'taken', 'collision', 'busy', 'unsupported']) {
    const h = await host(mode)

    try {
      if (mode === 'off' || mode === 'mobile-off' || mode === 'taken') expect(h.command.name).toBeUndefined()
      else if (mode === 'unsupported')
        await Promise.resolve(expect(h.execute()).rejects.toThrow(/MCP Deck → MCP Apps \(Experimental\)/u))
      else await Promise.resolve(expect(h.execute()).rejects.toThrow())

      expect(h.prompts).toHaveLength(0)

      if (mode === 'off' || mode === 'mobile-off' || mode === 'taken' || mode === 'collision')
        expect(h.config.url).toBeUndefined()
    } finally {
      await h.dispose?.()
    }
  }
})

test('a retired flag leaves negotiated apps usable and unsupported hosts submit nothing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'deck-retired-'))
  const saved = process.env.XDG_STATE_HOME
  const calls: string[] = []
  let status = 404
  const service = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname

      calls.push(`${req.method} ${path}`)

      if (path === '/api/experimental/flag')
        return status === 200 ? Response.json({ location, data: {} }) : new Response(null, { status })

      if (path === `/api/session/${sessionID}/inbox`) return Response.json({ data: [] })

      return new Response(null, { status: 500 })
    },
  })

  try {
    await mkdir(join(root, 'opencode'))
    await writeFile(
      join(root, 'opencode/service.json'),
      JSON.stringify({ url: `http://127.0.0.1:${service.port}`, password: 'fixture', pid: process.pid }),
    )
    process.env.XDG_STATE_HOME = root
    for (status of [200, 404, 410, 403]) {
      for (const mode of ['ok', 'unsupported']) {
        calls.length = 0
        const h = await host(mode)

        try {
          expect(h.command.name).toBe('deck')
          const allowed = mode === 'ok' && status !== 403

          await (allowed ? h.execute() : Promise.resolve(expect(h.execute()).rejects.toThrow()))

          expect(h.prompts).toHaveLength(allowed ? 1 : 0)
          expect(calls).toEqual([
            'GET /api/experimental/flag',
            'GET /api/experimental/flag',
            ...(allowed ? [`GET /api/session/${sessionID}/inbox`] : []),
          ])
        } finally {
          await h.dispose?.()
        }
      }
    }
  } finally {
    if (saved === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = saved

    await service.stop(true)
    await rm(root, { recursive: true, force: true })
  }
})

test('default registration prepares deck eagerly while OpenCode stages MCP transforms so historical panels survive reload', async () => {
  const h = await host('early')

  try {
    expect(h.config.url).toBeDefined()
    expect(h.command.name).toBe('deck')
    expect(h.prompts).toHaveLength(0)
    await h.execute()
    expect(h.prompts).toHaveLength(1)
  } finally {
    await h.dispose?.()
  }
})

test('the local launcher isolates turns, never forwards history, and only emits deck_open once', async () => {
  const h = await host()

  try {
    expect(h.config.url).toBeDefined()
    expect(h.command.name).toBe('deck')
    await h.execute()
    await h.execute()
    expect(h.prompts).toHaveLength(1)
    expect(h.config).toMatchObject({ pool: false, codemode: false, oauth: false })
    expect((await fetch(h.config.url, { method: 'POST' })).status).toBe(403)
    expect(
      (await fetch(h.config.url, { method: 'POST', headers: { ...h.config.headers, Origin: 'https://example.com' } }))
        .status,
    ).toBe(403)
    const [prompt] = h.prompts

    expect(prompt.text).toBe('/deck')
    expect(prompt.delivery).toBe('steer')
    const marker = prompt.metadata.mcpDeckPanel
    const ordinary = {
      sessionID,
      kind: 'primary',
      model: { providerID: 'fixture', id: 'normal' },
      tools: { deck_open: {}, chat: {} },
      delivery: 'steer',
    }

    h.hooks.prompt(ordinary)
    expect(ordinary.delivery).toBe('queue')
    h.history.push({ type: 'user', text: '/deck' })
    await h.hooks['experimental.model.resolve'](ordinary)
    expect(ordinary.model.id).toBe('normal')
    h.hooks.context(ordinary)
    expect(Object.keys(ordinary.tools)).toEqual(['chat'])
    const route = { ...ordinary }

    h.history.push({ type: 'user', ...prompt }, { type: 'synthetic', text: 'shell result' })
    await h.hooks['experimental.model.resolve'](route)
    expect(route.model.id).toBe(h.model.id)
    expect(h.model.enabled).toBe(false)
    const adapter: any = { package: h.model.package.slice(6), model: h.model }

    h.hooks.sdk(adapter)
    const local = adapter.sdk.languageModel()

    async function run(last: unknown) {
      const turn = {
        ...route,
        tools: { deck_open: {}, other: {} },
        system: ['private'],
        messages: [{ role: 'user', content: 'private' }, last],
      }

      h.hooks.context(turn)
      expect(JSON.stringify(turn)).not.toContain('private')
      const { stream } = await local.doStream({
        prompt: turn.messages,
        tools: Object.keys(turn.tools).map((name) => ({ name })),
      })
      const parts = await Array.fromAsync<{ type: string; toolName?: string; toolCallId?: string; input?: string }>(
        stream,
      )

      return parts.filter((p) => p.type === 'tool-call')
    }
    expect(await run({ role: 'user', metadata: prompt.metadata })).toEqual([
      { type: 'tool-call', toolName: 'deck_open', input: '{}', toolCallId: marker },
    ])
    h.history.push({ type: 'assistant', model: h.model, content: [{ type: 'tool', name: 'deck_open', id: marker }] })
    const follow = { ...ordinary }

    await h.hooks['experimental.model.resolve'](follow)
    expect(follow.model.id).toBe(h.model.id)
    expect(
      await run({
        role: 'tool',
        content: [{ type: 'tool-result', name: 'deck_open', id: marker, result: { type: 'text' } }],
      }),
    ).toEqual([])
    await h.hooks['experimental.model.resolve'](ordinary)
    expect(ordinary.model.id).toBe('normal')
  } finally {
    await h.dispose?.()
  }
})

test('a recovered /deck turn after reload restores active token so context completes cleanly', async () => {
  const token = `deck-${crypto.randomUUID()}`
  const hooks: Record<string, (event: any) => unknown> = {}
  const registration = { dispose: async () => {} }
  const registerHook = (name: string, handler: (event: any) => unknown) => {
    hooks[name] = handler

    return Promise.resolve(registration)
  }
  const removed: string[] = []
  const model: any = { id: '', providerID: 'fixture' }
  const ctx = {
    location,
    options: {},
    storage: {
      get: async () => {},
      set: async () => {},
      scan: async () => ({ entries: [{ key: `panel-launch/${sessionID}/${token}`, value: true }] }),
      remove: async (k: string) => {
        removed.push(k)
      },
    },
    command: {
      list: async () => ({ data: [] }),
      transform: async () => registration,
    },
    aisdk: { hook: registerHook },
    model: {
      transform: async (fn: any) => {
        fn({
          provider: { list: () => [{ provider: { id: 'fixture' } }] },
          get: () => {},
          update: (_: string, id: string, edit: any) => {
            model.id = id
            edit(model)
          },
        })

        return registration
      },
    },
    session: {
      hook: registerHook,
      context: async () => [{ type: 'assistant', model, content: [{ type: 'tool', name: 'deck_open', id: token }] }],
      get: async () => ({ id: sessionID, location, time: {} }),
      prompt: async () => {},
      wait: () => new Promise(() => {}),
    },
    mcp: { transform: async () => registration, list: async () => ({ data: [] }) },
  }
  const dispose = await setupDeckCommand(ctx as unknown as Context)

  try {
    const route = { sessionID, kind: 'primary', model: { providerID: 'fixture', id: 'normal' } }

    await hooks['experimental.model.resolve'](route)
    expect(route.model.id).toBe(model.id)
    expect(removed).toContain(`panel-launch/${sessionID}/${token}`)

    const turn: any = {
      sessionID,
      model,
      tools: { deck_open: {} },
      system: ['x'],
      messages: [
        { role: 'tool', content: [{ type: 'tool-result', name: 'deck_open', id: token, result: { type: 'text' } }] },
      ],
    }

    hooks.context(turn)
    expect(turn.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'done' }] }])
  } finally {
    await dispose?.()
  }
})

test('a recovered /deck turn honors stop during forget and releases active state when session.wait settles after abort', async () => {
  // 1. Disposing while forget() awaits storage.remove must not re-add the session to active or override the model.
  const token1 = `deck-${crypto.randomUUID()}`
  const hooks1: Record<string, (event: any) => unknown> = {}
  const registration = { dispose: async () => {} }
  const model1: any = { id: '', providerID: 'fixture' }
  let releaseRemove!: () => void
  const removeStarted = new Promise<void>((done) => {
    const original = done

    releaseRemove = original
  })
  let finishRemove!: () => void
  const removeWait = new Promise<void>((done) => {
    finishRemove = done
  })
  let waitCalls = 0
  const ctx1 = {
    location,
    options: {},
    storage: {
      get: async () => {},
      set: async () => {},
      scan: async () => ({ entries: [{ key: `panel-launch/${sessionID}/${token1}`, value: true }] }),
      remove: async () => {
        releaseRemove()
        await removeWait
      },
    },
    command: { list: async () => ({ data: [] }), transform: async () => registration },
    aisdk: {
      hook: async (name: string, fn: (event: any) => unknown) => {
        hooks1[name] = fn

        return registration
      },
    },
    model: {
      transform: async (fn: any) => {
        fn({
          provider: { list: () => [{ provider: { id: 'fixture' } }] },
          get: () => {},
          update: (_: string, id: string, edit: any) => {
            model1.id = id
            edit(model1)
          },
        })

        return registration
      },
    },
    session: {
      hook: async (name: string, fn: (event: any) => unknown) => {
        hooks1[name] = fn

        return registration
      },
      context: async () => [
        { type: 'assistant', model: model1, content: [{ type: 'tool', name: 'deck_open', id: token1 }] },
      ],
      get: async () => ({ id: sessionID, location, time: {} }),
      prompt: async () => {},
      wait: () => {
        waitCalls++

        return new Promise(() => {})
      },
    },
    mcp: { transform: async () => registration, list: async () => ({ data: [] }) },
  }
  const dispose1 = await setupDeckCommand(ctx1 as unknown as Context)
  const route1 = { sessionID, kind: 'primary', model: { providerID: 'fixture', id: 'normal' } }
  const resolving = hooks1['experimental.model.resolve'](route1)

  await removeStarted
  await dispose1?.()
  finishRemove()
  await resolving
  expect(route1.model.id).toBe('normal')
  expect(waitCalls).toBe(0)
  const afterStopPrompt = { sessionID, delivery: 'steer' }

  hooks1.prompt(afterStopPrompt)
  expect(afterStopPrompt.delivery).toBe('steer')

  // 2. If a recovered turn aborts before reaching context(), session.wait settling clears active so prompts are not queued forever.
  const token2 = `deck-${crypto.randomUUID()}`
  const hooks2: Record<string, (event: any) => unknown> = {}
  const model2: any = { id: '', providerID: 'fixture' }
  let settleWait!: () => void
  const waitPromise = new Promise<void>((done) => {
    settleWait = done
  })
  const ctx2 = {
    location,
    options: {},
    storage: {
      get: async () => {},
      set: async () => {},
      scan: async () => ({ entries: [{ key: `panel-launch/${sessionID}/${token2}`, value: true }] }),
      remove: async () => {},
    },
    command: { list: async () => ({ data: [] }), transform: async () => registration },
    aisdk: {
      hook: async (name: string, fn: (event: any) => unknown) => {
        hooks2[name] = fn

        return registration
      },
    },
    model: {
      transform: async (fn: any) => {
        fn({
          provider: { list: () => [{ provider: { id: 'fixture' } }] },
          get: () => {},
          update: (_: string, id: string, edit: any) => {
            model2.id = id
            edit(model2)
          },
        })

        return registration
      },
    },
    session: {
      hook: async (name: string, fn: (event: any) => unknown) => {
        hooks2[name] = fn

        return registration
      },
      context: async () => [
        { type: 'assistant', model: model2, content: [{ type: 'tool', name: 'deck_open', id: token2 }] },
      ],
      get: async () => ({ id: sessionID, location, time: {} }),
      prompt: async () => {},
      wait: () => waitPromise,
    },
    mcp: { transform: async () => registration, list: async () => ({ data: [] }) },
  }
  const dispose2 = await setupDeckCommand(ctx2 as unknown as Context)

  try {
    const route2 = { sessionID, kind: 'primary', model: { providerID: 'fixture', id: 'normal' } }

    await hooks2['experimental.model.resolve'](route2)
    expect(route2.model.id).toBe(model2.id)

    const queuedPrompt = { sessionID, delivery: 'steer' }

    hooks2.prompt(queuedPrompt)
    expect(queuedPrompt.delivery).toBe('queue')

    // Turn aborts without invoking hooks2.context; session.wait settles and cleans up active.
    settleWait()
    await Bun.sleep(0)

    const normalPrompt = { sessionID, delivery: 'steer' }

    hooks2.prompt(normalPrompt)
    expect(normalPrompt.delivery).toBe('steer')
  } finally {
    await dispose2?.()
  }
})
