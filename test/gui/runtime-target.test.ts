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
const { prepareTarget } = require('../../gui/runtime-target.js') as {
  prepareTarget: (
    contracts: unknown,
    name: string,
  ) => (() => { first: Listing; read: () => Listing | undefined } | undefined) | undefined
}

function bindTarget(contracts: unknown, name: string) {
  return prepareTarget(contracts, name)?.()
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

type PickerState = { mode: string; desired: string[]; snapshot: Listing; collapsed: string[] }
type Picker = {
  open: (name: string, defer: (call: () => void) => void, ready: (ok: boolean) => void) => boolean
  state: () => PickerState
  check: (expected: PickerState, refresh?: boolean) => boolean
  choose: (expected: PickerState, refs: string[], checked: boolean) => void
  collapse: (expected: PickerState, path: string) => void
  dismiss: () => void
}

const { createPicker, sessionInventory } = require('../../gui/picker.js') as {
  createPicker: (contracts: unknown, changed: () => void) => Picker
  sessionInventory: (
    snapshot: Listing,
    query: string,
    ungrouped: string,
  ) => { groupTree: { name: string; members: { ref: string }[] }[] }
}

test('search retains hidden subtree membership exactly once, separate from native assignments', () => {
  const { contracts } = windowFixture()
  const picker = createPicker(contracts, () => {})

  expect(
    picker.open(
      id,
      (fn) => fn(),
      () => {},
    ),
  ).toBe(true)
  const at = picker.state()
  const root = sessionInventory(at.snapshot, 'Alpha', 'Other').groupTree[0]

  expect(root.name).toBe('Tools')
  expect(root.members.map((row) => row.ref).sort()).toEqual(['a', 'b'])
  picker.choose(at, ['a', 'b'], true)
  expect(picker.state().desired).toEqual(['a', 'b'])
  picker.choose(at, ['b'], false)
  expect(picker.state().desired).toEqual(['a', 'b'])
  picker.collapse(picker.state(), 'Tools')
  expect(picker.state().collapsed).toEqual(['Tools'])
  picker.check(picker.state(), true)
  expect(picker.state().desired).toEqual(['b'])
  const data = listing('One')

  data.services[0].group = ''
  expect(sessionInventory(data, 'Alpha', 'Other').groupTree[0].name).toBe('Other')
})

test('a disconnected or replaced target clears the draft and ignores callbacks from earlier renders', () => {
  const { state, contracts } = windowFixture()
  const picker = createPicker(contracts, () => {})

  picker.open(
    id,
    (fn) => fn(),
    () => {},
  )
  const old = picker.state()

  state.data = null
  picker.choose(old, ['a'], true)
  expect(picker.state()).toEqual({ mode: 'stale' })
  state.data = listing('One')
  expect(picker.check(picker.state(), true)).toBe(true)
  state.data = { ...listing('One'), generation: 'new' }
  expect(picker.check(picker.state(), true)).toBe(false)
  picker.dismiss()
  expect(picker.state()).toBeUndefined()
  picker.open(
    id,
    (fn) => fn(),
    () => {},
  )
  picker.choose(old, ['a'], true)
  expect(picker.state().desired).toEqual(['b'])
  expect(picker.state().snapshot.generation).toBe('new')
})

test('return from the caller VM before inspecting and revoke pending opens on replacement or dismissal', () => {
  const { contracts, state, provider } = windowFixture()
  const picker = createPicker(contracts, () => {})
  let reads = 0
  const tasks: (() => void)[] = []
  const callbacks: boolean[] = []
  const open = () =>
    picker.open(
      id,
      (fn) => tasks.push(fn),
      (ok) => callbacks.push(ok),
    )

  provider.inspect = () => {
    reads++

    return state.data
  }
  expect(open()).toBe(true)
  expect(open()).toBe(false)
  expect(reads).toBe(0)
  state.revision++
  tasks.shift()!()
  expect(callbacks).toEqual([false])
  expect(reads).toBe(0)
  open()
  picker.dismiss()
  tasks.shift()!()
  expect(reads).toBe(0)
  open()
  tasks.shift()!()
  expect(reads).toBe(1)
  expect(callbacks).toEqual([false, true])
})
