import { For, Show, createSignal, untrack } from 'solid-js'

import { GuiSettingsHeaderActions, createSettingsAction } from '../../features/sidebar-settings/gui'
import { GuiGroupControl, GuiSettingsSurface } from '../../shared/ui/gui'

import { createGuiPresetManagement } from './preset-management'

import type { PreferencesController } from '../../entities/preferences/model'
import type { McpGuiRuntime } from './mcp-registry'
import type { Context } from '@opencode/plugin/gui'

export function McpSettings(props: {
  context: Context
  preferences: PreferencesController
  runtime(): McpGuiRuntime | undefined
  browsePresets(): void
}) {
  const context = untrack(() => props.context)
  const preferences = untrack(() => props.preferences)
  const { SettingsLayout, SettingsSection, SettingsRow, Button, Switch, TextInput } = context.ui
  const action = createSettingsAction()
  const [name, setName] = createSignal('')
  const groups = () => [...new Set(Object.values(preferences.mcpServerGroups()))].sort()
  const servers = () =>
    [
      ...new Set([
        ...(props
          .runtime()
          ?.catalogs.mcp.list()
          .map((item) => item.name) ?? []),
        ...Object.keys(preferences.mcpServerGroups()),
      ]),
    ].sort()
  const manage = createGuiPresetManagement(context, preferences, { active: () => props.runtime() })

  async function savePreset() {
    const mcp = props.runtime()?.catalogs.mcp

    if (!mcp || mcp.mutating() || mcp.state().status !== 'ready') throw new Error('Refresh MCP before saving a preset.')

    preferences.saveMcpPreset(name(), mcp.capturePreset())
    await preferences.flush()
    setName('')
  }
  async function clearStates() {
    if (
      !(await context.dialogs.confirm({
        title: 'Clear remembered MCP states?',
        description: 'Forget desired states for this scope. Existing connections are unchanged.',
        confirm: 'Clear',
        cancel: 'Cancel',
        danger: true,
      }))
    )
      return

    const scope = preferences.selectedScopeKey()

    if (context.signal.aborted || scope !== preferences.selectedScopeKey()) throw new Error('Preference scope changed.')

    preferences.resetMcpStates()
    await preferences.flush()
  }

  return (
    <SettingsLayout
      title="Navigator"
      description="MCP management settings."
      actions={
        <Show when={preferences.ready()}>
          <GuiSettingsHeaderActions ui={context.ui} preferences={preferences} scoped action={action} />
        </Show>
      }
    >
      <GuiSettingsSurface>
        <Show when={preferences.ready()} fallback={<p role="status">Loading MCP preferences…</p>}>
          <Show when={action.status()}>
            <p role="status">{action.status()}</p>
          </Show>
          <SettingsSection title="MCP groups" footer="Assignments are user-wide and retained when servers are absent.">
            <For each={servers()} fallback={<SettingsRow title="No MCP servers loaded" />}>
              {(server) => (
                <SettingsRow title={server}>
                  <GuiGroupControl
                    ui={context.ui}
                    label={server}
                    groups={groups()}
                    value={preferences.mcpServerGroups()[server]}
                    save={(group) => preferences.setMcpServerGroup(server, group)}
                  />
                </SettingsRow>
              )}
            </For>
          </SettingsSection>
          <SettingsSection title="Connection preferences">
            <SettingsRow title="Remember MCP states" description="Remember desired connections for this scope.">
              <Switch
                label="Remember MCP states"
                hideLabel
                checked={preferences.selectedPersistMcp()}
                onChange={preferences.toggleMcpPersistence}
              />
            </SettingsRow>
            <SettingsRow title="MCP item limit" description="0 shows every matching server.">
              <Button
                onClick={() =>
                  void action.run(async () => {
                    const scope = preferences.selectedScopeKey()
                    const value = await context.dialogs.prompt({
                      title: 'MCP item limit',
                      value: String(preferences.selectedSectionItemLimit('mcp')),
                      submit: 'Save',
                    })

                    if (value === undefined) return

                    if (context.signal.aborted || scope !== preferences.selectedScopeKey())
                      throw new Error('Preference scope changed.')

                    if (!/^\d+$/.test(value.trim())) throw new Error('Enter a non-negative whole number.')

                    preferences.setSectionItemLimit('mcp', Number(value))
                    await preferences.flush()
                  }, 'Item limit saved.')
                }
              >
                {preferences.selectedSectionItemLimit('mcp') || 'All'}
              </Button>
            </SettingsRow>
            <SettingsRow title="Remembered MCP states">
              <Button disabled={action.busy()} onClick={() => void action.run(clearStates, 'Preferences refreshed.')}>
                Clear remembered states
              </Button>
            </SettingsRow>
          </SettingsSection>
          <SettingsSection title="MCP presets">
            <SettingsRow title="Save current MCP states">
              <div style={{ display: 'flex', gap: '8px', 'align-items': 'center', 'flex-wrap': 'wrap' }}>
                <TextInput label="Preset name" value={name()} onInput={setName} />
                <Button
                  disabled={!name().trim() || action.busy()}
                  onClick={() => void action.run(savePreset, 'MCP preset saved.')}
                >
                  Save MCP preset
                </Button>
              </div>
            </SettingsRow>
            <SettingsRow title="Preview and apply MCP presets">
              <Button onClick={props.browsePresets}>Browse MCP presets</Button>
            </SettingsRow>
            <For each={Object.keys(preferences.mcpPresets()).sort()}>
              {(preset) => (
                <SettingsRow title={preset}>
                  <div style={{ display: 'flex', gap: '8px', 'flex-wrap': 'wrap' }}>
                    <Button size="small" onClick={() => void manage('mcp', preset, 'rename')}>
                      Rename
                    </Button>
                    <Button size="small" onClick={() => void manage('mcp', preset, 'update')}>
                      Update
                    </Button>
                    <Button size="small" onClick={() => void manage('mcp', preset, 'delete')}>
                      Delete
                    </Button>
                  </div>
                </SettingsRow>
              )}
            </For>
          </SettingsSection>
          <SettingsSection title="About">
            <SettingsRow
              title={`Navigator ${__NAVIGATOR_VERSION__}`}
              description="MCP-only fork; installed revision is pinned."
            />
          </SettingsSection>
        </Show>
      </GuiSettingsSurface>
    </SettingsLayout>
  )
}
