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
  const provider = {
    inspect: () => state.data,
    stage: ((_generation: string, _refs: string[]) => false) as (generation: string, refs: string[]) => unknown,
  }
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

type PickerState = {
  mode: string
  desired: string[]
  snapshot: Listing
  collapsed: string[]
  mapping: { refs: string[] }
  catalog: { presets: unknown[] }
}
type Picker = {
  open: (name: string, defer: (call: () => void) => void, ready: (ok: boolean) => void) => boolean
  state: () => PickerState
  check: (expected: PickerState, refresh?: boolean) => boolean
  choose: (expected: PickerState, refs: string[], checked: boolean) => void
  collapse: (expected: PickerState, path: string) => void
  presets: (expected: PickerState) => void
  selectPreset: (expected: PickerState, preset: unknown) => void
  assign: (expected: PickerState, index: number, ref: string) => void
  canStage: (expected: PickerState) => boolean
  confirm: (expected: PickerState) => void
  back: (expected: PickerState) => void
  review: (expected: PickerState) => void
  dismiss: () => void
}

const { createPicker, sessionInventory } = require('../../gui/picker.js') as {
  createPicker: (
    contracts: unknown,
    changed: () => void,
    allowed?: () => boolean,
    clock?: () => number,
    source?: () => unknown,
  ) => Picker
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

function reviewed() {
  const win = windowFixture()
  const controls = { allowed: true, now: 10 }
  const calls: unknown[][] = []
  const picker = createPicker(
    win.contracts,
    () => {},
    () => controls.allowed,
    () => controls.now,
  )

  win.provider.stage = (generation, refs) => {
    calls.push([generation, refs])
    win.state.data = { ...listing('One'), selected: [...refs] }

    return true
  }
  picker.open(
    id,
    (fn) => fn(),
    () => {},
  )
  picker.choose(picker.state(), ['a'], true)
  picker.review(picker.state())

  return { ...win, controls, calls, picker, preview: picker.state() }
}

test('only a confirmed complete set is staged, then verified separately from submitted status', () => {
  const { picker, calls, preview } = reviewed()

  expect(calls).toEqual([])
  picker.confirm(preview)
  picker.confirm(preview)
  expect(calls).toEqual([['g1', ['a', 'b']]])
  expect(picker.state().mode).toBe('staged')
  expect(picker.state().snapshot.active).toEqual(['a'])
  expect(picker.state().snapshot.selected).toEqual(['a', 'b'])
  expect(JSON.stringify(picker.state())).not.toContain('SECRET')
  picker.check(picker.state(), true)
  picker.review(picker.state())
  picker.confirm(picker.state())
  expect(calls).toHaveLength(1)
})

test('expiry, provider replacement, permission loss, busy panels and changed catalogs block confirmation', () => {
  const data = listing('One')
  const cases: Record<string, (f: ReturnType<typeof reviewed>) => void> = {
    time: ({ controls }) => {
      controls.now += 60_000
    },
    permission: ({ controls }) => {
      controls.allowed = false
    },
    replacement: ({ state }) => {
      state.revision++
    },
    host: ({ state }) => {
      state.data = { ...data, host: 'Two' }
    },
    session: ({ state }) => {
      state.data = { ...data, generation: 'g2' }
    },
    busy: ({ state }) => {
      state.data = null
    },
    draft: ({ state }) => {
      state.data = { ...data, selected: [] }
    },
    catalog: ({ state }) => {
      state.data = { ...data, services: data.services.toReversed() }
    },
    denied: ({ state }) => {
      state.data = { ...data, canStage: false }
    },
    eligibility: ({ state }) => {
      state.data = { ...data, services: data.services.map((s) => ({ ...s, eligible: false })) }
    },
    back: ({ picker, preview }) => picker.back(preview),
  }

  const failures: Record<string, string> = { time: 'expired', permission: 'revoked' }

  for (const [name, change] of Object.entries(cases)) {
    const fixture = reviewed()

    change(fixture)
    fixture.picker.confirm(fixture.preview)
    expect(fixture.calls, name).toEqual([])

    if (failures[name]) expect(fixture.picker.state()).toEqual({ mode: failures[name] })

    fixture.controls.allowed = true
    fixture.picker.confirm(fixture.preview)
    expect(fixture.calls, name).toEqual([])
  }
})

test('permission restoration needs new consent, even when a check fails during inspection', () => {
  const { controls, picker, preview, provider, state, calls } = reviewed()

  provider.inspect = () => {
    controls.allowed = false

    return state.data
  }
  picker.confirm(preview)
  expect(picker.state()).toEqual({ mode: 'revoked' })
  provider.inspect = () => state.data
  picker.check(picker.state(), true)
  picker.review(picker.state())
  const denied = picker.state()

  controls.allowed = true
  picker.confirm(denied)
  picker.confirm(preview)
  expect(calls).toEqual([])
  picker.back(denied)
  picker.choose(picker.state(), ['a'], true)
  picker.review(picker.state())
  picker.confirm(picker.state())
  expect(calls).toEqual([['g1', ['a', 'b']]])
})

test('uncertain results require reconciliation, never disclose errors or retry automatically', () => {
  for (const result of ['throw', 'partial', 'timeout', 'denied', 'dismiss']) {
    const { picker, provider, preview } = reviewed()
    let attempts = 0

    provider.stage = () => {
      attempts++

      if (result === 'throw') throw new Error('SECRET')

      if (result === 'dismiss') picker.dismiss()
      else if (result === 'timeout') return Promise.resolve(true)

      return result !== 'denied'
    }
    picker.confirm(preview)
    picker.confirm(preview)
    expect(attempts).toBe(1)

    if (result === 'dismiss') expect(picker.state()).toBeUndefined()
    else {
      expect(picker.state()).toEqual({ mode: 'unknown' })
      picker.check(picker.state(), true)
      expect(picker.state().desired).toEqual(['b'])
      expect(attempts).toBe(1)
    }
  }
})

test('same-name conflicts cannot be confirmed even with distinct opaque references', () => {
  const { picker, calls, state } = reviewed()
  const data = listing('One')

  data.services[1].name = 'ALPHA'
  state.data = data
  picker.check(picker.state(), true)
  picker.review(picker.state())
  expect(picker.canStage(picker.state())).toBe(false)
  picker.confirm(picker.state())
  expect(calls).toEqual([])
})

function mappingFixture() {
  const { contracts, state, provider } = windowFixture('Target')
  const data = listing('Target')

  data.services.push({ name: 'Keep', ref: 'c', group: '', kind: 'stdio', headers: 'SECRET' })
  data.selected = ['a', 'c']
  state.data = data
  const source = {
    server: 'Native',
    presets: { Example: { Alpha: 'disabled', Writer: 'enabled' } },
    credentials: 'SECRET',
  }
  const picker = createPicker(
    contracts,
    () => {},
    () => true,
    Date.now,
    () => source,
  )
  const sent: unknown[] = []

  provider.stage = (generation, refs) => {
    sent.push([generation, refs])
    state.data = { ...data, selected: refs }

    return true
  }
  picker.open(
    id,
    (fn) => fn(),
    () => {},
  )
  picker.presets(picker.state())
  picker.selectPreset(picker.state(), picker.state().catalog.presets[0])

  return { picker, sent, source }
}

test('a preset requires one explicit binding per member, including exact names and exclusions', () => {
  const { picker, sent, source } = mappingFixture()
  const before = structuredClone(source)
  const at = () => picker.state()

  expect(at().mapping.refs).toEqual(['', ''])
  expect(JSON.stringify(at())).not.toContain('SECRET')
  picker.assign(at(), 0, 'foreign')
  expect(at().mapping.refs).toEqual(['', ''])
  picker.assign(at(), 0, 'a')
  picker.review(at())
  expect(at().mode).toBe('map')
  picker.assign(at(), 1, 'a')
  picker.review(at())
  expect(at().mode).toBe('map')
  picker.assign(at(), 1, 'b')
  picker.review(at())
  expect(at().mode).toBe('review')
  expect(at().desired).toEqual(['b', 'c'])
  expect(sent).toEqual([])
  picker.confirm(at())
  expect(sent).toEqual([['g1', ['b', 'c']]])
  expect(source).toEqual(before)
  expect(at().snapshot.active).toEqual(['a'])
  expect(at().mode).toBe('staged')
})

test('source changes, cancellation and a fresh open discard in-memory bindings', () => {
  const { picker, sent, source } = mappingFixture()
  const at = () => picker.state()

  picker.assign(at(), 0, 'a')
  picker.assign(at(), 1, 'b')
  picker.review(at())
  source.presets.Example.Writer = 'disabled'
  picker.confirm(at())
  expect(at().mode).toBe('stale')
  expect(sent).toEqual([])
  picker.check(at(), true)
  picker.presets(at())
  picker.selectPreset(at(), at().catalog.presets[0])
  expect(at().mapping.refs).toEqual(['', ''])
  picker.back(at())
  picker.back(at())
  expect(at().mode).toBe('choose')
  expect(at().desired).toEqual(['a', 'c'])
  picker.dismiss()
  expect(at()).toBeUndefined()
})
