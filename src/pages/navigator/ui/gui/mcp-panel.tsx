import { Show } from 'solid-js'

import { matchingMcpPreset } from '../../../../entities/mcp/model'
import { GuiIconAction } from '../../../../shared/ui/gui'

import { McpGuiContext } from './context'
import { McpSectionBody } from './mcp-section'

import type { McpGuiServices } from './context'

export function McpPanel(
  props: Omit<McpGuiServices, 'runtime'> & {
    runtime?: McpGuiServices['runtime'] & { refresh(force?: boolean): Promise<void> }
    settings(): void
  },
) {
  const Button = props.ui.Button
  const Loader = props.ui.Loader

  return (
    <div
      data-navigator-panel
      style={{ display: 'flex', 'flex-direction': 'column', height: '100%', 'min-height': '0' }}
    >
      <header style={{ padding: '8px 12px', display: 'flex', 'align-items': 'center', gap: '6px' }}>
        <strong style={{ flex: '1' }}>MCP</strong>
        <Show when={props.runtime} keyed>
          {(runtime) => (
            <Button size="small" variant="ghost" onClick={props.onMcpPresets}>
              {matchingMcpPreset(runtime.catalogs.mcp.list(), runtime.catalogs.preferences.mcpPresets()) ?? 'Preset'}
            </Button>
          )}
        </Show>
        <GuiIconAction
          ui={props.ui}
          icon="refresh"
          label="Refresh MCP"
          onClick={() => void props.runtime?.refresh(true).catch(() => {})}
        />
        <GuiIconAction ui={props.ui} icon="settings-gear" label="MCP settings" onClick={props.settings} />
      </header>
      <div style={{ padding: '0 12px 12px', 'overflow-y': 'auto', 'min-height': '0', flex: '1' }}>
        <Show
          when={props.runtime}
          keyed
          fallback={
            <p role="status">
              <Loader size="small" /> Loading MCP…
            </p>
          }
        >
          {(runtime) => (
            <McpGuiContext.Provider
              value={{
                ui: props.ui,
                runtime,
                onMcpInformation: props.onMcpInformation,
                onMcpPresets: props.onMcpPresets,
                onCodeModeRouting: props.onCodeModeRouting,
              }}
            >
              <McpSectionBody />
            </McpGuiContext.Provider>
          )}
        </Show>
      </div>
    </div>
  )
}
