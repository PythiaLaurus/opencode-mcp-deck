import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { loadConfiguredDefaults, readProjectSettings } from '../src/app/configured-defaults'
import {
  configuredDefaultsFromPluginOptions,
  createPreferencesController,
  mergeConfiguredDefaults,
  parseConfiguredDefaults,
} from '../src/entities/preferences'
import { pluginConfig } from '../src/shared/config'

import type { PreferencesStore } from '../src/entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('parses every portable configured setting and excludes private state', () => {
  const configured = parseConfiguredDefaults({
    behavior: {
      toggleKey: ' alt+b ',
      persistMcp: false,
      startInChat: true,
      cornerFont: false,
      rowDensity: 'comfortable',
      sectionItemLimits: { todo: 4, unknown: 1 },
      quickActionVisibility: { 'session.rename': false },
    },
    layout: { sections: { todo: false }, expanded: { mcp: true }, order: ['mcp', 'todo'] },
    mcp: { docs: 'enabled', broken: 'pending' },
    layoutPresets: { Focus: { sections: { skills: false }, expanded: { todo: true } } },
    mcpPresets: { Work: { docs: 'enabled' } },
    workspaceProfiles: { Focus: 'Work' },
    mcpServerGroups: { docs: 'Documentation' },
    skillGroups: { '/private/skill': 'Research' },
    favoriteSkills: ['/private/skill'],
    favoriteQuickActions: ['session.rename'],
    onboardingCompleted: true,
    lastMcpDeckVersion: '1.2.3',
    previousMcpDeckVersion: '1.2.2',
  })

  expect(configured.behavior).toMatchObject({
    toggleKey: 'alt+b',
    persistMcp: false,
    startInChat: true,
    cornerFont: false,
    rowDensity: 'comfortable',
    sectionItemLimits: { todo: 4 },
    quickActionVisibility: { 'session.rename': false },
  })
  expect(configured.layout?.sections).toEqual({ todo: false })
  expect(configured.layout?.expanded).toEqual({ mcp: true })
  expect(configured.layout?.order?.slice(0, 3)).toEqual(['limits', 'mcp', 'todo'])
  expect(configured.desiredMcpStates).toEqual({ docs: 'enabled' })
  expect(configured.layoutPresets?.Focus?.sections).toEqual({ skills: false })
  expect(configured.mcpPresets).toEqual({ Work: { docs: 'enabled' } })
  expect(configured.workspaceProfiles).toEqual({ Focus: 'Work' })
  expect(configured.mcpServerGroups).toEqual({ docs: 'Documentation' })
  expect(configured).not.toHaveProperty('favoriteSkills')
  expect(configured).not.toHaveProperty('skillGroups')
  expect(configured).not.toHaveProperty('favoriteQuickActions')
  expect(configured).not.toHaveProperty('onboardingCompleted')
  expect(configured).not.toHaveProperty('lastMcpDeckVersion')
  expect(configured).not.toHaveProperty('previousMcpDeckVersion')
})

test('deep-merges configured sources while replacing ordered lists', () => {
  const merged = mergeConfiguredDefaults(
    parseConfiguredDefaults({
      behavior: { sectionItemLimits: { todo: 2, skills: 3 } },
      layout: { sections: { todo: true, skills: true }, order: ['todo', 'skills'] },
      mcp: { docs: 'disabled' },
      layoutPresets: { Focus: { sections: { todo: true }, expanded: { todo: false } } },
    }),
    parseConfiguredDefaults({
      behavior: { sectionItemLimits: { todo: 5 } },
      layout: { sections: { skills: false }, order: ['mcp'] },
      mcp: { docs: 'enabled', tracker: 'disabled' },
      layoutPresets: { Focus: { expanded: { todo: true } } },
    }),
  )

  expect(merged.behavior?.sectionItemLimits).toEqual({ todo: 5, skills: 3 })
  expect(merged.layout?.sections).toEqual({ todo: true, skills: false })
  expect(merged.layout?.order?.slice(0, 2)).toEqual(['limits', 'mcp'])
  expect(merged.desiredMcpStates).toEqual({ docs: 'enabled', tracker: 'disabled' })
  expect(merged.layoutPresets?.Focus).toMatchObject({ sections: { todo: true }, expanded: { todo: true } })
})

test('keeps flat plugin options compatible and gives canonical values precedence', () => {
  const configured = configuredDefaultsFromPluginOptions({
    toggle_key: 'alt+b',
    start_in_chat: true,
    sections: { todo: false },
    behavior: { toggleKey: 'ctrl+x', persistMcp: false, startInChat: false },
    layout: { sections: { todo: true }, expanded: { mcp: true } },
    mcp: { docs: 'enabled' },
  })

  expect(configured.behavior?.toggleKey).toBe('ctrl+x')
  expect(configured.behavior?.persistMcp).toBe(false)
  expect(configured.behavior?.startInChat).toBe(false)
  expect(configuredDefaultsFromPluginOptions({ start_in_chat: true }).behavior?.startInChat).toBe(true)
  expect(configured.layout?.sections?.todo).toBe(true)
  expect(configured.layout?.expanded?.mcp).toBe(true)
  expect(configured.desiredMcpStates).toEqual({ docs: 'enabled' })
})

