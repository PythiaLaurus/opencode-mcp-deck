import { expect, test } from 'bun:test'

import { collectionLocation, syncCollection } from '../src/app/native/host-collection'
import { currentLocation } from '../src/shared/lib/location'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('MCP requests use the active session workspace and discard unrelated host fields', async () => {
  const session = { directory: '/project', workspaceID: 'one', password: crypto.randomUUID() }
  const api = {
    route: { current: { name: 'session', params: { sessionID: 'same' } } },
    state: { session: { get: () => session }, path: { directory: '/fallback' } },
  } as unknown as TuiPluginApi
  const first = currentLocation(api)

  session.workspaceID = 'two'
  const second = currentLocation(api)

  expect(first.key).not.toBe(second.key)
  expect(JSON.stringify(second)).not.toContain(session.password)
  const expected = { directory: '/project', workspaceID: 'two' }

  expect(collectionLocation(second)).toEqual(expected)
  const abort = new AbortController()
  const calls: unknown[] = []
  const collection = {
    invalidate(input: unknown) {
      calls.push(input)
    },
    async sync(input: unknown) {
      calls.push(input)
      abort.abort()
    },
  }

  await Promise.resolve(expect(syncCollection(collection, second, true, abort.signal)).rejects.toThrow())
  expect(calls).toEqual([expected, expected])
})
