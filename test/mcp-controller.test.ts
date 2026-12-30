import { heapStats } from 'bun:jsc'
import { expect, test } from 'bun:test'
import { getEventListeners } from 'node:events'
import { createMemo, createRoot } from 'solid-js'

import { createNativeMcpSource } from '../src/app/native/mcp-source'
import { createV2McpSource } from '../src/app/opencode-v2/mcp-source'
import { createMcpController, matchingMcpPreset } from '../src/entities/mcp'
import { preferencesScope } from '../src/shared/config'
import { locationTargetKey } from '../src/shared/lib/location'

import type { DesiredMcpState } from '../src/entities/preferences/model/schema'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

function deferred<Value>() {
  let resolve!: (value: Value) => void
  let reject!: (cause: unknown) => void
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })

  return { promise, resolve, reject }
}

test('matches MCP presets by the complete live server states', () => {
  const items = [
    { name: 'wiki', status: 'connected' as const },
    { name: 'tracker', status: 'disabled' as const },
  ]
  const states = { wiki: 'enabled' as const, tracker: 'disabled' as const }

  expect(matchingMcpPreset(items, { Work: states })).toBe('Work')
  expect(matchingMcpPreset(items, { Partial: { wiki: 'enabled' } })).toBeUndefined()
  expect(matchingMcpPreset(items, { Extra: { ...states, other: 'disabled' } })).toBeUndefined()
  expect(matchingMcpPreset(items, { Different: { ...states, tracker: 'enabled' } })).toBeUndefined()
  expect(matchingMcpPreset([{ name: 'wiki', status: 'failed' }], { Work: { wiki: 'disabled' } })).toBeUndefined()
  expect(matchingMcpPreset([], { Empty: {} })).toBeUndefined()
  expect(matchingMcpPreset(items, { Work: states, Focus: states })).toBe('Focus')
})

function preferences(initial: Record<string, DesiredMcpState> = {}) {
  let values = { ...initial }

  return {
    access: {
      load: async () => {},
      desiredMcpState: (_scope: string, name: string) => values[name],
      setDesiredMcpState: (_scope: string, name: string, state: DesiredMcpState) => {
        values = { ...values, [name]: state }
      },
      setDesiredMcpStates: (_scope: string, states: Record<string, DesiredMcpState>) => {
        values = { ...values, ...states }
      },
    },
    values: () => values,
  }
}

test('read-only MCP keeps live rows and does not persist actions unsupported by the active host', async () => {
  const saved = preferences({ wiki: 'enabled' })
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { directory: '/repo', worktree: '/repo' },
      mcp: () => [{ name: 'wiki', status: 'connected' }],
    },
    client: {
      mcp: { status: async () => ({ data: { wiki: { status: 'connected' } } }) },
    },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  expect(controller.list()[0]?.status).toBe('connected')
  await Promise.resolve(expect(controller.toggle('wiki')).rejects.toThrow('does not expose'))
  await Promise.resolve(
    expect(controller.applyPreset('Offline', { wiki: 'disabled' })).rejects.toThrow('does not expose'),
  )
  expect(saved.values()).toEqual({ wiki: 'enabled' })
  expect(controller.mutating()).toBe(false)
})

test('reapplies enabled and disabled MCP preferences after a session change', async () => {
  let status = 'connected'
  let isPersist = true
  const saved = preferences({ wiki: 'disabled' })
  const disconnects: Record<string, unknown>[] = []
  const connects: Record<string, unknown>[] = []
  const route = { name: 'session', params: { sessionID: 'session-1' } }

  const api = {
    route: {
      get current() {
        return route
      },
    },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      session: { get: () => ({ directory: '/repo', workspaceID: 'workspace-1' }) },
      mcp: () => [{ name: 'wiki', status }],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status } } }),
        disconnect: (input: Record<string, unknown>) => {
          disconnects.push(input)
          status = 'disabled'

          return Promise.resolve({ data: true })
        },
        connect: (input: Record<string, unknown>) => {
          connects.push(input)
          status = 'connected'

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi

  const controller = createMcpController(api, () => isPersist, saved.access)

  await controller.activate()
  expect(disconnects).toEqual([{ name: 'wiki', directory: '/repo', workspace: 'workspace-1' }])

  status = 'connected'
  route.params.sessionID = 'session-2'
  await controller.activate()
  expect(disconnects).toHaveLength(2)

  await controller.toggle('wiki')
  expect(connects).toEqual([{ name: 'wiki', directory: '/repo', workspace: 'workspace-1' }])
  expect(saved.values()).toEqual({ wiki: 'enabled' })

  status = 'disabled'
  await controller.activate()
  expect(connects).toHaveLength(2)
  expect(disconnects).toHaveLength(2)

  saved.access.setDesiredMcpState('/repo', 'wiki', 'disabled')
  status = 'connected'
  isPersist = false
  await controller.activate()
  expect(disconnects).toHaveLength(2)

  isPersist = true
  await controller.activate()
  expect(disconnects).toHaveLength(3)
})

test('leaves MCP servers without a saved state unchanged', async () => {
  const connects: unknown[] = []
  const disconnects: unknown[] = []
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { context7: { status: 'connected' }, wiki: { status: 'disabled' } } }),
        connect: (...args: unknown[]) => {
          connects.push(args)

          return Promise.resolve({ data: true })
        },
        disconnect: (...args: unknown[]) => {
          disconnects.push(args)

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi

  await createMcpController(api, () => true, preferences().access).activate()
  expect(connects).toHaveLength(0)
  expect(disconnects).toHaveLength(0)
})

test('waits for preference hydration before applying MCP state', async () => {
  let hydrate: (() => void) | undefined
  let isHydrated = false
  const disconnects: unknown[] = []
  const api = {
    route: { current: { name: 'home' } },
    state: { path: { worktree: '/repo' }, mcp: () => [] },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status: 'connected' } } }),
        disconnect: (...args: unknown[]) => {
          disconnects.push(args)

          return Promise.resolve({ data: true })
        },
        connect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const access = {
    load: () =>
      new Promise<void>((resolve) => {
        hydrate = () => {
          isHydrated = true
          resolve()
        }
      }),
    desiredMcpState: () => (isHydrated ? ('disabled' as const) : undefined),
    setDesiredMcpState: () => {},
  }

  const activation = createMcpController(api, () => true, access).activate()

  await Promise.resolve()
  expect(disconnects).toHaveLength(0)
  hydrate?.()
  await activation
  expect(disconnects).toHaveLength(1)
})

