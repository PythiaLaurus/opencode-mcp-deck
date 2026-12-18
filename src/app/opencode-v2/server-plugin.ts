import { Plugin } from '@opencode/plugin'

import { setupMcpDefaultsServer } from '../../features/sidebar-settings/server'

// Preserve the established identity. MCP connections use the native host API;
// this read-only RPC loads configured defaults for the selected location.
export default Plugin.define({
  id: 'opencode-navigator.todo-server',
  async setup(host) {
    return setupMcpDefaultsServer(host)
  },
})
