import { createMainPreferencesHandlers, desktopPreferencesStore } from './adapters/main-preferences'
import { preferencesIpc } from './ipc/preferences'

import type { Plugin } from '@opencode/plugin/gui/main'

export const main: Plugin.MainSetup = (context) => {
  context.provide(preferencesIpc(context.id), createMainPreferencesHandlers(desktopPreferencesStore()))
  context.log.write('info', `Navigator ${__NAVIGATOR_VERSION__} MCP-only Desktop main ready`)
}
