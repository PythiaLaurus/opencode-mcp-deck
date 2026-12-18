import { expect, test } from 'bun:test'

import { mcpDeckUpdateAction } from '../../src/entities/mcp-deck-release/model'

test('one update action transitions through check, offer, progress and restart', () => {
  const idle = { checking: false, busy: false, available: false }

  expect(mcpDeckUpdateAction(idle).kind).toBe('check')
  expect(mcpDeckUpdateAction({ ...idle, checking: true, busy: true }).label).toContain('Checking')
  expect(mcpDeckUpdateAction({ ...idle, available: true, latest: '1.2.4' })).toMatchObject({
    kind: 'update',
    detail: 'Install 1.2.4',
  })
  expect(
    mcpDeckUpdateAction({ ...idle, busy: true, progress: { phase: 'downloading', received: 4, total: 10 } }).label,
  ).toBe('Downloading 40%')
  expect(mcpDeckUpdateAction({ ...idle, busy: true, progress: { phase: 'installing' } }).label).not.toContain('%')
  expect(mcpDeckUpdateAction({ ...idle, available: true, restart: '1.2.4' }).kind).toBe('restart')
})
