/** @jsxImportSource @opentui/solid */
import { RGBA } from '@opentui/core'
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { createSignal, onCleanup } from 'solid-js'

import { McpPersistence, McpSection, SectionFilter, createSidebarInteraction } from '../src/pages/session-sidebar'
import { uiIcon } from '../src/shared/ui'

import type { McpController } from '../src/entities/mcp'
import type { PreferencesController } from '../src/entities/preferences'
import type { SidebarInteraction } from '../src/pages/session-sidebar'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { BoxRenderable } from '@opentui/core'
import type { JSX } from 'solid-js'

const theme = {
  text: '#ffffff',
  textMuted: '#888888',
  accent: '#00ffff',
  primary: '#00ffff',
  success: '#00ff00',
  error: '#ff0000',
  warning: '#ffff00',
  backgroundPanel: '#111111',
  backgroundElement: '#333333',
  selectedListItemText: '#000000',
}

test('favorite-only preference updates do not replay MCP connection restoration', async () => {
  const [settings, setSettings] = createSignal({ persist: true, favorite: false })
  let activations = 0
  const api = {
    state: { ready: true },
    route: { current: { name: 'session', params: { sessionID: 'one' } } },
  } as unknown as TuiPluginApi
  const controller = {
    persist: () => settings().persist,
    target: () => ({ key: 'one' }),
    activate: async () => {
      activations++
    },
    deactivate() {},
  } as unknown as McpController
  const setup = await testRender(() => <McpPersistence api={api} controller={controller} />, { width: 10, height: 1 })

  try {
    await setup.flush()
    expect(activations).toBe(1)
    setSettings({ persist: true, favorite: true })
    await setup.flush()
    expect(activations).toBe(1)
    setSettings({ persist: false, favorite: true })
    await setup.flush()
    expect(activations).toBe(2)
  } finally {
    setup.renderer.destroy()
  }
})

