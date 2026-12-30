import { For, Show } from 'solid-js'

import { mcpToggleAction } from '../../../entities/mcp'
import { PLUGIN_ID } from '../../../shared/config'

import { McpBulkControls } from './mcp-bulk-controls'
import { McpGroupHeader } from './mcp-group-header'
import { McpRow } from './mcp-row'
import { SectionRequestBody } from './request-body'
import { SectionFilter } from './section-filter'
import { SidebarRowList } from './sidebar-row-list'

import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { createMcpSectionModel } from '../model/mcp-section-model'
import type { SidebarInteraction } from '../model/sidebar-interaction'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function McpSectionContent(props: {
  api: TuiPluginApi
  interaction?: SidebarInteraction
  controller: McpController
  preferences: PreferencesController
  navigationSection: number
  query: string
  onQuery: (value: string) => void
  model: ReturnType<typeof createMcpSectionModel>
}) {
  const model = props.model

  return (
    <SectionRequestBody
      api={props.api}
      interaction={props.interaction}
      id={`${PLUGIN_ID}.retry.mcp`}
      position={{ section: props.navigationSection, row: 1, column: 0 }}
      state={model.state()}
      hasItems={model.list().length > 0}
      empty="No MCP servers"
      loading="Loading MCP servers…"
      onRetry={() => void props.controller.retry(model.target()).catch(() => {})}
    >
      <box>
        <Show when={!model.canChange('connect') || !model.canChange('disconnect')}>
          <text fg={props.api.theme.current.textMuted} wrapMode="word">
            Some MCP connection actions are not supported here.
          </text>
        </Show>
        <McpBulkControls
          api={props.api}
          interaction={props.interaction}
          controller={props.controller}
          navigationSection={props.navigationSection}
          model={model}
        />
        <SectionFilter
          api={props.api}
          interaction={props.interaction}
          id={`${PLUGIN_ID}.filter.mcp`}
          position={{ section: props.navigationSection, row: 4, column: 0 }}
          query={props.query}
          placeholder="Filter MCP..."
          onInput={props.onQuery}
        />
        <Show
          when={model.filtered().length > 0}
          fallback={<text fg={props.api.theme.current.textMuted}>No matching MCP servers</text>}
        >
          <SidebarRowList
            api={props.api}
            interaction={props.interaction}
            grouped={model.grouped}
            density={props.preferences.rowDensity?.() ?? 'compact'}
          >
            <For each={model.filteredNames()}>
              {(name, index) => {
                const current = () => model.itemByName(name)

                return (
                  <Show when={current()}>
                    {(item) => (
                      <box gap={props.preferences.rowDensity?.() === 'comfortable' ? 1 : 0}>
                        <Show
                          when={
                            model.grouped() &&
                            (index() === 0 || model.filtered()[index() - 1]?.bucket !== item().bucket)
                              ? item().bucket
                              : undefined
                          }
                          keyed
                        >
                          {(bucket) => (
                            <McpGroupHeader
                              api={props.api}
                              interaction={props.interaction}
                              bucket={bucket}
                              count={model.groupNames(bucket).length}
                              status={model.groupStatus(bucket)}
                              disabled={model.bulkRunning() || model.mutationRunning() || !model.canChangeGroup(bucket)}
                              marginTop={index() > 0 ? 1 : 0}
                              position={{ section: props.navigationSection, row: 9 + index() * 3, column: 0 }}
                              onToggle={() =>
                                void props.controller.toggleGroup(bucket, model.groupNames(bucket), model.target())
                              }
                            />
                          )}
                        </Show>
                        <McpRow
                          item={item()}
                          position={{ section: props.navigationSection, row: 10 + index() * 3, column: 0 }}
                          state={props.controller.serverState(name, model.target())}
                          disabled={model.bulkRunning() || !model.canChange(mcpToggleAction(item().status))}
                          onToggle={() => void props.controller.toggle(name).catch(() => {})}
                          onRetry={() => void props.controller.retryServer(name, model.target())?.catch(() => {})}
                          favorite={model.favorites().has(name)}
                          favoriteDisabled={props.preferences.ready?.() === false}
                          separator={
                            !model.grouped() &&
                            index() > 0 &&
                            model.favorites().has(model.filtered()[index() - 1].name) &&
                            !model.favorites().has(name)
                          }
                          onToggleFavorite={() => props.preferences.toggleFavoriteMcpServer?.(name)}
                        />
                      </box>
                    )}
                  </Show>
                )
              }}
            </For>
          </SidebarRowList>
        </Show>
      </box>
    </SectionRequestBody>
  )
}
