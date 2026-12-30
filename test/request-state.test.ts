import { expect, test } from 'bun:test'
import { getEventListeners } from 'node:events'

import { createRequestState, isRetryableError, retryBackgroundRefresh } from '../src/shared/lib/request-state'

test('completed and cancelled retry delays release lifecycle listeners', async () => {
  const lifecycle = new AbortController()

  for (let index = 0; index < 3; index++) {
    let attempts = 0

    await retryBackgroundRefresh(
      async () => {
        if (attempts++ === 0) throw new Error('Retry')
      },
      { signal: lifecycle.signal, delays: [0] },
    )
    expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(0)
  }
  const pending = retryBackgroundRefresh(
    async () => {
      throw new Error('Retry')
    },
    {
      signal: lifecycle.signal,
      delays: [10_000],
    },
  )

  await Bun.sleep(0)
  lifecycle.abort(new DOMException('Cancelled', 'AbortError'))
  await Promise.resolve(expect(pending).rejects.toThrow('Cancelled'))
  expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(0)
})

test('a superseded failure cannot replace a newer successful request state', () => {
  const requests = createRequestState()
  const first = requests.start('target', 'load target', false)!
  const second = requests.start('target', 'load target', false, true)!

  expect(first.signal.aborted).toBe(true)
  second.succeed()
  second.finish()
  first.fail(new Error('late failure'))
  first.finish()

  expect(requests.state('target').status).toBe('ready')
  expect(requests.state('target').error).toBeUndefined()
  expect(requests.state('target').lastSuccessfulAt).toBeNumber()
})

test('an intentional abort restores the non-error state', () => {
  const requests = createRequestState()
  const request = requests.start('target', 'load target', false)!
  const error = new DOMException('Aborted', 'AbortError')

  request.fail(error)
  request.finish()

  expect(requests.state('target')).toEqual({ status: 'idle' })
})

test('abortAll invalidates tokens and settles loading state immediately', () => {
  const requests = createRequestState()
  const request = requests.start('old-worktree', 'load target', false)!

  requests.abortAll()

  expect(request.signal.aborted).toBe(true)
  expect(request.isCurrent()).toBe(false)
  expect(requests.state('old-worktree')).toEqual({ status: 'idle' })
  request.succeed()
  expect(requests.state('old-worktree')).toEqual({ status: 'idle' })
})

test('background refresh retries are bounded and can use a zero-delay waiter', async () => {
  let attempts = 0
  const delays: number[] = []

  const result = await retryBackgroundRefresh(
    async () => {
      attempts++

      if (attempts < 3) throw new TypeError('offline')

      return 'ready'
    },
    {
      delays: [10, 20],
      wait: async (delay) => {
        delays.push(delay)
      },
    },
  )

  expect(result).toBe('ready')
  expect(attempts).toBe(3)
  expect(delays).toEqual([10, 20])
})

test('removeMany protects in-flight requests and clear releases retained states and abort listeners', () => {
  const lifecycle = new AbortController()
  const requests = createRequestState(lifecycle.signal)
  const settled = requests.start('settled', 'load settled', false)!
  const running = requests.start('running', 'load running', false)!

  settled.succeed()
  settled.finish()
  expect(requests.isActive('settled')).toBe(false)
  expect(requests.isActive('running')).toBe(true)
  expect(requests.remove('running')).toBe(false)

  requests.removeMany(['settled', 'running'])
  expect(requests.state('settled')).toEqual({ status: 'idle' })
  expect(requests.state('running').status).toBe('loading')
  expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(1)

  requests.clear()
  expect(running.signal.aborted).toBe(true)
  expect(requests.isActive('running')).toBe(false)
  expect(requests.state('running')).toEqual({ status: 'idle' })
  expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(0)
  expect(requests.start('after-clear', 'load after clear', false)).toBeUndefined()
  expect(requests.state('after-clear')).toEqual({ status: 'idle' })
})

test('an already-aborted lifecycle signal starts request state terminally closed', () => {
  const lifecycle = new AbortController()

  lifecycle.abort(new DOMException('Already aborted', 'AbortError'))
  const requests = createRequestState(lifecycle.signal)

  expect(getEventListeners(lifecycle.signal, 'abort')).toHaveLength(0)
  expect(requests.start('target', 'load target', false)).toBeUndefined()
  expect(requests.state('target')).toEqual({ status: 'idle' })
})

test('isRetryableError classifies @opencode/client declared 4xx, UnexpectedStatus, and retryable server/transport errors', () => {
  const fakeError = (message: string, props: { name?: string; _tag?: string; reason?: string; cause?: unknown }) => {
    const error = new Error(message, props.cause === undefined ? undefined : { cause: props.cause })

    for (const [key, value] of Object.entries(props)) {
      if (key !== 'cause' && value !== undefined) Object.defineProperty(error, key, { value, configurable: true })
    }

    return error
  }

  for (const tag of [
    'RpcError',
    'LocationNotFoundError',
    'InvalidRequestError',
    'UnauthorizedError',
    'SchemaError',
  ] as const) {
    expect(isRetryableError(fakeError(tag, { _tag: tag, name: tag }))).toBe(false)
    expect(isRetryableError(fakeError(tag, { _tag: tag }))).toBe(false)
    expect(isRetryableError(fakeError(tag, { name: tag }))).toBe(false)
  }

  expect(isRetryableError(fakeError('UnexpectedStatus: 404', { name: 'ClientError', cause: { status: 404 } }))).toBe(
    false,
  )
  expect(isRetryableError({ response: { status: 400 } })).toBe(false)
  expect(isRetryableError({ status: 401 })).toBe(false)

  expect(isRetryableError(fakeError('rpc internal', { _tag: 'RpcInternalError', name: 'RpcInternalError' }))).toBe(true)
  expect(
    isRetryableError(
      fakeError('Transport: fetch failed', {
        name: 'ClientError',
        reason: 'Transport',
        cause: new TypeError('fetch failed'),
      }),
    ),
  ).toBe(true)
  expect(isRetryableError(fakeError('UnexpectedStatus: 503', { name: 'ClientError', cause: { status: 503 } }))).toBe(
    true,
  )
  expect(isRetryableError({ cause: { status: 429 } })).toBe(true)
  expect(isRetryableError(new TypeError('offline'))).toBe(true)
})
