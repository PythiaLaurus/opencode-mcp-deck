import { createSignal } from 'solid-js'

export type RequestStatus = 'idle' | 'loading' | 'refreshing' | 'ready' | 'error'

export type RequestError = {
  operation: string
  target: string
  message: string
  retryable: boolean
}

export type TargetRequestState = {
  status: RequestStatus
  error?: RequestError
  lastSuccessfulAt?: number
}

const idle: TargetRequestState = { status: 'idle' }

export function isAbortError(cause: unknown) {
  return (
    (typeof DOMException !== 'undefined' && cause instanceof DOMException && cause.name === 'AbortError') ||
    (cause instanceof Error && cause.name === 'AbortError') ||
    (typeof cause === 'object' && cause !== null && 'name' in cause && cause.name === 'AbortError')
  )
}

export function isRetryableError(cause: unknown) {
  if (isAbortError(cause)) return false

  if (typeof cause !== 'object' || cause === null) return true

  const value = cause as { status?: unknown; response?: { status?: unknown } }
  const status = typeof value.status === 'number' ? value.status : value.response?.status

  if (typeof status !== 'number') return true

  return status === 408 || status === 425 || status === 429 || status >= 500
}

function requestError(cause: unknown, operation: string, target: string): RequestError {
  return {
    operation,
    target,
    message: cause instanceof Error ? cause.message : `Failed to ${operation}`,
    retryable: isRetryableError(cause),
  }
}

export function createRequestState(lifecycleSignal?: AbortSignal) {
  const [states, setStates] = createSignal<Record<string, TargetRequestState>>({})
  const active = new Map<string, { id: number; controller: AbortController }>()
  let sequence = 0
  let isClosed = Boolean(lifecycleSignal?.aborted)

  function state(target: string) {
    return states()[target] ?? idle
  }

  function clearKey(values: Record<string, TargetRequestState>, target: string) {
    if (!Object.hasOwn(values, target)) return values

    const copy = { ...values }

    delete copy[target]

    return copy
  }

  function settleAborted(target: string, lastSuccessfulAt: number | undefined) {
    setStates((values) =>
      lastSuccessfulAt ? { ...values, [target]: { status: 'ready', lastSuccessfulAt } } : clearKey(values, target),
    )
  }

  function abort(target: string) {
    const request = active.get(target)

    if (!request) return

    request.controller.abort()
    active.delete(target)

    if (!isClosed) settleAborted(target, state(target).lastSuccessfulAt)
  }

  function abortAll() {
    for (const target of active.keys()) abort(target)
  }

  function isActive(target: string) {
    return active.has(target)
  }

  function remove(target: string) {
    if (active.has(target)) return false

    setStates((values) => clearKey(values, target))

    return true
  }

  function removeMany(targets: Iterable<string>) {
    const removable: string[] = []

    for (const target of targets) if (!active.has(target)) removable.push(target)

    if (removable.length === 0) return

    setStates((values) => {
      let changed = false

      for (const target of removable) {
        if (Object.hasOwn(values, target)) {
          changed = true
          break
        }
      }

      if (!changed) return values

      const copy = { ...values }

      for (const target of removable) delete copy[target]

      return copy
    })
  }

  function clear() {
    isClosed = true
    lifecycleSignal?.removeEventListener('abort', clear)
    abortAll()
    setStates({})
  }

  if (!isClosed) lifecycleSignal?.addEventListener('abort', clear, { once: true })

  function start(target: string, operation: string, hasData: boolean, force = false) {
    if (isClosed || lifecycleSignal?.aborted) return

    const previous = active.get(target)

    if (previous && !force) return

    previous?.controller.abort()

    const id = ++sequence
    const controller = new AbortController()
    const current = state(target)

    active.set(target, { id, controller })
    setStates((values) => ({
      ...values,
      [target]: {
        status: hasData ? 'refreshing' : 'loading',
        lastSuccessfulAt: current.lastSuccessfulAt,
      },
    }))

    function isCurrent() {
      return !isClosed && active.get(target)?.id === id
    }

    function finish() {
      if (isCurrent()) active.delete(target)
    }

    return {
      signal: controller.signal,
      isCurrent,
      succeed() {
        if (!isCurrent()) return

        setStates((values) => ({
          ...values,
          [target]: { status: 'ready', lastSuccessfulAt: Date.now() },
        }))
      },
      fail(cause: unknown) {
        if (!isCurrent()) return

        if (controller.signal.aborted || isAbortError(cause)) {
          settleAborted(target, current.lastSuccessfulAt)

          return
        }

        setStates((values) => ({
          ...values,
          [target]: {
            status: 'error',
            error: requestError(cause, operation, target),
            lastSuccessfulAt: current.lastSuccessfulAt,
          },
        }))
      },
      finish,
    }
  }

  return { state, start, abort, abortAll, isActive, remove, removeMany, clear }
}

function wait(delay: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))

    const abort = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, delay)

    signal?.addEventListener('abort', abort, { once: true })
  })
}

export async function retryBackgroundRefresh<Value>(
  refresh: () => Promise<Value>,
  options: {
    signal?: AbortSignal
    delays?: readonly number[]
    wait?: (delay: number, signal?: AbortSignal) => Promise<void>
    retryOn?: (error: unknown) => boolean
  } = {},
) {
  const delays = options.delays ?? [250, 1000]

  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted()
    try {
      return await refresh()
    } catch (error) {
      if (!(options.retryOn ?? isRetryableError)(error) || attempt >= delays.length) throw error

      await (options.wait ?? wait)(delays[attempt], options.signal)
    }
  }
}
