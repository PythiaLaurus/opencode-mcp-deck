import { createMemo } from 'solid-js'

import { mcpPresetPreview } from '../../../shared/lib/preset-preview'

import type { McpController } from '../../../entities/mcp/model'
import type { DesiredMcpStates, PreferencesController } from '../../../entities/preferences/model'

const alwaysCurrent = () => true

export function createMcpPresetPreview(
  controller: Pick<McpController, 'target' | 'list' | 'state' | 'mutating' | 'refresh' | 'applyPreset'>,
  preferences: Pick<PreferencesController, 'mcpPresets'>,
  name: string,
  isCurrent = alwaysCurrent,
) {
  const target = controller.target()
  const valid = () => {
    const current = controller.target()

    return isCurrent() && current.key === target.key && current.scope === target.scope
  }
  const preset = createMemo<DesiredMcpStates | undefined>(() => preferences.mcpPresets()[name])
  const preview = createMemo(() => mcpPresetPreview(valid() ? controller.list(target) : [], preset() ?? {}))
  const state = createMemo(() => controller.state(target))
  const blocked = createMemo(() => {
    if (!valid()) return 'Session or server changed; reopen the preview.'

    if (!preset()) return 'Preset no longer exists.'

    if (controller.mutating(target)) return 'Wait for the current MCP operation to finish.'

    if (state().error) return `Could not refresh MCP: ${state().error!.message}. Retry to update the preview.`

    return state().status === 'ready' ? '' : 'Refreshing MCP states…'
  })

  return {
    valid,
    preview,
    blocked,
    scope: target.scope,
    refresh() {
      if (valid() && !controller.mutating(target)) void controller.refresh(target, true).catch(() => {})
    },
    apply() {
      const value = preset()

      return value && valid() && !blocked() ? controller.applyPreset(name, value, target) : undefined
    },
  }
}
