import type { Plugin } from '@opencode/plugin/tui'

export function createV2EventAdapter(context: Plugin.Context) {
  return {
    on(name: string, handler: () => void) {
      if (name === 'server.connected') return context.data.on('server.connected', handler)

      if (name !== 'mcp.tools.changed') return () => {}

      const events = ['mcp.status.changed', 'mcp.resources.changed'] as const
      const cleanup = events.map((event) => context.data.on(event, handler))

      return () => {
        for (const dispose of cleanup) dispose()
      }
    },
  }
}
