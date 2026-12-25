import { pluginConfig } from '../../../shared/config'

import {
  type McpPresets,
  type McpServerGroups,
  type PreferenceValues,
  parseDesiredMcpStates,
  parseMcpPresets,
  parseMcpServerGroups,
  parsePluginSettings,
  parseSectionLayout,
} from './schema'

export type ConfiguredDefaults = PreferenceValues & {
  mcpPresets?: McpPresets
  mcpServerGroups?: McpServerGroups
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return

  return value as Record<string, unknown>
}

function present(value: object | undefined) {
  return value && Object.keys(value).length > 0
}

export function parseConfiguredDefaults(value: unknown): ConfiguredDefaults {
  const input = record(value)

  if (!input) throw new Error('Expected a JSON object')

  const behavior = parsePluginSettings(input.behavior)
  const layout = parseSectionLayout(input.layout)
  const desiredMcpStates = parseDesiredMcpStates(input.mcp ?? input.desiredMcpStates)
  const mcpPresets = parseMcpPresets(input.mcpPresets)
  const mcpServerGroups = parseMcpServerGroups(input.mcpServerGroups)

  return {
    ...(present(behavior) && { behavior }),
    ...(layout && { layout }),
    ...(present(desiredMcpStates) && { desiredMcpStates }),
    ...(present(mcpPresets) && { mcpPresets }),
    ...(present(mcpServerGroups) && { mcpServerGroups }),
  }
}

function mergeRecords(left: Record<string, unknown>, right: Record<string, unknown>) {
  const result = { ...left }

  for (const [key, value] of Object.entries(right)) {
    const previous = record(result[key])
    const next = record(value)

    result[key] = previous && next ? mergeRecords(previous, next) : value
  }

  return result
}

export function mergeConfiguredDefaults(...layers: (ConfiguredDefaults | undefined)[]): ConfiguredDefaults {
  let merged: Record<string, unknown> = {}

  for (const layer of layers) {
    if (layer) merged = mergeRecords(merged, layer)
  }

  return parseConfiguredDefaults(merged)
}

export function configuredDefaultsFromPluginOptions(options: Record<string, unknown> | undefined) {
  return mergeConfiguredDefaults({ behavior: pluginConfig(options) }, parseConfiguredDefaults(options ?? {}))
}
