/** @jsxImportSource @opentui/solid */
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onCleanup } from 'solid-js'

import { SearchBinding } from '../src/components/search-binding'
import { pluginConfig } from '../src/config'
import { PLUGIN_ID } from '../src/constants'
import { createPreferencesController } from '../src/controllers/preferences'
import { parsePortableSettings } from '../src/entities/preferences/model/portable-settings'
import {
  SidebarFocusBinding,
  SidebarToggleBinding,
  createSidebarInteraction,
  useSidebarItem,
} from '../src/pages/session-sidebar'
import { createPreferencesStore } from '../src/preferences-store'

import type { SearchServices } from '../src/dialogs/search'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { BoxRenderable } from '@opentui/core'

const legacyDocument = {
  global: {
    behavior: {
      focusKey: 'alt+f',
      searchKey: 'alt+y',
      sectionItemLimits: { skills: 3 },
      quickActionVisibility: { 'session.export': false },
    },
  },
  worktrees: { '/repo': { mcp: { wiki: 'disabled' } } },
  user: {
    onboardingCompleted: true,
    favoriteSkills: ['/skills/review'],
    favoriteMcpServers: ['wiki'],
    favoriteQuickActions: ['session.export'],
    recentSkills: ['/z', '/a'],
    mcpPresets: { Work: { wiki: 'enabled' } },
    layoutPresets: { Focus: { sections: { skills: false }, expanded: {} } },
    lastNavigatorVersion: '1.0.0',
  },
}

