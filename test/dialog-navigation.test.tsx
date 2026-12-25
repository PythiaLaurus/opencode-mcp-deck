/** @jsxImportSource @opentui/solid */
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { type JSX, Show, createSignal } from 'solid-js'

import { type PreferencesController, createPreferencesController } from '../src/entities/preferences'
import { emptyPreferencesDocument } from '../src/entities/preferences/model/schema'
import { applyPreferencesUpdate } from '../src/entities/preferences/model/store'
import { openMcpPresets } from '../src/features/sidebar-settings'
import { pluginConfig } from '../src/shared/config'
import { createDialogStack, useDialogState, useDialogs } from '../src/shared/ui'

import type { McpController } from '../src/entities/mcp'
import type { TuiDialogPromptProps, TuiPluginApi } from '@opencode-ai/plugin/tui'

async function harness(height = 40) {
  const [modal, setModal] = createSignal<() => JSX.Element>()
  let onClose: (() => void) | undefined
  let size = 'medium'
  let layers = 0
  let api!: TuiPluginApi
  let preferences!: PreferencesController
  let prompt!: TuiDialogPromptProps
  const toasts: unknown[] = []

  function Harness() {
    const renderer = useRenderer()
    const keymap = createDefaultOpenTuiKeymap(renderer)
    const register = keymap.registerLayer.bind(keymap)

    keymap.registerLayer = (layer) => {
      const copy = { ...layer }

      Reflect.deleteProperty(copy, 'mode')
      const dispose = register(copy)

      layers++

      return () => {
        layers--
        dispose()
      }
    }
    api = {
      renderer,
      keymap,
      route: { current: { name: 'home' } },
      state: { path: { directory: '/repo', worktree: '/repo' } },
      theme: {
        current: {
          text: '#ffffff',
          textMuted: '#888888',
          accent: '#00ffff',
          primary: '#00ffff',
          backgroundElement: '#222222',
          backgroundPanel: '#111111',
          selectedListItemText: '#111111',
          warning: '#ffff00',
        },
      },
      ui: {
        toast: (value: unknown) => toasts.push(value),
        dialog: {
          get open() {
            return Boolean(modal())
          },
          setSize(value: string) {
            size = value
          },
          replace(render: () => JSX.Element, close?: () => void) {
            onClose?.()
            onClose = close
            size = 'medium'
            setModal(() => render)
          },
          clear() {
            onClose?.()
            onClose = undefined
            size = 'medium'
            setModal(undefined)
          },
        },
        DialogPrompt(props: TuiDialogPromptProps) {
          prompt = props

          return (
            <box>
              <text>{props.title}</text>
              <text onMouseUp={() => api.ui.dialog.clear()}>Native close</text>
            </box>
          )
        },
      },
    } as unknown as TuiPluginApi
    keymap.registerLayer({
      commands: [{ name: 'host.close', run: () => api.ui.dialog.clear() }],
      bindings: [{ key: 'escape', cmd: 'host.close' }],
    })
    let document = emptyPreferencesDocument()

    preferences = createPreferencesController(api, pluginConfig(undefined), {
      load: async () => document,
      update: async (update) => {
        document = applyPreferencesUpdate(document, update)
      },
      flush: async () => {},
    })

    return (
      <box width="100%" height="100%" paddingTop={Math.floor(height / 4)} alignItems="center">
        <box width="100%">
          <Show keyed when={modal()}>
            {(render) => render()}
          </Show>
        </box>
      </box>
    )
  }
  const setup = await testRender(() => <Harness />, { width: 100, height })

  await preferences.load()
  await setup.flush()

  return {
    ...setup,
    api,
    preferences,
    modal,
    size: () => size,
    layers: () => layers,
    prompt: () => prompt,
    toasts,
    async escape() {
      setup.mockInput.pressEscape()
      await Bun.sleep(60)
      await setup.flush()
    },
  }
}

