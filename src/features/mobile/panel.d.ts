// The server bundle includes the pure Desktop grouping code, even in the
// package without a GUI. Keep this boundary limited to the fields /deck uses.
declare module '*/gui/mcp-logic' {
  export function mcpSwitchState(
    status: string,
    desired?: string,
  ): { checked: boolean; action?: 'connect' | 'disconnect'; result?: string }
  export function mcpToggleAction(status: string): 'connect' | 'disconnect' | undefined
  export function mcpRestoreAction(
    status: string,
    desired: 'enabled' | 'disabled',
  ): 'connect' | 'disconnect' | undefined
  export type PanelGroup<T> = {
    kind: string
    path: string
    name: string
    children: PanelGroup<T>[]
    members: T[]
    bucket: { visibleItems: T[] } | null
  }
  export function buildPanelView<T extends { name: string }>(input: {
    items: T[]
    serverKey: string
    defaultGroup: string
    groups?: Record<string, string>
    rowOrder?: string[]
    groupOrder?: Record<string, string[]>
  }): { groupTree: PanelGroup<T>[] }
}
