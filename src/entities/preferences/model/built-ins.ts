import { DEFAULT_SECTION_EXPANSION, type PluginConfig } from '../../../shared/config'

import type { ResolvedPreferences } from './schema'

export function builtInPreferences(defaults: PluginConfig): ResolvedPreferences {
  return {
    behavior: defaults,
    layout: { expanded: DEFAULT_SECTION_EXPANSION },
    desiredMcpStates: {},
  }
}