test('records a toggle synchronously before starting the MCP mutation', async () => {
  const order: string[] = []
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo' },
      mcp: () => [{ name: 'wiki', status: 'connected' }],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status: 'disabled' } } }),
        disconnect: () => {
          order.push('disconnect')

          return Promise.resolve({ data: true })
        },
        connect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const access = {
    load: async () => {},
    desiredMcpState: (): undefined => {},
    setDesiredMcpState: () => order.push('desired'),
  }

  await createMcpController(api, () => true, access).toggle('wiki')
  expect(order).toEqual(['desired', 'disconnect'])
})

test('keeps a newer MCP route ready when an older route fails late', async () => {
  type Result = { data: Record<string, { status: 'connected' }> }
  const responses: ReturnType<typeof deferred<Result>>[] = []
  const route = { name: 'session', params: { sessionID: 'session-a' } }
  const api = {
    route: { current: route },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      session: {
        get: (sessionID: string) => ({ directory: `/repo/${sessionID}`, workspaceID: `workspace-${sessionID}` }),
      },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: () => {
          const response = deferred<Result>()

          responses.push(response)

          return response.promise
        },
      },
    },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  const first = controller.refresh()

  route.params.sessionID = 'session-b'
  const secondTarget = controller.target()
  const second = controller.refresh(secondTarget)

  responses[1].resolve({ data: { current: { status: 'connected' } } })
  await second
  responses[0].reject(new Error('late workspace failure'))
  await Promise.resolve(expect(first).rejects.toThrow('late workspace failure'))

  expect(controller.list().map((item) => item.name)).toEqual(['current'])
  expect(controller.state().status).toBe('ready')
  expect(controller.state().error).toBeUndefined()
})

test('tracks failed MCP mutations per server and retries the failed operation', async () => {
  let status = 'connected'
  let isFail = true
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status }],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status } } }),
        disconnect: () => {
          if (isFail) return Promise.reject(new Error('disconnect failed'))

          status = 'disabled'

          return Promise.resolve({ data: true })
        },
        connect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, preferences().access)

  await controller.refresh()
  await Promise.resolve(expect(controller.toggle('wiki')).rejects.toThrow('disconnect failed'))
  expect(controller.list()).toEqual([{ name: 'wiki', status: 'connected' }])
  expect(controller.serverState('wiki')).toMatchObject({
    status: 'error',
    error: { operation: 'disconnect MCP server', message: 'disconnect failed', retryable: true },
  })

  isFail = false
  await controller.retryServer('wiki')
  expect(controller.serverState('wiki').status).toBe('ready')
  expect(controller.list()).toEqual([{ name: 'wiki', status: 'disabled', error: undefined }])
})

test('reports every MCP server whose saved state restoration failed', async () => {
  const toasts: { message: string }[] = []
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status: 'connected' }, tracker: { status: 'connected' } } }),
        disconnect: ({ name }: { name: string }) => Promise.reject(new Error(`${name} unavailable`)),
        connect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: (toast: { message: string }) => toasts.push(toast) },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const saved = preferences({ wiki: 'disabled', tracker: 'disabled' })

  await createMcpController(api, () => true, saved.access).activate()

  expect(toasts.map((toast) => toast.message)).toEqual(['Could not restore: tracker, wiki'])
})

