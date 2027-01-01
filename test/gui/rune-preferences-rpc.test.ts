import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { recordTransition } from '../../src/entities/preferences/model/group-edit'
import {
  applyGroupLayout,
  groupLayout,
  mergeGroupLayouts,
  parseGroupLayout,
} from '../../src/entities/preferences/model/group-sync'
import { emptyPreferencesDocument, parsePreferencesDocument } from '../../src/entities/preferences/model/schema'
import { setupMcpDeckPreferencesServer } from '../../src/features/sidebar-settings/server/mcp-deck-preferences'

import type { Plugin } from '@opencode/plugin'

type Handler = (input: unknown, context: { signal: AbortSignal }) => Promise<string>

test('the preferences RPC shares the private store and enforces scope, preset and stale-location guards', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'mcp-deck-preferences-rpc-'))
  const workspace = join(sandbox, 'workspace')
  const stateHome = join(sandbox, 'state')
  const configHome = join(sandbox, 'config')
  const home = join(sandbox, 'home')
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
  }

  await Promise.all([
    mkdir(workspace, { recursive: true }),
    mkdir(join(configHome, 'opencode'), { recursive: true }),
    mkdir(join(stateHome, 'opencode'), { recursive: true }),
    mkdir(home, { recursive: true }),
  ])
  process.env.HOME = home
  process.env.XDG_CONFIG_HOME = configHome
  process.env.XDG_STATE_HOME = stateHome

  const handlers: Record<string, Handler> = {}
  const events: string[] = []
  let directory = workspace
  let disposed = false
  const host = {
    location: { directory: workspace },
    options: {},
    rpc: {
      register: async (definition: { id: string; methods: object }, value: Record<string, Handler>) => {
        expect(definition.id).toBe('opencode-mcp-deck.preferences')

        Object.assign(handlers, value)

        return {
          events: {
            emit: async (name: string) => {
              events.push(name)
            },
          },
          dispose: async () => {
            disposed = true
          },
        }
      },
    },
    session: {
      get: async ({ sessionID }: { sessionID: string }) => {
        expect(sessionID).toBe('ses_test')

        return { location: { directory } }
      },
    },
  } as unknown as Plugin.Context
  const caller = () => ({ signal: new AbortController().signal })
  const call = async (method: string, input: Record<string, unknown> = {}) =>
    JSON.parse(await handlers[method](input, caller()))

  try {
    const cleanup = await setupMcpDeckPreferencesServer(host)

    expect(Object.keys(handlers).sort()).toEqual([
      'clearMcpStates',
      'createGroup',
      'deleteGroup',
      'deletePreset',
      'desktopPresentation',
      'groupLayout',
      'mergeGroups',
      'moveGroup',
      'organization',
      'renamePreset',
      'savePreset',
      'setDesiredMcpState',
      'setDesiredMcpStates',
      'setGroup',
      'setGroupOrder',
      'setPersistMcp',
      'state',
      'undoGroup',
      'updatePreset',
    ])

    const initial = await call('state', { scopeKey: 'global', preferenceScope: 'global' })

    expect('groupUndo' in initial).toBe(true)
    expect(initial.groupUndo).toBeNull()
    expect(initial).toMatchObject({
      groupUndo: null,
      scopeKey: 'global',
      preferenceScope: 'global',
      canUseWorktreeScope: false,
      mcpServerGroups: {},
      mcpPresets: {},
      persistMcp: true,
      selectedPersistMcp: true,
      desiredMcpStates: {},
      warnings: [],
    })

    const scoped = { scopeKey: '/synthetic/workspace', preferenceScope: 'worktree' }
    const grouped = await call('setGroup', { ...scoped, server: 'alpha', group: 'Core' })

    expect(grouped.mcpServerGroups).toEqual({ alpha: 'Core' })
    expect(grouped.canUseWorktreeScope).toBe(true)
    const longName = 'x'.repeat(1200)
    const longGroup = await call('setGroup', { ...scoped, server: 'alpha', group: longName })

    expect(longGroup.mcpServerGroups.alpha).toBe(longName)
    const cleared = await call('setGroup', { ...scoped, server: 'alpha' })

    expect(cleared.mcpServerGroups).toEqual({})
    expect(cleared.mcpGroupPaths).toEqual([])
    const desktopKey = JSON.stringify(['local', 'alpha'])

    await call('setGroup', { ...scoped, server: desktopKey, group: 'Core' })
    expect((await call('setGroup', { ...scoped, server: desktopKey })).mcpGroupPaths).toEqual(['Core'])
    await call('deleteGroup', { ...scoped, group: 'Core' })
    expect((await call('setGroup', { ...scoped, server: 'alpha', group: ' Work / Core ' })).mcpServerGroups).toEqual({
      alpha: 'Work/Core',
    })
    await Promise.resolve(expect(call('setGroup', { ...scoped, server: 'alpha', group: ' / ' })).rejects.toThrow())
    expect((await call('state', scoped)).mcpServerGroups).toEqual({ alpha: 'Work/Core' })

    const created = await call('createGroup', { ...scoped, name: 'Projects' })

    expect(created.mcpGroupPaths).toEqual(['Projects'])

    const nested = await call('createGroup', { ...scoped, parent: 'Projects', name: 'Core' })

    expect(nested.mcpGroupPaths).toEqual(['Projects', 'Projects/Core'])
    await Promise.resolve(
      expect(call('createGroup', { ...scoped, parent: 'Projects', name: 'Core' })).rejects.toThrow(),
    )
    await Promise.resolve(expect(call('createGroup', { ...scoped, name: 'Bad/Name' })).rejects.toThrow())
    expect(
      (await call('setGroupOrder', { ...scoped, parent: 'Projects', order: JSON.stringify(['Core']) })).mcpGroupOrder,
    ).toEqual({ Projects: ['Core'] })
    await Promise.resolve(
      expect(
        call('setGroupOrder', { ...scoped, parent: 'Projects', order: JSON.stringify(['Bad/Name']) }),
      ).rejects.toThrow(),
    )

    const deleted = await call('deleteGroup', { ...scoped, group: 'Projects' })

    expect(deleted.mcpGroupPaths).toEqual([])
    expect(deleted.mcpGroupOrder).toEqual({})
    expect(deleted.mcpServerGroups).toEqual({ alpha: 'Work/Core' })
    await Promise.resolve(expect(call('deleteGroup', { ...scoped, group: 'Projects' })).rejects.toThrow())

    const extra1 = JSON.stringify(['local', 'extra1'])
    const extra2 = JSON.stringify(['local', 'extra2'])

    await call('createGroup', { ...scoped, name: 'Team' })
    await call('createGroup', { ...scoped, parent: 'Team', name: 'Core' })
    await call('createGroup', { ...scoped, parent: 'Team/Core', name: 'Deep' })
    await call('setGroup', { ...scoped, server: extra1, group: 'Team/Core' })
    await call('setGroup', { ...scoped, server: extra2, group: 'Team/Core/Deep' })
    await call('setGroupOrder', { ...scoped, parent: 'Team', order: JSON.stringify(['Core']) })
    await call('setGroupOrder', { ...scoped, parent: 'Team/Core', order: JSON.stringify(['Deep']) })
    const merged = await call('deleteGroup', { ...scoped, group: 'Team/Core' })

    expect(merged.mcpGroupPaths).toEqual(['Team', 'Team/Deep'])
    expect(merged.mcpServerGroups).toEqual({
      alpha: 'Work/Core',
      [extra1]: 'Team',
      [extra2]: 'Team/Deep',
    })
    expect(merged.mcpGroupOrder).toEqual({ Team: ['Deep'] })

    const parentRemoved = await call('deleteGroup', { ...scoped, group: 'Team' })

    expect(parentRemoved.mcpGroupPaths).toEqual([])
    expect(parentRemoved.mcpServerGroups).toEqual({ alpha: 'Work/Core' })
    expect(parentRemoved.mcpGroupOrder).toEqual({})

    const extraA = JSON.stringify(['local', 'extraA'])
    const extraB = JSON.stringify(['local', 'extraB'])
    const extraC = JSON.stringify(['ssh:ubuntu', 'extraC'])
    const serverRoot = '@server/local'
    const encodedRemote = '@server/ssh%3Aubuntu'

    await call('createGroup', { ...scoped, parent: serverRoot, name: 'Tools' })
    await call('createGroup', { ...scoped, parent: '@server/local/Tools', name: 'Deep' })
    const scopedGroups = await call('createGroup', { ...scoped, parent: encodedRemote, name: 'Tools' })

    expect(scopedGroups.mcpGroupPaths).toEqual([
      '@server/local/Tools',
      '@server/local/Tools/Deep',
      '@server/ssh%3Aubuntu/Tools',
    ])
    await Promise.resolve(
      expect(call('createGroup', { ...scoped, parent: serverRoot, name: 'Tools' })).rejects.toThrow(),
    )
    const caseVariant = await call('createGroup', { ...scoped, parent: serverRoot, name: 'tools' })

    expect(caseVariant.mcpGroupPaths).toEqual([
      '@server/local/Tools',
      '@server/local/Tools/Deep',
      '@server/ssh%3Aubuntu/Tools',
      '@server/local/tools',
    ])
    const caseVariantDeleted = await call('deleteGroup', { ...scoped, group: '@server/local/tools' })

    expect(caseVariantDeleted.mcpGroupPaths).toEqual([
      '@server/local/Tools',
      '@server/local/Tools/Deep',
      '@server/ssh%3Aubuntu/Tools',
    ])
    await Promise.resolve(expect(call('createGroup', { ...scoped, name: '@server' })).rejects.toThrow())
    const sameAsServer = await call('createGroup', { ...scoped, name: 'local' })

    expect(sameAsServer.mcpGroupPaths).toContain('local')

    await Promise.resolve(expect(call('setGroup', { ...scoped, server: 'root', group: serverRoot })).rejects.toThrow())
    await Promise.resolve(
      expect(call('setGroup', { ...scoped, server: 'root', group: `@server/local/${longName}` })).rejects.toThrow(
        'another server',
      ),
    )
    const scopedRoot = JSON.stringify(['local', 'root'])
    const longNested = await call('setGroup', { ...scoped, server: scopedRoot, group: `@server/local/${longName}` })

    expect(longNested.mcpServerGroups[scopedRoot]).toBe(`@server/local/${longName}`)
    await call('setGroup', { ...scoped, server: scopedRoot })
    await call('deleteGroup', { ...scoped, group: `@server/local/${longName}` })
    expect(
      (await call('setGroup', { ...scoped, server: extraA, group: '@server/local/Tools' })).mcpServerGroups,
    ).toMatchObject({
      [extraA]: '@server/local/Tools',
    })
    await call('setGroup', { ...scoped, server: extraB, group: '@server/local/Tools/Deep' })
    await call('setGroup', { ...scoped, server: extraC, group: '@server/ssh%3Aubuntu/Tools' })
    await call('setGroupOrder', { ...scoped, parent: serverRoot, order: JSON.stringify(['Tools']) })
    await call('setGroupOrder', {
      ...scoped,
      parent: '@server/local/Tools',
      order: JSON.stringify(['Deep']),
    })
    await Promise.resolve(expect(call('deleteGroup', { ...scoped, group: serverRoot })).rejects.toThrow())
    const scopedMerged = await call('deleteGroup', { ...scoped, group: '@server/local/Tools' })

    expect(scopedMerged.mcpGroupPaths).toEqual(['@server/local/Deep', '@server/ssh%3Aubuntu/Tools', 'local'])
    expect(scopedMerged.mcpServerGroups).toEqual({
      alpha: 'Work/Core',
      [extraB]: '@server/local/Deep',
      [extraC]: '@server/ssh%3Aubuntu/Tools',
    })
    expect(scopedMerged.mcpGroupOrder).toEqual({ '@server/local': ['Deep'] })

    const scopedRootDirect = await call('deleteGroup', { ...scoped, group: '@server/local/Deep' })

    expect(scopedRootDirect.mcpServerGroups).toEqual({
      alpha: 'Work/Core',
      [extraC]: '@server/ssh%3Aubuntu/Tools',
    })
    expect(scopedRootDirect.mcpGroupPaths).toEqual(['@server/ssh%3Aubuntu/Tools', 'local'])

    await call('deleteGroup', { ...scoped, group: '@server/ssh%3Aubuntu/Tools' })
    await call('deleteGroup', { ...scoped, group: 'local' })

    const localAlpha = JSON.stringify(['local', 'alpha'])
    const otherAlpha = JSON.stringify(['ssh:ubuntu', 'alpha'])
    const rowOrder = [otherAlpha, localAlpha]

    await call('setGroup', { server: otherAlpha, group: 'Remote' })
    await call('setGroup', { server: localAlpha, group: 'Temp/Core', order: JSON.stringify(rowOrder) })
    const roots = ['@server/ssh%3Aubuntu', 'Remote', '@server/local', 'Work']

    await call('setGroupOrder', { order: JSON.stringify(roots) })
    const reset = await call('deleteGroup', { group: 'Temp' })

    expect(reset.mcpRowOrder).toEqual(rowOrder)
    expect(reset.mcpGroupOrder['']).toEqual(roots)
    expect(reset.mcpServerGroups).toEqual({ alpha: 'Work/Core', [otherAlpha]: 'Remote' })
    await Promise.resolve(
      expect(call('setGroup', { server: localAlpha, group: '@server/ssh%3Aubuntu/Core' })).rejects.toThrow(),
    )
    await Promise.resolve(
      expect(call('setGroupOrder', { parent: 'Work', order: JSON.stringify(roots) })).rejects.toThrow(),
    )
    await Promise.resolve(expect(call('setGroup', { server: localAlpha, order: '["alpha"]' })).rejects.toThrow())
    const persistent = await call('setPersistMcp', { ...scoped, value: false })

    expect(persistent.persistMcp).toBe(false)
    expect(persistent.selectedPersistMcp).toBe(false)
    expect((await call('state', { scopeKey: 'global', preferenceScope: 'global' })).selectedPersistMcp).toBe(true)
    expect((await call('setPersistMcp', { ...scoped, value: true })).selectedPersistMcp).toBe(true)

    expect((await call('state', scoped)).folderOverrides).toEqual({ persistMcp: true })

    const enabled = await call('setDesiredMcpState', {
      ...scoped,
      scope: '/synthetic/workspace',
      server: 'alpha',
      state: 'enabled',
    })

    expect(enabled.desiredMcpStates).toEqual({ alpha: 'enabled' })
    const both = await call('setDesiredMcpStates', {
      ...scoped,
      scope: '/synthetic/workspace',
      states: JSON.stringify({ beta: 'disabled' }),
    })

    expect(both.desiredMcpStates).toEqual({ alpha: 'enabled', beta: 'disabled' })
    expect((await call('clearMcpStates', scoped)).desiredMcpStates).toEqual({})
    await call('setDesiredMcpState', {
      ...scoped,
      scope: '/synthetic/workspace',
      server: 'alpha',
      state: 'enabled',
    })
    await call('setDesiredMcpState', {
      scopeKey: 'global',
      preferenceScope: 'global',
      scope: 'global',
      server: 'beta',
      state: 'disabled',
    })
    expect(
      (await call('clearMcpStates', { scopeKey: '/synthetic/workspace', preferenceScope: 'global' })).desiredMcpStates,
    ).toEqual({})
    const clearedDocument = JSON.parse(
      await readFile(join(stateHome, 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
    ) as { global?: { mcp?: Record<string, string> }; worktrees?: Record<string, { mcp?: Record<string, string> }> }

    expect(clearedDocument.global?.mcp).toBeUndefined()
    expect(clearedDocument.worktrees?.['/synthetic/workspace']?.mcp).toBeUndefined()

    events.length = 0
    const saved = await call('savePreset', {
      ...scoped,
      name: '  Daily  ',
      states: JSON.stringify({ alpha: 'enabled' }),
    })

    expect(Object.keys(saved.mcpPresets)).toEqual(['Daily'])
    await Promise.resolve(
      expect(
        call('savePreset', { ...scoped, name: 'daily', states: JSON.stringify({ beta: 'disabled' }) }),
      ).rejects.toThrow(),
    )
    await Promise.resolve(
      expect(call('savePreset', { ...scoped, name: 'Broken', states: 'not-json' })).rejects.toThrow(),
    )
    expect(
      Object.keys(
        (await call('updatePreset', { ...scoped, name: 'Daily', states: JSON.stringify({ beta: 'disabled' }) }))
          .mcpPresets,
      ),
    ).toEqual(['Daily'])
    expect(Object.keys((await call('renamePreset', { ...scoped, name: 'Daily', next: 'Work' })).mcpPresets)).toEqual([
      'Work',
    ])
    await call('savePreset', { ...scoped, name: 'Other', states: JSON.stringify({ alpha: 'enabled' }) })
    await Promise.resolve(expect(call('renamePreset', { ...scoped, name: 'Work', next: 'other' })).rejects.toThrow())
    expect(Object.keys((await call('deletePreset', { ...scoped, name: 'Other' })).mcpPresets)).toEqual(['Work'])
    expect(Object.keys((await call('deletePreset', { ...scoped, name: 'Work' })).mcpPresets)).toEqual([])
    expect(events).toEqual(Array.from({ length: 6 }, () => 'organizationChanged'))

    const stored = JSON.parse(
      await readFile(join(stateHome, 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
    ) as {
      user: { mcpPresets?: Record<string, unknown> }
      worktrees?: Record<string, unknown>
    }

    expect(stored.user.mcpPresets).toBeUndefined()
    expect(stored.worktrees).toBeDefined()

    const configured = JSON.stringify(['local', 'configured'])

    host.options = { mcpServerGroups: { [configured]: 'Default' } }
    await call('setGroup', { ...scoped, server: configured, group: 'Override' })
    const returned = await call('setGroup', { ...scoped, server: configured })

    expect(returned.mcpServerGroups[configured]).toBe('@server/local')
    await call('setGroup', { ...scoped, server: configured, group: 'Override' })
    await call('deleteGroup', { ...scoped, group: 'Override' })
    expect((await call('state', scoped)).mcpServerGroups[configured]).toBe('@server/local')

    const server = 'wsl'
    const before = await call('groupLayout', { server })

    expect(Object.keys(before)).toEqual(['scoped', 'groups', 'paths', 'order', 'edits', 'rows'])
    const expected = JSON.stringify(before)
    const layout = JSON.stringify({ ...before, paths: [...before.paths, 'ZZSync'].sort() })

    events.length = 0
    const result = await call('groupLayout', { server, expected, layout })

    expect(result.paths).toContain('ZZSync')
    expect(events).toEqual(['groupsChanged', 'organizationChanged'])
    await Promise.resolve(
      expect(call('groupLayout', { server, expected, layout: expected })).rejects.toThrow('changed during sync'),
    )
    const synced = await call('mergeGroups', { server, layout, base: expected })

    expect(JSON.parse(synced.layout).paths).toContain('ZZSync')
    // Corrupt or incompatible persisted baselines self-heal via first-sync merge.
    const fromCorruptBase = await call('mergeGroups', { server, layout, base: '{corrupt' })

    expect(JSON.parse(fromCorruptBase.layout).paths).toContain('ZZSync')
    const fromLegacyBase = await call('mergeGroups', {
      server,
      layout,
      base: JSON.stringify({ groups: {}, paths: ['Old'], order: {}, rows: [] }),
    })

    expect(JSON.parse(fromLegacyBase.layout).paths).toContain('ZZSync')

    const idle = await call('mergeGroups', { server, layout: synced.layout, base: synced.layout })

    expect(idle.changed).toBe(false)
    const moved = await call('moveGroup', { group: 'ZZSync', destination: 'zzSync' })

    expect(moved.mcpGroupPaths).toContain('zzSync')
    const restored = await call('undoGroup', { token: moved.groupUndo })

    expect(restored.mcpGroupPaths).toContain('ZZSync')
    const placed = await call('moveGroup', { group: 'ZZSync', destination: 'Remote/ZZSync', afterRow: otherAlpha })

    expect(placed.mcpGroupAfterRow).toEqual({ 'Remote/ZZSync': otherAlpha })
    expect((await call('state', scoped)).mcpGroupAfterRow).toEqual(placed.mcpGroupAfterRow)
    expect((await call('undoGroup', { token: placed.groupUndo })).mcpGroupAfterRow).toEqual({})
    const removed = await call('deleteGroup', { group: 'ZZSync' })

    expect(removed.mcpGroupPaths).not.toContain('ZZSync')
    const createdLater = await call('createGroup', { name: 'Later' })

    expect(createdLater.undoDepth).toBeGreaterThanOrEqual(2)
    await Promise.resolve(expect(call('undoGroup', { token: removed.groupUndo })).rejects.toThrow('changed elsewhere'))

    // Multi-step undo walks backwards through consecutive group edits.
    const step1 = await call('undoGroup', { token: createdLater.groupUndo })

    expect(step1.mcpGroupPaths).not.toContain('Later')
    expect(step1.groupUndo).toBe(removed.groupUndo)
    const step2 = await call('undoGroup', { token: step1.groupUndo })

    expect(step2.mcpGroupPaths).toContain('ZZSync')

    // No-op group edit preserves an existing active undo token and depth.
    const beforeNoop = await call('setGroup', { ...scoped, server: localAlpha, group: 'ZZSync' })
    const afterNoop = await call('setGroup', { ...scoped, server: localAlpha, group: 'ZZSync' })

    expect(afterNoop.groupUndo).toBe(beforeNoop.groupUndo)
    expect(afterNoop.undoDepth).toBe(beforeNoop.undoDepth)

    // Configured-only presets cannot be updated, renamed, or deleted via RPC.
    await mkdir(join(workspace, '.opencode'), { recursive: true })
    await writeFile(
      join(workspace, '.opencode', 'mcp-deck.json'),
      JSON.stringify({ mcpPresets: { ConfiguredOnly: { alpha: 'enabled' } } }),
    )
    const sessionScoped = { ...scoped, sessionID: 'ses_test' }

    await Promise.resolve(
      expect(
        call('updatePreset', {
          ...sessionScoped,
          name: 'ConfiguredOnly',
          states: JSON.stringify({ alpha: 'disabled' }),
        }),
      ).rejects.toThrow('Configured default presets cannot be updated'),
    )
    await Promise.resolve(
      expect(call('renamePreset', { ...sessionScoped, name: 'ConfiguredOnly', next: 'Other' })).rejects.toThrow(
        'Configured default presets cannot be renamed',
      ),
    )
    await Promise.resolve(
      expect(call('deletePreset', { ...sessionScoped, name: 'ConfiguredOnly' })).rejects.toThrow(
        'Configured default presets cannot be deleted',
      ),
    )

    await Promise.resolve(
      expect(
        call('updatePreset', { ...scoped, name: 'toString', states: JSON.stringify({ alpha: 'enabled' }) }),
      ).rejects.toThrow('no longer exists'),
    )
    await Promise.resolve(
      expect(call('setGroup', { ...scoped, server: localAlpha, order: 'not-json' })).rejects.toThrow('invalid'),
    )
    directory = '/synthetic/stale'
    await Promise.resolve(
      expect(
        call('state', { sessionID: 'ses_test', scopeKey: workspace, preferenceScope: 'worktree' }),
      ).rejects.toThrow('location changed'),
    )
    await cleanup?.()
    expect(disposed).toBe(true)
  } finally {
    if (previous.HOME === undefined) delete process.env.HOME
    else process.env.HOME = previous.HOME

    if (previous.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = previous.XDG_CONFIG_HOME

    if (previous.XDG_STATE_HOME === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previous.XDG_STATE_HOME

    await rm(sandbox, { recursive: true, force: true })
  }
})

test('empty-side sync protection preserves groups on missing/reset side while genuine deletions still propagate', () => {
  const server = 'wsl'
  const row = JSON.stringify([server, 'alpha'])
  const empty = groupLayout(emptyPreferencesDocument(), server)
  const doc = emptyPreferencesDocument()

  doc.user = {
    mcpServerGroupPaths: ['Work', 'Work/Sub'],
    mcpServerGroups: { [row]: 'Work' },
    mcpServerGroupOrder: { '': ['Work'], Work: ['Sub'] },
    mcpRowOrder: [row],
    mcpGroupAfterRow: { 'Work/Sub': '@start' },
  }
  const populated = groupLayout(doc, server)

  // Missing/reset remote with stale non-empty baseline must not wipe local groups.
  const keptLocal = mergeGroupLayouts(populated, empty, populated, server)

  expect(keptLocal).toEqual(populated)

  // Missing/reset local with stale non-empty baseline must not wipe remote groups.
  const keptRemote = mergeGroupLayouts(empty, populated, populated, server)

  expect(keptRemote).toEqual(populated)

  // Genuine deletion of all shared groups leaves deletion transitions in edits and still propagates.
  const deletionEdit = { id: `${Date.now()}-${crypto.randomUUID()}`, from: 'Work' }
  const deliberatelyDeleted = groupLayout(recordTransition(emptyPreferencesDocument(), deletionEdit), server)
  const propagatedFromLocal = mergeGroupLayouts(deliberatelyDeleted, populated, populated, server)

  expect(propagatedFromLocal.paths).toEqual([])
  expect(propagatedFromLocal.groups).toEqual({ [row]: '@server/wsl' })
  expect(propagatedFromLocal.edits).toEqual([deletionEdit])

  const propagatedFromRemote = mergeGroupLayouts(populated, deliberatelyDeleted, populated, server)

  expect(propagatedFromRemote.paths).toEqual([])
  expect(propagatedFromRemote.groups).toEqual({ [row]: '@server/wsl' })
  expect(propagatedFromRemote.edits).toEqual([deletionEdit])
})

test('parseGroupLayout accepts pre-upgrade layouts with more than 256 edits while stored and merged outputs stay capped', () => {
  const server = 'wsl'
  const edits = Array.from({ length: 270 }, (_, index) => ({
    id: `${String(1_700_000_000_000 + index)}-${crypto.randomUUID()}`,
    from: `Group${index}`,
  }))
  const oversized = {
    scoped: true as const,
    groups: {},
    paths: ['Keep'],
    order: {},
    edits,
    rows: [],
  }

  const parsed = parseGroupLayout(JSON.stringify(oversized), server)

  expect(parsed.edits).toHaveLength(270)

  // Unsorted or invalid entries are still rejected strictly even above 256 entries.
  expect(() => parseGroupLayout(JSON.stringify({ ...oversized, edits: edits.toReversed() }), server)).toThrow(
    'Invalid or foreign',
  )

  // Merging or storing caps emitted/persisted transitions at 256.
  const empty = groupLayout(emptyPreferencesDocument(), server)
  const merged = mergeGroupLayouts(empty, parsed, undefined, server)

  expect(merged.edits).toHaveLength(256)
  expect(merged.edits?.[0].from).toBe('Group14')
  expect(merged.edits?.at(-1)?.from).toBe('Group269')

  const applied = applyGroupLayout(emptyPreferencesDocument(), server, merged)

  expect(applied.user.mcpGroupEdits).toHaveLength(256)

  const loadedDoc = parsePreferencesDocument({ ...emptyPreferencesDocument(), user: { mcpGroupEdits: edits } })

  expect(loadedDoc.user.mcpGroupEdits).toHaveLength(256)
})

test('concurrent multi-peer mergeGroups after an empty local preferences reset never demotes peer #2 assignments to @server/', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'mcp-deck-multipeer-recovery-'))
  const workspace = join(sandbox, 'workspace')
  const stateHome = join(sandbox, 'state')
  const configHome = join(sandbox, 'config')
  const home = join(sandbox, 'home')
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
  }

  await Promise.all([
    mkdir(workspace, { recursive: true }),
    mkdir(join(configHome, 'opencode'), { recursive: true }),
    mkdir(join(stateHome, 'opencode'), { recursive: true }),
    mkdir(home, { recursive: true }),
  ])
  process.env.HOME = home
  process.env.XDG_CONFIG_HOME = configHome
  process.env.XDG_STATE_HOME = stateHome

  const handlers: Record<string, Handler> = {}
  const host = {
    location: { directory: workspace },
    options: {},
    rpc: {
      register: async (_definition: unknown, value: Record<string, Handler>) => {
        Object.assign(handlers, value)

        return { events: { emit: async () => {} }, dispose: async () => {} }
      },
    },
  } as unknown as Parameters<typeof setupMcpDeckPreferencesServer>[0]
  const dispose = await setupMcpDeckPreferencesServer(host)

  try {
    const wsl = 'http://127.0.0.1:49375'
    const ubuntu = 'ssh:68e13c4e-09f9-4040-8370-0f9d4071f8ec'
    const wslDoc = emptyPreferencesDocument()

    wslDoc.user = {
      mcpServerGroupPaths: ['main', 'roadside', 'wj'],
      mcpServerGroups: {
        [JSON.stringify([wsl, 'browse'])]: 'main',
        [JSON.stringify([wsl, 'cua-driver'])]: 'main',
        [JSON.stringify([wsl, 'thunderbird'])]: 'main',
        [JSON.stringify([wsl, 'cua-roadside'])]: 'roadside',
        [JSON.stringify([wsl, 'cua-wj'])]: 'wj',
      },
    }
    const ubuDoc = emptyPreferencesDocument()

    ubuDoc.user = {
      mcpServerGroupPaths: ['main', 'roadside', 'wj'],
      mcpServerGroups: {
        [JSON.stringify([ubuntu, 'browse'])]: 'main',
        [JSON.stringify([ubuntu, 'cua-driver'])]: 'main',
        [JSON.stringify([ubuntu, 'thunderbird'])]: 'main',
      },
    }

    const wslLayout = JSON.stringify(groupLayout(wslDoc, wsl))
    const ubuLayout = JSON.stringify(groupLayout(ubuDoc, ubuntu))
    const signal = new AbortController().signal

    // Both peers sync concurrently against an empty Desktop preferences file while carrying stale non-empty baselines.
    const [wslResultRaw, ubuResultRaw] = await Promise.all([
      handlers.mergeGroups({ server: wsl, layout: wslLayout, base: wslLayout }, { signal }),
      handlers.mergeGroups({ server: ubuntu, layout: ubuLayout, base: ubuLayout }, { signal }),
    ])
    const wslResult = JSON.parse(wslResultRaw) as { changed: boolean; layout: string; localWasEmpty?: boolean }
    const ubuResult = JSON.parse(ubuResultRaw) as { changed: boolean; layout: string; localWasEmpty?: boolean }

    expect(wslResult.localWasEmpty).toBe(true)
    expect(ubuResult.localWasEmpty).toBe(true)

    const mergedUbu = JSON.parse(ubuResult.layout) as { groups: Record<string, string>; paths: string[] }

    expect(mergedUbu.paths).toEqual(['main', 'roadside', 'wj'])
    expect(mergedUbu.groups).toEqual({
      [JSON.stringify([ubuntu, 'browse'])]: 'main',
      [JSON.stringify([ubuntu, 'cua-driver'])]: 'main',
      [JSON.stringify([ubuntu, 'thunderbird'])]: 'main',
    })

    // Verify persisted preferences on disk kept BOTH WSL and Ubuntu in main without any @server/ demotion.
    const persisted = JSON.parse(
      await readFile(join(stateHome, 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
    ) as { user: { mcpServerGroups: Record<string, string> } }

    expect(persisted.user.mcpServerGroups[JSON.stringify([wsl, 'browse'])]).toBe('main')
    expect(persisted.user.mcpServerGroups[JSON.stringify([ubuntu, 'browse'])]).toBe('main')
    expect(persisted.user.mcpServerGroups[JSON.stringify([ubuntu, 'cua-driver'])]).toBe('main')
    expect(persisted.user.mcpServerGroups[JSON.stringify([ubuntu, 'thunderbird'])]).toBe('main')

    // After recovery, a deliberate return-to-server on Ubuntu still propagates normally.
    const deliberateReturn = emptyPreferencesDocument()

    deliberateReturn.user = {
      mcpServerGroupPaths: ['main', 'roadside', 'wj'],
      mcpServerGroups: {
        [JSON.stringify([ubuntu, 'cua-driver'])]: 'main',
        [JSON.stringify([ubuntu, 'thunderbird'])]: 'main',
      },
    }
    const returnedRaw = await handlers.mergeGroups(
      { server: ubuntu, layout: JSON.stringify(groupLayout(deliberateReturn, ubuntu)), base: ubuResult.layout },
      { signal },
    )
    const returned = JSON.parse(returnedRaw) as { layout: string; localWasEmpty?: boolean }

    expect(returned.localWasEmpty).toBeUndefined()
    expect(JSON.parse(returned.layout).groups[JSON.stringify([ubuntu, 'browse'])]).toBe(
      `@server/${encodeURIComponent(ubuntu)}`,
    )
    expect(JSON.parse(returned.layout).groups[JSON.stringify([ubuntu, 'cua-driver'])]).toBe('main')
  } finally {
    await dispose()

    if (previous.HOME === undefined) delete process.env.HOME
    else process.env.HOME = previous.HOME

    if (previous.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = previous.XDG_CONFIG_HOME

    if (previous.XDG_STATE_HOME === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previous.XDG_STATE_HOME

    await rm(sandbox, { recursive: true, force: true })
  }
})

test('canonical serverId derives from service.json, self-migrates remote single legacy keys, and isolates coordinator peer migrations', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'mcp-deck-canonical-id-'))
  const workspace = join(sandbox, 'workspace')
  const stateHome = join(sandbox, 'state')
  const configHome = join(sandbox, 'config')
  const home = join(sandbox, 'home')
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
  }

  await Promise.all([
    mkdir(workspace, { recursive: true }),
    mkdir(join(configHome, 'opencode'), { recursive: true }),
    mkdir(join(stateHome, 'opencode', 'opencode-mcp-deck'), { recursive: true }),
    mkdir(home, { recursive: true }),
  ])
  process.env.HOME = home
  process.env.XDG_CONFIG_HOME = configHome
  process.env.XDG_STATE_HOME = stateHome

  const serviceUuid = 'a7a1bb6c-c5a8-4764-85b1-883d89b0610d'
  const expectedServerId = `srv:${serviceUuid}`

  await writeFile(
    join(stateHome, 'opencode', 'service.json'),
    JSON.stringify({ id: serviceUuid, pid: process.pid, url: 'http://127.0.0.1:49374', password: 'secret' }),
  )

  const winUbuKey = 'ssh:68e13c4e-09f9-4040-8370-0f9d4071f8ec'
  const macUbuKey = 'ssh:d6a14847-4c74-469a-b092-d6dfb9e6865f'
  const prefsPath = join(stateHome, 'opencode', 'opencode-mcp-deck', 'preferences.json')

  await writeFile(
    prefsPath,
    JSON.stringify({
      global: {},
      worktrees: {
        [JSON.stringify([winUbuKey, '/srv/app'])]: { behavior: { persistMcp: true }, mcp: { browse: 'enabled' } },
      },
      user: {
        mcpServerGroupPaths: ['main', `@server/${encodeURIComponent(winUbuKey)}/Tools`],
        mcpServerGroups: {
          tuiOnly: 'LegacyTui',
          [JSON.stringify([winUbuKey, 'browse'])]: 'main',
          [JSON.stringify([winUbuKey, 'cua-driver'])]: `@server/${encodeURIComponent(winUbuKey)}/Tools`,
        },
      },
    }),
  )

  const storage = new Map<string, unknown>([
    ['desktop.presentation', { server: winUbuKey, name: 'ubuntu', language: 'zh' }],
  ])
  const changes: string[] = []
  const handlers: Record<string, Handler> = {}
  const host = {
    location: { directory: workspace },
    options: {},
    storage: {
      get: async (key: string) => storage.get(key),
      set: async (key: string, value: unknown) => {
        storage.set(key, value)
      },
    },
    rpc: {
      register: async (_definition: unknown, value: Record<string, Handler>) => {
        Object.assign(handlers, value)

        return {
          events: {
            emit: async (event: string) => {
              changes.push(event)
            },
          },
          dispose: async () => {},
        }
      },
    },
  } as unknown as Plugin.Context
  const signal = new AbortController().signal
  const dispose = await setupMcpDeckPreferencesServer(host)

  try {
    const initial = JSON.parse(await handlers.state({}, { signal })) as { serverId: string }

    expect(initial.serverId).toBe(expectedServerId)

    await handlers.desktopPresentation({ server: macUbuKey, name: 'ubuntu', language: 'zh' }, { signal })
    // Even when Mac overwrote desktop.presentation with macUbuKey, requesting groupLayout under
    // canonical expectedServerId self-migrates Ubuntu's single legacy key (winUbuKey) without data loss.
    const layout = JSON.parse(
      await handlers.groupLayout({ server: expectedServerId, legacyServer: macUbuKey }, { signal }),
    ) as { groups: Record<string, string>; paths: string[] }

    expect(layout.groups).toEqual({
      [JSON.stringify([expectedServerId, 'browse'])]: 'main',
      [JSON.stringify([expectedServerId, 'cua-driver'])]: `@server/${encodeURIComponent(expectedServerId)}/Tools`,
    })
    expect(layout.paths).toContain(`@server/${encodeURIComponent(expectedServerId)}/Tools`)

    const diskAfterSelf = JSON.parse(await readFile(prefsPath, 'utf8')) as {
      user: { serverId?: string; mcpServerGroups: Record<string, string> }
      worktrees: Record<string, { mcp?: Record<string, string> }>
    }

    expect(diskAfterSelf.user.serverId).toBe(expectedServerId)
    expect(diskAfterSelf.user.mcpServerGroups.tuiOnly).toBe('LegacyTui')
    expect(diskAfterSelf.worktrees[JSON.stringify([expectedServerId, '/srv/app'])]?.mcp).toEqual({ browse: 'enabled' })

    // Persisted user.serverId stays immutable even if service.json changes later.
    await writeFile(
      join(stateHome, 'opencode', 'service.json'),
      JSON.stringify({ id: 'different-id', pid: process.pid, url: 'http://127.0.0.1:49374', password: 'secret' }),
    )
    expect(JSON.parse(await handlers.state({}, { signal })).serverId).toBe(expectedServerId)

    await expect(handlers.groupLayout({ server: 'srv:other', legacyServer: macUbuKey }, { signal })).rejects.toThrow()
    await expect(
      handlers.groupLayout({ server: expectedServerId, legacyServer: 'srv:other' }, { signal }),
    ).rejects.toThrow()
    const legacyRow = JSON.stringify([macUbuKey, 'new'])
    const row = JSON.stringify([expectedServerId, 'new'])
    const first = JSON.parse(await handlers.setGroup({ server: legacyRow, group: 'Old' }, { signal }))
    const second = JSON.parse(
      await handlers.setGroup({ server: row, legacyServer: macUbuKey, group: 'New' }, { signal }),
    )
    const undone = JSON.parse(await handlers.undoGroup({ token: second.groupUndo }, { signal }))

    expect(undone.mcpServerGroups[row]).toBe('Old')
    expect(undone.mcpServerGroups[legacyRow]).toBeUndefined()
    expect(undone.groupUndo).toBe(first.groupUndo)
    const original = JSON.parse(await handlers.undoGroup({ token: undone.groupUndo }, { signal }))

    expect(original.mcpServerGroups[row]).toBeUndefined()

    const localBindings = JSON.stringify({ local: expectedServerId })
    const remoteRoot = `@server/${encodeURIComponent(expectedServerId)}`

    await handlers.createGroup({ parent: '@server/local', name: 'Before' }, { signal })
    const moved = JSON.parse(
      await handlers.moveGroup(
        { bindings: localBindings, group: `${remoteRoot}/Before`, destination: `${remoteRoot}/After` },
        { signal },
      ),
    )

    expect(moved.mcpGroupPaths).toContain(`${remoteRoot}/After`)
    const restored = JSON.parse(await handlers.undoGroup({ token: moved.groupUndo }, { signal }))

    expect(restored.mcpGroupPaths).toContain(`${remoteRoot}/Before`)
    expect(restored.mcpGroupPaths).not.toContain('@server/local/Before')
    await expect(
      handlers.deleteGroup({ bindings: JSON.stringify({ local: 'srv:another' }), group: 'main' }, { signal }),
    ).rejects.toThrow()
    const legacyFolder = JSON.stringify([macUbuKey, '/repo'])
    const folder = JSON.stringify([expectedServerId, '/repo'])

    await writeFile(
      prefsPath,
      JSON.stringify({
        worktrees: { [legacyFolder]: { mcp: { alpha: 'enabled' } }, [folder]: { mcp: { beta: 'disabled' } } },
        user: {},
      }),
    )
    const folders = JSON.parse(await handlers.state({ scopeKey: legacyFolder }, { signal }))

    changes.length = 0
    expect(folders.legacyLayout).toContain(macUbuKey)
    expect(folders.desiredMcpStates).toEqual({ alpha: 'enabled', beta: 'disabled' })
    await handlers.groupLayout({ server: expectedServerId, legacyServer: macUbuKey }, { signal })
    await handlers.groupLayout({ server: expectedServerId, legacyServer: macUbuKey }, { signal })
    expect(changes).toEqual(['groupsChanged', 'organizationChanged'])
    const afterFolders = JSON.parse(await readFile(prefsPath, 'utf8'))

    expect(afterFolders.worktrees).toEqual({ [folder]: { mcp: { alpha: 'enabled', beta: 'disabled' } } })
    // Multi-server coordinator migration: mergeGroups migrates ONLY legacyServer for the synced peer
    // and never steals remote keys when local has 0 local MCPs.
    const wslLegacy = 'http://127.0.0.1:49375'
    const wslCanonical = 'srv:3b7422de-a5bc-4215-8321-84200edc93f4'
    const offlineLegacy = 'ssh:offline-peer'

    storage.set('desktop.presentation', { server: 'local', name: 'win', language: 'zh' })
    await writeFile(
      prefsPath,
      JSON.stringify({
        global: {},
        worktrees: {},
        user: {
          mcpServerGroupPaths: ['main'],
          mcpServerGroups: {
            tuiOnly: 'LegacyTui',
            [JSON.stringify([wslLegacy, 'browse'])]: 'main',
            [JSON.stringify([offlineLegacy, 'alpha'])]: 'main',
          },
        },
      }),
    )

    // Requesting local's own canonical layout with legacyServer: 'local' must NOT steal remote peers.
    const localOwnId = JSON.parse(await handlers.state({}, { signal })).serverId as string
    const localOwnLayout = JSON.parse(
      await handlers.groupLayout({ server: localOwnId, legacyServer: 'local' }, { signal }),
    ) as { groups: Record<string, string> }

    expect(localOwnLayout.groups).toEqual({})

    const wslRemote = emptyPreferencesDocument()

    wslRemote.user = {
      mcpServerGroupPaths: ['main'],
      mcpServerGroups: { [JSON.stringify([wslCanonical, 'browse'])]: 'main' },
    }
    const mergedRaw = await handlers.mergeGroups(
      { server: wslCanonical, legacyServer: wslLegacy, layout: JSON.stringify(groupLayout(wslRemote, wslCanonical)) },
      { signal },
    )
    const merged = JSON.parse(mergedRaw) as { changed: boolean; layout: string }

    expect(merged.changed).toBe(true)
    expect(JSON.parse(merged.layout).groups).toEqual({ [JSON.stringify([wslCanonical, 'browse'])]: 'main' })

    const diskAfterCoord = JSON.parse(await readFile(prefsPath, 'utf8')) as {
      user: { serverId?: string; mcpServerGroups: Record<string, string> }
    }

    expect(diskAfterCoord.user.mcpServerGroups[JSON.stringify([wslCanonical, 'browse'])]).toBe('main')
    expect(diskAfterCoord.user.mcpServerGroups[JSON.stringify([wslLegacy, 'browse'])]).toBeUndefined()
    expect(diskAfterCoord.user.mcpServerGroups[JSON.stringify([offlineLegacy, 'alpha'])]).toBe('main')
    expect(diskAfterCoord.user.mcpServerGroups.tuiOnly).toBe('LegacyTui')
  } finally {
    await dispose()

    if (previous.HOME === undefined) delete process.env.HOME
    else process.env.HOME = previous.HOME

    if (previous.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = previous.XDG_CONFIG_HOME

    if (previous.XDG_STATE_HOME === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previous.XDG_STATE_HOME

    await rm(sandbox, { recursive: true, force: true })
  }
})
