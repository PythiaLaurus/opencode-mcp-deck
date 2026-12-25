import type { DesiredMcpState, McpPresets, PluginSettings, PreferencesDocument } from './schema'

export type PreferenceTarget = { kind: 'global' } | { kind: 'worktree'; key: string }

export type PreferencesUpdate = {
  target?: PreferenceTarget
  behavior?: Partial<PluginSettings>
  user?: {
    mcpPresets?: McpPresets
    mcpPreset?:
      | { operation: 'save' | 'update'; name: string; states: Record<string, DesiredMcpState> }
      | { operation: 'rename'; name: string; previousName: string }
      | { operation: 'delete'; name: string }
    favoriteMcpServer?: { name: string; favorite: boolean }
    mcpServerGroup?: { name: string; group?: string; order?: string[]; afterRow?: string }
    mcpServerGroupCreate?: { parent?: string; name: string }
    mcpServerGroupDelete?: { path: string }
    mcpServerGroupOrder?: { parent?: string; order: string[] }
  }
  mcp?: {
    scope?: string
    name?: string
    state?: DesiredMcpState
    states?: Record<string, DesiredMcpState>
  }
  clearMcp?: boolean
  clearAllMcp?: boolean
}

export type PreferencesStore = {
  load(): Promise<PreferencesDocument>
  update(change: PreferencesUpdate): Promise<void>
  flush(): Promise<void>
}
