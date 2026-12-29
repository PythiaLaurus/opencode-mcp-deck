import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { DialogNavigation } from '../../../shared/ui'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function promptMcpPreset(input: {
  api: TuiPluginApi
  controller: McpController
  preferences: PreferencesController
  dialogs: DialogNavigation
  notify: (message: string) => void
  value?: string
  renameFrom?: string
}) {
  const { api, controller, preferences, dialogs, notify, renameFrom, value = '' } = input

  dialogs.prompt({
    title: renameFrom ? 'Rename MCP preset' : 'Save MCP preset',
    description: () => (
      <text fg={api.theme.current.textMuted}>
        {renameFrom ? 'Rename this shared preset.' : 'Save the current enabled and disabled servers.'}
      </text>
    ),
    placeholder: 'Preset name',
    value,
    onConfirm(content) {
      const name = renameFrom
        ? preferences.renameMcpPreset(renameFrom, content)
        : preferences.saveMcpPreset(content, controller.capturePreset())

      if (renameFrom) controller.renameSelectedPreset(renameFrom)

      notify(renameFrom ? `Renamed to ${name}` : `Saved ${name}`)
      dialogs.back()

      if (renameFrom) dialogs.back()
    },
  })
}
