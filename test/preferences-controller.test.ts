import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type PreferencesStore, createPreferencesController, createPreferencesStore } from '../src/entities/preferences'
import { pluginConfig } from '../src/shared/config'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('manages user-wide MCP presets and favorite servers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-preferences-'))
  const api = { ui: { toast: () => {} } } as unknown as TuiPluginApi
  const defaults = pluginConfig(undefined)

  try {
    const controller = createPreferencesController(api, defaults, createPreferencesStore(directory))

    await controller.load()
    expect(controller.saveMcpPreset(' Work ', { wiki: 'disabled', context7: 'enabled' })).toBe('Work')
    expect(() => controller.saveMcpPreset('work', { wiki: 'enabled' })).toThrow('already exists')
    controller.toggleFavoriteMcpServer('wiki')
    controller.setMcpServerGroup('wiki', ' Docs ')
    expect(controller.updateMcpPreset('Work', { wiki: 'enabled' })).toBe(true)
    expect(controller.renameMcpPreset('Work', 'Review')).toBe('Review')
    controller.setActiveScope('/another-worktree')
    expect(controller.mcpPresets()).toEqual({ Review: { wiki: 'enabled' } })
    expect(controller.mcpServerGroups().wiki).toBe('Docs')
    await controller.flush()

    const restarted = createPreferencesController(api, defaults, createPreferencesStore(directory))

    await restarted.load()
    expect(restarted.mcpPresets()).toEqual({ Review: { wiki: 'enabled' } })
    expect(restarted.favoriteMcpServers().has('wiki')).toBe(true)
    expect(restarted.mcpServerGroups().wiki).toBe('Docs')
    restarted.setMcpServerGroup('wiki')
    restarted.toggleFavoriteMcpServer('wiki')
    expect(restarted.deleteMcpPreset('Review')).toBe(true)
    await restarted.flush()

    const cleared = createPreferencesController(api, defaults, createPreferencesStore(directory))

    await cleared.load()
    expect(cleared.mcpPresets()).toEqual({})
    expect(cleared.favoriteMcpServers().size).toBe(0)
    expect(cleared.mcpServerGroups()).toEqual({})
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('defers favorite toggles and MCP preset editing until hydration', async () => {
  let finish!: () => void
  const store: PreferencesStore = {
    load: () =>
      new Promise((resolve) => {
        finish = () => resolve({ global: {}, worktrees: {}, user: { favoriteMcpServers: ['wiki'] } })
      }),
    async update() {},
    async flush() {},
  }
  const api = { ui: { toast: () => {} } } as unknown as TuiPluginApi
  const defaults = pluginConfig(undefined)
  const controller = createPreferencesController(api, defaults, store)

  controller.toggleFavoriteMcpServer('wiki')
  expect(() => controller.saveMcpPreset('Work', { wiki: 'enabled' })).toThrow('still loading')
  finish()
  await controller.load()
  await Promise.resolve()
  expect(controller.ready()).toBe(true)
  expect(controller.favoriteMcpServers().has('wiki')).toBe(false)
})

test('reconciles conflicting MCP preset saves from independent controllers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-preferences-'))
  const toasts: string[] = []
  const api = {
    ui: { toast: (toast: { message: string }) => toasts.push(toast.message) },
  } as unknown as TuiPluginApi
  const defaults = pluginConfig(undefined)

  try {
    const first = createPreferencesController(api, defaults, createPreferencesStore(directory))
    const second = createPreferencesController(api, defaults, createPreferencesStore(directory))

    await Promise.all([first.load(), second.load()])
    first.saveMcpPreset('Focus', { wiki: 'enabled' })
    second.saveMcpPreset('focus', { wiki: 'disabled' })
    await Promise.all([first.flush(), second.flush()])

    const persisted = (await createPreferencesStore(directory).load()).user.mcpPresets ?? {}

    expect(first.mcpPresets()).toEqual(persisted)
    expect(second.mcpPresets()).toEqual(persisted)
    expect(toasts).toContain('Preset changed in another OpenCode instance; reloaded saved presets')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('preferences controller filters @server groups, exposes activeWorktreeLabel, retries startup load, and guards configured-only presets', async () => {
  let loadAttempts = 0
  const toasts: string[] = []
  const store: PreferencesStore = {
    async load() {
      loadAttempts += 1

      if (loadAttempts === 1) throw new Error('transient lock busy')

      return {
        global: {},
        worktrees: {},
        user: {
          mcpServerGroups: {
            docs: 'Research',
            bad: '@server/local/Tools',
            '["local","docs"]': 'Scoped',
          },
        },
      }
    },
    async update() {},
    async flush() {},
  }
  const api = {
    ui: { toast: (toast: { message: string }) => toasts.push(toast.message) },
  } as unknown as TuiPluginApi
  const controller = createPreferencesController(api, pluginConfig(undefined), store, {
    mcpPresets: { Builtin: { docs: 'enabled' } },
  })

  await controller.load()
  expect(loadAttempts).toBe(2)
  expect(toasts).toEqual([])
  expect(controller.mcpServerGroups()).toEqual({ docs: 'Research' })

  controller.setActiveScope('/repo/work')
  expect(controller.preferenceScope()).toBe('global')
  expect(controller.preferenceScopeLabel()).toBe('Global')
  expect(controller.activeWorktreeLabel()).toBe('/repo/work')

  expect(() => controller.deleteMcpPreset('Builtin')).toThrow('Configured default presets cannot be deleted')
  expect(() => controller.renameMcpPreset('Builtin', 'Custom')).toThrow('Configured default presets cannot be renamed')
  expect(() => controller.updateMcpPreset('Builtin', { docs: 'disabled' })).toThrow(
    'Configured default presets cannot be updated',
  )
  expect(controller.updateMcpPreset('toString', { docs: 'enabled' })).toBe(false)
})

test('concurrent preset rename conflict warns even when the previous name also exists in configured defaults', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-preset-rename-conflict-'))
  const toasts: string[] = []
  const api = {
    ui: { toast: (toast: { message: string }) => toasts.push(toast.message) },
  } as unknown as TuiPluginApi
  const defaults = pluginConfig(undefined)
  const configured = { mcpPresets: { Shared: { wiki: 'disabled' as const } } }

  try {
    const seed = createPreferencesStore(directory)

    await seed.update({ user: { mcpPreset: { operation: 'save', name: 'Shared', states: { wiki: 'enabled' } } } })
    await seed.flush()

    const first = createPreferencesController(api, defaults, createPreferencesStore(directory), configured)
    const second = createPreferencesController(api, defaults, createPreferencesStore(directory), configured)

    await Promise.all([first.load(), second.load()])
    expect(first.mcpPresets()).toEqual({ Shared: { wiki: 'enabled' } })

    expect(second.deleteMcpPreset('Shared')).toBe(true)
    await second.flush()

    expect(first.renameMcpPreset('Shared', 'Renamed')).toBe('Renamed')
    await first.flush()

    expect(first.mcpPresets()).toEqual({ Shared: { wiki: 'disabled' } })
    expect(toasts).toContain('Preset changed in another OpenCode instance; reloaded saved presets')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
