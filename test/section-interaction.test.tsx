/** @jsxImportSource @opentui/solid */
import { testRender } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { createSignal } from 'solid-js'

import { McpPresetMenu } from '../src/features/sidebar-settings'
import { McpSection } from '../src/pages/session-sidebar'
import { uiIcon } from '../src/shared/ui'

import type { McpController } from '../src/entities/mcp'
import type { PreferencesController } from '../src/entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

const sidebarTheme = {
  accent: '#ff9e64',
  text: '#c0caf5',
  textMuted: '#a9b1d6',
  backgroundPanel: '#16161e',
  backgroundElement: '#292e42',
  borderSubtle: '#3b4261',
  success: '#9ece6a',
  error: '#f7768e',
  warning: '#e0af68',
}

const expandedLayout = {
  mcp: true,
}

test('the MCP section filters servers by name', async () => {
  const items = [
    { name: 'context7', status: 'connected' },
    { name: 'tracker', status: 'connected' },
  ]
  const api = {
    theme: { current: sidebarTheme },
    kv: { get: () => true, set: () => {} },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => items,
    state: () => ({ status: 'ready' }),
    retry: async () => items,
    serverState: () => ({ status: 'ready' }),
    retryServer: async () => {},
    mutating: () => false,
    toggle: async () => {},
  }
  const preferences = { expanded: () => expandedLayout, toggleSectionExpanded: () => {} }
  const setup = await testRender(
    () => (
      <McpSection
        api={api}
        controller={controller as unknown as McpController}
        preferences={preferences as unknown as PreferencesController}
      />
    ),
    {
      width: 44,
      height: 8,
    },
  )

  try {
    await setup.renderOnce()
    expect(setup.captureCharFrame()).toContain('context7')
    expect(setup.captureCharFrame()).toContain('tracker')

    const filterLine = setup
      .captureCharFrame()
      .split('\n')
      .findIndex((line) => line.includes('Filter MCP'))

    await setup.mockMouse.pressDown(8, filterLine)
    await setup.mockInput.typeText('track')
    await setup.renderOnce()
    expect(setup.captureCharFrame()).not.toContain('context7')
    expect(setup.captureCharFrame()).toContain('tracker')
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP pending replaces row and group indicators without loading captions or extra rows', async () => {
  const [pending, setPending] = createSignal(false)
  let toggles = 0
  const api = { theme: { current: sidebarTheme }, ui: { toast: () => {} } } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => [{ name: 'synthetic-server', status: pending() ? 'pending' : 'connected' }],
    state: () => ({ status: 'ready' }),
    serverState: () => ({ status: pending() ? 'loading' : 'ready' }),
    mutating: () => pending(),
    bulkState: () => ({
      status: pending() ? 'running' : 'idle',
      group: 'Synthetic',
      action: 'connect',
      completed: 0,
      total: 1,
      failed: [],
    }),
    toggle: async () => {
      toggles++
    },
    toggleGroup: async () => {
      toggles++
    },
  }
  const preferences = {
    expanded: () => expandedLayout,
    toggleSectionExpanded: () => {},
    mcpServerGroups: () => ({ 'synthetic-server': 'Synthetic' }),
  }
  const setup = await testRender(
    () => (
      <McpSection
        api={api}
        controller={controller as unknown as McpController}
        preferences={preferences as unknown as PreferencesController}
      />
    ),
    {
      width: 44,
      height: 14,
    },
  )

  try {
    await setup.renderOnce()
    const before = setup.captureCharFrame().split('\n')

    setPending(true)
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    const lines = frame.split('\n')
    const row = lines.findIndex((line) => line.includes('synthetic-server'))

    expect(row).toBe(before.findIndex((line) => line.includes('synthetic-server')))
    expect(lines[row]).toContain(uiIcon('pending'))
    expect(lines.find((line) => line.includes('Synthetic'))).toContain(uiIcon('pending'))
    expect(frame).not.toMatch(/Connecting|Disconnecting|Applying|Updating/u)
    expect(lines.filter((line) => line.trim())).toHaveLength(before.filter((line) => line.trim()).length)
    await setup.mockMouse.click(12, row)
    expect(toggles).toBe(0)
  } finally {
    setup.renderer.destroy()
  }
})

test('a stuck pending MCP row and group remain actionable for disconnect', async () => {
  let rowToggles = 0
  let groupToggles = 0
  const api = { theme: { current: sidebarTheme }, ui: { toast: () => {} } } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => [{ name: 'synthetic-server', status: 'pending' }],
    state: () => ({ status: 'ready' }),
    serverState: () => ({ status: 'ready' }),
    mutating: () => false,
    bulkState: () => ({
      status: 'idle',
      group: 'Synthetic',
      action: 'disconnect',
      completed: 0,
      total: 0,
      failed: [],
    }),
    toggle: async () => {
      rowToggles++
    },
    toggleGroup: async () => {
      groupToggles++
    },
  }
  const preferences = {
    expanded: () => expandedLayout,
    toggleSectionExpanded: () => {},
    mcpServerGroups: () => ({ 'synthetic-server': 'Synthetic' }),
  }
  const setup = await testRender(
    () => (
      <McpSection
        api={api}
        controller={controller as unknown as McpController}
        preferences={preferences as unknown as PreferencesController}
      />
    ),
    {
      width: 44,
      height: 14,
    },
  )

  try {
    await setup.renderOnce()
    const lines = setup.captureCharFrame().split('\n')
    const row = lines.findIndex((line) => line.includes('synthetic-server'))
    const group = lines.findIndex((line) => line.includes('Synthetic'))

    await setup.mockMouse.click(12, row)
    await setup.mockMouse.click(12, group)
    expect(rowToggles).toBe(1)
    expect(groupToggles).toBe(1)
  } finally {
    setup.renderer.destroy()
  }
})