test('section filters keep one empty row above and below the field', async () => {
  const api = { theme: { current: theme } } as unknown as TuiPluginApi
  const setup = await testRender(
    () => (
      <box>
        <text>Before</text>
        <SectionFilter api={api} query="" placeholder="Filter items..." onInput={() => {}} />
        <text>After</text>
      </box>
    ),
    { width: 30, height: 5 },
  )

  try {
    await setup.flush()
    const lines = setup.captureCharFrame().split('\n')

    expect(
      lines.findIndex((line) => line.includes('Filter items')) - lines.findIndex((line) => line.includes('Before')),
    ).toBe(2)
    expect(
      lines.findIndex((line) => line.includes('After')) - lines.findIndex((line) => line.includes('Filter items')),
    ).toBe(2)
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP favorite toggles reorder rows without changing server state', async () => {
  const [favorites, setFavorites] = createSignal(new Set<string>())
  let toggles = 0
  const api = { theme: { current: theme } } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test' }),
    list: () => [
      { name: 'alpha', status: 'connected' },
      { name: 'zebra', status: 'disabled' },
    ],
    state: () => ({ status: 'ready' }),
    serverState: () => ({ status: 'ready' }),
    toggle: async () => {
      toggles++
    },
  } as unknown as McpController
  const preferences = {
    expanded: () => ({ mcp: true }),
    favoriteMcpServers: favorites,
    toggleFavoriteMcpServer: (name: string) =>
      setFavorites(favorites().has(name) ? new Set<string>() : new Set([name])),
  } as unknown as PreferencesController
  const setup = await testRender(() => <McpSection api={api} controller={controller} preferences={preferences} />, {
    width: 45,
    height: 14,
  })

  try {
    await setup.flush()
    let lines = setup.captureCharFrame().split('\n')
    const row = lines.findIndex((line) => line.includes('zebra'))

    expect(lines[row]).not.toContain(uiIcon('bookmarkEmpty'))
    await setup.mockMouse.moveTo(lines[row].indexOf('zebra'), row)
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')
    const column = Bun.stringWidth(lines[row].slice(0, lines[row].indexOf(uiIcon('bookmarkEmpty'))))

    await setup.mockMouse.moveTo(column, row)
    await setup.flush()
    const buffer = setup.renderer.currentRenderBuffer
    const offset = (row * buffer.width + column) * 4

    expect(
      buffer.withBuffers(({ bg }) => new RGBA(bg.slice(offset, offset + 4))).equals(RGBA.fromHex(theme.primary)),
    ).toBe(true)
    await setup.mockMouse.click(column, row)
    await setup.flush()
    const frame = setup.captureCharFrame()

    expect(frame.indexOf('zebra'), frame).toBeLessThan(frame.indexOf('alpha'))
    expect(frame).toContain(uiIcon('bookmark'))
    expect(toggles).toBe(0)
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP groups have a gap only between adjacent buckets', async () => {
  const api = { theme: { current: theme } } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test' }),
    list: () => [
      { name: 'alpha', status: 'connected' },
      { name: 'beta', status: 'disabled' },
      { name: 'gamma', status: 'connected' },
    ],
    state: () => ({ status: 'ready' }),
    serverState: () => ({ status: 'ready' }),
  } as unknown as McpController
  const preferences = {
    expanded: () => ({ mcp: true }),
    favoriteMcpServers: () => new Set<string>(),
    mcpServerGroups: () => ({ alpha: 'Docs', beta: 'Docs', gamma: 'Operations' }),
  } as unknown as PreferencesController
  const setup = await testRender(() => <McpSection api={api} controller={controller} preferences={preferences} />, {
    width: 45,
    height: 18,
  })

  try {
    await setup.flush()
    const lines = setup.captureCharFrame().split('\n')
    const row = (value: string) => lines.findIndex((line) => line.includes(value))

    expect(row('alpha') - row('Docs')).toBe(1)
    expect(row('beta') - row('alpha')).toBe(1)
    expect(row('Operations') - row('beta')).toBe(2)
    expect(row('gamma') - row('Operations')).toBe(1)
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP group headings toggle the full bucket by mouse and keyboard despite filters and obsolete limit preferences', async () => {
  let interaction!: SidebarInteraction
  const [limit, setLimit] = createSignal(2)
  const [showFailure, setShowFailure] = createSignal(false)
  const [allConnected, setAllConnected] = createSignal(false)
  const [groupPending, setGroupPending] = createSignal(false)
  const calls: { group: string; names: string[] }[] = []
  const favoriteToggles: string[] = []

  function Harness() {
    const renderer = useRenderer()
    const api = {
      renderer,
      theme: { current: theme },
      keymap: createDefaultOpenTuiKeymap(renderer),
      route: { current: { name: 'session' } },
      ui: { dialog: { open: false }, toast() {} },
    } as unknown as TuiPluginApi

    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())
    const controller = {
      target: () => ({ key: 'test' }),
      list: () => [
        { name: 'context7', status: 'connected' },
        { name: 'alpha', status: allConnected() ? 'connected' : 'disabled' },
        { name: 'beta', status: 'connected' },
        { name: 'other', status: 'disabled' },
      ],
      state: () => ({ status: 'ready' }),
      serverState: (name: string) => {
        if (name === 'alpha' && groupPending()) return { status: 'loading' }

        if (name === 'context7' && showFailure())
          return {
            status: 'error',
            error: { operation: 'connect', target: 'test', message: 'unavailable', retryable: true },
          }

        return { status: 'ready' }
      },
      mutating: () => false,
      toggleGroup: (group: string, names: string[]) => {
        calls.push({ group, names })
      },
    } as unknown as McpController
    const preferences = {
      expanded: () => ({ mcp: true }),
      favoriteMcpServers: () => new Set(['context7']),
      toggleFavoriteMcpServer: (name: string) => favoriteToggles.push(name),
      mcpServerGroups: () => ({ alpha: 'Docs', beta: 'Docs' }),
      sectionItemLimit: limit,
    } as unknown as PreferencesController

    return (
      <box ref={(node: BoxRenderable) => interaction.setContentRoot(node)} focusable>
        <McpSection api={api} controller={controller} preferences={preferences} interaction={interaction} />
      </box>
    )
  }

  const setup = await testRender(() => <Harness />, { width: 42, height: 20 })

  try {
    await setup.flush()
    let lines = setup.captureCharFrame().split('\n')
    const groupRow = lines.findIndex((line) => line.includes('Docs (2)'))

    expect(groupRow).toBeGreaterThan(-1)
    expect(lines[groupRow]).toContain(uiIcon('disconnected'))
    const favoriteRow = lines.findIndex((line) => line.includes('context7'))

    expect(lines[favoriteRow].indexOf('context7')).toBeGreaterThan(lines[groupRow].indexOf('Docs'))
    expect(Bun.stringWidth(lines[groupRow].split(uiIcon('disconnected'))[0])).toBe(
      Bun.stringWidth(lines[favoriteRow].split(uiIcon('connected')).at(-2)!),
    )
    expect(lines[groupRow]).not.toContain('Connect')
    expect(lines[groupRow]).not.toContain('Disconnect')
    expect(setup.captureCharFrame()).toContain('beta')
    await setup.mockMouse.click(lines[groupRow].indexOf('Docs'), groupRow)
    expect(calls).toEqual([{ group: 'Docs', names: ['alpha', 'beta'] }])

    setLimit(0)
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')
    for (const [heading, group] of [
      ['Favorites (1)', 'Favorites'],
      ['Ungrouped (1)', 'Ungrouped'],
    ] as const) {
      const row = lines.findIndex((line) => line.includes(heading))

      expect(row).toBeGreaterThan(-1)
      await setup.mockMouse.click(lines[row].indexOf(group), row)
    }
    expect(calls.slice(1)).toEqual([
      { group: 'Favorites', names: ['context7'] },
      { group: 'Ungrouped', names: ['other'] },
    ])
    expect(lines.find((line) => line.includes('Favorites (1)'))).toContain(uiIcon('connected'))
    expect(lines.find((line) => line.includes('Ungrouped (1)'))).toContain(uiIcon('disconnected'))
    setAllConnected(true)
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')
    expect(lines.find((line) => line.includes('Docs (2)'))).toContain(uiIcon('connected'))
    expect(lines.find((line) => line.includes('Docs (2)'))).not.toContain('Disconnect')
    setGroupPending(true)
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')
    expect(lines.find((line) => line.includes('Docs (2)'))).toContain(uiIcon('pending'))
    setGroupPending(false)
    setAllConnected(false)
    setShowFailure(true)
    await setup.flush()
    interaction.focus(null, 'opencode-mcp-deck.mcp.context7.retry')
    setup.mockInput.pressArrow('down')
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.mcp.group.Docs')
    setShowFailure(false)
    setLimit(2)
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')

    const filter = lines.findIndex((line) => line.includes('Filter MCP'))

    await setup.mockMouse.pressDown(8, filter)
    await setup.mockInput.typeText('alpha')
    await setup.flush()
    lines = setup.captureCharFrame().split('\n')
    expect(lines.some((line) => line.includes('Docs (2)'))).toBe(true)
    expect(setup.captureCharFrame()).not.toContain('context7')
    interaction.focus(null, 'opencode-mcp-deck.mcp.group.Docs')
    setup.mockInput.pressEnter()
    expect(calls).toEqual([
      { group: 'Docs', names: ['alpha', 'beta'] },
      { group: 'Favorites', names: ['context7'] },
      { group: 'Ungrouped', names: ['other'] },
      { group: 'Docs', names: ['alpha', 'beta'] },
    ])
    interaction.focus(null, 'opencode-mcp-deck.mcp.alpha.favorite')
    await setup.flush()
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.mcp.alpha.favorite')
    expect(interaction.ownsFocus()).toBe(true)
    const alphaLine = setup
      .captureCharFrame()
      .split('\n')
      .find((line) => line.includes('alpha') && !line.includes(uiIcon('search')))

    expect(alphaLine).toContain(uiIcon('bookmarkEmpty'))
    expect(
      interaction
        .available()
        .filter((item) => item.id.includes('mcp.alpha'))
        .map((item) => ({
          id: item.id,
          position: typeof item.position === 'function' ? item.position() : item.position,
        })),
    ).toEqual([
      { id: 'opencode-mcp-deck.mcp.alpha.favorite', position: { section: 1, row: 10, column: 0 } },
      { id: 'opencode-mcp-deck.mcp.alpha', position: { section: 1, row: 10, column: 1 } },
    ])
    interaction.moveHorizontal(1)
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.mcp.alpha')
    interaction.moveHorizontal(-1)
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.mcp.alpha.favorite')
    setup.mockInput.pressEnter()
    expect(favoriteToggles).toEqual(['alpha'])
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP truncates long preset names and keeps expanded controls on one line', async () => {
  const preset = 'A very long workspace preset with many servers'

  for (const width of [30, 37]) {
    const [expanded, setExpanded] = createSignal(false)
    let opened = 0
    const api = {
      theme: { current: theme },
      ui: {
        dialog: {
          replace: () => {
            opened++
          },
          setSize() {},
        },
      },
    } as unknown as TuiPluginApi
    const controller = {
      target: () => ({ key: 'test' }),
      list: () => [
        { name: 'alpha', status: 'connected' },
        { name: 'beta', status: 'disabled' },
      ],
      state: () => ({ status: 'ready' }),
      serverState: () => ({ status: 'ready' }),
      selectedPreset: () => preset,
    } as unknown as McpController
    const preferences = {
      expanded: () => ({ mcp: expanded() }),
      mcpPresets: () => ({ [preset]: { alpha: 'enabled', beta: 'disabled' } }),
    } as unknown as PreferencesController
    const setup = await testRender(() => <McpSection api={api} controller={controller} preferences={preferences} />, {
      width,
      height: 15,
    })

    try {
      await setup.flush()
      const collapsed = setup.captureCharFrame().trimEnd().split('\n')

      expect(collapsed).toHaveLength(1)
      expect(collapsed[0]).toContain('MCP')
      expect(collapsed[0]).toContain('1/2')
      expect(collapsed[0]).not.toContain(preset)
      expect(collapsed[0]).not.toContain('Preset:')
      expect(collapsed[0]).toContain('A very')
      expect(collapsed[0]).not.toContain('servers')
      expect(collapsed[0]).toMatch(/…|\.\.\./)
      const action = setup.renderer.root.findDescendantById('opencode-mcp-deck.mcp.presets') as BoxRenderable

      await setup.mockMouse.moveTo(action.screenX + 1, action.screenY)
      await setup.flush()
      const highlighted = setup.captureCharFrame().split('\n')[action.screenY]

      expect(highlighted[action.screenX]).toBe(uiIcon('selectionLeft'))
      expect(highlighted[action.screenX + action.width - 1]).toBe(uiIcon('selectionRight'))
      await setup.mockMouse.click(collapsed[0].indexOf(uiIcon('presets')), 0)
      expect(opened, collapsed[0]).toBe(1)
      setExpanded(true)
      await setup.flush()
      const lines = setup.captureCharFrame().split('\n')

      expect(lines[0]).toContain('MCP')
      expect(lines[0]).toContain('1/2')
      const bulk = lines.findIndex((line) => line.includes('Connect'))

      expect(bulk).toBeGreaterThan(0)
      expect(lines[bulk]).toContain('Disconnect')
      expect(lines[bulk + 2]).toContain('Filter MCP')
    } finally {
      setup.renderer.destroy()
    }
  }
})

test('failed MCP rows open the full error from a dedicated information control', async () => {
  const message = 'SSE error: Non-200 status code (403)\nAuthentication failed for the synthetic endpoint.'
  let modal: (() => JSX.Element) | undefined
  const api = {
    theme: { current: theme },
    keymap: { registerLayer: () => () => {} },
    ui: {
      dialog: { replace: (render: () => JSX.Element) => (modal = render), setSize() {}, clear() {} },
    },
  } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => [{ name: 'websearch', status: 'failed', error: message }],
    state: () => ({ status: 'ready' }),
    serverState: () => ({ status: 'ready' }),
    mutating: () => false,
    toggle: async () => {},
  } as unknown as McpController
  const preferences = {
    expanded: () => ({ mcp: true }),
    favoriteMcpServers: () => new Set<string>(),
  } as unknown as PreferencesController
  const setup = await testRender(() => <McpSection api={api} controller={controller} preferences={preferences} />, {
    width: 44,
    height: 12,
  })

  try {
    await setup.flush()
    const frame = setup.captureCharFrame()
    const row = frame.split('\n').findIndex((line) => line.includes('websearch'))
    const column = frame.split('\n')[row].indexOf(uiIcon('info'))

    expect(frame).not.toContain(message)
    expect(column).toBeGreaterThan(-1)
    await setup.mockMouse.release(column, row)
    expect(modal).toBeDefined()
  } finally {
    setup.renderer.destroy()
  }

  const dialog = await testRender(() => <box paddingTop={5}>{modal!()}</box>, { width: 70, height: 25 })

  try {
    await dialog.flush()
    const frame = dialog.captureCharFrame()

    expect(frame).toContain('MCP error · websearch')
    expect(frame).toContain('websearch')
    expect(frame).toContain('failed')
    expect(frame).toContain('Authentication failed for the synthetic endpoint.')
  } finally {
    dialog.renderer.destroy()
  }
})

