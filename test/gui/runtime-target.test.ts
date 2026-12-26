import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'

// oxlint-disable-next-line typescript/no-require-imports
const require = createRequire(import.meta.url)
const id = 'fixture.mcp-target-v1'

function listing(host: string) {
  return {
    version: 1,
    generation: 'g1',
    host,
    services: [
      { ref: 'a', name: 'Alpha', group: 'Tools', kind: 'http', headers: 'SECRET' },
      { ref: 'b', name: 'Beta', group: 'Tools/More', kind: 'stdio', headers: 'SECRET' },
    ],
    active: ['a'],
    selected: ['b'],
  }
}

type Listing = ReturnType<typeof listing>
const { bindTarget } = require('../../gui/runtime-target.js') as {
  bindTarget: (contracts: unknown, name: string) => { first: Listing; read: () => Listing | undefined } | undefined
}

function windowFixture(host = 'One') {
  const state = { revision: 1, active: true, data: listing(host) as unknown }
  const provider = { inspect: () => state.data, stage: () => false }
  const contracts = {
    Summary: () => ({ [id]: state.active ? 'active' : 'inactive' }),
    Use: () => ({ Generation: () => state.revision, Get: () => provider }),
  }

  return { state, provider, contracts }
}

test('window handles isolate identical references and generations; a replacement requires a new open', () => {
  const a = windowFixture()
  const b = windowFixture('Two')
  const first = bindTarget(a.contracts, id)!
  const second = bindTarget(b.contracts, id)!

  expect(first.read()?.host).toBe('One')
  expect(second.read()?.host).toBe('Two')
  expect(JSON.stringify(first.first)).not.toContain('SECRET')
  a.state.data = { ...listing('One'), generation: 'g2' }
  expect(first.read()).toBeUndefined()
  expect(second.read()).toEqual(second.first)
  a.state.data = listing('Two')
  expect(first.read()).toBeUndefined()
  b.state.revision++
  expect(second.read()).toBeUndefined()
  expect(bindTarget(b.contracts, id)?.first.host).toBe('Two')
})

test('discovery fails closed on unavailable, denied, conflicting or asynchronous snapshots', () => {
  const { contracts, state, provider } = windowFixture()
  const data = listing('One')
  const binding = bindTarget(contracts, id)!

  expect(bindTarget(undefined, id)).toBeUndefined()
  expect(bindTarget(contracts, 'unrelated')).toBeUndefined()
  for (const bad of [
    null,
    { ...data, version: 2 },
    { ...data, host: '' },
    { ...data, generation: '' },
    { ...data, selected: ['a', 'a'] },
    { ...data, services: [data.services[0], data.services[0]] },
    { ...data, active: ['missing'] },
    Promise.resolve(data),
  ]) {
    state.data = bad
    expect(bindTarget(contracts, id)).toBeUndefined()
    expect(binding.read()).toBeUndefined()
  }
  state.active = false
  state.data = data
  expect(binding.read()).toBeUndefined()
  state.active = true
  provider.inspect = () => {
    throw new Error('SECRET')
  }
  expect(binding.read()).toBeUndefined()
  expect(bindTarget(contracts, id)).toBeUndefined()
})
