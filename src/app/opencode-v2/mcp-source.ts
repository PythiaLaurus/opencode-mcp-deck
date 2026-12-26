import { createSignal } from 'solid-js'

import { McpDeckPreferencesRpc } from '../../features/sidebar-settings/rpc'
import { collectionLocation } from '../native/host-collection'
import { createNativeMcpSource } from '../native/mcp-source'

import type { McpSource } from '../../entities/mcp/model'
import type { Plugin } from '@opencode/plugin/tui'

export function createV2McpSource(context: Plugin.Context): McpSource {
  const source = createNativeMcpSource(() => context.data)

  type Target = Parameters<McpSource['list']>[0]

  async function owned(target: Target) {
    try {
      const state = await context.client.rpc(McpDeckPreferencesRpc).state({}, { location: collectionLocation(target) })

      return typeof state === 'string' && JSON.parse(state).ownsDeck === true
    } catch {
      // A TUI-only install can have a native server named deck.
      return false
    }
  }

  function inspect(target: Target) {
    const [hidden, setHidden] = createSignal(true)
    const ready = owned(target).then((value) => setHidden(value))

    return { hidden, ready }
  }

  // Key the check by the host's row, so a later registration with the same
  // name never inherits the ownership of a previous transport.
  const registrations = new WeakMap<object, ReturnType<typeof inspect>>()

  function registration(target: Target, items: ReturnType<McpSource['list']>) {
    const deck = items.find((item) => item.name === 'deck')

    if (!deck) return

    let check = registrations.get(deck)

    if (!check) {
      check = inspect(target)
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

      await registration(target, items)?.ready
      signal.throwIfAborted()

      return list(target)
    },
  }
}
