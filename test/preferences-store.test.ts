import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { createPreferencesStore } from '../src/entities/preferences/model/store'
import { preferencesScope } from '../src/shared/config'
import { opencodeStateRoot, xdgStateHome } from '../src/shared/lib/xdg'

test.each([false, true])(
  'a recovery marker respects the deadline and lock ownership (replaced: %s)',
  async (replaceOwner) => {
    const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
    const store = createPreferencesStore(directory)
    const folder = join(directory, 'opencode-mcp-deck')
    const marker = join(folder, 'preferences.lock.recover.synthetic')
    const lock = join(folder, 'preferences.lock')
    const foreign = JSON.stringify({ token: 'another-owner', pid: process.pid })
    let pending: Promise<unknown> | undefined

    try {
      await mkdir(folder, { recursive: true })
      await writeFile(marker, JSON.stringify({ token: 'synthetic', pid: process.pid }))
      pending = store
        .load()
        .then(() => 'loaded')
        .catch(() => 'rejected')

      if (replaceOwner) {
        for (let attempt = 0; ; attempt++) {
          if (await stat(lock).catch(() => {})) break

          if (attempt >= 100) throw new Error('Synthetic lock was not acquired')

          await Bun.sleep(10)
        }
        await writeFile(lock, foreign)
      }

      const result = await Promise.race([pending, Bun.sleep(3600).then(() => 'deadline missed')])

      expect(result).toBe('rejected')

      if (replaceOwner) {
        expect(await readFile(lock, 'utf8')).toBe(foreign)
        await rm(lock)
      } else await Promise.resolve(expect(stat(lock)).rejects.toMatchObject({ code: 'ENOENT' }))

      await rm(marker)
      await store.load()
    } finally {
      await rm(marker, { force: true })
      await pending
      await rm(directory, { recursive: true, force: true })
    }
  },
  10_000,
)

