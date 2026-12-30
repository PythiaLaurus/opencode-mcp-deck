import { normalizePresetName } from './preset-name'

import type { DesiredMcpState, McpPresets } from './schema'
import type { PreferencesUpdate } from './updates'

type UserUpdate = NonNullable<PreferencesUpdate['user']>

export function createPreferencePresetActions(input: {
  requireHydration(): void
  mcpPresets(): McpPresets
  isConfiguredOnlyPreset?(name: string): boolean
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

      const preset = { ...states }

      input.persistMcpPresets({ ...input.mcpPresets(), [name]: preset }, { operation: 'save', name, states: preset })

      return name
    },
    updateMcpPreset(name: string, states: Record<string, DesiredMcpState>) {
      input.requireHydration()
      const presets = input.mcpPresets()

      if (!Object.hasOwn(presets, name)) return false

      if (input.isConfiguredOnlyPreset?.(name))
        throw new Error('Configured default presets cannot be updated here; edit the configuration file')

      if (Object.keys(states).length === 0) throw new Error('There are no MCP servers to save')

      const preset = { ...states }

      input.persistMcpPresets({ ...presets, [name]: preset }, { operation: 'update', name, states: preset })

      return true
    },
    renameMcpPreset(current: string, value: string) {
      input.requireHydration()
      const name = normalizePresetName(value)
      const presets = input.mcpPresets()
      const preset = Object.hasOwn(presets, current) ? presets[current] : undefined

      if (!preset) throw new Error('MCP preset no longer exists')

      if (input.isConfiguredOnlyPreset?.(current))
        throw new Error('Configured default presets cannot be renamed here; edit the configuration file')

      if (
        name.toLocaleLowerCase() !== current.toLocaleLowerCase() &&
        Object.keys(presets).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase())
      )
        throw new Error('A preset with this name already exists')

      const next = { ...presets }

      delete next[current]
      next[name] = preset
      input.persistMcpPresets(next, { operation: 'rename', name, previousName: current })

      return name
    },
    deleteMcpPreset(name: string) {
      input.requireHydration()
      const presets = input.mcpPresets()

      if (!Object.hasOwn(presets, name)) return false

      if (input.isConfiguredOnlyPreset?.(name))
        throw new Error('Configured default presets cannot be deleted here; edit the configuration file')

      const next = { ...presets }

      delete next[name]
      input.persistMcpPresets(next, { operation: 'delete', name })

      return true
    },
  }
}
