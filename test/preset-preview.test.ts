import { expect, test } from 'bun:test'

import { mcpPresetPreview } from '../src/shared/lib/preset-preview'

test('MCP preview separates changes, omitted servers, missing servers and unavailable states', () => {
  const items = [
    { name: 'on', status: 'connected' },
    { name: 'off', status: 'disabled' },
    { name: 'already', status: 'connected' },
    { name: 'failed', status: 'failed' },
    { name: 'pending', status: 'pending' },
    { name: 'unknown', status: 'unknown' },
    { name: 'constructor', status: 'connected' },
  ]
  const result = mcpPresetPreview(items, {
    on: 'disabled',
    off: 'enabled',
    already: 'enabled',
    failed: 'enabled',
    pending: 'disabled',
    unknown: 'disabled',
    missing: 'enabled',
  })

  expect(result.changes).toEqual([
    { name: 'off', action: 'connect' },
    { name: 'on', action: 'disconnect' },
    { name: 'pending', action: 'disconnect' },
  ])
  expect(result.rows.find((row) => row.name === 'failed')).toMatchObject({
    desired: 'enabled',
    change: 'unchanged',
  })
  expect(result.rows.find((row) => row.name === 'constructor')).toMatchObject({
    desired: undefined,
    change: 'unchanged',
  })
  expect(result.rows.find((row) => row.name === 'already')?.change).toBe('unchanged')
  expect(result.rows.find((row) => row.name === 'unknown')?.change).toBe('unavailable')
  expect(result.rows.find((row) => row.name === 'pending')?.change).toBe('disconnect')
  expect(result.rows.find((row) => row.name === 'missing')?.change).toBe('missing')
  expect(mcpPresetPreview(items, {}).changes).toEqual([])
})