test('dialog stack restores frame state and size, handles native closes, and unregisters modal bindings', async () => {
  const h = await harness()
  const stack = createDialogStack(h.api)
  let increment!: () => void
  let nested!: () => void

  function Parent() {
    const [count, setCount] = useDialogState('count', 0)
    const dialogs = useDialogs(h.api)

    increment = () => setCount((value) => value + 1)
    nested = () => dialogs.open(() => <h.api.ui.DialogPrompt title="Child" />)

    return <text>Parent {count()}</text>
  }
  try {
    stack.open(() => <Parent />, 'xlarge')
    await h.flush()
    increment()
    nested()
    await h.flush()
    expect(h.size()).toBe('medium')
    expect(h.layers()).toBe(2)
    await h.escape()
    expect(h.captureCharFrame()).toContain('Parent 1')
    expect(h.size()).toBe('xlarge')
    nested()
    await h.flush()
    const lines = h.captureCharFrame().split('\n')
    const row = lines.findIndex((line) => line.includes('Native close'))

    await h.mockMouse.click(lines[row].indexOf('Native close'), row)
    await h.flush()
    expect(h.captureCharFrame()).toContain('Parent 1')
    expect(h.size()).toBe('xlarge')
    nested()
    await h.flush()
    h.api.ui.dialog.replace(() => <text>External dialog</text>)
    await h.flush()
    expect(h.captureCharFrame()).toContain('External dialog')
    expect(h.layers()).toBe(1)
    h.api.ui.dialog.clear()
    await h.flush()
    expect(h.modal()).toBeUndefined()
    stack.open(() => <Parent />)
    await h.flush()
    expect(h.captureCharFrame()).toContain('Parent 0')
    await h.escape()
    expect(h.modal()).toBeUndefined()
    expect(h.layers()).toBe(1)
  } finally {
    h.renderer.destroy()
  }
})

test('MCP rename cancellation returns through actions to the preset list', async () => {
  const h = await harness()
  const controller = { target: () => ({ key: 'repo' }) } as McpController

  try {
    h.preferences.saveMcpPreset('Work', { wiki: 'enabled' })
    expect(Object.keys(h.preferences.mcpPresets())).toEqual(['Work'])
    openMcpPresets(h.api, controller, h.preferences)
    await h.flush()
    expect(h.captureCharFrame()).toContain('Work')
    await h.mockMouse.moveTo(99, 39)
    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.prompt().title).toBe('Rename MCP preset')
    h.prompt().onCancel?.()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.prompt().title).toBe('Rename MCP preset')
    await h.escape()
    await h.escape()
    expect(h.captureCharFrame()).toContain('Save current')
    await h.escape()
    expect(h.modal()).toBeUndefined()
  } finally {
    h.renderer.destroy()
  }
})

test('MCP preset update and delete actions require confirmation', async () => {
  const h = await harness()
  const cleared: string[] = []
  const controller = {
    target: () => ({ key: 'repo' }),
    capturePreset: () => ({ wiki: 'enabled' }),
    updateSelectedPreset: () => {},
    clearSelectedPreset: (name: string) => cleared.push(name),
  } as unknown as McpController

  try {
    h.preferences.saveMcpPreset('Work', { wiki: 'disabled' })
    openMcpPresets(h.api, controller, h.preferences)
    await h.flush()
    h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update Work?')
    expect(h.captureCharFrame()).toContain('Save the current connection states')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    expect(h.preferences.mcpPresets().Work).toEqual({ wiki: 'disabled' })

    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Delete Work?')
    expect(h.captureCharFrame()).toContain('Delete this shared preset?')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    expect(h.preferences.mcpPresets().Work).toEqual({ wiki: 'disabled' })

    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Delete Work?')
    h.mockInput.pressArrow('down')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Save current')
    expect(h.preferences.mcpPresets()).toEqual({})
    expect(cleared).toEqual(['Work'])
  } finally {
    h.renderer.destroy()
  }
})

