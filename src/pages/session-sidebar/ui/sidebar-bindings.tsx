import { createEffect, onCleanup } from 'solid-js'

import { FOCUS_COMMAND } from '../../../shared/config'

import type { PreferencesController } from '../../../entities/preferences'
import type { SidebarInteraction } from '../model/sidebar-interaction'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function SidebarFocusBinding(props: {
  api: TuiPluginApi
  preferences: PreferencesController
  interaction: SidebarInteraction
}) {
  const unregisterCommands = props.api.keymap.registerLayer({
    commands: props.interaction.baseCommands(),
  })

  onCleanup(unregisterCommands)
  createEffect(() => {
    const unregister = props.api.keymap.registerLayer({
      bindings: [{ key: props.preferences.focusKey(), cmd: FOCUS_COMMAND }],
    })

    onCleanup(unregister)
  })

  return <box />
}
