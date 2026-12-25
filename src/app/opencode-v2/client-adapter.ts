import type { TuiSidebarMcpItem } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

type Routing = { directory?: string }
type RequestOptions = { signal?: AbortSignal }

function location(input: Routing) {
  return input.directory ? { location: { directory: input.directory } } : {}
}

function mcpItem(server: { name: string; status: { status: string; error?: string } }): TuiSidebarMcpItem {
  return {
    name: server.name,
    status: server.status.status as TuiSidebarMcpItem['status'],
    ...(server.status.error && { error: server.status.error }),
  }
}

export function createV2ClientAdapter(context: Plugin.Context) {
  return {
    state: {
      mcp: () => (context.data.location.mcp.server.list(context.location) ?? []).map((server) => mcpItem(server)),
    },
    client: {
      mcp: {
        async status(input: Routing, options: RequestOptions = {}) {
          const response = await context.client.mcp.list(location(input), { signal: options.signal })
          const data = Object.fromEntries(response.data.map((server) => [server.name, server.status]))

          return { data }
        },
        async connect(input: Routing & { name: string }, options: RequestOptions = {}) {
          await context.client.experimental.mcp.connect(
            { server: input.name, ...location(input) },
            { signal: options.signal },
          )

          return { data: undefined }
        },
        async disconnect(input: Routing & { name: string }, options: RequestOptions = {}) {
          await context.client.experimental.mcp.disconnect(
            { server: input.name, ...location(input) },
            { signal: options.signal },
          )

          return { data: undefined }
        },
      },
    },
  }
}
