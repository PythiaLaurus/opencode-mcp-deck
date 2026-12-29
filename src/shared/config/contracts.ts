export type SidebarSection = 'mcp'
export type SectionVisibility = Record<SidebarSection, boolean>
export type SectionItemLimits = Partial<Record<SidebarSection, number>>
export type SidebarRowDensity = 'compact' | 'comfortable'

export type PluginSettings = {
  focusKey: string
  persistMcp: boolean
  cornerFont: boolean
  iconStyle: 'nerd' | 'text'
  rowDensity: SidebarRowDensity
  sectionItemLimits: SectionItemLimits
}

export type SectionLayoutDefault = {
  expanded: Partial<SectionVisibility>
}

export type DesiredMcpState = 'enabled' | 'disabled'
export type DesiredMcpStates = Record<string, DesiredMcpState>
export type McpPresets = Record<string, DesiredMcpStates>
export type McpServerGroups = Record<string, string>

function trimTrailingSlashes(path: string) {
  let end = path.length

  while (end > 1 && (path[end - 1] === '/' || path[end - 1] === '\\')) end--

  return path.slice(0, end)
}

function isWithinWorktree(directory: string, worktree: string) {
  const dir = trimTrailingSlashes(directory)
  const root = trimTrailingSlashes(worktree)

  if (dir === root) return true

  if (dir.length <= root.length) return false

  if (!dir.startsWith(root)) return false

  const boundary = dir[root.length]

  return boundary === '/' || boundary === '\\'
}

export function preferencesScope(path: { worktree?: string; directory?: string }) {
  if (path.directory && path.worktree)
    return isWithinWorktree(path.directory, path.worktree) ? path.worktree : path.directory

  return path.directory || path.worktree || 'global'
}

export const DEFAULT_SECTION_EXPANSION: SectionVisibility = {
  mcp: false,
}
function mcpValue(value: unknown) {
  return value && typeof value === 'object' && 'mcp' in value ? value.mcp : undefined
}

export function parseSectionLayout(value: unknown): SectionLayoutDefault | undefined {
  if (!value || typeof value !== 'object' || !('expanded' in value)) return

  const mcp = mcpValue(value.expanded)

  return typeof mcp === 'boolean' ? { expanded: { mcp } } : undefined
}

export function parseSectionItemLimits(value: unknown): SectionItemLimits {
  const mcp = mcpValue(value)

  return typeof mcp === 'number' && Number.isSafeInteger(mcp) && mcp >= 0 ? { mcp } : {}
}