test('the MCP section opens its preset selector from the header', async () => {
  let opened = 0
  let toggled = 0
  const [selectedPreset, setSelectedPreset] = createSignal<string | undefined>('Work')
  const [status, setStatus] = createSignal('connected')
  const api = {
    theme: { current: sidebarTheme },
    ui: {
      dialog: { replace: () => opened++, setSize: () => {} },
      toast: () => {},
    },
  } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => [{ name: 'wiki', status: status() }],
    state: () => ({ status: 'ready' }),
    retry: async () => {},
    serverState: () => ({ status: 'ready' }),
    retryServer: async () => {},
    toggle: async () => {},
    selectedPreset,
  }
  const preferences = {
    expanded: () => ({ ...expandedLayout, mcp: false }),
    toggleSectionExpanded: () => toggled++,
    mcpPresets: () => ({ Work: { wiki: 'enabled' } }),
  }
  const setup = await testRender(
    () => (
      <McpSection
        api={api}
        controller={controller as unknown as McpController}
        preferences={preferences as unknown as PreferencesController}
      />
    ),
    {
      width: 44,
      height: 3,
    },
  )

  try {
    await setup.renderOnce()
    const line = setup.captureCharFrame().split('\n', 1)[0]

    expect(line).toContain('Work')
    expect(line).not.toContain('Preset:')
    await setup.mockMouse.pressDown(line.indexOf('Work'), 0)
    expect(opened).toBe(0)
    expect(toggled).toBe(0)
    await setup.mockMouse.release(line.indexOf('Work'), 0)
    expect(opened).toBe(1)
    expect(toggled).toBe(0)
    setSelectedPreset(undefined)
    await setup.renderOnce()
    expect(setup.captureCharFrame()).toContain('Work')
    expect(setup.captureCharFrame()).not.toContain('Preset:')
    setStatus('disabled')
    await setup.renderOnce()
    expect(setup.captureCharFrame()).not.toContain('Work')
    expect(setup.captureCharFrame()).toContain('Preset')
  } finally {
    setup.renderer.destroy()
  }
})

test('MCP preset menu displays titles above subtitles and supports keyboard and mouse', async () => {
  let layer: { commands: { name: string; run: () => void }[] } | undefined
  let isCleaned = false
  const selected: string[] = []
  const api = {
    theme: { current: sidebarTheme },
    keymap: {
      registerLayer: (value: typeof layer) => {
        layer = value

        return () => {
          isCleaned = true
        }
      },
    },
    ui: { dialog: { clear: () => {} } },
  } as unknown as TuiPluginApi
  const options = [
    { title: 'Save current', description: 'Create a preset from the current server states', value: 'save' },
    { title: 'Work', description: '2/3 enabled', value: 'work' },
  ]
  const setup = await testRender(
    () => (
      <McpPresetMenu
        api={api}
        title="MCP presets"
        options={options}
        onSelect={(option) => selected.push(option.value)}
      />
    ),
    { width: 60, height: 12 },
  )

  try {
    await setup.renderOnce()
    const lines = setup.captureCharFrame().split('\n')
    const saveLine = lines.findIndex((line) => line.includes('Save current'))

    expect(lines[saveLine + 1]).toContain(options[0].description)
    expect(setup.captureCharFrame()).not.toContain('…')
    layer?.commands.find((command) => command.name.endsWith('.next'))?.run()
    layer?.commands.find((command) => command.name.endsWith('.select'))?.run()
    expect(selected).toEqual(['work'])
    await setup.mockMouse.click(lines[saveLine].indexOf('Save current'), saveLine)
    expect(selected).toEqual(['work', 'save'])
  } finally {
    setup.renderer.destroy()
  }
  expect(isCleaned).toBe(true)
})

test('the MCP section shows cached servers with an inline refresh retry', async () => {
  let retries = 0
  const items = [{ name: 'cached-mcp', status: 'connected' }]
  const api = {
    theme: { current: sidebarTheme },
    ui: { toast: () => {} },
  } as unknown as TuiPluginApi
  const controller = {
    target: () => ({ key: 'test', scope: '/test', routing: { directory: '/test' } }),
    list: () => items,
    state: () => ({
      status: 'error',
      error: { operation: 'refresh MCP servers', target: 'test', message: 'MCP unavailable', retryable: true },
    }),
    retry: async () => {
      retries++

      return items
    },
    serverState: () => ({ status: 'ready' }),
    retryServer: async () => {},
    mutating: () => false,
    toggle: async () => {},
  }
  const preferences = { expanded: () => expandedLayout, toggleSectionExpanded: () => {} }
  const setup = await testRender(
    () => (
      <McpSection
        api={api}
        controller={controller as unknown as McpController}
        preferences={preferences as unknown as PreferencesController}
      />
    ),
    {
      width: 44,
      height: 7,
    },
  )

  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()

    expect(frame).toContain('MCP unavailable')
    expect(frame).toContain('Retry')
    expect(frame).toContain('cached-mcp')

    const lines = frame.split('\n')
    const retryRow = lines.findIndex((line) => line.includes('Retry'))

    await setup.mockMouse.pressDown(lines[retryRow].indexOf('Retry'), retryRow)
    expect(retries).toBe(1)
  } finally {
    setup.renderer.destroy()
  }
})
