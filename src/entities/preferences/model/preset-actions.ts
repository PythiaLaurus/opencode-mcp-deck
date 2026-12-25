import { normalizePresetName } from './preset-name'

import type { DesiredMcpState, McpPresets } from './schema'
import type { PreferencesUpdate } from './updates'

type UserUpdate = NonNullable<PreferencesUpdate['user']>

export function createPreferencePresetActions(input: {
  requireHydration(): void
  mcpPresets(): McpPresets
  persistMcpPresets(next: McpPresets, update: NonNullable<UserUpdate['mcpPreset']>): void
}) {
  return {
    saveMcpPreset(value: string, states: Record<string, DesiredMcpState>) {
      input.requireHydration()

      if (Object.keys(states).length === 0) throw new Error('There are no MCP servers to save')

      const name = normalizePresetName(value)

      if (
        Object.keys(input.mcpPresets()).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase())
      )
        throw new Error('A preset with this name already exists')

      if (Object.keys(input.mcpPresets()).length >= 50) throw new Error('You can save at most 50 MCP presets')

      const preset = { ...states }

      input.persistMcpPresets({ ...input.mcpPresets(), [name]: preset }, { operation: 'save', name, states: preset })

      return name
    },
    updateMcpPreset(name: string, states: Record<string, DesiredMcpState>) {
      input.requireHydration()

      if (!input.mcpPresets()[name]) return false

      if (Object.keys(states).length === 0) throw new Error('There are no MCP servers to save')

      const preset = { ...states }

      input.persistMcpPresets({ ...input.mcpPresets(), [name]: preset }, { operation: 'update', name, states: preset })

      return true
    },
    renameMcpPreset(current: string, value: string) {
      input.requireHydration()
      const name = normalizePresetName(value)
      const preset = input.mcpPresets()[current]

      if (!preset) throw new Error('MCP preset no longer exists')

      if (
        name.toLocaleLowerCase() !== current.toLocaleLowerCase() &&
        Object.keys(input.mcpPresets()).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase())
      )
        throw new Error('A preset with this name already exists')

      const next = { ...input.mcpPresets() }

      delete next[current]
      next[name] = preset
      input.persistMcpPresets(next, { operation: 'rename', name, previousName: current })

      return name
    },
    deleteMcpPreset(name: string) {
      input.requireHydration()

      if (!input.mcpPresets()[name]) return false

      const next = { ...input.mcpPresets() }

      delete next[name]
      input.persistMcpPresets(next, { operation: 'delete', name })

      return true
    },
  }
}