test('migrates legacy Pretty Sidebar preferences into the canonical MCP Deck state directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-migration-'))
  const legacy = join(directory, 'opencode-pretty-sidebar')

  try {
    await mkdir(legacy)
    await writeFile(join(legacy, 'preferences.json'), JSON.stringify(legacyDocument))
    const preferences = createPreferencesController(
      { ui: { toast() {} } } as unknown as TuiPluginApi,
      pluginConfig(undefined),
      createPreferencesStore(directory),
    )

    await preferences.load()
    expect(PLUGIN_ID).toBe('opencode-mcp-deck')
    expect(await preferences.claimFirstRun()).toBe(false)
    expect(preferences.focusKey()).toBe('alt+f')
    expect(preferences.searchKey()).toBe('alt+y')
    expect(preferences.sectionItemLimit('skills')).toBe(3)
    expect(preferences.quickActionVisible('session.export')).toBe(false)
    expect(preferences.favoriteSkills().has('/skills/review')).toBe(true)
    expect(preferences.favoriteMcpServers().has('wiki')).toBe(true)
    expect(preferences.favoriteQuickActions().has('session.export')).toBe(true)
    expect(preferences.recentSkills()).toEqual(['/z', '/a'])
    expect(preferences.mcpPresets().Work).toEqual({ wiki: 'enabled' })
    expect(preferences.layoutPresets().Focus.sections.skills).toBe(false)
    expect(preferences.desiredMcpState('/repo', 'wiki')).toBe('disabled')
    preferences.setSearchKey('alt+s')
    await preferences.flush()
    await Promise.resolve(
      expect(readFile(join(legacy, 'preferences.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' }),
    )

    const migrated = JSON.parse(await readFile(join(directory, PLUGIN_ID, 'preferences.json'), 'utf8'))

    expect(migrated.global.behavior.searchKey).toBe('alt+s')
    expect(migrated.user.lastMcpDeckVersion).toBe('1.0.0')
    expect(migrated.user.lastNavigatorVersion).toBeUndefined()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('migrates the intermediate Navigator state directory and removes legacy version fields', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mcp-deck-migration-'))
  const legacy = join(directory, 'opencode-navigator')

  try {
    await mkdir(legacy)
    await writeFile(
      join(legacy, 'preferences.json'),
      JSON.stringify({ global: {}, worktrees: {}, user: { lastNavigatorVersion: '1.1.0' } }),
    )
    const preferences = createPreferencesController(
      { ui: { toast() {} } } as unknown as TuiPluginApi,
      pluginConfig(undefined),
      createPreferencesStore(directory),
    )

    await preferences.load()
    await Promise.resolve(
      expect(readFile(join(legacy, 'preferences.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' }),
    )

    const migrated = JSON.parse(await readFile(join(directory, PLUGIN_ID, 'preferences.json'), 'utf8'))

    expect(migrated.user.lastMcpDeckVersion).toBe('1.1.0')
    expect(migrated.user.lastNavigatorVersion).toBeUndefined()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('removed Pretty Sidebar command aliases do not dispatch and canonical MCP Deck commands do', async () => {
  let api!: TuiPluginApi
  let interaction!: ReturnType<typeof createSidebarInteraction>
  let toggles = 0
  let searches = 0

  function Harness() {
    const renderer = useRenderer()
    const keymap = createDefaultOpenTuiKeymap(renderer)
    const register = keymap.registerLayer.bind(keymap)

    keymap.registerLayer = (layer) => {
      const copy = { ...layer }

      Reflect.deleteProperty(copy, 'mode')

      return register(copy)
    }
    keymap.registerLayer({
      commands: [
        {
          name: 'session.sidebar.toggle',
          run: () => {
            toggles++
          },
        },
      ],
    })
    api = {
      renderer,
      keymap,
      route: { current: { name: 'session', params: { sessionID: 'one' } } },
      state: { path: { directory: '/repo' }, session: { get: () => ({ directory: '/repo' }) } },
      ui: { dialog: { open: false, replace: () => searches++, setSize() {} } },
    } as unknown as TuiPluginApi
    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())
    const preferences = createPreferencesController(api, pluginConfig(undefined), {
      load: async () => ({ global: {}, worktrees: {}, user: {} }),
      update: async () => {},
      flush: async () => {},
    })
    const item = useSidebarItem(api, interaction, {
      id: `${PLUGIN_ID}.section.skills`,
      position: { section: 3, row: 0, column: 0 },
      activate() {},
    })
    const services = { api, preferences } as SearchServices

    return (
      <box ref={(node: BoxRenderable) => interaction.setContentRoot(node)} focusable>
        <SidebarFocusBinding api={api} preferences={preferences} interaction={interaction} />
        <SidebarToggleBinding api={api} preferences={preferences} />
        <SearchBinding {...services} interaction={interaction} />
        <box ref={item.ref}>
          <text>Skills</text>
        </box>
      </box>
    )
  }
  const setup = await testRender(() => <Harness />, { width: 30, height: 5 })

  try {
    await setup.flush()
    expect(api.keymap.dispatchCommand('opencode-pretty-sidebar.toggle').ok).toBe(false)
    expect(api.keymap.dispatchCommand('opencode-pretty-sidebar.focus.skills').ok).toBe(false)
    expect(api.keymap.dispatchCommand('opencode-pretty-sidebar.search').ok).toBe(false)
    expect(toggles).toBe(0)
    expect(api.keymap.dispatchCommand(`${PLUGIN_ID}.toggle`).ok).toBe(true)
    expect(toggles).toBe(1)
    expect(api.keymap.dispatchCommand(`${PLUGIN_ID}.focus.skills`).ok).toBe(true)
    await Bun.sleep(60)
    await setup.flush()
    expect(interaction.selectedId()).toBe(`${PLUGIN_ID}.section.skills`)
    expect(api.keymap.dispatchCommand(`${PLUGIN_ID}.search`).ok).toBe(true)
    await Bun.sleep(60)
    expect(searches).toBe(1)
  } finally {
    setup.renderer.destroy()
  }
})

test('migrates legacy portable settings format while serializing the canonical format', () => {
  const parsed = parsePortableSettings(
    JSON.stringify({
      format: 'opencode-navigator/settings',
      version: 1,
      layout: { sections: { todo: false } },
      mcp: { wiki: 'enabled' },
    }),
  )

  expect(parsed.settings.format).toBe('opencode-mcp-deck/settings')
  expect(parsed.settings.layout?.sections).toEqual({ todo: false })
  expect(parsed.settings.mcp).toEqual({ wiki: 'enabled' })
})