test('reassigning a server updates McpGroupHeader descriptor ID and comfortable density preserves header-to-row gap', async () => {
  let interaction!: SidebarInteraction
  const [groups, setGroups] = createSignal<Record<string, string>>({ alpha: 'Docs', beta: 'Docs' })
  const calls: { group: string; names: string[] }[] = []

  function Harness() {
    const renderer = useRenderer()
    const api = {
      renderer,
      theme: { current: theme },
      keymap: createDefaultOpenTuiKeymap(renderer),
      route: { current: { name: 'session' } },
      ui: { dialog: { open: false }, toast() {} },
    } as unknown as TuiPluginApi

    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())
    const controller = {
      target: () => ({ key: 'test' }),
      list: () => [
        { name: 'alpha', status: 'disabled' },
        { name: 'beta', status: 'connected' },
      ],
      state: () => ({ status: 'ready' }),
      serverState: () => ({ status: 'ready' }),
      mutating: () => false,
      toggleGroup: (group: string, names: string[]) => {
        calls.push({ group, names })
      },
    } as unknown as McpController
    const preferences = {
      expanded: () => ({ mcp: true }),
      rowDensity: () => 'comfortable' as const,
      favoriteMcpServers: () => new Set<string>(),
      mcpServerGroups: groups,
    } as unknown as PreferencesController

    return (
      <box ref={(node: BoxRenderable) => interaction.setContentRoot(node)} focusable>
        <McpSection api={api} controller={controller} preferences={preferences} interaction={interaction} />
      </box>
    )
  }

  const setup = await testRender(() => <Harness />, { width: 42, height: 20 })

  try {
    await setup.flush()
    const lines = setup.captureCharFrame().split('\n')
    const row = (value: string) => lines.findIndex((line) => line.includes(value))

    // Comfortable density keeps a 1-row gap between group header and first row, as well as between sibling rows.
    expect(row('alpha') - row('Docs (2)')).toBe(2)
    expect(row('beta') - row('alpha')).toBe(2)
    expect(interaction.available().map((item) => item.id)).toContain('opencode-mcp-deck.mcp.group.Docs')

    // Reassign alpha from Docs to Operations while alpha stays the first row in its new bucket.
    setGroups({ alpha: 'Operations', beta: 'Docs' })
    await setup.flush()

    const ids = interaction.available().map((item) => item.id)

    expect(ids).toContain('opencode-mcp-deck.mcp.group.Docs')
    expect(ids).toContain('opencode-mcp-deck.mcp.group.Operations')

    // Reassign beta too so Docs disappears completely and alpha's reused row header only registers Operations.
    setGroups({ alpha: 'Operations', beta: 'Operations' })
    await setup.flush()

    const afterIds = interaction.available().map((item) => item.id)

    expect(afterIds).toContain('opencode-mcp-deck.mcp.group.Operations')
    expect(afterIds).not.toContain('opencode-mcp-deck.mcp.group.Docs')

    interaction.focus(null, 'opencode-mcp-deck.mcp.group.Operations')
    setup.mockInput.pressEnter()
    expect(calls).toEqual([{ group: 'Operations', names: ['alpha', 'beta'] }])
  } finally {
    setup.renderer.destroy()
  }
})
