import { createEffect, createRoot, createSignal, onCleanup, untrack } from 'solid-js'

import { createMcpModel } from '../../entities/mcp/model'
import { createMcpView } from '../../pages/navigator/model'

import { createGuiCatalogSources } from './adapters/catalog-sources'
import { guiPreferenceScope } from './adapters/preference-scope'
import { subscribeGuiReconnect } from './adapters/reconnect'
import { createGuiSettingsAccess } from './adapters/settings-access'
import { guiPreferenceSession } from './adapters/settings-session'
import { createGuiNotifications } from './notifications'

import type { PreferencesController } from '../../entities/preferences/model'
import type { GuiSessionScope } from './adapters/selected-session'
import type { Context } from '@opencode/plugin/gui'

function createRuntime(
  context: Context,
  preferences: PreferencesController,
  access: ReturnType<typeof createGuiSettingsAccess>,
  scope: GuiSessionScope,
  signal: AbortSignal,
) {
  const sources = createGuiCatalogSources(access, scope)
  const target = {
    key: scope.target.key,
    scope: guiPreferenceScope(guiPreferenceSession(context)),
    routing: { directory: scope.target.directory, workspace: scope.target.workspace },
  }
  const mcp = createMcpModel(
    {
      target: () => target,
      source: sources.mcp,
      cache: 'source',
      change: sources.changeMcp,
      supportsChange: (_current, action) => sources.supportsMcpChange(action),
      signal,
      notifications: createGuiNotifications(context),
    },
    preferences.persistMcp,
    preferences,
  )
  const views = { mcp: createMcpView(mcp, preferences, target.key) }

  async function refresh(force = false) {
    await preferences.load()

    if (signal.aborted) return

    await (force ? mcp.refresh(target, true) : mcp.activate(target))
  }
  onCleanup(subscribeGuiReconnect(access, scope, () => void refresh().catch(() => {})))
  onCleanup(() => mcp.deactivate(target))
  void refresh().catch(() => {})

  return { target: scope.target, catalogs: { mcp, preferences, views }, refresh }
}

export type McpGuiRuntime = ReturnType<typeof createRuntime>

export function createMcpGuiRegistry(context: Context, preferences: PreferencesController) {
  const access = createGuiSettingsAccess(context)
  const [active, setActive] = createSignal<McpGuiRuntime>()

  createEffect(() => {
    const scope = access.capture()

    if (!scope) {
      setActive(undefined)

      return
    }

    const abort = new AbortController()
    const runtime = untrack(() =>
      createRoot((dispose) => ({
        value: createRuntime(context, preferences, access, scope, AbortSignal.any([context.signal, abort.signal])),
        dispose,
      })),
    )

    setActive(runtime.value)
    onCleanup(() => {
      abort.abort()
      runtime.dispose()
    })
  })

  return { active, current: access.capture }
}
