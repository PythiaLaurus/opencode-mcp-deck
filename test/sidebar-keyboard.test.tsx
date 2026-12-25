/** @jsxImportSource @opentui/solid */
import { RGBA } from '@opentui/core'
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { For, createSignal, onCleanup } from 'solid-js'

import {
  ListVisibilityControl,
  SectionFilter,
  SidebarFocusBinding,
  type SidebarInteraction,
  createSidebarInteraction,
  useSidebarItem,
} from '../src/pages/session-sidebar'
import { createListVisibility } from '../src/shared/lib/list-visibility'

import type { PreferencesController } from '../src/entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { BoxRenderable } from '@opentui/core'

const theme = {
  primary: '#7aa2f7',
  selectedListItemText: '#16161e',
  backgroundElement: '#292e42',
  backgroundPanel: '#16161e',
  text: '#c0caf5',
  textMuted: '#a9b1d6',
  accent: '#ff9e64',
  warning: '#e0af68',
  error: '#f7768e',
  success: '#9ece6a',
  info: '#7dcfff',
}

test('list footer expands with Enter, collapses with mouse, and returns focus when removed', async () => {
  let interaction!: SidebarInteraction
  const [items, setItems] = createSignal([1, 2, 3])

  function Harness() {
    const renderer = useRenderer()
    const api = {
      renderer,
      keymap: createDefaultOpenTuiKeymap(renderer),
      theme: { current: theme },
      route: { current: { name: 'session' } },
      ui: { dialog: { open: false } },
    } as unknown as TuiPluginApi

    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())
    const visibility = createListVisibility({ items, limit: () => 1, resetKey: () => 'test' })
    const heading = useSidebarItem(api, interaction, {
      id: 'opencode-mcp-deck.section.mcp',
      position: { section: 1, row: 0, column: 0 },
      activate() {},
    })

    return (
      <box ref={(node: BoxRenderable) => interaction.setContentRoot(node)} focusable>
        <box ref={heading.ref}>
          <text>MCP</text>
        </box>
        <For each={visibility.visible()}>{(item) => <text>mcp-{item}</text>}</For>
        <ListVisibilityControl
          api={api}
          interaction={interaction}
          section="mcp"
          navigationSection={1}
          row={1}
          visibility={visibility}
        />
      </box>
    )
  }
  const setup = await testRender(() => <Harness />, { width: 40, height: 8 })

  try {
    await setup.flush()
    interaction.focus(null, 'opencode-mcp-deck.list.mcp')
    setup.mockInput.pressEnter()
    await setup.flush()
    expect(setup.captureCharFrame()).toContain('mcp-3')
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.list.mcp')
    const lines = setup.captureCharFrame().split('\n')
    const line = lines.findIndex((value) => value.includes('Show less'))

    await setup.mockMouse.click(lines[line].indexOf('Show less'), line)
    await setup.flush()
    expect(setup.captureCharFrame()).not.toContain('mcp-3')
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.list.mcp')
    setItems([1])
    await setup.flush()
    expect(interaction.selectedId()).toBe('opencode-mcp-deck.section.mcp')
    expect(interaction.available().some((item) => item.id === 'opencode-mcp-deck.list.mcp')).toBe(false)
  } finally {
    setup.renderer.destroy()
  }
})

