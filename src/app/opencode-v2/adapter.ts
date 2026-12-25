import { homedir } from 'node:os'
import { join } from 'node:path'

import { createV2ClientAdapter } from './client-adapter'
import { createV2EventAdapter } from './event-adapter'
import { createV2Keymap } from './keymap-adapter'
import { createV2Slots } from './slots-adapter'
import { legacyTheme } from './theme-adapter'
import { createV2UI } from './ui-adapter'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

function stateDirectory() {
  const base =
    process.env.XDG_STATE_HOME ??
    (process.platform === 'win32' ? process.env.LOCALAPPDATA : undefined) ??
    join(homedir(), '.local', 'state')

  return join(base, 'opencode')
}

function route(context: Plugin.Context) {
  const current = context.ui.router.current()

  if (current.type === 'session') return { name: 'session' as const, params: { sessionID: current.sessionID } }

  if (current.type === 'plugin') return { name: current.name, params: current.data }

  return { name: 'home' as const }
}

export function createOpenCodeV2Api(context: Plugin.Context) {
  const controller = new AbortController()
  const disposers: (() => void | Promise<void>)[] = []
  const currentLocation = context.location ?? context.data.location.default()
  const keymap = createV2Keymap(context)

  disposers.push(keymap.dispose)
  const remote = createV2ClientAdapter(context)
  const ui = createV2UI(context, () => api)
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
        state: stateDirectory(),
        config:
          process.env.OPENCODE_CONFIG_DIR ??
          join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'opencode'),
        worktree: currentLocation.directory,
        directory: currentLocation.directory,
      },
      session: {
        get(id: string) {
          const session = context.data.session.get(id)

          if (!session) return

          const directory = session.location.directory
          const workspaceID = context.location?.directory === directory ? context.location.workspaceID : undefined

          return { directory, workspaceID }
        },
      },
      mcp: remote.state.mcp,
    },
    client: remote.client,
    event: createV2EventAdapter(context),
    theme: {
      get current() {
        return legacyTheme(context.theme)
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

      for (let index = disposers.length - 1; index >= 0; index--) await disposers[index]()

      disposers.length = 0
    },
  }
}
