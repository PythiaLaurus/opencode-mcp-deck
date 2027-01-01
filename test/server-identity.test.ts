import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { migrateServerKey } from '../src/entities/preferences/model/group-sync'
import {
  emptyPreferencesDocument,
  parsePreferencesDocument,
  parseServerId,
} from '../src/entities/preferences/model/schema'
import {
  findLegacySelfKey,
  resolveServerIdentity,
  resolveWorktreeEntry,
} from '../src/features/sidebar-settings/server/server-identity'

const id = 'srv:host'
const key = (server: string) => JSON.stringify([server, '/repo'])

test('legacy worktrees merge individual overrides with canonical conflicts winning even without groups', () => {
  const d = parsePreferencesDocument({
    worktrees: {
      [key('ssh:a')]: { behavior: { persistMcp: true }, mcp: { a: 'enabled', b: 'disabled' } },
      [key(id)]: { mcp: { b: 'enabled' } },
      '/repo': { mcp: { a: 'disabled' } },
    },
  })

  expect(findLegacySelfKey(d, id, { explicitLegacy: 'ssh:a' })).toBe('ssh:a')
  const merged = migrateServerKey(d, 'ssh:a', id)

  expect(merged.worktrees[key(id)]).toEqual({ behavior: { persistMcp: true }, mcp: { a: 'enabled', b: 'enabled' } })
  expect(resolveWorktreeEntry(d, key('ssh:a'), id)).toEqual(merged.worktrees[key(id)])
  expect(merged.worktrees['/repo']).toEqual(d.worktrees['/repo'])
  expect(merged.worktrees[key('ssh:a')]).toBeUndefined()
})
test('a single unrelated offline peer cannot be claimed as self', () => {
  const d = emptyPreferencesDocument()

  d.user.mcpServerGroups = { '["ssh:other","foo"]': 'Offline' }
  expect(findLegacySelfKey(d, id, { explicitLegacy: 'ssh:new', desktopServer: 'ssh:new' })).toBeUndefined()
  expect(findLegacySelfKey(d, id, { explicitLegacy: 'ssh:other', desktopServer: 'local' })).toBeUndefined()
  expect(() => resolveWorktreeEntry(d, key('srv:other'), id)).toThrow()
  for (const bad of ['local', 'ssh:a', 'srv:', 'srv:foreign:host', 'srv:a/b'])
    expect(parseServerId(bad)).toBeUndefined()
})
test('standalone identity survives parallel initialization and a downgrade dropping user.serverId', async () => {
  const root = await mkdtemp(join(tmpdir(), 'deck-identity-'))

  try {
    const ids = await Promise.all(
      Array.from({ length: 6 }, () => resolveServerIdentity(root, emptyPreferencesDocument())),
    )

    expect(new Set(ids).size).toBe(1)
    expect(await resolveServerIdentity(root, emptyPreferencesDocument())).toBe(ids[0])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
