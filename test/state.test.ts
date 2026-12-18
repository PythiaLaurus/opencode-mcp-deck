import { describe, expect, test } from 'bun:test'

import { mcpToggleAction, parseSectionVisibility } from '../src/state'

describe('section visibility', () => {
  test('shows every section by default', () => {
    expect(parseSectionVisibility(undefined)).toEqual({
      code_mode: true,
      limits: true,
      todo: true,
      subagents: true,
      skills: true,
      quick_actions: true,
      lsp: true,
      mcp: true,
    })
  })

  test('accepts boolean overrides and ignores invalid values', () => {
    expect(parseSectionVisibility({ todo: false, skills: 'no', mcp: false })).toEqual({
      code_mode: true,
      limits: true,
      todo: false,
      subagents: true,
      skills: true,
      quick_actions: true,
      lsp: true,
      mcp: false,
    })
  })
})

describe('MCP toggle action', () => {
  test('disconnects connected servers', () => {
    expect(mcpToggleAction('connected')).toBe('disconnect')
  })

  test('connects disabled servers', () => {
    expect(mcpToggleAction('disabled')).toBe('connect')
  })

  test('disconnects enabled but unhealthy or pending servers', () => {
    expect(mcpToggleAction('failed')).toBe('disconnect')
    expect(mcpToggleAction('needs_auth')).toBe('disconnect')
    expect(mcpToggleAction('needs_client_registration')).toBe('disconnect')
    expect(mcpToggleAction('pending')).toBe('disconnect')
  })

  test('ignores unknown states', () => {
    expect(mcpToggleAction('unknown')).toBeUndefined()
  })
})