test('Limits refresh settings merge across portable sources and reject invalid overrides', () => {
  const configured = mergeConfiguredDefaults(
    configuredDefaultsFromPluginOptions({ limits_refresh_minutes: 1, behavior: { limitsRefreshMinutes: 10 } }),
    parseConfiguredDefaults({ behavior: { limitsRefreshMinutes: 15 } }),
    parseConfiguredDefaults({ behavior: { limitsRefreshMinutes: 5 } }),
  )

  expect(configured.behavior?.limitsRefreshMinutes).toBe(5)
  expect(configuredDefaultsFromPluginOptions({ limits_refresh_minutes: 1 }).behavior?.limitsRefreshMinutes).toBe(1)
  for (const value of [0, 0.5, -1, Infinity, '1'])
    expect(parseConfiguredDefaults({ behavior: { limitsRefreshMinutes: value } }).behavior).toBeUndefined()
})

test('loads user and project files above plugin options without coupling failures', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-config-'))
  const config = join(root, 'opencode')
  const userDirectory = join(root, '.opencode-mcp-deck')
  const warnings: string[] = []
  const api = {
    state: { path: { config } },
    ui: { toast: (toast: { message: string }) => warnings.push(toast.message) },
  } as unknown as TuiPluginApi

  try {
    await mkdir(userDirectory)
    await writeFile(
      join(userDirectory, 'settings.json'),
      JSON.stringify({ behavior: { rowDensity: 'comfortable' }, mcp: { docs: 'disabled' } }),
    )
    const configured = await loadConfiguredDefaults(api, { row_density: 'compact' }, async () =>
      JSON.stringify({ behavior: { persistMcp: false }, mcp: { docs: 'enabled' } }),
    )

    expect(configured.behavior?.rowDensity).toBe('comfortable')
    expect(configured.behavior?.persistMcp).toBe(false)
    expect(configured.desiredMcpStates).toEqual({ docs: 'enabled' })
    expect(warnings).toEqual([])

    const fallback = await loadConfiguredDefaults(api, undefined, async () => '{')

    expect(fallback.behavior?.rowDensity).toBe('comfortable')
    expect(fallback.desiredMcpStates).toEqual({ docs: 'disabled' })
    expect(warnings[0]).toContain('.opencode/mcp-deck.json')

    warnings.length = 0
    await loadConfiguredDefaults(api, undefined, async () => '')
    expect(warnings).toEqual([])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects non-object configuration documents', () => {
  expect(() => parseConfiguredDefaults([])).toThrow('Expected a JSON object')
})

test('keeps configured defaults below persisted preferences and restores them on reset', async () => {
  const api = { ui: { toast() {} } } as unknown as TuiPluginApi
  const store: PreferencesStore = {
    async load() {
      return {
        global: {
          behavior: { rowDensity: 'compact' },
          layout: { sections: { todo: true }, expanded: {} },
          mcp: { docs: 'disabled' as const },
        },
        worktrees: {},
        user: {
          layoutPresets: { Saved: { sections: { mcp: false }, expanded: {} } },
          mcpPresets: { Saved: { docs: 'disabled' as const } },
          workspaceProfiles: { Saved: 'Saved' },
          mcpServerGroups: { docs: 'Saved group' },
        },
      }
    },
    async update() {},
    async flush() {},
  }
  const configured = parseConfiguredDefaults({
    behavior: { rowDensity: 'comfortable' },
    layout: { sections: { todo: false }, expanded: { mcp: true } },
    mcp: { docs: 'enabled' },
    layoutPresets: { Configured: { sections: { todo: false }, expanded: {} } },
    mcpPresets: { Configured: { docs: 'enabled' } },
    workspaceProfiles: { Configured: 'Configured' },
    mcpServerGroups: { tracker: 'Configured group' },
  })
  const controller = createPreferencesController(api, pluginConfig(undefined), store, configured)

  expect(controller.rowDensity()).toBe('comfortable')
  expect(controller.sections().todo).toBe(false)
  expect(controller.desiredMcpState('global', 'docs')).toBe('enabled')
  await controller.load()
  expect(controller.rowDensity()).toBe('compact')
  expect(controller.sections().todo).toBe(true)
  expect(controller.desiredMcpState('global', 'docs')).toBe('disabled')
  expect(Object.keys(controller.layoutPresets())).toEqual(['Configured', 'Saved'])
  expect(Object.keys(controller.mcpPresets())).toEqual(['Configured', 'Saved'])
  expect(controller.workspaceProfiles()).toEqual({ Configured: 'Configured', Saved: 'Saved' })
  expect(controller.mcpServerGroups()).toEqual({ tracker: 'Configured group', docs: 'Saved group' })

  controller.resetPluginSettings()
  controller.resetSections()
  controller.resetMcpStates()
  expect(controller.rowDensity()).toBe('comfortable')
  expect(controller.sections().todo).toBe(false)
  expect(controller.desiredMcpState('global', 'docs')).toBe('enabled')
})

