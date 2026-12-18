import { expect, test } from 'bun:test'

import { buildMcpGroupedView, mcpGroupStatus, mcpGroupToggleAction } from '../src/entities/mcp'

test('MCP grouping keeps favorites first and sorts named groups and servers', () => {
  const items = [
    { name: 'zebra', status: 'connected' as const },
    { name: 'alpha', status: 'disabled' as const },
    { name: 'wiki', status: 'connected' as const },
    { name: 'orphan', status: 'disabled' as const },
  ]
  const grouped = buildMcpGroupedView(items, new Set(['wiki']), { zebra: 'Review', alpha: 'Docs', wiki: 'Docs' })

  expect(grouped.map((item) => [item.bucket, item.name])).toEqual([
    ['Favorites', 'wiki'],
    ['Docs', 'alpha'],
    ['Review', 'zebra'],
    ['Ungrouped', 'orphan'],
  ])
  expect(grouped.find((item) => item.name === 'wiki')?.assignedGroup).toBe('Docs')
})

test('an MCP group connects remaining eligible servers before disconnecting connected members', () => {
  const connected = { name: 'docs', status: 'connected' as const }
  const disabled = { name: 'wiki', status: 'disabled' as const }

  expect(mcpGroupToggleAction([connected, disabled])).toBe('connect')
  expect(mcpGroupToggleAction([connected])).toBe('disconnect')
  expect(mcpGroupToggleAction([])).toBeUndefined()
  expect(mcpGroupToggleAction([{ name: 'broken', status: 'failed' }])).toBe('disconnect')
  expect(mcpGroupToggleAction([connected, { name: 'broken', status: 'failed' }])).toBe('disconnect')
  expect(mcpGroupToggleAction([{ name: 'waiting', status: 'pending' }])).toBe('disconnect')
  expect(
    mcpGroupToggleAction([
      { name: 'broken', status: 'needs_auth' },
      { name: 'waiting', status: 'pending' },
    ]),
  ).toBe('disconnect')
})

test('MCP group indicator reflects the full bucket rather than the next action', () => {
  const connected = { name: 'docs', status: 'connected' as const }
  const disabled = { name: 'wiki', status: 'disabled' as const }

  expect(mcpGroupStatus([connected])).toBe('connected')
  expect(mcpGroupStatus([connected, disabled])).toBe('disabled')
  expect(mcpGroupStatus([connected, { name: 'broken', status: 'failed' }])).toBe('failed')
  expect(mcpGroupStatus([connected, { name: 'login', status: 'needs_auth' }])).toBe('needs_auth')
  expect(mcpGroupStatus([connected, disabled], true)).toBe('pending')
  expect(
    mcpGroupStatus([
      { name: 'broken', status: 'failed' },
      { name: 'waiting', status: 'pending' },
    ]),
  ).toBe('pending')
})
