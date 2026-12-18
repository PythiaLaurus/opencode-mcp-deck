import { NavigatorDefaultsRpc } from '../rpc'

import { configuredDefaultsRequest } from './configured-defaults'

import type { Context } from '@opencode/plugin/promise/plugin'

export async function setupMcpDefaultsServer(host: Context) {
  const rpc = await host.rpc.register(NavigatorDefaultsRpc, {
    defaults: (input, context) => configuredDefaultsRequest(host, input as { sessionID?: string }, context.signal),
  })

  return () => rpc.dispose()
}
