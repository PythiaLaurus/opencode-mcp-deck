import { VersionControl } from './version-control'

import type { UpdateProgress } from '../../../entities/mcp-deck-release/model'
import type { VersionStatus } from '../model/version-status'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function VersionSummary(props: {
  api: TuiPluginApi
  mcpDeckVersion: string
  status: VersionStatus
  onOpenCodeUpdate: (target: string) => void
  onMcpDeckUpdate: (target: string) => void
  mcpDeckProgress?: UpdateProgress
  openCodeProgress?: UpdateProgress
}) {
  return (
    <box flexDirection={props.mcpDeckProgress || props.openCodeProgress ? 'column' : 'row'}>
      <VersionControl
        api={props.api}
        label="OpenCode"
        version={props.api.app.version}
        update={props.status.openCodeUpdate()}
        onUpdate={props.onOpenCodeUpdate}
        progress={props.openCodeProgress}
      />
      {props.mcpDeckProgress || props.openCodeProgress ? null : <text fg={props.api.theme.current.textMuted}> | </text>}
      <VersionControl
        api={props.api}
        label="MCP Deck"
        version={props.mcpDeckVersion}
        update={props.status.mcpDeckUpdate()}
        onUpdate={props.onMcpDeckUpdate}
        progress={props.mcpDeckProgress}
      />
    </box>
  )
}