test('startup chat defaults off and follows global and worktree behavior overrides', async () => {
  const api = { ui: { toast() {} } } as unknown as TuiPluginApi
  const store: PreferencesStore = {
    async load() {
      return { global: {}, worktrees: {}, user: {} }
    },
    async update() {},
    async flush() {},
  }
  const controller = createPreferencesController(
    api,
    pluginConfig(undefined),
    store,
    parseConfiguredDefaults({ behavior: { startInChat: true } }),
  )

  expect(pluginConfig(undefined).startInChat).toBe(false)
  await controller.load()
  expect(controller.startInChatForScope('/project')).toBe(true)
  controller.setActiveScope('/project')
  controller.setPreferenceScope('worktree')
  controller.toggleStartInChat()
  expect(controller.selectedStartInChat()).toBe(false)
  expect(controller.startInChatForScope('/project')).toBe(false)
  expect(controller.startInChatForScope('/other')).toBe(true)
  controller.setPreferenceScope('global')
  controller.toggleStartInChat()
  expect(controller.startInChatForScope('/other')).toBe(false)
  controller.setPreferenceScope('worktree')
  controller.resetPluginSettings()
  expect(controller.startInChatForScope('/project')).toBe(false)
})

test('title and creation date visibility are independent scoped settings', async () => {
  const api = { ui: { toast() {} } } as unknown as TuiPluginApi
  const controller = createPreferencesController(
    api,
    pluginConfig(undefined),
    {
      async load() {
        return { global: {}, worktrees: {}, user: {} }
      },
      async update() {},
      async flush() {},
    },
    parseConfiguredDefaults({ behavior: { showSessionDate: false } }),
  )

  await controller.load()
  expect(controller.showSessionTitle()).toBe(true)
  expect(controller.showSessionDate()).toBe(false)
  controller.setActiveScope('/project')
  controller.setPreferenceScope('worktree')
  controller.toggleSessionTitleVisibility()
  controller.toggleSessionDateVisibility()
  expect(controller.showSessionTitle()).toBe(false)
  expect(controller.showSessionDate()).toBe(true)
  controller.setPreferenceScope('global')
  expect(controller.selectedShowSessionTitle()).toBe(true)
  expect(controller.selectedShowSessionDate()).toBe(false)
  controller.setPreferenceScope('worktree')
  controller.resetPluginSettings()
  expect(controller.showSessionTitle()).toBe(true)
  expect(controller.showSessionDate()).toBe(false)
})

test('migrates legacy user and project configured defaults files to canonical names', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-config-migration-'))
  const config = join(root, 'opencode')
  const warnings: string[] = []
  const api = {
    state: { path: { config } },
    ui: { toast: (toast: { message: string }) => warnings.push(toast.message) },
  } as unknown as TuiPluginApi

  try {
    const legacyUserDirectory = join(root, '.opencode-navigator')

    await mkdir(legacyUserDirectory)
    await writeFile(
      join(legacyUserDirectory, 'settings.json'),
      JSON.stringify({ behavior: { rowDensity: 'comfortable' }, mcp: { docs: 'disabled' } }),
    )
    const configured = await loadConfiguredDefaults(api, undefined)

    expect(configured.behavior?.rowDensity).toBe('comfortable')
    expect(configured.desiredMcpStates).toEqual({ docs: 'disabled' })
    expect(warnings).toEqual([])
    await Promise.resolve(
      expect(readFile(join(legacyUserDirectory, 'settings.json'), 'utf8')).rejects.toMatchObject({
        code: 'ENOENT',
      }),
    )
    expect(await readFile(join(root, '.opencode-mcp-deck', 'settings.json'), 'utf8')).toContain('comfortable')

    const project = join(root, 'project')

    await mkdir(join(project, '.opencode'), { recursive: true })
    await writeFile(
      join(project, '.opencode', 'navigator.json'),
      JSON.stringify({ behavior: { persistMcp: false }, mcp: { docs: 'enabled' } }),
    )
    const source = await readProjectSettings(project, async (path) => {
      try {
        return await readFile(join(project, path), 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return

        throw error
      }
    })

    expect(JSON.parse(source!)).toEqual({ behavior: { persistMcp: false }, mcp: { docs: 'enabled' } })
    await Promise.resolve(
      expect(readFile(join(project, '.opencode', 'navigator.json'), 'utf8')).rejects.toMatchObject({
        code: 'ENOENT',
      }),
    )
    expect(await readFile(join(project, '.opencode', 'mcp-deck.json'), 'utf8')).toContain('enabled')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
