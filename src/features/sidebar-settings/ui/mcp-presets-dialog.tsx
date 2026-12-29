import { SelectionMenu, createDialogStack } from '../../../shared/ui'

import { McpPresetActionsMenu } from './mcp-preset-actions-menu'
import { McpPresetPreview } from './mcp-preset-preview'
import { promptMcpPreset } from './mcp-preset-prompt'
import { PresetConfirmMenu } from './preset-confirm-menu'

import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function openMcpPresets(api: TuiPluginApi, controller: McpController, preferences: PreferencesController) {
  const target = controller.target()
  const dialogs = createDialogStack(
    api,
    preferences.iconStyle,
    () => {
      const current = controller.target()

      return current.key === target.key && current.scope === target.scope
    },
    preferences.cornerFont,
  )

  function notify(message: string) {
    api.ui.toast({ variant: 'success', title: 'MCP presets', message, duration: 3000 })
  }

  function prompt(value = '', renameFrom?: string) {
    promptMcpPreset({ api, controller, preferences, dialogs, notify, value, renameFrom })
  }

  function confirmUpdate(name: string) {
    dialogs.open(() => (
      <PresetConfirmMenu
        api={api}
        title={`Update ${name}?`}
        description="Save the current connection states into this shared preset. Connections will not change."
        confirmLabel="Update preset"
        confirmDescription="Replace the saved states with current states"
        confirmIcon="save"
        onCancel={() => dialogs.back()}
        onConfirm={() => {
          try {
            const states = controller.capturePreset()

            if (!preferences.updateMcpPreset(name, states)) throw new Error('MCP preset no longer exists')

            controller.updateSelectedPreset(name)
            notify(`Updated ${name}`)
          } catch (error) {
            api.ui.toast({
              variant: 'error',
              title: 'MCP presets',
              message: error instanceof Error ? error.message : 'Could not update the preset',
              duration: 4000,
            })
          }

          dialogs.back()
          dialogs.back()
        }}
      />
    ))
  }

  function confirmDelete(name: string) {
    dialogs.open(() => (
      <PresetConfirmMenu
        api={api}
        title={`Delete ${name}?`}
        description="Delete this shared preset? This cannot be undone. Current connections will not change."
        confirmLabel="Delete preset"
        confirmDescription="Remove this preset permanently"
        confirmIcon="delete"
        onCancel={() => dialogs.back()}
        onConfirm={() => {
          try {
            if (preferences.deleteMcpPreset(name)) {
              controller.clearSelectedPreset(name)
              notify(`Deleted ${name}`)
            } else {
              api.ui.toast({
                variant: 'warning',
                title: 'MCP presets',
                message: 'MCP preset no longer exists',
                duration: 4000,
              })
            }
          } catch (error) {
            api.ui.toast({
              variant: 'error',
              title: 'MCP presets',
              message: error instanceof Error ? error.message : 'Could not delete the preset',
              duration: 4000,
            })
          }

          dialogs.back()
          dialogs.back()
        }}
      />
    ))
  }

  function actions(name: string) {
    dialogs.open(() => (
      <McpPresetActionsMenu
        api={api}
        name={name}
        onApply={() =>
          dialogs.open(
            () => <McpPresetPreview api={api} controller={controller} preferences={preferences} name={name} />,
            'large',
          )
        }
        onUpdate={() => confirmUpdate(name)}
        onRename={() => prompt(name, name)}
        onDelete={() => confirmDelete(name)}
      />
    ))
  }

  dialogs.open(() => (
    <SelectionMenu
      api={api}
      title="MCP presets"
      options={[
        {
          title: 'Save current',
          value: 'save',
          description: 'Create a preset from the current server states',
          icon: 'save',
        },
        ...Object.entries(preferences.mcpPresets()).map(([name, states]) => ({
          title: name,
          value: `preset:${name}`,
          icon: 'presets' as const,
          description: `${Object.values(states).filter((state) => state === 'enabled').length}/${Object.keys(states).length} enabled`,
        })),
      ]}
      onSelect={(option) => (option.value === 'save' ? prompt() : actions(option.value.slice('preset:'.length)))}
    />
  ))
}

export { SelectionMenu as PresetMenu, SelectionMenu as McpPresetMenu } from '../../../shared/ui'
