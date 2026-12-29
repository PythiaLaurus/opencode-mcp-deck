/** @jsxImportSource @opentui/solid */
import { createSignal } from 'solid-js'

import { SingleLinePrompt } from '../../shared/ui'

import type { TuiDialogPromptProps, TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

export function createV2UI(context: Plugin.Context, api: () => TuiPluginApi) {
  const [dialogOpen, setDialogOpen] = createSignal(false)
  let dialogGeneration = 0

  function DialogPrompt(props: TuiDialogPromptProps) {
    // Native promise prompts replace MCP Deck frames; keep nested drafts in-frame.
    return <SingleLinePrompt api={api()} {...props} />
  }

  return {
    DialogPrompt,
    toast: (input: Parameters<TuiPluginApi['ui']['toast']>[0]) => context.ui.toast.show(input),
    dialog: {
      replace(render: () => unknown, onClose?: () => void) {
        const generation = ++dialogGeneration

        setDialogOpen(true)
        context.ui.dialog.show(render as never, () => {
          if (generation !== dialogGeneration) return

          dialogGeneration++
          setDialogOpen(false)
          onClose?.()
        })
      },
      setSize(size: 'medium' | 'large' | 'xlarge') {
        context.ui.dialog.set({ size })
      },
      clear() {
        const wasOpen = dialogOpen()

        dialogGeneration++
        setDialogOpen(false)

        if (wasOpen) context.ui.dialog.clear()
      },
      get open() {
        return dialogOpen()
      },
    },
  }
}
