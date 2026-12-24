import { SelectionMenu, useDialogs } from '../../../shared/ui'

import { McpGroupAssignmentDialog } from './mcp-group-assignment-dialog'

import type { McpController } from '../../../entities/mcp'
import type { PreferencesController } from '../../../entities/preferences'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

function isScopedGroupKey(key: string) {
  try {
    const value = JSON.parse(key) as unknown

    return Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === 'string')
  } catch {
    return false
  }
}

export function McpGroupsDialog(props: { api: TuiPluginApi; preferences: PreferencesController; mcp: McpController }) {
  const dialogs = useDialogs(props.api)
  const options = () => {
    const live = new Set(props.mcp.list(props.mcp.target()).map((item) => item.name))
    const assigned = Object.keys(props.preferences.mcpServerGroups?.() ?? {}).filter((key) => !isScopedGroupKey(key))

    return [...new Set([...live, ...assigned])]
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({
        title: name,
        value: name,
        description: [
          props.preferences.mcpServerGroups?.()[name] ?? 'Ungrouped',
          !live.has(name) && 'not in this folder',
        ]
          .filter(Boolean)
          .join(' · '),
      }))
  }

  return (
    <SelectionMenu
      api={props.api}
      title="MCP groups"
      options={options()}
      onSelect={(option) =>
        dialogs.open(() => (
          <McpGroupAssignmentDialog api={props.api} preferences={props.preferences} server={option.value} />
        ))
      }
    />
  )
}
