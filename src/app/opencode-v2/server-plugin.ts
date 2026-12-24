import { Plugin } from '@opencode/plugin'

import { setupNativeMcpConfigServer } from '../../features/native-mcp-config/server'
import { setupMcpDefaultsServer } from '../../features/sidebar-settings/server'
import { setupMcpDeckPreferencesServer } from '../../features/sidebar-settings/server/mcp-deck-preferences'

export default Plugin.define({
  id: 'opencode-mcp-deck.todo-server',
  async setup(host) {
    const [defaults, preferences, nativeConfig] = await Promise.all([
      setupMcpDefaultsServer(host),
      setupMcpDeckPreferencesServer(host),
      setupNativeMcpConfigServer(host),
    ])

    return async () => {
      await Promise.allSettled([defaults(), preferences(), nativeConfig()])
    }
  },
})
