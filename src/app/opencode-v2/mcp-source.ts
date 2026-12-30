import { createSignal } from 'solid-js'

import { McpDeckPreferencesRpc } from '../../features/sidebar-settings/rpc'
import { isRetryableError } from '../../shared/lib/request-state'
import { collectionLocation } from '../native/host-collection'
import { createNativeMcpSource } from '../native/mcp-source'

import type { McpSource } from '../../entities/mcp/model'
import type { Plugin } from '@opencode/plugin/tui'

function raceWithSignal<Value>(promise: Promise<Value>, signal: AbortSignal): Promise<Value> {
  if (signal.aborted) return Promise.reject(signal.reason)

  const { promise: result, resolve, reject } = Promise.withResolvers<Value>()
  const onAbort = () => reject(signal.reason)

  signal.addEventListener('abort', onAbort, { once: true })
  promise
    .then((value) => {
      signal.removeEventListener('abort', onAbort)
      resolve(value)
    })
    .catch((error) => {
      signal.removeEventListener('abort', onAbort)
      reject(error)
    })

  return result
}

export function createV2McpSource(context: Plugin.Context): McpSource {
  const source = createNativeMcpSource(() => context.data)

  type Target = Parameters<McpSource['list']>[0]

  const knownOwned = new Map<string, boolean>()

  function locationKey(target: Target) {
    return JSON.stringify(collectionLocation(target))
  }

  async function owned(target: Target): Promise<{ owned: boolean; retryable?: boolean }> {
    try {
      const state = await context.client.rpc(McpDeckPreferencesRpc).state({}, { location: collectionLocation(target) })

      return { owned: typeof state === 'string' && JSON.parse(state).ownsDeck === true }
    } catch (error) {
      if (isRetryableError(error)) return { owned: true, retryable: true }

      // A TUI-only install can have a native server named deck.
      return { owned: false }
    }
  }

  const RETRYABLE_BACKOFF_MS = 2000

  // Key the check by the host's row, so a later registration with the same
  // name never inherits the ownership of a previous transport.
  const registrations = new WeakMap<
    object,
    { hidden: () => boolean; ready: Promise<void>; retryAfter: () => number | undefined }
  >()

  function inspect(target: Target, deck: object) {
    const locKey = locationKey(target)
    const [hidden, setHidden] = createSignal(knownOwned.get(locKey) ?? true)
    let nextRetryAt: number | undefined
    const ready = owned(target).then((result) => {
      if (result.retryable) {
        if (registrations.get(deck)?.ready === ready) nextRetryAt = Date.now() + RETRYABLE_BACKOFF_MS

        return
      }

      knownOwned.set(locKey, result.owned)
      setHidden(result.owned)
    })

    return { hidden, ready, retryAfter: () => nextRetryAt }
  }

  function registration(target: Target, items: ReturnType<McpSource['list']>, allowRetry = false) {
    const deck = items.find((item) => item.name === 'deck')

    if (!deck) return

    let check = registrations.get(deck)
    const retryAt = check?.retryAfter()

    if (!check || (retryAt !== undefined && (allowRetry || Date.now() >= retryAt))) {
      check = inspect(target, deck)
      registrations.set(deck, check)
    }

    return check
  }

  function list(target: Target) {
    const items = source.list(target)

    return registration(target, items)?.hidden() ? items.filter((item) => item.name !== 'deck') : items
  }

  return {
    list,
    internal: (target, name) => name === 'deck' && !!registration(target, source.list(target))?.hidden(),
    async refresh(target, force, signal) {
      const items = await source.refresh(target, force, signal)
      const check = registration(target, items, true)

      if (check) await raceWithSignal(check.ready, signal)

      signal.throwIfAborted()

      return list(target)
    },
  }
}