test('MCP preview blocks busy and failed refreshes, retries, and applies the latest displayed preset', async () => {
  const h = await harness()
  const [busy, setBusy] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  let isFailRefresh = false
  const calls: unknown[] = []
  const target = { key: 'repo', scope: '/repo', routing: { directory: '/repo' } }
  const controller = {
    target: () => target,
    list: () => [
      { name: 'on', status: 'connected' },
      { name: 'off', status: 'disabled' },
    ],
    mutating: busy,
    persist: () => true,
    state: () => (failed() ? { status: 'error', error: { message: 'offline' } } : { status: 'ready' }),
    refresh: async () => {
      setFailed(isFailRefresh)

      if (isFailRefresh) throw new Error('offline')

      return []
    },
    applyPreset: async (name: string, states: unknown, current: unknown) => {
      calls.push({ name, states, current })
    },
  } as unknown as McpController

  try {
    h.preferences.saveMcpPreset('Work', { on: 'disabled', off: 'enabled', missing: 'enabled' })
    openMcpPresets(h.api, controller, h.preferences)
    await h.flush()
    h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('MCP preview: Work')
    expect(h.captureCharFrame()).toContain('1 connect')
    expect(h.captureCharFrame()).toContain('1 disconnect')
    expect(h.captureCharFrame()).toContain('1 skipped')
    expect(h.captureCharFrame()).toContain('CONNECT')
    expect(h.captureCharFrame()).toContain('DISCONNECT')
    expect(h.captureCharFrame()).toContain('SKIPPED')
    expect(h.captureCharFrame()).toContain('Not configured on this server')
    expect(calls).toEqual([])
    setBusy(true)
    await h.flush()
    h.mockInput.pressEnter()
    expect(calls).toEqual([])
    setBusy(false)
    isFailRefresh = true
    h.mockInput.pressKey('r', { ctrl: true })
    await h.flush()
    expect(h.captureCharFrame()).toContain('offline')
    h.mockInput.pressEnter()
    expect(calls).toEqual([])
    isFailRefresh = false
    h.mockInput.pressKey('r', { ctrl: true })
    await h.flush()
    expect(h.captureCharFrame()).not.toContain('offline')
    await h.escape()
    expect(h.captureCharFrame()).toContain('Preview & apply')
    h.mockInput.pressEnter()
    await h.flush()
    h.preferences.updateMcpPreset('Work', { off: 'enabled' })
    await h.flush()
    expect(h.captureCharFrame()).toContain('1 connect')
    expect(h.captureCharFrame()).toContain('1 unchanged')
    expect(h.captureCharFrame()).toContain('0 skipped')
    const lines = h.captureCharFrame().split('\n')
    const row = lines.findIndex((line) => line.includes(' Apply'))

    await h.mockMouse.click(lines[row].indexOf('Apply'), row)
    await h.flush()
    expect(calls).toEqual([{ name: 'Work', states: { off: 'enabled' }, current: target }])
    expect(h.modal()).toBeUndefined()
  } finally {
    h.renderer.destroy()
  }
})

test('changing MCP workspace closes the preset menu and its preview without applying', async () => {
  const h = await harness()
  const [key, setKey] = createSignal('one')
  let applied = 0
  const controller = {
    target: () => ({ key: key(), scope: key(), routing: { directory: key() } }),
    list: () => [{ name: 'wiki', status: 'disabled' }],
    state: () => ({ status: 'ready' }),
    mutating: () => false,
    persist: () => false,
    refresh: async () => [],
    applyPreset: async () => {
      applied++
    },
  } as unknown as McpController

  try {
    h.preferences.saveMcpPreset('Work', { wiki: 'enabled' })
    openMcpPresets(h.api, controller, h.preferences)
    await h.flush()
    h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('MCP preview: Work')
    setKey('two')
    await h.flush()
    expect(h.modal()).toBeUndefined()
    expect(applied).toBe(0)
    expect(h.layers()).toBe(1)
  } finally {
    h.renderer.destroy()
  }
})