test('focus shortcut registration follows runtime replacement and direct commands have no bindings', async () => {
  const [focusKey, setFocusKey] = createSignal('ctrl+shift+f')
  const layers: { bindings?: { key: string }[]; commands?: { name: string }[] }[] = []
  const disposed: string[] = []
  const api = {
    route: { current: { name: 'session' } },
    renderer: { currentFocusedRenderable: null, on: () => {}, off: () => {} },
    keymap: {
      registerLayer(layer: (typeof layers)[number]) {
        layers.push(layer)

        return () => {
          const key = layer.bindings?.[0]?.key

          if (key) disposed.push(key)
        }
      },
      dispatchCommand: () => ({ ok: true }),
    },
    ui: { dialog: { replace: () => {}, setSize: () => {} } },
  } as unknown as TuiPluginApi
  const interaction = createSidebarInteraction(api)
  const setup = await testRender(
    () => (
      <SidebarFocusBinding
        api={api}
        preferences={{ focusKey } as unknown as PreferencesController}
        interaction={interaction}
      />
    ),
    { width: 1, height: 1 },
  )

  try {
    await setup.renderOnce()
    expect(layers.flatMap((layer) => layer.bindings ?? []).map((binding) => binding.key)).toEqual(['ctrl+shift+f'])
    expect(layers[0].commands?.map((command) => command.name)).toContain('opencode-mcp-deck.focus.mcp')
    expect(layers[0].bindings).toBeUndefined()

    setFocusKey('alt+f')
    await setup.renderOnce()
    expect(layers.flatMap((layer) => layer.bindings ?? []).map((binding) => binding.key)).toEqual([
      'ctrl+shift+f',
      'alt+f',
    ])
    expect(disposed).toEqual(['ctrl+shift+f'])
  } finally {
    setup.renderer.destroy()
  }
})

test('palette focus commands are disabled while a dialog is open', () => {
  const api = {
    route: { current: { name: 'session' } },
    renderer: { currentFocusedRenderable: null, on: () => {}, off: () => {} },
    keymap: { dispatchCommand: () => ({ ok: true }) },
    ui: { dialog: { open: true } },
  } as unknown as TuiPluginApi
  const interaction = createSidebarInteraction(api)

  try {
    expect(interaction.baseCommands().every((command) => !command.enabled?.())).toBe(true)
  } finally {
    interaction.dispose()
  }
})

test('real key input navigates visual rows and controls directionally', async () => {
  let interaction!: SidebarInteraction
  let modal: BoxRenderable | undefined
  const activated: string[] = []

  function Row(props: { id: string; row: number; column: number; disabled?: boolean }) {
    const item = useSidebarItem(api, interaction, {
      id: props.id,
      position: { section: 1, row: props.row, column: props.column },
      disabled: () => props.disabled === true,
      activate: () => activated.push(`${props.id}:${interaction.selectedId()}`),
    })

    return (
      <box
        ref={(node: BoxRenderable) => item.ref(node)}
        id={props.id}
        height={1}
        backgroundColor={item.backgroundColor()}
        onMouseDown={(event) => item.activate(event)}
      >
        <text fg={item.foregroundColor()}>{props.id}</text>
      </box>
    )
  }

  let api!: TuiPluginApi

  function Harness() {
    const renderer = useRenderer()

    api = {
      renderer,
      keymap: createDefaultOpenTuiKeymap(renderer),
      route: { current: { name: 'session', params: { sessionID: 'session' } } },
      theme: { current: theme },
      ui: { dialog: { replace: () => {}, setSize: () => {} } },
    } as unknown as TuiPluginApi
    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())

    return (
      <box>
        <box
          ref={(node: BoxRenderable) => interaction.setContentRoot(node)}
          focusable
          onKeyDown={(event) => {
            if (event.name === 'escape' && !event.defaultPrevented) interaction.leave()
          }}
        >
          <Row id="a" row={1} column={0} />
          <Row id="a.action" row={1} column={1} />
          <Row id="b" row={2} column={0} />
          <Row id="b.action" row={2} column={1} />
          <Row id="disabled" row={3} column={0} disabled />
        </box>
        <box ref={(node: BoxRenderable) => (modal = node)} focusable>
          <text>modal</text>
        </box>
      </box>
    )
  }

  const setup = await testRender(() => <Harness />, { width: 30, height: 5 })

  try {
    await setup.flush()
    await Promise.resolve()
    interaction.focus(null)
    expect(interaction.selectedId()).toBe('a')
    setup.mockInput.pressArrow('left')
    expect(interaction.selectedId()).toBe('a.action')
    setup.mockInput.pressArrow('down')
    expect(interaction.selectedId()).toBe('b.action')
    setup.mockInput.pressKey('j')
    expect(interaction.selectedId()).toBe('disabled')
    setup.mockInput.pressKey('k')
    expect(interaction.selectedId()).toBe('b.action')
    setup.mockInput.pressArrow('right')
    expect(interaction.selectedId()).toBe('b')
    setup.mockInput.pressArrow('down')
    expect(interaction.selectedId()).toBe('disabled')
    setup.mockInput.pressEnter()
    expect(activated).toEqual([])
    setup.mockInput.pressArrow('up')
    setup.mockInput.pressEnter()
    expect(activated).toEqual(['b:b'])

    modal?.focus()
    await setup.flush()
    expect(interaction.ownsFocus()).toBe(false)
    setup.mockInput.pressArrow('down')
    expect(interaction.selectedId()).toBe('b')

    await setup.mockMouse.pressDown(0, 0)
    expect(activated.at(-1)).toBe('a:a')
  } finally {
    setup.renderer.destroy()
  }
})

