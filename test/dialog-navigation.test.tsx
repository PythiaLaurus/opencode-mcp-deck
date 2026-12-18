/** @jsxImportSource @opentui/solid */
import { createDefaultOpenTuiKeymap } from '@opentui/keymap/opentui'
import { testRender, useRenderer } from '@opentui/solid'
import { expect, test } from 'bun:test'
import { type JSX, Show, createSignal } from 'solid-js'

import { pluginConfig } from '../src/config'
import { type PreferencesController, createPreferencesController } from '../src/controllers/preferences'
import { createDialogStack, useDialogState, useDialogs } from '../src/dialogs/context'
import { openMcpPresets } from '../src/dialogs/mcp-presets'
import { openSettings } from '../src/dialogs/settings'
import { emptyPreferencesDocument } from '../src/preferences-schema'
import { applyPreferencesUpdate } from '../src/preferences-store'

import type { McpController } from '../src/controllers/mcp'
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

async function waitForDialog(h: Awaited<ReturnType<typeof harness>>, label: string) {
  for (let attempt = 0; attempt < 30; attempt++) {
    await h.flush()

    if (h.captureCharFrame().includes(label)) return

    await Bun.sleep(5)
  }

  expect(h.captureCharFrame(), JSON.stringify(h.toasts)).toContain(label)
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

test('settings preserve their tab through nested preset actions, rename cancellation and prompt validation', async () => {
  const h = await harness()
  const chooseRename = async () => {
    const lines = h.captureCharFrame().split('\n')
    const row = lines.findIndex((line) => line.includes('Rename'))

    await h.mockMouse.click(lines[row].indexOf('Rename'), row)
  }

  try {
    h.preferences.saveLayoutPreset('Work')
    openSettings(h.api, h.preferences, 'preset:custom:Work')
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await waitForDialog(h, 'Update from current')
    expect(h.captureCharFrame()).toContain('Update from current')
    await chooseRename()
    await h.flush()
    expect(h.prompt().title).toBe('Rename layout preset')
    h.prompt().onCancel?.()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Update from current')
    await h.mockMouse.moveTo(99, 39)
    h.mockInput.pressEnter()
    await h.flush()
    h.prompt().onConfirm?.('')
    await h.flush()
    expect(h.captureCharFrame()).toContain('Rename layout preset')
    await h.escape()
    expect(h.captureCharFrame()).toContain('Work')
    await h.escape()
    expect(h.captureCharFrame()).toContain('Save as…')
    expect(h.size()).toBe('xlarge')
    h.mockInput.pressEnter()
    await waitForDialog(h, 'Update from current')
    expect(h.captureCharFrame()).toContain('Update from current')
    await h.escape()
    await h.escape()
    expect(h.modal()).toBeUndefined()
    expect(h.layers()).toBe(1)
  } finally {
    h.renderer.destroy()
  }
})

test('portable settings preview skipped fields and apply only after confirmation', async () => {
  const h = await harness()

  try {
    openSettings(h.api, h.preferences, 'import_settings')
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    for (let attempt = 0; attempt < 20 && !h.prompt(); attempt++) {
      await Bun.sleep(5)
      await h.flush()
    }
    expect(h.prompt().title).toBe('Import portable settings')
    h.prompt().onConfirm?.(
      JSON.stringify({
        format: 'opencode-mcp-deck/settings',
        version: 1,
        layout: { sections: { todo: false }, expanded: { mcp: true } },
        mcp: { wiki: 'disabled' },
        future: true,
      }),
    )
    await h.flush()
    const preview = h.captureCharFrame()

    expect(preview).toContain('Settings import preview')
    expect(preview).toContain('Layout · CHANGED')
    expect(preview).toContain('Unsupported field · SKIPPED')
    expect(preview).toContain('/future')
    expect(h.preferences.selectedSections().todo).toBe(true)
    for (let index = 0; index < 3; index++) h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await Promise.resolve()
    await h.flush()
    expect(h.preferences.selectedSections().todo).toBe(false)
    expect(h.preferences.desiredMcpState('global', 'wiki')).toBe('disabled')
    expect(h.captureCharFrame()).toContain('MCP Deck settings')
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

test('layout presets are previewed without mutation and only applied after confirmation', async () => {
  const h = await harness()

  try {
    h.preferences.toggleSelectedSection('mcp')
    h.preferences.saveLayoutPreset('Focus')
    h.preferences.toggleSelectedSection('mcp')
    openSettings(h.api, h.preferences, 'preset:custom:Focus')
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.captureCharFrame()).toContain('Layout preview: Focus')
    expect(h.captureCharFrame()).toContain('visible -> hidden')
    expect(h.captureCharFrame()).toContain('CHANGED')
    expect(h.captureCharFrame()).toContain('UNCHANGED')
    expect(h.preferences.selectedSections().mcp).toBe(true)
    await h.escape()
    expect(h.captureCharFrame()).toContain('Preview & apply')
    expect(h.preferences.selectedSections().mcp).toBe(true)
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.preferences.selectedSections().mcp).toBe(false)
    expect(h.captureCharFrame()).toContain('MCP Deck settings')
    expect(h.size()).toBe('xlarge')
  } finally {
    h.renderer.destroy()
  }
})

test('workspace profiles preview and apply linked layout and MCP presets together', async () => {
  const h = await harness()
  const calls: string[] = []
  const target = { key: 'repo', scope: '/repo', routing: { directory: '/repo' } }
  const controller = {
    target: () => target,
    list: () => [{ name: 'wiki', status: 'disabled' }],
    state: () => ({ status: 'ready' }),
    mutating: () => false,
    persist: () => false,
    refresh: async () => [],
    applyPreset: async (name: string) => {
      calls.push(name)
    },
  } as unknown as McpController

  try {
    h.preferences.toggleSelectedSection('mcp')
    h.preferences.saveLayoutPreset('Focus')
    h.preferences.toggleSelectedSection('mcp')
    h.preferences.saveMcpPreset('Work', { wiki: 'enabled' })
    h.preferences.linkWorkspaceProfile('Focus', 'Work')
    openSettings(h.api, h.preferences, 'preset:custom:Focus', controller)
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    const frame = h.captureCharFrame()

    expect(frame).toContain('Workspace profile: Focus')
    expect(frame).toContain('visible -> hidden')
    expect(h.preferences.selectedSections().mcp).toBe(true)
    expect(calls).toEqual([])
    for (let index = 0; index < 12; index++) h.mockInput.pressArrow('down')
    await h.flush()
    expect(h.captureCharFrame()).toContain('CONNECT')
    await h.escape()
    expect(h.captureCharFrame()).toContain('profile · Work')
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.preferences.selectedSections().mcp).toBe(false)
    expect(calls).toEqual(['Work'])
    expect(h.modal()).toBeUndefined()
  } finally {
    h.renderer.destroy()
  }
})

test('layout preset actions link and unlink an MCP preset through the profile prompt', async () => {
  const h = await harness()
  const controller = { target: () => ({ key: 'repo' }) } as McpController

  try {
    h.preferences.saveLayoutPreset('Focus')
    h.preferences.saveMcpPreset('Work', { wiki: 'enabled' })
    openSettings(h.api, h.preferences, 'preset:custom:Focus', controller)
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    for (let index = 0; index < 3; index++) h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.prompt().title).toBe('Link MCP · Focus')
    h.prompt().onConfirm?.('Work')
    await h.flush()
    expect(h.preferences.workspaceProfiles()).toEqual({ Focus: 'Work' })
    expect(h.captureCharFrame()).toContain('profile · Work')
    h.mockInput.pressEnter()
    await h.flush()
    for (let index = 0; index < 3; index++) h.mockInput.pressArrow('down')
    h.mockInput.pressEnter()
    await h.flush()
    h.prompt().onConfirm?.('')
    expect(h.preferences.workspaceProfiles()).toEqual({})
  } finally {
    h.renderer.destroy()
  }
})

