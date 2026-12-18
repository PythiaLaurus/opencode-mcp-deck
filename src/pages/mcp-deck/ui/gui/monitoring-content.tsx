import { onMount } from 'solid-js'

import { McpDeckGuiContext } from './context'
import { McpDeckSections } from './sections'
import { McpDeckPinnedToolbar } from './toolbar'

import type { McpDeckGuiServices } from './context'

export function MonitoringContent(
  props: McpDeckGuiServices & {
    scrollTop?: number
    onScroll?(top: number): void
  },
) {
  let body: HTMLDivElement | undefined

  onMount(() => {
    if (body) body.scrollTop = props.scrollTop ?? 0
  })

  return (
    <McpDeckGuiContext.Provider value={props}>
      <div
        ref={(node) => {
          body = node
        }}
        onScroll={(event) => props.onScroll?.(event.currentTarget.scrollTop)}
        data-mcp-deck-content
        style={{ padding: '12px', 'overflow-y': 'auto', 'min-height': '0', flex: '1', 'font-size': '13px' }}
      >
        <McpDeckPinnedToolbar />
        <McpDeckSections />
      </div>
    </McpDeckGuiContext.Provider>
  )
}
