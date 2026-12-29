/** @jsxImportSource @opentui/solid */
import { onCleanup } from 'solid-js'

import { createMcpController } from '../entities/mcp'
import { createPreferencesController, createPreferencesStore } from '../entities/preferences'
import { openMcpSettings } from '../features/sidebar-settings'
import {
  McpPersistence,
  McpSection,
  PreferencesPersistence,
  SidebarFocusBinding,
  createSidebarInteraction,
} from '../pages/session-sidebar'
import { useSidebarItem } from '../pages/session-sidebar/ui/sidebar-item'
import { PLUGIN_ID, pluginConfig } from '../shared/config'
import { locationTargetKey } from '../shared/lib/location'
import { IconProvider, SelectionBox } from '../shared/ui'

import { loadConfiguredDefaults, readProjectSettings } from './configured-defaults'
import { createOpenCodeV2Api } from './opencode-v2/adapter'
import { createV2McpSource } from './opencode-v2/mcp-source'

import type { TuiPlugin, TuiPluginModule } from '@opencode-ai/plugin/tui'
import type { Plugin as OpenCodeV2Plugin } from '@opencode/plugin/tui'
import type { BoxRenderable } from '@opentui/core'

async function setupMcp(
  api: Parameters<TuiPlugin>[0],
  options: Parameters<TuiPlugin>[1],
  readProject: () => Promise<string | undefined>,
  host?: OpenCodeV2Plugin.Context,
) {
  const configured = await loadConfiguredDefaults(api, options, readProject)

  configured.layout = { ...configured.layout, expanded: { mcp: true, ...configured.layout?.expanded } }
  const preferences = createPreferencesController(
    api,
    pluginConfig(undefined),
    createPreferencesStore(api.state.path.state),
    configured,
  )
  const mcp = createMcpController(
    api,
    preferences.persistMcp,
    preferences,
    host && createV2McpSource(host),
    host ? (action) => typeof host.client.experimental?.mcp?.[action] === 'function' : undefined,
  )
  const settings = () => openMcpSettings(api, preferences, mcp)
  const interaction = createSidebarInteraction(
    api,
    () =>
      api.ui.toast({
        title: 'MCP navigation',
        message: 'Arrow keys to navigate, Enter to activate, Esc to return.',
        variant: 'info',
      }),
    ['mcp'],
  )

  api.lifecycle.onDispose(() => preferences.flush())
  api.lifecycle.onDispose(() => mcp.dispose())
  api.lifecycle.onDispose(() => interaction.dispose())

  if (host) {
    api.lifecycle.onDispose(
      host.data.on('session.deleted', (event) => {
        const directory = event.location?.directory

        if (!directory) return

        const workspace =
          event.location?.workspaceID ??
          (host.location?.directory === directory ? host.location.workspaceID : undefined)
        const key = locationTargetKey(directory, workspace)

        if (
          host.data.session.list().some((session) => {
            if (session.id === event.durable.aggregateID) return false

            const location = session.location as { directory: string; workspaceID?: string }
            const sessionWorkspace =
              location.workspaceID ??
              (host.location?.directory === location.directory ? host.location.workspaceID : undefined)

            return locationTargetKey(location.directory, sessionWorkspace) === key
          })
        )
          return

        mcp.releaseTarget(key)
      }),
    )
    api.lifecycle.onDispose(
      host.data.on('mcp.status.changed', () => {
        mcp.reconcilePreset()
      }),
    )
  } else {
    api.lifecycle.onDispose(
      api.event.on('mcp.tools.changed', () => {
        void mcp.refresh().catch(() => {})
      }),
    )
  }

  api.lifecycle.onDispose(
    api.event.on('server.connected', () => {
      if (api.state.ready && api.kv.ready && api.route.current.name === 'session') void mcp.reconnect().catch(() => {})
    }),
  )
  api.lifecycle.onDispose(
    api.keymap.registerLayer({
      mode: 'base',
      commands: [
        {
          name: `${PLUGIN_ID}.settings`,
          title: 'MCP Deck settings',
          category: 'MCP Deck',
          namespace: 'palette',
          run: settings,
        },
      ],
      bindings: [{ key: { name: ',', ctrl: true }, cmd: `${PLUGIN_ID}.settings` }],
    }),
  )

  function Content() {
    onCleanup(() => interaction.setContentRoot(undefined))
    const settingsButton = useSidebarItem(
      api,
      interaction,
      {
        id: `${PLUGIN_ID}.sidebar.settings`,
        position: { section: 0, row: 0, column: 0 },
        activate: settings,
      },
      () => api.theme.current.accent,
      'control',
    )

    return (
      <IconProvider style={preferences.iconStyle} multilineCorners={preferences.cornerFont}>
        <box
          ref={(node: BoxRenderable) => interaction.setContentRoot(node)}
          id={`${PLUGIN_ID}.root`}
          focusable
          gap={1}
          on:focused={interaction.syncFocus}
          on:blurred={interaction.syncFocus}
        >
          <box flexDirection="row" justifyContent="space-between">
            <text fg={api.theme.current.textMuted}>MCP Deck</text>
            <SelectionBox
              ref={(node: BoxRenderable) => settingsButton.ref(node)}
              id={`${PLUGIN_ID}.sidebar.settings`}
              backgroundColor={settingsButton.backgroundColor()}
              onMouseOver={settingsButton.onMouseOver}
              onMouseOut={settingsButton.onMouseOut}
              onMouseUp={(event) => {
                event.stopPropagation()
                settingsButton.activate(event)
              }}
            >
              <text fg={settingsButton.foregroundColor()}>Settings</text>
            </SelectionBox>
          </box>
          <McpSection
            api={api}
            controller={mcp}
            preferences={preferences}
            interaction={interaction}
            navigationSection={1}
          />
        </box>
      </IconProvider>
    )
  }

  api.slots.register({
    order: 100,
    slots: {
      app: () => (
        <IconProvider style={preferences.iconStyle} multilineCorners={preferences.cornerFont}>
          <PreferencesPersistence api={api} controller={preferences} />
          <McpPersistence api={api} controller={mcp} />
          <SidebarFocusBinding api={api} preferences={preferences} interaction={interaction} />
        </IconProvider>
      ),
      sidebar_content: () => <Content />,
    },
  })
}

export const setupOpenCodeV1: TuiPlugin = async (api, options) => {
  await setupMcp(api, options, () => {
    const directory = api.state.path.worktree

    if (!api.client?.file?.read || !directory) return Promise.resolve(undefined)

    return readProjectSettings(async (path) => {
      const result = await api.client.file.read({ directory, path })

      if (result.error) {
        if (result.response.status === 404) return

        throw result.error
      }

      return result.data?.type === 'text' ? result.data.content : undefined
    })
  })
}

export const setupOpenCodeV2: OpenCodeV2Plugin.Definition['setup'] = async (context) => {
  const adapter = createOpenCodeV2Api(context)

  try {
    await setupMcp(
      adapter.api,
      context.options as never,
      () =>
        readProjectSettings(async (path) => {
          if (!context.client.file?.read) return

          return new TextDecoder().decode(await context.client.file.read({ location: context.location, path }))
        }),
      context,
    )
  } catch (error) {
    await adapter.dispose()
    throw error
  }

  return () => adapter.dispose()
}

const plugin: TuiPluginModule & OpenCodeV2Plugin.Definition & { id: string } = {
  id: PLUGIN_ID,
  tui: setupOpenCodeV1,
  setup: setupOpenCodeV2,
}

export default plugin