test('preserves concurrent updates from independent store instances', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))

  try {
    const first = createPreferencesStore(directory)
    const second = createPreferencesStore(directory)

    await Promise.all([
      first.update({ mcp: { scope: '/one', name: 'wiki', state: 'disabled' } }),
      second.update({ mcp: { scope: '/two', name: 'context7', state: 'enabled' } }),
    ])
    await Promise.all([first.flush(), second.flush()])

    expect((await createPreferencesStore(directory).load()).worktrees).toEqual({
      '/one': { mcp: { wiki: 'disabled' } },
      '/two': { mcp: { context7: 'enabled' } },
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('concurrent MCP favorite deltas preserve independent names', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-mcp-favorites-'))

  try {
    const first = createPreferencesStore(directory)
    const second = createPreferencesStore(directory)

    await Promise.all([
      first.update({ user: { favoriteMcpServer: { name: 'wiki', favorite: true } } }),
      second.update({ user: { favoriteMcpServer: { name: 'context7', favorite: true } } }),
    ])
    expect((await first.load()).user.favoriteMcpServers).toEqual(['context7', 'wiki'])
    await first.update({ user: { favoriteMcpServer: { name: 'wiki', favorite: false } } })
    expect((await second.load()).user.favoriteMcpServers).toEqual(['context7'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('MCP group assignments merge concurrently and can be removed without dropping absent servers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-mcp-groups-'))

  try {
    const first = createPreferencesStore(directory)
    const second = createPreferencesStore(directory)

    await Promise.all([
      first.update({ user: { mcpServerGroup: { name: 'wiki', group: ' Docs ' } } }),
      second.update({ user: { mcpServerGroup: { name: 'absent-server', group: 'docs' } } }),
    ])
    const groups = (await first.load()).user.mcpServerGroups!

    expect(groups.wiki).toBe('Docs')
    expect(groups['absent-server']).toBe('docs')
    await second.update({ user: { mcpServerGroup: { name: 'wiki' } } })
    expect((await first.load()).user.mcpServerGroups).toEqual({ 'absent-server': 'docs' })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('keeps concurrent MCP preset operations case-insensitive and rename-safe', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))

  try {
    const seed = createPreferencesStore(directory)

    await seed.update({
      user: { mcpPreset: { operation: 'save', name: 'Work', states: { wiki: 'disabled' } } },
    })
    await seed.flush()

    const first = createPreferencesStore(directory)
    const second = createPreferencesStore(directory)

    await Promise.all([
      first.update({ user: { mcpPreset: { operation: 'rename', name: 'Review', previousName: 'Work' } } }),
      second.update({
        user: { mcpPreset: { operation: 'update', name: 'Work', states: { wiki: 'enabled' } } },
      }),
    ])
    await Promise.all([first.flush(), second.flush()])

    const third = createPreferencesStore(directory)
    const fourth = createPreferencesStore(directory)

    await Promise.all([
      third.update({
        user: { mcpPreset: { operation: 'save', name: 'Focus', states: { wiki: 'enabled' } } },
      }),
      fourth.update({
        user: { mcpPreset: { operation: 'save', name: 'focus', states: { wiki: 'disabled' } } },
      }),
    ])
    await Promise.all([third.flush(), fourth.flush()])

    const presets = (await createPreferencesStore(directory).load()).user.mcpPresets ?? {}

    expect(Object.keys(presets).filter((name) => name.toLocaleLowerCase() === 'focus')).toHaveLength(1)
    expect(presets.Review).toBeDefined()
    expect(presets.Work).toBeUndefined()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('merges an update queued before the initial load', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))

  try {
    const store = createPreferencesStore(directory)

    await store.update({ behavior: { focusKey: 'alt+s' } })
    await store.flush()

    expect((await store.load()).global.behavior).toEqual({ focusKey: 'alt+s' })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('recovers a lock left by a terminated process', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const preferencesDirectory = join(directory, 'opencode-mcp-deck')

  try {
    await mkdir(preferencesDirectory)
    await writeFile(
      join(preferencesDirectory, 'preferences.lock'),
      JSON.stringify({ token: 'stale', pid: 2_147_483_647 }),
    )

    const store = createPreferencesStore(directory)

    expect(await store.load()).toEqual({ global: {}, worktrees: {}, user: {} })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('recovers a stale lock after a recovery owner also terminates', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const preferencesDirectory = join(directory, 'opencode-mcp-deck')

  try {
    await mkdir(preferencesDirectory)
    await writeFile(
      join(preferencesDirectory, 'preferences.lock'),
      JSON.stringify({ token: 'stale', pid: 2_147_483_647 }),
    )
    await writeFile(
      join(preferencesDirectory, 'preferences.lock.recover.c3RhbGU.0000000000000.2147483647.abandoned'),
      JSON.stringify({ token: 'stale', pid: 2_147_483_647 }),
    )

    const [first, second] = await Promise.all([
      createPreferencesStore(directory).load(),
      createPreferencesStore(directory).load(),
    ])

    expect(first).toEqual({ global: {}, worktrees: {}, user: {} })
    expect(second).toEqual(first)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('refuses to overwrite malformed preferences JSON', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const preferencesDirectory = join(directory, 'opencode-mcp-deck')
  const preferencesFile = join(preferencesDirectory, 'preferences.json')
  const malformed = '{"global":'

  try {
    await mkdir(preferencesDirectory)
    await writeFile(preferencesFile, malformed)
    const store = createPreferencesStore(directory)

    await Promise.resolve(expect(store.load()).rejects.toThrow('Malformed preferences JSON'))
    await Promise.resolve(
      expect(store.update({ behavior: { focusKey: 'alt+s' } })).rejects.toThrow('Malformed preferences JSON'),
    )
    expect(await readFile(preferencesFile, 'utf8')).toBe(malformed)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('editing MCP state keeps existing layouts, icon style, groups, presets and favorites isolated', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-upgrade-'))
  const folder = join(root, 'opencode-mcp-deck')
  const other = join(root, 'other-plugin')
  const user = {
    favoriteMcpServers: ['wiki'],
    mcpPresets: { Docs: { wiki: 'enabled' } },
    mcpServerGroups: { wiki: 'Work/Docs' },
    mcpServerGroupPaths: ['Empty', 'Work', 'Work/Docs'],
  }
  const worktrees = { '/project': { mcp: { wiki: 'disabled' } } }
  const layout = { expanded: { mcp: false } }

  try {
    await mkdir(other)
    await writeFile(join(other, 'preferences.json'), 'unrelated state')
    await mkdir(folder)
    await writeFile(
      join(folder, 'preferences.json'),
      JSON.stringify({
        global: { layout, behavior: { lspIconStyle: 'text', unrelated: true } },
        worktrees,
        user: { ...user, unrelated: 42 },
      }),
    )
    const store = createPreferencesStore(root)

    await store.update({ mcp: { name: 'wiki', state: 'enabled' } })
    const stored = JSON.parse(await readFile(join(folder, 'preferences.json'), 'utf8'))

    expect(stored).toEqual({
      global: { layout, behavior: { iconStyle: 'text' }, mcp: { wiki: 'enabled' } },
      worktrees,
      user,
    })
    expect(await readFile(join(other, 'preferences.json'), 'utf8')).toBe('unrelated state')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('concurrent reads of an existing preferences snapshot avoid lock contention and lock files', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const folder = join(directory, 'opencode-mcp-deck')

  try {
    await createPreferencesStore(directory).transform((current) => ({
      ...current,
      global: { ...current.global, behavior: { focusKey: 'alt+r' } },
    }))

    const loaded = await Promise.all(Array.from({ length: 10 }, () => createPreferencesStore(directory).load()))
    const snapshots = await Promise.all(Array.from({ length: 10 }, () => createPreferencesStore(directory).snapshot()))

    for (const document of [...loaded, ...snapshots]) expect(document.global.behavior?.focusKey).toBe('alt+r')

    const entries = await readdir(folder)

    expect(entries).toEqual(['preferences.json'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('reads an existing atomic snapshot even while a foreign write lock is held', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const folder = join(directory, 'opencode-mcp-deck')
  const lock = join(folder, 'preferences.lock')
  const foreign = JSON.stringify({ token: 'active-writer', pid: process.pid })

  try {
    await createPreferencesStore(directory).transform((current) => ({
      ...current,
      global: { ...current.global, behavior: { focusKey: 'alt+a' } },
    }))
    await writeFile(lock, foreign)

    const loaded = await createPreferencesStore(directory).load()
    const snap = await createPreferencesStore(directory).snapshot()

    expect(loaded.global.behavior?.focusKey).toBe('alt+a')
    expect(snap.global.behavior?.focusKey).toBe('alt+a')
    expect(await readFile(lock, 'utf8')).toBe(foreign)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('falls back to the lock path when an existing file is incomplete or malformed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))
  const folder = join(directory, 'opencode-mcp-deck')
  const file = join(folder, 'preferences.json')
  const lock = join(folder, 'preferences.lock')

  try {
    await mkdir(folder, { recursive: true })
    await writeFile(lock, JSON.stringify({ token: 'writer', pid: process.pid }))
    await writeFile(file, '{"global":')

    const pending = createPreferencesStore(directory).load()

    await Bun.sleep(30)
    const temporary = `${file}.atomic.tmp`

    await writeFile(
      temporary,
      `${JSON.stringify({ global: { behavior: { focusKey: 'alt+k' } }, worktrees: {}, user: {} })}\n`,
    )
    await rename(temporary, file)
    await rm(lock)

    expect((await pending).global.behavior?.focusKey).toBe('alt+k')

    await writeFile(file, '{"global":')
    await Promise.resolve(
      expect(createPreferencesStore(directory).snapshot()).rejects.toThrow('Malformed preferences JSON'),
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('same-instance load observes an unawaited update enqueued before it', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-'))

  try {
    const store = createPreferencesStore(directory)

    await store.transform((current) => ({
      ...current,
      global: { ...current.global, behavior: { focusKey: 'alt+1' } },
    }))

    const write = store.update({ behavior: { focusKey: 'alt+2' } })
    const loaded = await store.load()

    await write
    expect(loaded.global.behavior?.focusKey).toBe('alt+2')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('recovers corrupt, empty and invalid-PID lock files without deadlocking', async () => {
  for (const content of [
    '',
    '{truncated',
    JSON.stringify({ token: 'bad', pid: 0 }),
    JSON.stringify({ token: 'bad', pid: -1 }),
  ]) {
    const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-corrupt-lock-'))
    const folder = join(directory, 'opencode-mcp-deck')

    try {
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, 'preferences.lock'), content)
      const store = createPreferencesStore(directory)

      expect(await store.load()).toEqual({ global: {}, worktrees: {}, user: {} })
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }
})

test('opencodeStateRoot uses XDG_STATE_HOME or ~/.local/state even when LOCALAPPDATA is set', () => {
  const previousState = process.env.XDG_STATE_HOME
  const previousLocalAppData = process.env.LOCALAPPDATA

  try {
    delete process.env.XDG_STATE_HOME
    process.env.LOCALAPPDATA = '/synthetic/localappdata'
    expect(xdgStateHome()).toBe(join(homedir(), '.local', 'state'))
    expect(opencodeStateRoot()).toBe(join(homedir(), '.local', 'state', 'opencode'))

    process.env.XDG_STATE_HOME = '/synthetic/xdg-state'
    expect(opencodeStateRoot()).toBe(join('/synthetic/xdg-state', 'opencode'))
  } finally {
    if (previousState === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previousState

    if (previousLocalAppData === undefined) delete process.env.LOCALAPPDATA
    else process.env.LOCALAPPDATA = previousLocalAppData
  }
})

test('readOnlySnapshot and snapshot wait for queued in-process writes and stay read-only when missing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-store-drain-'))
  const folder = join(directory, 'opencode-mcp-deck')

  try {
    const store = createPreferencesStore(directory)

    expect(await store.readOnlySnapshot()).toEqual({ global: {}, worktrees: {}, user: {} })
    await Promise.resolve(expect(stat(folder)).rejects.toMatchObject({ code: 'ENOENT' }))

    await store.transform((current) => ({
      ...current,
      global: { ...current.global, behavior: { focusKey: 'alt+1' } },
    }))

    const pendingUpdate = store.update({ behavior: { focusKey: 'alt+2' } })
    const readonlySnap = await store.readOnlySnapshot()

    await pendingUpdate
    expect(readonlySnap.global.behavior?.focusKey).toBe('alt+2')

    const pendingTransform = store.transform((current) => ({
      ...current,
      global: { ...current.global, behavior: { focusKey: 'alt+3' } },
    }))
    const fullSnap = await store.snapshot()

    await pendingTransform
    expect(fullSnap.global.behavior?.focusKey).toBe('alt+3')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('preferencesScope handles Windows drive roots, slashes and casing without changing POSIX behavior', () => {
  const driveRoot = 'C:\\'
  const winProject = String.raw`C:\Users\alice\project`
  const winRepo = String.raw`C:\Users\Alice\Repo`
  const winRepoSub = String.raw`C:\Users\Alice\Repo\sub`
  const winRepoOtherSub = String.raw`C:\Users\Alice\Repo-other\sub`
  const winLowerApp = String.raw`c:\users\alice\repo\packages\app`
  const winDriveC = String.raw`C:\Repo`
  const winDriveD = String.raw`D:\Repo\sub`

  // Windows drive roots must not collapse unrelated non-git folders on the same drive.
  expect(preferencesScope({ worktree: driveRoot, directory: winProject })).toBe(winProject)
  expect(preferencesScope({ worktree: 'C:/', directory: 'C:/Users/alice/project' })).toBe('C:/Users/alice/project')
  expect(preferencesScope({ worktree: 'C:', directory: winProject })).toBe(winProject)
  expect(preferencesScope({ worktree: driveRoot, directory: driveRoot })).toBe(driveRoot)
  expect(preferencesScope({ worktree: driveRoot, directory: 'c:/' })).toBe(driveRoot)

  // Windows subdirectories match across mixed slashes and drive/path casing.
  expect(preferencesScope({ worktree: winRepo, directory: winRepoSub })).toBe(winRepo)
  expect(preferencesScope({ worktree: 'C:/Users/Alice/Repo/', directory: winLowerApp })).toBe('C:/Users/Alice/Repo/')
  expect(preferencesScope({ worktree: winRepo, directory: winRepoOtherSub })).toBe(winRepoOtherSub)
  expect(preferencesScope({ worktree: winDriveC, directory: winDriveD })).toBe(winDriveD)

  // POSIX root and case-sensitive paths keep exact behavior.
  expect(preferencesScope({ worktree: '/', directory: '/home/alice/project' })).toBe('/home/alice/project')
  expect(preferencesScope({ worktree: '/', directory: '/' })).toBe('/')
  expect(preferencesScope({ worktree: '/repo', directory: '/repo/packages/app' })).toBe('/repo')
  expect(preferencesScope({ worktree: '/repo', directory: '/Repo/packages/app' })).toBe('/Repo/packages/app')
})