test('connect all runs concurrently, reports partial progress, and retries only failures', async () => {
  const pending = deferred<{ data: true }>()
  const calls: string[] = []
  const disconnects: string[] = []
  const states: Record<string, string> = { context7: 'disabled', tracker: 'disabled', wiki: 'connected' }
  let isTrackerFails = true
  const saved = preferences()
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => Object.entries(states).map(([name, status]) => ({ name, status })),
    },
    client: {
      mcp: {
        status: () =>
          Promise.resolve({
            data: Object.fromEntries(Object.entries(states).map(([name, status]) => [name, { status }])),
          }),
        connect: ({ name }: { name: string }) => {
          calls.push(name)

          if (name === 'context7') return pending.promise.then((result) => ((states[name] = 'connected'), result))

          if (isTrackerFails) return Promise.reject(new Error('tracker unavailable'))

          states[name] = 'connected'

          return Promise.resolve({ data: true as const })
        },
        disconnect: ({ name }: { name: string }) => {
          disconnects.push(name)
          states[name] = 'disabled'

          return Promise.resolve({ data: true as const })
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.refresh()

  const request = controller.connectAll()

  await Promise.resolve()
  expect(calls).toEqual(['context7', 'tracker'])
  expect(controller.bulkState()).toMatchObject({ action: 'connect', status: 'running', total: 2 })
  pending.resolve({ data: true })
  await request

  expect(controller.bulkState()).toMatchObject({ status: 'error', completed: 2, failed: ['tracker'] })
  expect(saved.values()).toEqual({ context7: 'enabled', tracker: 'enabled' })

  isTrackerFails = false
  await controller.retryBulk()
  expect(calls).toEqual(['context7', 'tracker', 'tracker'])
  expect(controller.bulkState()).toMatchObject({ status: 'ready', completed: 1, failed: [] })

  await controller.disconnectAll()
  expect(disconnects).toEqual(['context7', 'tracker', 'wiki'])
  expect(controller.bulkState()).toMatchObject({ action: 'disconnect', status: 'ready', completed: 3, failed: [] })
  expect(saved.values()).toEqual({ context7: 'disabled', tracker: 'disabled', wiki: 'disabled' })
})

test('a context change leaves an aborted bulk operation idle instead of successful', async () => {
  const current = { key: 'old', scope: '/old', routing: { directory: '/old' } }
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/old', directory: '/old' },
      mcp: () => [{ name: 'wiki', status: 'disabled' }],
    },
    client: {
      mcp: {
        connect: (_input: unknown, options: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
          }),
        disconnect: () => Promise.resolve({ data: true }),
        status: () => Promise.resolve({ data: { wiki: { status: 'disabled' } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  const request = controller.connectAll(current)

  await Promise.resolve()
  controller.deactivate(current)
  await request
  expect(controller.bulkState(current)).toMatchObject({ action: 'connect', status: 'idle', completed: 0, failed: [] })
})

test('applies mixed MCP presets and retries only failed actions', async () => {
  const states: Record<string, string> = { context7: 'connected', tracker: 'disabled', wiki: 'connected' }
  const calls: string[] = []
  let isTrackerFails = true
  const saved = preferences()
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => Object.entries(states).map(([name, status]) => ({ name, status })),
    },
    client: {
      mcp: {
        status: () =>
          Promise.resolve({
            data: Object.fromEntries(Object.entries(states).map(([name, status]) => [name, { status }])),
          }),
        connect: ({ name }: { name: string }) => {
          calls.push(`connect:${name}`)

          if (name === 'tracker' && isTrackerFails) return Promise.reject(new Error('tracker unavailable'))

          states[name] = 'connected'

          return Promise.resolve({ data: true as const })
        },
        disconnect: ({ name }: { name: string }) => {
          calls.push(`disconnect:${name}`)
          states[name] = 'disabled'

          return Promise.resolve({ data: true as const })
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.refresh()

  await controller.applyPreset('Focus', {
    context7: 'disabled',
    tracker: 'enabled',
    wiki: 'enabled',
    future: 'disabled',
  })
  expect(calls).toEqual(['disconnect:context7', 'connect:tracker'])
  expect(saved.values()).toEqual({ context7: 'disabled', tracker: 'enabled', wiki: 'enabled', future: 'disabled' })
  expect(controller.selectedPreset()).toBe('Focus')
  expect(controller.bulkState()).toMatchObject({
    action: 'preset',
    preset: 'Focus',
    status: 'error',
    failed: ['tracker'],
  })

  isTrackerFails = false
  await controller.retryBulk()
  expect(calls).toEqual(['disconnect:context7', 'connect:tracker', 'connect:tracker'])
  expect(controller.bulkState()).toMatchObject({ action: 'preset', preset: 'Focus', status: 'ready', failed: [] })
  controller.renameSelectedPreset('Focus')
  expect(controller.selectedPreset()).toBeUndefined()
})

test('group toggles persist the entire bucket and retry only its failed servers', async () => {
  const statuses: Record<string, string> = { alpha: 'disabled', beta: 'connected', outside: 'disabled' }
  const calls: string[] = []
  const saved = preferences()
  let fail = true
  const route = { current: { name: 'session', params: { sessionID: 'first' } } }
  const api = {
    route,
    state: {
      path: { worktree: '/workspace', directory: '/workspace' },
      session: { get: (id: string) => ({ directory: `/workspace/${id}` }) },
      mcp: () => Object.entries(statuses).map(([name, status]) => ({ name, status })),
    },
    client: {
      mcp: {
        status: () =>
          Promise.resolve({
            data: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status }])),
          }),
        connect: ({ name }: { name: string }) => {
          calls.push(`connect:${name}`)

          if (name === 'alpha' && fail) return Promise.reject(new Error('alpha unavailable'))

          statuses[name] = 'connected'

          return Promise.resolve({ data: true })
        },
        disconnect: ({ name }: { name: string }) => {
          calls.push(`disconnect:${name}`)
          statuses[name] = 'disabled'

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast() {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.refresh()
  const first = controller.target()

  await controller.toggleGroup('Docs', ['alpha', 'beta'], first)
  expect(calls).toEqual(['connect:alpha'])
  expect(saved.values()).toEqual({ alpha: 'enabled', beta: 'enabled' })
  expect(controller.bulkState(first)).toMatchObject({
    action: 'connect',
    group: 'Docs',
    status: 'error',
    failed: ['alpha'],
  })
  fail = false
  await controller.retryBulk(first)
  expect(calls).toEqual(['connect:alpha', 'connect:alpha'])
  expect(controller.bulkState(first)).toMatchObject({ group: 'Docs', status: 'ready', failed: [] })

  await controller.toggleGroup('Docs', ['alpha', 'beta'], first)
  expect(calls.slice(2)).toEqual(['disconnect:alpha', 'disconnect:beta'])
  expect(saved.values()).toEqual({ alpha: 'disabled', beta: 'disabled' })
  expect(statuses.outside).toBe('disabled')

  route.current.params.sessionID = 'second'
  expect(controller.toggleGroup('Docs', ['alpha', 'beta'], first)).toBeUndefined()
  expect(calls).toHaveLength(4)
})

test('does not apply a preset during an individual mutation', async () => {
  const pending = deferred<{ data: true }>()
  const saved = preferences()
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status: 'disabled' }],
    },
    client: {
      mcp: {
        connect: () => pending.promise,
        disconnect: () => Promise.resolve({ data: true }),
        status: () => Promise.resolve({ data: { wiki: { status: 'disabled' } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  const mutation = controller.toggle('wiki')

  expect(controller.mutating()).toBe(true)
  expect(controller.applyPreset('Disabled', { wiki: 'disabled' })).toBeUndefined()
  expect(controller.selectedPreset()).toBeUndefined()
  expect(saved.values()).toEqual({ wiki: 'enabled' })
  pending.resolve({ data: true })
  await mutation
})

test('a successful row retry clears its stale bulk failure', async () => {
  let isFails = true
  let calls = 0
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status: 'disabled' }],
    },
    client: {
      mcp: {
        connect: () => {
          calls++

          return isFails ? Promise.reject(new Error('unavailable')) : Promise.resolve({ data: true })
        },
        disconnect: () => Promise.resolve({ data: true }),
        status: () => Promise.resolve({ data: { wiki: { status: 'disabled' } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  await controller.connectAll()
  expect(controller.bulkState()).toMatchObject({ status: 'error', failed: ['wiki'] })
  isFails = false
  await controller.retryServer('wiki')
  expect(controller.bulkState()).toMatchObject({ status: 'ready', failed: [] })
  expect(controller.retryBulk()).toBeUndefined()
  expect(calls).toBe(2)
})

test('updating a failed preset invalidates its old retry plan', async () => {
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status: 'disabled' }],
    },
    client: {
      mcp: {
        connect: () => Promise.reject(new Error('unavailable')),
        disconnect: () => Promise.resolve({ data: true }),
        status: () => Promise.resolve({ data: { wiki: { status: 'disabled' } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  await controller.applyPreset('Work', { wiki: 'enabled' })
  expect(controller.bulkState()).toMatchObject({ status: 'error', failed: ['wiki'] })
  controller.updateSelectedPreset('Work')
  expect(controller.bulkState()).toMatchObject({ status: 'idle', failed: [], total: 0 })
  expect(controller.retryBulk()).toBeUndefined()
})

test('external MCP changes clear a selected preset indicator', async () => {
  let status = 'connected'
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status }],
    },
    client: {
      mcp: {
        connect: () => Promise.resolve({ data: true }),
        disconnect: () => Promise.resolve({ data: true }),
        status: () => Promise.resolve({ data: { wiki: { status } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  await controller.applyPreset('Work', { wiki: 'enabled' })
  expect(controller.selectedPreset()).toBe('Work')
  status = 'disabled'
  await controller.refresh(undefined, true)
  expect(controller.selectedPreset()).toBeUndefined()
})

test('turns off unhealthy and pending servers and allows reconnecting them', async () => {
  for (const initial of ['failed', 'needs_auth', 'needs_client_registration', 'pending'] as const) {
    let status: string = initial
    const disconnects: string[] = []
    const connects: string[] = []
    const saved = preferences()
    const api = {
      route: { current: { name: 'home' } },
      state: {
        path: { worktree: '/repo', directory: '/repo' },
        mcp: () => [{ name: 'wiki', status }],
      },
      client: {
        mcp: {
          status: () => Promise.resolve({ data: { wiki: { status } } }),
          connect: ({ name }: { name: string }) => {
            connects.push(name)
            status = 'connected'

            return Promise.resolve({ data: true })
          },
          disconnect: ({ name }: { name: string }) => {
            disconnects.push(name)
            status = 'disabled'

            return Promise.resolve({ data: true })
          },
        },
      },
      ui: { toast: () => {} },
      lifecycle: { signal: new AbortController().signal },
    } as unknown as TuiPluginApi
    const controller = createMcpController(api, () => true, saved.access)

    await controller.refresh()
    await controller.toggle('wiki')
    expect(disconnects).toEqual(['wiki'])
    expect(connects).toEqual([])
    expect(saved.values()).toEqual({ wiki: 'disabled' })
    expect(controller.list()).toEqual([{ name: 'wiki', status: 'disabled', error: undefined }])

    await controller.toggle('wiki')
    expect(connects).toEqual(['wiki'])
    expect(saved.values()).toEqual({ wiki: 'enabled' })
    expect(controller.list()).toEqual([{ name: 'wiki', status: 'connected', error: undefined }])
  }
})

test('a pending connect can be turned off while its mutation is still in flight', async () => {
  let status = 'disabled'
  const calls: string[] = []
  const saved = preferences()
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => [{ name: 'wiki', status }],
    },
    client: {
      mcp: {
        status: () => Promise.resolve({ data: { wiki: { status } } }),
        connect: (_input: unknown, options: { signal: AbortSignal }) => {
          calls.push('connect')
          status = 'pending'

          return new Promise((_resolve, reject) => {
            const abort = () => reject(new DOMException('Aborted', 'AbortError'))

            if (options.signal.aborted) return abort()

            options.signal.addEventListener('abort', abort, { once: true })
          })
        },
        disconnect: () => {
          calls.push('disconnect')
          status = 'disabled'

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.refresh()
  const connecting = controller.toggle('wiki').catch((error) => error)

  expect(calls).toEqual(['connect'])
  expect(controller.mutating()).toBe(true)
  await controller.refresh(undefined, true)
  expect(controller.list()).toEqual([{ name: 'wiki', status: 'pending' }])

  await controller.toggle('wiki')
  expect(calls).toEqual(['connect', 'disconnect'])
  expect(saved.values()).toEqual({ wiki: 'disabled' })
  expect(controller.mutating()).toBe(false)
  expect(await connecting).toMatchObject({ name: 'AbortError' })
})

test('group and bulk controls disconnect failed and pending servers', async () => {
  const statuses: Record<string, string> = { alpha: 'failed', beta: 'pending', gamma: 'disabled' }
  const calls: string[] = []
  const saved = preferences()
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => Object.entries(statuses).map(([name, status]) => ({ name, status })),
    },
    client: {
      mcp: {
        status: () =>
          Promise.resolve({
            data: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status }])),
          }),
        connect: ({ name }: { name: string }) => {
          calls.push(`connect:${name}`)
          statuses[name] = 'connected'

          return Promise.resolve({ data: true })
        },
        disconnect: ({ name }: { name: string }) => {
          calls.push(`disconnect:${name}`)
          statuses[name] = 'disabled'

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.refresh()
  await controller.toggleGroup('Docs', ['alpha', 'beta'], controller.target())
  expect(calls).toEqual(['disconnect:alpha', 'disconnect:beta'])
  expect(saved.values()).toEqual({ alpha: 'disabled', beta: 'disabled' })
  expect(controller.bulkState()).toMatchObject({ action: 'disconnect', status: 'ready', failed: [] })

  statuses.alpha = 'failed'
  statuses.beta = 'pending'
  statuses.gamma = 'disabled'
  calls.length = 0
  await controller.refresh(undefined, true)
  await controller.connectAll()
  expect(calls).toEqual(['connect:gamma'])

  statuses.alpha = 'failed'
  statuses.beta = 'pending'
  calls.length = 0
  await controller.refresh(undefined, true)
  await controller.disconnectAll()
  expect(calls.sort()).toEqual(['disconnect:alpha', 'disconnect:beta', 'disconnect:gamma'])
  expect(saved.values()).toMatchObject({ alpha: 'disabled', beta: 'disabled', gamma: 'disabled' })
})

test('restores remembered states for failed and pending servers', async () => {
  const statuses: Record<string, string> = { tracker: 'pending', wiki: 'failed' }
  const calls: string[] = []
  const saved = preferences({ tracker: 'disabled', wiki: 'enabled' })
  const api = {
    route: { current: { name: 'home' } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      mcp: () => Object.entries(statuses).map(([name, status]) => ({ name, status })),
    },
    client: {
      mcp: {
        status: () =>
          Promise.resolve({
            data: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status }])),
          }),
        connect: ({ name }: { name: string }) => {
          calls.push(`connect:${name}`)
          statuses[name] = 'connected'

          return Promise.resolve({ data: true })
        },
        disconnect: ({ name }: { name: string }) => {
          calls.push(`disconnect:${name}`)
          statuses[name] = 'disabled'

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access)

  await controller.activate()
  expect(calls.sort()).toEqual(['connect:wiki', 'disconnect:tracker'])
  expect(controller.list()).toEqual([
    { name: 'tracker', status: 'disabled', error: undefined },
    { name: 'wiki', status: 'connected', error: undefined },
  ])
})

test('the v2 terminal leaves only the plugin-owned transport out of groups, restoration and presets', async () => {
  const saved = preferences({ deck: 'disabled' })
  const calls: string[] = []
  const location = { directory: '/repo' }
  const item = { name: 'deck', status: { status: 'connected' } }
  let deck = item
  const context = {
    data: {
      location: {
        mcp: {
          server: {
            list: () => [deck, { name: 'docs', status: { status: 'connected' } }],
            sync: async () => {},
            invalidate: () => {},
          },
        },
      },
    },
    client: {
      rpc: () => ({
        state: async (_: unknown, options: unknown) => {
          expect(options).toEqual({ location })

          return JSON.stringify({ ownsDeck: deck === item })
        },
      }),
    },
  } as unknown as Parameters<typeof createV2McpSource>[0]
  const api = {
    route: { current: { name: 'home' } },
    state: { path: { directory: '/repo', worktree: '/repo' } },
    client: { mcp: { disconnect: async ({ name }: { name: string }) => calls.push(name) } },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => true, saved.access, createV2McpSource(context))

  await controller.activate()
  expect(controller.capturePreset()).toEqual({ docs: 'enabled' })
  await controller.applyPreset('Legacy', { deck: 'enabled', docs: 'disabled' })
  expect(calls).toEqual(['docs'])
  expect(saved.values().deck).toBe('disabled')
  deck = { ...item }
  await controller.refresh()
  expect(controller.capturePreset()).toEqual({ deck: 'enabled', docs: 'enabled' })
})

test('bounds rebuildable state across 10,000 targets while protecting retries, in-flight mutations and disposal', async () => {
  const lifecycle = new AbortController()
  let route = { name: 'session', params: { sessionID: 'retry-row' } }
  const pendingMutation = deferred<{ data: true }>()
  let failRow = true
  let failBulk = true
  const payload = Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [
      `server-${index}`,
      { status: index % 2 === 0 ? 'connected' : 'disabled' },
    ]),
  )
  const api = {
    route: {
      get current() {
        return route
      },
    },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      session: {
        get: (sessionID: string) => ({ directory: `/repo/${sessionID}`, workspaceID: `ws-${sessionID}` }),
      },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: async () => ({ data: payload }),
        connect: ({ name, directory }: { name: string; directory?: string }) => {
          if (directory === '/repo/inflight') return pendingMutation.promise

          if (directory === '/repo/retry-row' && name === 'server-1' && failRow)
            return Promise.reject(new Error('row failed'))

          if (directory === '/repo/retry-bulk' && name === 'server-1' && failBulk)
            return Promise.reject(new Error('bulk failed'))

          return Promise.resolve({ data: true })
        },
        disconnect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: lifecycle.signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  const rowTarget = controller.target()

  await controller.refresh(rowTarget)
  await Promise.resolve(expect(controller.toggle('server-1')).rejects.toThrow('row failed'))

  route = { name: 'session', params: { sessionID: 'retry-bulk' } }
  const bulkTarget = controller.target()

  await controller.refresh(bulkTarget)
  await controller.connectAll(bulkTarget)
  expect(controller.bulkState(bulkTarget)).toMatchObject({ status: 'error', failed: ['server-1'] })
  controller.deactivate(bulkTarget)

  route = { name: 'session', params: { sessionID: 'inflight' } }
  const inflightTarget = controller.target()

  await controller.refresh(inflightTarget)
  const inflightCall = controller.toggle('server-1').catch(() => {})

  expect(controller.mutating(inflightTarget)).toBe(true)

  Bun.gc(true)
  const heapBefore = heapStats().heapSize

  const total = 10_000

  for (let index = 0; index < total; index++) {
    route = { name: 'session', params: { sessionID: `churn-${index}` } }
    const current = controller.target()

    await controller.activate(current)

    if (index % 25 === 0) await controller.applyPreset('Work', { 'server-0': 'enabled' }, current)

    controller.deactivate(current)
  }

  Bun.gc(true)
  const heapDelta = heapStats().heapSize - heapBefore

  expect(heapDelta).toBeLessThan(8 * 1024 * 1024)

  let retained = 0

  for (let index = 0; index < total; index++) {
    const key = locationTargetKey(`/repo/churn-${index}`, `ws-churn-${index}`)
    const sample = { key, scope: `/repo/churn-${index}`, routing: { directory: `/repo/churn-${index}` } }

    if (controller.state(sample).status === 'ready') retained++
  }

  expect(retained).toBe(100)

  // Protected targets survived 10,000-target churn intact.
  expect(controller.serverState('server-1', rowTarget).status).toBe('error')
  expect(controller.bulkState(bulkTarget)).toMatchObject({ status: 'error', failed: ['server-1'] })
  expect(controller.mutating(inflightTarget)).toBe(true)

  failRow = false
  await controller.retryServer('server-1', rowTarget)
  expect(controller.serverState('server-1', rowTarget).status).toBe('ready')

  failBulk = false
  route = { name: 'session', params: { sessionID: 'retry-bulk' } }
  await controller.retryBulk(bulkTarget)
  expect(controller.bulkState(bulkTarget)).toMatchObject({ status: 'ready', failed: [] })

  pendingMutation.resolve({ data: true })
  await inflightCall
  expect(controller.mutating(inflightTarget)).toBe(false)

  // Session removal releases an unprotected inactive target and ignores active/protected ones.
  const recentKey = locationTargetKey(`/repo/churn-${total - 1}`, `ws-churn-${total - 1}`)
  const recentTarget = {
    key: recentKey,
    scope: `/repo/churn-${total - 1}`,
    routing: { directory: `/repo/churn-${total - 1}` },
  }

  expect(controller.state(recentTarget).status).toBe('ready')
  expect(controller.releaseTarget(bulkTarget.key)).toBe(false)
  expect(controller.releaseTarget(recentKey)).toBe(true)
  expect(controller.state(recentTarget)).toEqual({ status: 'idle' })

  controller.dispose()
  expect(controller.state(bulkTarget)).toEqual({ status: 'idle' })
  expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(0)
}, 15_000)

test('returning to a target while activation and bulk promises are pending isolates stale completions', async () => {
  type StatusResult = { data: Record<string, { status: 'connected' | 'disabled' }> }
  const hydration = deferred<void>()
  const statusCalls: ReturnType<typeof deferred<StatusResult>>[] = []
  const connectCalls: ReturnType<typeof deferred<{ data: true }>>[] = []
  let customStatus: (() => Promise<StatusResult>) | undefined
  let autoConnect = false
  const toasts: string[] = []
  let route = { name: 'session', params: { sessionID: 'target-a' } }
  const api = {
    route: {
      get current() {
        return route
      },
    },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      session: {
        get: (sessionID: string) => ({ directory: `/repo/${sessionID}`, workspaceID: `ws-${sessionID}` }),
      },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: () => {
          if (customStatus) return customStatus()

          const call = deferred<StatusResult>()

          statusCalls.push(call)

          return call.promise
        },
        connect: () => {
          if (autoConnect) return Promise.resolve({ data: true })

          const call = deferred<{ data: true }>()

          connectCalls.push(call)

          return call.promise
        },
        disconnect: () => Promise.resolve({ data: true }),
      },
    },
    ui: { toast: (toast: { message: string }) => toasts.push(toast.message) },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const access = {
    load: () => hydration.promise,
    desiredMcpState: (_scope: string, name: string) => (name === 'wiki' ? ('enabled' as const) : undefined),
    setDesiredMcpState: () => {},
  }
  const controller = createMcpController(api, () => true, access)
  const targetA = controller.target()

  // Start first activation on A while hydration is pending, switch to B, then return to A.
  const firstActivation = controller.activate(targetA)

  route = { name: 'session', params: { sessionID: 'target-b' } }
  controller.deactivate(targetA)
  route = { name: 'session', params: { sessionID: 'target-a' } }
  const secondActivation = controller.activate(targetA)

  hydration.resolve()
  await Bun.sleep(0)

  // Superseded firstActivation must not start a duplicate refresh.
  expect(statusCalls).toHaveLength(1)
  statusCalls[0].resolve({ data: { wiki: { status: 'disabled' } } })
  await Bun.sleep(0)
  expect(connectCalls).toHaveLength(1)

  // Leave and return to A while restore connect is still pending (stubborn server ignoring abort).
  controller.deactivate(targetA)
  const thirdActivation = controller.activate(targetA)

  await Bun.sleep(0)
  expect(statusCalls).toHaveLength(2)
  statusCalls[1].resolve({ data: { wiki: { status: 'connected' } } })
  await Bun.sleep(0)
  expect(statusCalls).toHaveLength(3)
  statusCalls[2].resolve({ data: { wiki: { status: 'connected' } } })
  await thirdActivation

  // Late failure from superseded restore connect must not toast or poison A.
  connectCalls[0].reject(new Error('late stubborn error'))
  await Promise.allSettled([firstActivation, secondActivation])
  expect(toasts).toEqual([])
  expect(controller.list(targetA).map((item) => item.status)).toEqual(['connected'])

  // Monotonic bulk generation prevents ABA corruption when returning while a bulk refresh is pending.
  autoConnect = true
  customStatus = () => Promise.resolve({ data: { wiki: { status: 'disabled' } } })
  await controller.refresh(targetA, true)

  const bulkRefresh1 = deferred<StatusResult>()
  const bulkRefresh2 = deferred<StatusResult>()
  let bulkRefreshIndex = 0

  customStatus = () => (bulkRefreshIndex++ === 0 ? bulkRefresh1.promise : bulkRefresh2.promise)

  const bulk1 = controller.connectAll(targetA)

  await Bun.sleep(0)
  // bulk1 is now awaiting post-bulk refresh; deactivate and immediately start a new bulk on A.
  controller.deactivate(targetA)
  expect(controller.bulkState(targetA).status).toBe('idle')

  const bulk2 = controller.connectAll(targetA)

  await Bun.sleep(0)
  // Settle bulk1's stale refresh first; it must not complete bulk2 prematurely.
  bulkRefresh1.resolve({ data: { wiki: { status: 'disabled' } } })
  await bulk1
  expect(controller.bulkState(targetA).status).toBe('running')

  bulkRefresh2.resolve({ data: { wiki: { status: 'connected' } } })
  await bulk2
  expect(controller.bulkState(targetA)).toMatchObject({ action: 'connect', status: 'ready', completed: 1, failed: [] })
})

test('terminal teardown blocks post-dispose operations, late completions, reconnect retries and already-aborted signals', async () => {
  let reads = 0
  let writes = 0
  let prefWrites = 0
  let loads = 0
  const toasts: string[] = []
  const stubbornRefresh = deferred<{ data: Record<string, { status: 'connected' | 'disabled' }> }>()
  const stubbornConnect = deferred<{ data: true }>()
  let mode: 'seed' | 'stubborn' | 'fail-reconnect' = 'seed'
  const lifecycle = new AbortController()
  const api = {
    route: { current: { name: 'session', params: { sessionID: 'ses-1' } } },
    state: {
      path: { worktree: '/repo', directory: '/repo' },
      session: { get: () => ({ directory: '/repo/ses-1', workspaceID: 'ws-1' }) },
      mcp: () => [{ name: 'wiki', status: 'disabled' }],
    },
    client: {
      mcp: {
        status: () => {
          reads++

          if (mode === 'stubborn') return stubbornRefresh.promise

          if (mode === 'fail-reconnect') return Promise.reject(new TypeError('offline'))

          return Promise.resolve({ data: { wiki: { status: 'disabled' } } })
        },
        connect: () => {
          writes++

          if (mode === 'stubborn') return stubbornConnect.promise

          return Promise.resolve({ data: true })
        },
        disconnect: () => {
          writes++

          return Promise.resolve({ data: true })
        },
      },
    },
    ui: { toast: (toast: { message: string }) => toasts.push(toast.message) },
    lifecycle: { signal: lifecycle.signal },
  } as unknown as TuiPluginApi
  const access = {
    load: async () => {
      loads++
    },
    desiredMcpState: () => 'enabled' as const,
    setDesiredMcpState: () => {
      prefWrites++
    },
  }
  const controller = createMcpController(api, () => true, access)
  const current = controller.target()

  await controller.refresh(current)
  expect(controller.list(current)).toHaveLength(1)

  // Start stubborn refresh and mutation, plus a reconnect waiting in retry backoff.
  mode = 'stubborn'
  const pendingRefresh = controller.refresh(current, true).catch(() => [])
  const pendingToggle = controller.toggle('wiki').catch(() => {})

  mode = 'fail-reconnect'
  const pendingReconnect = controller.reconnect(current).catch((error) => error)

  await Bun.sleep(10)

  const readsBeforeDispose = reads
  const writesBeforeDispose = writes
  const prefsBeforeDispose = prefWrites
  const loadsBeforeDispose = loads

  controller.dispose()

  const reconnectOutcome = await pendingReconnect

  expect(reconnectOutcome).toMatchObject({ name: 'AbortError' })

  // Late settlements of stubborn in-flight calls must not resurrect state or trigger side effects.
  stubbornRefresh.resolve({ data: { wiki: { status: 'connected' } } })
  stubbornConnect.resolve({ data: true })
  await Promise.all([pendingRefresh, pendingToggle])

  // Post-dispose calls across every entry point must be terminal no-ops.
  expect(await controller.refresh(current)).toEqual([])
  expect(await controller.retry(current)).toEqual([])
  await controller.activate(current)
  await controller.reconnect(current)
  await controller.toggle('wiki')
  await controller.applyPreset('Work', { wiki: 'enabled' }, current)
  await controller.connectAll(current)
  await controller.disconnectAll(current)
  await controller.toggleGroup('Docs', ['wiki'], current)
  await controller.retryServer('wiki', current)
  await controller.retryBulk(current)
  controller.updateSelectedPreset('Work', current)
  controller.renameSelectedPreset('Work', current)
  controller.clearSelectedPreset('Work', current)
  controller.deactivate(current)
  expect(controller.releaseTarget(current.key)).toBe(false)

  expect(reads).toBe(readsBeforeDispose)
  expect(writes).toBe(writesBeforeDispose)
  expect(prefWrites).toBe(prefsBeforeDispose)
  expect(loads).toBe(loadsBeforeDispose)
  expect(toasts).toEqual([])
  expect(controller.list(current)).toEqual([])
  expect(controller.state(current)).toEqual({ status: 'idle' })
  expect(controller.serverState('wiki', current)).toEqual({ status: 'idle' })
  expect(controller.bulkState(current)).toMatchObject({ status: 'idle', total: 0, failed: [] })
  expect(controller.selectedPreset(current)).toBeUndefined()
  expect(controller.mutating(current)).toBe(false)
  expect(controller.capturePreset(current)).toEqual({})

  // Constructing a controller with an already-aborted signal starts terminally disposed.
  const preAborted = new AbortController()

  preAborted.abort(new DOMException('Aborted before setup', 'AbortError'))
  const deadApi = { ...api, lifecycle: { signal: preAborted.signal } } as unknown as TuiPluginApi
  const deadController = createMcpController(deadApi, () => true, access)

  expect(getEventListeners(preAborted.signal, 'abort')).toHaveLength(0)
  expect(await deadController.refresh()).toEqual([])
  await deadController.activate()
  await deadController.reconnect()
  await deadController.applyPreset('Work', { wiki: 'enabled' })
  await deadController.toggle('wiki')
  expect(reads).toBe(readsBeforeDispose)
  expect(writes).toBe(writesBeforeDispose)
  expect(prefWrites).toBe(prefsBeforeDispose)
  expect(loads).toBe(loadsBeforeDispose)
  expect(deadController.list()).toEqual([])
})

test('direct refresh without activate still caps inactive targets at 100', async () => {
  const api = {
    route: { current: { name: 'home' } },
    state: { path: { worktree: '/repo', directory: '/repo' }, mcp: () => [] },
    client: {
      mcp: {
        status: async () => ({ data: { wiki: { status: 'connected' } } }),
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)
  const targets = Array.from({ length: 150 }, (_, index) => ({
    key: locationTargetKey(`/repo/direct-${index}`),
    scope: `/repo/direct-${index}`,
    routing: { directory: `/repo/direct-${index}` },
  }))

  for (const current of targets) await controller.refresh(current)

  const ready = targets.filter((current) => controller.state(current).status === 'ready')

  expect(ready).toHaveLength(100)
  expect(controller.state(targets[0])).toEqual({ status: 'idle' })
  expect(controller.state(targets[49])).toEqual({ status: 'idle' })
  expect(controller.state(targets[50]).status).toBe('ready')
  expect(controller.state(targets[149]).status).toBe('ready')
})

test('preferencesScope isolates unrelated directories from startup worktree while keeping subdirs in worktree', () => {
  expect(preferencesScope({ worktree: '/repo-a', directory: '/repo-a' })).toBe('/repo-a')
  expect(preferencesScope({ worktree: '/repo-a', directory: '/repo-a/packages/app' })).toBe('/repo-a')
  expect(preferencesScope({ worktree: '/repo-a', directory: '/repo-b' })).toBe('/repo-b')
  expect(preferencesScope({ worktree: '/repo-a', directory: '/repo-a-other' })).toBe('/repo-a-other')
  expect(preferencesScope({ directory: '/repo-c' })).toBe('/repo-c')
  expect(preferencesScope({})).toBe('global')
})

test('stale activate/reconnect cannot hijack activeTarget after switching to a newer session', async () => {
  let route = { name: 'session', params: { sessionID: 'ses-a' } }
  const sessions: Record<string, { directory: string }> = {
    'ses-a': { directory: '/repo-a' },
    'ses-b': { directory: '/repo-b' },
  }
  const seenDirs: string[] = []
  const api = {
    route: {
      get current() {
        return route
      },
    },
    state: {
      path: { worktree: '/repo-a', directory: '/repo-a' },
      session: { get: (id: string) => sessions[id] },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: async (input: { directory?: string }) => {
          seenDirs.push(input.directory ?? '')

          return { data: { wiki: { status: 'connected' } } }
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)
  const targetA = controller.target()

  route = { name: 'session', params: { sessionID: 'ses-b' } }
  const targetB = controller.target()

  await controller.activate(targetB)
  seenDirs.length = 0

  // Late activate for A must exit before mutating activeTarget or refreshing A.
  await controller.activate(targetA)
  expect(seenDirs).toEqual([])
  expect(controller.state(targetB).status).toBe('ready')
})

test('native MCP source falls back to directory inventory when workspace-scoped lookup is undefined, and v2 source handles transient RPC failures', async () => {
  const dirRows = [{ name: 'docs', status: { status: 'connected' as const } }]
  const nativeSource = createNativeMcpSource(() => ({
    location: {
      mcp: {
        server: {
          list: (ref?: { directory?: string; workspaceID?: string }) => (ref?.workspaceID ? undefined : dirRows),
          sync: async () => {},
          invalidate() {},
        },
      },
    },
  }))

  expect(
    nativeSource.list({
      routing: { directory: '/repo', workspace: 'ws-1' },
    }),
  ).toHaveLength(1)

  let attempt = 0
  const deckItem = { name: 'deck', status: { status: 'connected' as const } }
  const v2Source = createV2McpSource({
    data: {
      location: {
        mcp: {
          server: {
            list: () => [deckItem, ...dirRows],
            sync: async () => {},
            invalidate() {},
          },
        },
      },
    },
    client: {
      rpc: () => ({
        state: async () => {
          attempt += 1

          if (attempt === 1) throw Object.assign(new Error('temporarily unavailable'), { status: 503 })

          throw Object.assign(new Error('not found'), { status: 404 })
        },
      }),
    },
  } as unknown as Parameters<typeof createV2McpSource>[0])
  const target = { key: locationTargetKey('/repo'), scope: '/repo', routing: { directory: '/repo' } }
  const signal = new AbortController().signal

  // Transient 503 keeps deck hidden and allows the next refresh to retry.
  const first = await v2Source.refresh(target, true, signal)

  expect(first.map((item) => item.name)).toEqual(['docs'])

  // Permanent 404 exposes the user's native deck server.
  const second = await v2Source.refresh(target, true, signal)

  expect(second.map((item) => item.name)).toEqual(['deck', 'docs'])

  // A subsequent retryable error on a new deck row does not spin in a tight loop when list() re-runs.
  const nextDeck = { name: 'deck', status: { status: 'connected' as const } }
  let probeCalls = 0
  const stableSource = createV2McpSource({
    data: {
      location: {
        mcp: {
          server: {
            list: () => [nextDeck, ...dirRows],
            sync: async () => {},
            invalidate() {},
          },
        },
      },
    },
    client: {
      rpc: () => ({
        state: async () => {
          probeCalls += 1

          if (probeCalls === 1) throw Object.assign(new Error('not found'), { status: 404 })

          throw Object.assign(new Error('temporarily unavailable'), { status: 503 })
        },
      }),
    },
  } as unknown as Parameters<typeof createV2McpSource>[0])

  await stableSource.refresh(target, true, signal)
  // Trigger a fresh row object after knownOwned became false.
  const replacementDeck = { name: 'deck', status: { status: 'connected' as const } }
  let replacementCalls = 0
  const backoffSource = createV2McpSource({
    data: {
      location: {
        mcp: {
          server: {
            list: () => [replacementDeck, ...dirRows],
            sync: async () => {},
            invalidate() {},
          },
        },
      },
    },
    client: {
      rpc: () => ({
        state: async () => {
          replacementCalls += 1
          throw Object.assign(new Error('temporarily unavailable'), { status: 503 })
        },
      }),
    },
  } as unknown as Parameters<typeof createV2McpSource>[0])

  await backoffSource.refresh(target, true, signal)
  // Calling list() repeatedly during the backoff window must not fire additional RPCs.
  backoffSource.list(target)
  backoffSource.list(target)
  await Bun.sleep(10)
  expect(replacementCalls).toBe(1)
})

test('reconnect retries transient failures on initial mount and session switch without self-aborting', async () => {
  let route = { name: 'session', params: { sessionID: 'ses-a' } }
  const sessions: Record<string, { directory: string }> = {
    'ses-a': { directory: '/repo-a' },
    'ses-b': { directory: '/repo-b' },
  }
  const attemptsByDir: Record<string, number> = {}
  const api = {
    route: {
      get current() {
        return route
      },
    },
    state: {
      path: { worktree: '/repo-a', directory: '/repo-a' },
      session: { get: (id: string) => sessions[id] },
      mcp: () => [],
    },
    client: {
      mcp: {
        status: async (input: { directory?: string }) => {
          const dir = input.directory ?? ''

          attemptsByDir[dir] = (attemptsByDir[dir] ?? 0) + 1

          if (attemptsByDir[dir] === 1) throw new TypeError(`transient ${dir}`)

          return { data: { wiki: { status: 'connected' } } }
        },
      },
    },
    ui: { toast: () => {} },
    lifecycle: { signal: new AbortController().signal },
  } as unknown as TuiPluginApi
  const controller = createMcpController(api, () => false, preferences().access)

  // Initial mount: activeTarget is undefined; reconnect must retry instead of self-aborting.
  const targetA = controller.target()

  await controller.reconnect(targetA)
  expect(attemptsByDir['/repo-a']).toBe(2)
  expect(controller.list(targetA).map((item) => item.name)).toEqual(['wiki'])
  expect(controller.state(targetA).status).toBe('ready')

  // Session switch: activeTarget changes from A to B; reconnect must retry for B without self-aborting.
  route = { name: 'session', params: { sessionID: 'ses-b' } }
  const targetB = controller.target()

  await controller.reconnect(targetB)
  expect(attemptsByDir['/repo-b']).toBe(2)
  expect(controller.list(targetB).map((item) => item.name)).toEqual(['wiki'])
  expect(controller.state(targetB).status).toBe('ready')
})

test('v2 deck ownership check preserves reactive signal across retryable failure and treats declared RpcError as non-owned', async () => {
  const declaredRpcError = (tag: string, message: string, type?: string) =>
    Object.defineProperties(new Error(message), {
      name: { value: tag, configurable: true },
      _tag: { value: tag, configurable: true },
      ...(type && { type: { value: type, configurable: true } }),
    })

  const dirRows = [{ name: 'docs', status: { status: 'connected' as const } }]
  const deckItem = { name: 'deck', status: { status: 'connected' as const } }
  const target = { key: locationTargetKey('/repo'), scope: '/repo', routing: { directory: '/repo' } }
  const signal = new AbortController().signal

  // 1. Reactive memo subscribed during an initial retryable failure updates when a later refresh settles to false.
  let attempt = 0
  const retrySource = createV2McpSource({
    data: {
      location: {
        mcp: {
          server: {
            list: () => [deckItem, ...dirRows],
            sync: async () => {},
            invalidate() {},
          },
        },
      },
    },
    client: {
      rpc: () => ({
        state: async () => {
          attempt += 1

          if (attempt === 1) throw declaredRpcError('RpcInternalError', 'rpc internal')

          throw declaredRpcError('RpcError', 'rpc not found', 'rpc.not_found')
        },
      }),
    },
  } as unknown as Parameters<typeof createV2McpSource>[0])

  await createRoot(async (dispose) => {
    try {
      const visibleNames = createMemo(() => retrySource.list(target).map((item) => item.name))

      // Initial read fires attempt 1 (retryable RpcInternalError), keeping deck hidden while backoff is armed.
      expect(visibleNames()).toEqual(['docs'])
      await Bun.sleep(0)
      expect(attempt).toBe(1)
      expect(visibleNames()).toEqual(['docs'])

      // Subsequent refresh reuses the SAME signal and settles to owned=false on declared RpcError.
      await retrySource.refresh(target, true, signal)
      expect(attempt).toBe(2)
      expect(visibleNames()).toEqual(['deck', 'docs'])
    } finally {
      dispose()
    }
  })

  // 2. Declared @opencode/client 4xx errors immediately treat deck as non-owned.
  for (const tag of ['RpcError', 'LocationNotFoundError', 'InvalidRequestError', 'UnauthorizedError'] as const) {
    const freshDeck = { name: 'deck', status: { status: 'connected' as const } }
    const directSource = createV2McpSource({
      data: {
        location: {
          mcp: {
            server: {
              list: () => [freshDeck, ...dirRows],
              sync: async () => {},
              invalidate() {},
            },
          },
        },
      },
      client: {
        rpc: () => ({
          state: async () => {
            throw declaredRpcError(tag, tag)
          },
        }),
      },
    } as unknown as Parameters<typeof createV2McpSource>[0])

    const items = await directSource.refresh(target, true, signal)

    expect(items.map((item) => item.name)).toEqual(['deck', 'docs'])
  }
})
