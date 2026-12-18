import { SelectionMenu, createDialogStack } from '../../../shared/ui'

import { McpGroupsDialog } from './mcp-groups-dialog'
import { openMcpPresets } from './mcp-presets-dialog'

import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function openMcpSettings(api: TuiPluginApi, preferences: PreferencesController, mcp: McpController) {
  const dialogs = createDialogStack(api, preferences.lspIconStyle, () => true, preferences.cornerFont)

  dialogs.open(
    () => (
      <SelectionMenu
        api={api}
        title="MCP Deck · MCP settings"
        options={[
          { title: 'MCP groups', value: 'groups', description: 'Choose a group for each MCP server' },
          { title: 'MCP presets', value: 'presets', description: 'Save, manage and apply connection presets' },
          { title: 'Preference scope', value: 'scope', description: preferences.preferenceScopeLabel() },
          {
            title: 'Remember MCP states',
            value: 'persist',
            description: preferences.selectedPersistMcp() ? 'On' : 'Off',
          },
          {
            title: 'MCP item limit',
            value: 'limit',
            description: String(preferences.selectedSectionItemLimit('mcp') || 'All'),
          },
          { title: 'Reload preferences', value: 'reload', description: 'Read saved changes from other clients' },
          { title: 'Clear remembered MCP states', value: 'clear', description: 'Current connections stay unchanged' },
          {
            title: 'About MCP Deck',
            value: 'version',
            description: __MCP_DECK_VERSION__,
          },
        ]}
        onSelect={({ value }) => {
          switch (value) {
            case 'groups': {
              dialogs.open(() => <McpGroupsDialog api={api} preferences={preferences} mcp={mcp} />)

              break
            }

            case 'presets': {
              dialogs.close()
              openMcpPresets(api, mcp, preferences)

              break
            }

            case 'scope': {
              dialogs.open(() => (
                <SelectionMenu
                  api={api}
                  title="Preferences scope"
                  options={[
                    {
                      title: `${preferences.preferenceScope() === 'global' ? '✓' : ' '} Global`,
                      value: 'global',
                      description: 'All folders',
                    },
                    ...(preferences.canUseWorktreeScope()
                      ? [
                          {
                            title: `${preferences.preferenceScope() === 'worktree' ? '✓' : ' '} This folder`,
                            value: 'worktree',
                            description: preferences.preferenceScopeLabel(),
                          },
                        ]
                      : []),
                  ]}
                  onSelect={(option) => {
                    preferences.setPreferenceScope(option.value === 'worktree' ? 'worktree' : 'global')
                    dialogs.back()
                  }}
                />
              ))

              break
            }

            case 'persist': {
              preferences.toggleMcpPersistence()

              break
            }

            case 'limit': {
              dialogs.prompt({
                title: 'MCP item limit',
                value: String(preferences.selectedSectionItemLimit('mcp')),
                onConfirm(input) {
                  if (!/^\d+$/.test(input.trim())) throw new Error('Enter a non-negative whole number (0 for All)')

                  preferences.setSectionItemLimit('mcp', Number(input))
                  dialogs.back()
                },
              })

              break
            }

            case 'reload': {
              void preferences
                .reloadFromFile()
                .catch((error) => api.ui.toast({ variant: 'error', title: 'MCP preferences', message: String(error) }))

              break
            }

            case 'clear': {
              const scope = preferences.selectedScopeKey()

              dialogs.open(() => (
                <SelectionMenu
                  api={api}
                  title="Forget remembered MCP states?"
                  options={[
                    { title: 'Cancel', value: 'cancel', description: 'Keep remembered states' },
                    { title: 'Clear', value: 'clear', description: 'Connections stay unchanged' },
                  ]}
                  onSelect={(option) => {
                    if (option.value === 'clear' && scope === preferences.selectedScopeKey())
                      preferences.resetMcpStates()

                    dialogs.back()
                  }}
                />
              ))
              break
            }
          }
        }}
      />
    ),
    'large',
  )
}
