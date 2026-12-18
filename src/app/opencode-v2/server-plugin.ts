import { Plugin } from '@opencode/plugin'

import { setupMcpDefaultsServer } from '../../features/sidebar-settings/server'
import { setupMcpDeckPreferencesServer } from '../../features/sidebar-settings/server/mcp-deck-preferences'

export default Plugin.define({
  id: 'opencode-mcp-deck.todo-server',
  async setup(host) {
    const [defaults, preferences] = await Promise.all([
      setupMcpDefaultsServer(host),
      setupMcpDeckPreferencesServer(host),
    ])

    return async () => {
      await Promise.allSettled([defaults(), preferences()])
    }
  },
})