test('filter enter takes real focus, j/k type, and two escapes return then leave', async () => {
  let interaction!: SidebarInteraction
  let root: BoxRenderable | undefined
  let api!: TuiPluginApi
  const [query, setQuery] = createSignal('')

  function Harness() {
    const renderer = useRenderer()

    api = {
      renderer,
      keymap: createDefaultOpenTuiKeymap(renderer),
      route: { current: { name: 'session', params: { sessionID: 'session' } } },
      theme: { current: theme },
      ui: { dialog: { replace: () => {}, setSize: () => {} } },
    } as unknown as TuiPluginApi
    interaction = createSidebarInteraction(api)
    onCleanup(() => interaction.dispose())

    return (
      <box
        ref={(node: BoxRenderable) => {
          root = node
          interaction.setContentRoot(node)
        }}
        focusable
        onKeyDown={(event) => {
          if (event.name === 'escape' && !event.defaultPrevented) interaction.leave()
        }}
      >
        <SectionFilter
          api={api}
          interaction={interaction}
          id="filter"
          position={{ section: 1, row: 0, column: 0 }}
          query={query()}
          placeholder="Filter..."
          onInput={setQuery}
        />
      </box>
    )
  }

  const setup = await testRender(() => <Harness />, { width: 30, height: 2 })
  const expectTextColor = (text: string, color: string) => {
    const lines = setup.captureCharFrame().split('\n')
    const y = lines.findIndex((line) => line.includes(text))
    const x = lines[y].indexOf(text)
    const buffer = setup.renderer.currentRenderBuffer
    const offset = (y * buffer.width + x) * 4

    expect(buffer.withBuffers(({ fg }) => new RGBA(fg.slice(offset, offset + 4))).equals(RGBA.fromHex(color))).toBe(
      true,
    )
  }

  try {
    await setup.flush()
    await Promise.resolve()
    interaction.focus(null)
    await setup.flush()
    expectTextColor('Filter...', theme.selectedListItemText)
    setup.mockInput.pressEnter()
    expect(api.renderer.currentFocusedRenderable?.id).not.toBe(root?.id)
    await setup.mockInput.typeText('jk')
    expect(query()).toBe('jk')
    await setup.flush()
    expectTextColor('jk', theme.selectedListItemText)
    expect(interaction.selectedId()).toBe('filter')

    setup.mockInput.pressEscape()
    await Bun.sleep(60)
    await setup.flush()
    expect(api.renderer.currentFocusedRenderable?.id).toBe(root?.id)
    setup.mockInput.pressEscape()
    await Bun.sleep(60)
    await setup.flush()
    expect(api.renderer.currentFocusedRenderable).toBeNull()
    setQuery('')
    await setup.flush()
    expectTextColor('Filter...', theme.textMuted)
  } finally {
    setup.renderer.destroy()
  }
})
