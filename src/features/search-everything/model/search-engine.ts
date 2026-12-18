import { mcpToggleAction } from '../../../entities/mcp/model'
import {
  QUICK_ACTIONS,
  type QuickActionId,
  orderQuickActionIds,
  quickActionRequiresSession,
} from '../../../entities/quick-action/model'

import type { McpItem as TuiSidebarMcpItem } from '../../../entities/mcp/model'
import type { SkillInfo } from '../../../entities/skill/model'
import type { SubagentViewItem } from '../../../entities/subagent/model'
import type { SidebarSection } from '../../../shared/config'

export const SEARCH_GROUPS = ['Skills', 'Subagents', 'MCP', 'Actions'] as const
export type SearchGroup = (typeof SEARCH_GROUPS)[number]
export const SEARCH_SECTIONS: Record<SearchGroup, SidebarSection> = {
  Skills: 'skills',
  Subagents: 'subagents',
  MCP: 'mcp',
  Actions: 'quick_actions',
}
type SearchEntry = {
  id: string
  title: string
  description: string
  keywords?: string
  disabled?: string
  information?: { title: string; body: string }
}
export type SearchResult = SearchEntry &
  (
    | { group: 'Skills'; skill: SkillInfo }
    | { group: 'Subagents'; sessionID: string }
    | { group: 'MCP'; server: string; connected?: boolean; pending?: boolean; operationPending?: boolean }
    | { group: 'Actions'; command: QuickActionId }
  )

export function buildSearchCandidates(input: {
  skills: readonly SkillInfo[]
  subagents: readonly SubagentViewItem[]
  mcp: readonly TuiSidebarMcpItem[]
  actionOrder: readonly QuickActionId[]
  favoriteQuickActions?: ReadonlySet<QuickActionId>
  favoriteSkills: ReadonlySet<string>
  skillGroups?: Readonly<Record<string, string>>
  recentSkills: readonly string[]
  favoriteMcp: ReadonlySet<string>
  mcpGroups?: Readonly<Record<string, string>>
  hasSession: boolean
  mcpBusy: boolean
  mcpPending?: (name: string) => boolean
  actionDisabledReason?: (action: (typeof QUICK_ACTIONS)[number]) => string | undefined
  actionLabel?: (action: (typeof QUICK_ACTIONS)[number]) => string
  mcpErrorMode?: 'inline' | 'details'
}): SearchResult[] {
  const recent = new Map(input.recentSkills.map((location, index) => [location, index]))
  const skills = [...input.skills].sort(
    (a, b) =>
      Number(input.favoriteSkills.has(b.location)) - Number(input.favoriteSkills.has(a.location)) ||
      (recent.get(a.location) ?? Infinity) - (recent.get(b.location) ?? Infinity) ||
      a.name.localeCompare(b.name),
  )
  const mcp = [...input.mcp].sort(
    (a, b) =>
      Number(input.favoriteMcp.has(b.name)) - Number(input.favoriteMcp.has(a.name)) || a.name.localeCompare(b.name),
  )
  const results: SearchResult[] = [
    ...skills.map((skill): SearchResult => ({
      id: `skill:${skill.location || skill.name}`,
      group: 'Skills',
      title: skill.name,
      description: [input.skillGroups?.[skill.location], skill.description?.trim() || skill.location]
        .filter(Boolean)
        .join(' · '),
      keywords: `${skill.location} ${input.skillGroups?.[skill.location] ?? ''}`,
      skill,
    })),
    ...input.subagents.map((item): SearchResult => ({
      id: `subagent:${item.session.id}`,
      group: 'Subagents',
      title: item.session.title,
      description: [item.run?.outcome ?? item.status.type, item.run?.errorMessage].filter(Boolean).join(' · '),
      keywords: item.session.id,
      sessionID: item.session.id,
    })),
    ...mcp.map((item): SearchResult => ({
      id: `mcp:${item.name}`,
      group: 'MCP',
      title: item.name,
      description: [
        input.mcpGroups?.[item.name],
        mcpToggleAction(item.status) === 'disconnect' ? 'Disconnect' : 'Connect',
        item.status === 'pending' ? undefined : item.status,
        input.mcpErrorMode === 'details' ? undefined : item.error,
      ]
        .filter(Boolean)
        .join(' · '),
      keywords: input.mcpGroups?.[item.name],
      disabled: input.mcpBusy || !mcpToggleAction(item.status) ? 'MCP operation in progress' : undefined,
      server: item.name,
      connected: item.status === 'connected',
      pending: item.status === 'pending' || input.mcpPending?.(item.name) === true,
      operationPending: input.mcpPending?.(item.name) === true,
      ...(input.mcpErrorMode === 'details' &&
        item.error && {
          information: { title: `MCP · ${item.name}`, body: `Status: ${item.status}\n\n${item.error}` },
        }),
    })),
    ...orderQuickActionIds(input.actionOrder, input.favoriteQuickActions ?? new Set()).flatMap((id): SearchResult[] => {
      const action = QUICK_ACTIONS.find((item) => item.command === id)

      return action
        ? [
            {
              id: `action:${id}`,
              group: 'Actions',
              title: input.actionLabel?.(action) ?? action.label,
              description: id,
              command: id,
              disabled:
                input.actionDisabledReason?.(action) ??
                (quickActionRequiresSession(action.command) && !input.hasSession
                  ? 'Requires an open session'
                  : undefined),
            },
          ]
        : []
    }),
  ]

  return [...new Map(results.map((item) => [item.id, item])).values()]
}

function fuzzyScore(needle: string, value: string) {
  const text = value.toLocaleLowerCase()
  const position = text.indexOf(needle)

  if (text === needle) return 2000

  if (position === 0) return 1500

  if (position !== -1) return 1000 - position

  let cursor = 0
  let gaps = 0

  for (const char of needle) {
    const index = text.indexOf(char, cursor)

    if (index === -1) return -1

    gaps += index - cursor
    cursor = index + char.length
  }

  return Math.max(0, 500 - gaps)
}

export function searchResults(candidates: readonly SearchResult[], query: string): SearchResult[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const scored = candidates.flatMap((item, index) => {
    let score = 0

    for (const term of terms) {
      const title = fuzzyScore(term, item.title)
      const detail = fuzzyScore(term, `${item.description} ${item.keywords ?? ''}`)

      if (title < 0 && detail < 0) return []

      score += Math.max(title >= 0 ? title : -Infinity, detail >= 0 ? detail - 250 : -Infinity)
    }

    return [{ item, score, index }]
  })

  scored.sort(
    (a, b) =>
      SEARCH_GROUPS.indexOf(a.item.group) - SEARCH_GROUPS.indexOf(b.item.group) ||
      b.score - a.score ||
      a.index - b.index,
  )

  return scored.map(({ item }) => item)
}