test('preset preview keeps its actions visible in a 24-row terminal', async () => {
  const h = await harness(24)

  try {
    h.preferences.saveLayoutPreset('Focus')
    openSettings(h.api, h.preferences, 'preset:custom:Focus')
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    const frame = h.captureCharFrame()
    const titleRow = frame.split('\n').findIndex((line) => line.includes('Layout preview: Focus'))

    expect(frame).toContain('Cancel')
    expect(frame).toContain('Apply')
    expect(titleRow).toBeGreaterThanOrEqual(0)
    expect(titleRow).toBeLessThanOrEqual(4)
  } finally {
    h.renderer.destroy()
  }
})

test('layout preview disables a removed preset and closes when its preference scope changes', async () => {
  const h = await harness()

  async function open() {
    openSettings(h.api, h.preferences, 'preset:custom:Focus')
    await waitForDialog(h, 'MCP Deck settings')
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
    h.mockInput.pressEnter()
    await h.flush()
  }
  try {
    h.preferences.saveLayoutPreset('Focus')
    await open()
    h.preferences.deleteLayoutPreset('Focus')
    await h.flush()
    expect(h.captureCharFrame()).toContain('Preset no longer exists')
    h.mockInput.pressEnter()
    await h.flush()
    expect(h.modal()).toBeDefined()
    await h.escape()
    await h.escape()
    await h.escape()
    h.preferences.saveLayoutPreset('Focus')
    await open()
    h.preferences.setActiveScope('/repo')
    h.preferences.setPreferenceScope('worktree')
    await h.flush()
    expect(h.modal()).toBeUndefined()
    expect(h.layers()).toBe(1)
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
