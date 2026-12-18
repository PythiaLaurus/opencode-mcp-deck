import { Command, MenuItem, Panel, SettingsPage } from '@opencode/plugin/gui'
import { createComponent } from 'solid-js'

import { McpPanel } from '../../pages/navigator/gui'

import { createGuiMcpDialogs } from './mcp-dialogs'
import { createMcpGuiRegistry } from './mcp-registry'
import { McpSettings } from './mcp-settings'
import { createGuiPreferences } from './preferences'

import type { Plugin, SessionPanelMenuItem } from '@opencode/plugin/gui'

export const setup: Plugin.Setup = (context) => {
  const preferences = createGuiPreferences(context)
  const registry = createMcpGuiRegistry(context, preferences)
  const dialogs = createGuiMcpDialogs(context, registry.active, preferences)
  const panelKey = `${context.id}:navigator`
  const settingsID = `${context.id}.settings`
  const settings = () => context.layout.settings(settingsID)

  function open() {
    const session = context.sessions.current()

    if (session) context.layout.open(panelKey, session)
  }

  context.add(Command, () => ({
    id: 'open',
    title: 'Open MCP Deck',
    enabled: Boolean(context.sessions.current()),
    run: open,
  }))

  if (MenuItem)
    context.add(MenuItem, (): SessionPanelMenuItem | undefined => {
      const session = context.sessions.current()

      if (!session) return

      return {
        menu: 'session.panel',
        id: 'open',
        title: 'MCP Deck',
        icon: 'mcp',
        keybind: `${context.id}.open`,
        opened: context.layout.state(panelKey, session) !== 'closed',
        run: open,
      }
    })

  context.add(Panel, {
    id: 'navigator',
    region: 'side',
    width: 340,
    mobile: { title: 'MCP Deck', order: 50, kind: 'drawer', icon: 'mcp' },
    list: (input) =>
      input.open.includes('navigator') ? [{ id: 'navigator', title: 'MCP Deck', closable: 'hover' }] : [],
    render: () =>
      createComponent(McpPanel, {
        ui: context.ui,
        get runtime() {
          return registry.active()
        },
        settings,
        onMcpPresets: dialogs.presets,
        onMcpInformation: dialogs.information,
      }),
  })
  context.add(SettingsPage, {
    id: settingsID,
    title: 'MCP Deck',
    icon: 'mcp',
    render: () =>
      createComponent(McpSettings, {
        context,
        preferences,
        runtime: registry.active,
        browsePresets: dialogs.presets,
      }),
  })
  context.add(Command, { id: 'settings', title: 'MCP Deck settings', run: settings })
  context.add(Command, {
    id: 'version',
    title: 'MCP Deck version',
    run: () => {
      context.toast.show({ title: `MCP Deck ${__NAVIGATOR_VERSION__}`, variant: 'default' })
    },
  })
}
