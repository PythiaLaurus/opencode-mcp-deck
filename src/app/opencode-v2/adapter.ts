import { opencodeConfigRoot, opencodeStateRoot } from '../../shared/lib/xdg'

import { createV2ClientAdapter } from './client-adapter'
import { createV2EventAdapter } from './event-adapter'
import { createV2Keymap } from './keymap-adapter'
import { createV2Slots } from './slots-adapter'
import { legacyTheme } from './theme-adapter'
import { createV2UI } from './ui-adapter'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

function route(context: Plugin.Context) {
  const current = context.ui.router.current()

  if (current.type === 'session') return { name: 'session' as const, params: { sessionID: current.sessionID } }

  if (current.type === 'plugin') return { name: current.name, params: current.data }

  return { name: 'home' as const }
}

export function createOpenCodeV2Api(context: Plugin.Context) {
  const controller = new AbortController()
  const disposers: (() => void | Promise<void>)[] = []
  const keymap = createV2Keymap(context)

  disposers.push(keymap.dispose)
  const remote = createV2ClientAdapter(context)
  const ui = createV2UI(context, () => api)
  let cachedThemeSource: Plugin.Context['theme'] | undefined
  let cachedThemeValue: ReturnType<typeof legacyTheme> | undefined
  const activeDirectory = () => {
    const current = context.ui.router.current()

    if (current.type === 'session') {
      const routed = context.data.session.get(current.sessionID)?.location?.directory

      if (routed) return routed
    }

    return (context.location ?? context.data.location.default()).directory
  }
  const onDispose = (dispose: () => void | Promise<void>) => {
    disposers.push(dispose)

    return () => {
      const index = disposers.indexOf(dispose)

      if (index !== -1) disposers.splice(index, 1)
    }
  }
  const api = {
    renderer: context.renderer,
    keymap: keymap.keymap,
    route: {
      get current() {
        return route(context)
      },
    },
    ui,
    kv: { ready: true },
    state: {
      ready: true,
      path: {
        state: opencodeStateRoot(),
        config: opencodeConfigRoot(),
        get worktree() {
          return activeDirectory()
        },
        get directory() {
          return activeDirectory()
        },
      },
      session: {
        get(id: string) {
          const session = context.data.session.get(id)

          if (!session) return

          const location = session.location as { directory: string; workspaceID?: string }
          const directory = location.directory
          const workspaceID =
            location.workspaceID ??
            (context.location?.directory === directory ? context.location.workspaceID : undefined)

          return { directory, workspaceID }
        },
      },
      mcp: remote.state.mcp,
    },
    client: remote.client,
    event: createV2EventAdapter(context),
    theme: {
      get current() {
        if (cachedThemeSource !== context.theme || !cachedThemeValue) {
          cachedThemeSource = context.theme
          cachedThemeValue = legacyTheme(context.theme)
        }

        return cachedThemeValue
      },
      ready: true,
    },
    lifecycle: { signal: controller.signal, onDispose },
    slots: createV2Slots(context, (dispose) => {
      onDispose(dispose)
    }),
  } as unknown as TuiPluginApi

  return {
    api,
    async dispose() {
      controller.abort()
      const pending = [...disposers]

      disposers.length = 0

      for (let index = pending.length - 1; index >= 0; index--) {
        try {
          await pending[index]()
        } catch {
          // Ensure every disposer runs even if an earlier cleanup throws.
        }
      }
    },
  }
}
