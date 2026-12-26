import { Plugin } from '@opencode/plugin'

import { setupDeckCommand } from '../../features/mobile/command'
import { setupNativeMcpConfigServer } from '../../features/native-mcp-config/server'
import { setupMcpDefaultsServer } from '../../features/sidebar-settings/server'
import { setupMcpDeckPreferencesServer } from '../../features/sidebar-settings/server/mcp-deck-preferences'
import { SERVER_PLUGIN_ID } from '../../shared/config/plugin-identity'

export default Plugin.define({
  id: SERVER_PLUGIN_ID,
  async setup(host) {
    const [defaults, preferences, nativeConfig, command] = await Promise.all([
      setupMcpDefaultsServer(host),
      setupMcpDeckPreferencesServer(host),
      setupNativeMcpConfigServer(host),
      // Command discovery and registration are optional on hosts serving the existing RPCs.
      setupDeckCommand(host).catch(() => {}),
    ])

    return async () => {
      await Promise.allSettled([defaults(), preferences(), nativeConfig(), command?.()])
    }
  },
})
