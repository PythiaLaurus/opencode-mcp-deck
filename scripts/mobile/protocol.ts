import type { reviews } from '../../src/features/mobile/backend'

const uri = 'ui://deck/panel.html'
const mimeType = 'text/html;profile=mcp-app'
const uiExtension = 'io.modelcontextprotocol/ui'
const empty = { type: 'object', properties: {}, additionalProperties: false }
const serverVersion = typeof __MCP_DECK_VERSION__ === 'string' ? __MCP_DECK_VERSION__ : '2.3.1'
const edit = {
  type: 'object',
  properties: {
    token: { type: 'string' },
    name: { type: 'string' },
    group: { type: 'string' },
    names: { type: 'array', items: { type: 'string', minLength: 1, maxLength: 4096 }, minItems: 1, maxItems: 500 },
    action: { enum: ['connect', 'disconnect'], type: 'string' },
  },
  required: ['token', 'action'],
  additionalProperties: false,
}
const open = {
  name: 'open',
  description: 'Display MCP Deck for the user. No connection changes or inventory are returned.',
  inputSchema: empty,
  annotations: { readOnlyHint: true },
  _meta: { ui: { resourceUri: uri, visibility: ['model'] } },
}
const appTools = [
  {
    name: 'inventory',
    description: 'Read MCP connection names and states for this folder.',
    inputSchema: empty,
    annotations: { readOnlyHint: true },
  },
  {
    name: 'change',
    description: 'Switch one service or group for all sessions in this folder. Respect Deck connection preferences.',
    inputSchema: edit,
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
].map((tool) => ({ ...tool, _meta: { ui: { visibility: ['app'] } } }))
const resource = { uri, name: 'MCP Deck', mimeType }

function text(message: string) {
  return [{ type: 'text', text: message }]
}
function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}
function exact(value: unknown, keys: string[]) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).sort().join(',') === keys.join(',') &&
    keys.every((k) => Object.hasOwn(value, k))
  )
}
export function protocol(
  html: string,
  backend: ReturnType<typeof reviews> | undefined,
  negotiation?: (enabled: boolean) => void,
) {
  let initialized = false
  let ui = false

  async function call(params: Record<string, unknown>) {
    const { name, arguments: input = {} } = params

    if (ui && name === 'open' && exact(input, []))
      return {
        content: text('MCP Deck'),
      }

    const session = obj(params._meta)['ai.opencode/sessionID']

    if (!ui || !backend || typeof session !== 'string' || !/^ses_[A-Za-z0-9_-]{1,180}$/u.test(session))
      throw new Error('Unavailable')

    if (name === 'inventory' && exact(input, [])) return { content: [], structuredContent: await backend.list(session) }

    if (
      name === 'change' &&
      (exact(input, ['action', 'name', 'token']) ||
        exact(input, ['action', 'group', 'token']) ||
        exact(input, ['action', 'names', 'token']))
    )
      return { content: [], structuredContent: await backend.change(session, obj(input)) }

    throw new Error('Refused')
  }

  return async (message: unknown) => {
    const { jsonrpc, id, method, params: raw } = obj(message)

    if (id === undefined) return

    const params = obj(raw)
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id, result })
    const fail = (code: number) => ({ jsonrpc: '2.0', id, error: { code, message: 'Request unavailable' } })

    if (jsonrpc !== '2.0' || (typeof id !== 'string' && typeof id !== 'number')) return fail(-32_600)

    if (method === 'ping') return ok({})

    if (method === 'initialize' && !initialized) {
      initialized = true
      const ext = obj(obj(obj(params.capabilities).extensions)[uiExtension])

      ui = Array.isArray(ext.mimeTypes) && ext.mimeTypes.includes(mimeType)
      negotiation?.(ui)
      const version = params.protocolVersion
      const protocolVersion =
        version === '2025-06-18' || version === '2025-03-26' || version === '2024-11-05' ? version : '2025-11-25'

      return ok({
        protocolVersion,
        capabilities: { tools: {}, ...(ui && { resources: {} }) },
        serverInfo: { name: 'MCP Deck', version: serverVersion },
      })
    }

    if (!initialized) return fail(-32_600)

    if (method === 'tools/list') return ok({ tools: ui ? [open, ...appTools] : [] })

    if (method === 'resources/list' && ui) return ok({ resources: [resource] })

    if (method === 'resources/templates/list' && ui) return ok({ resourceTemplates: [] })

    if (method === 'resources/read' && ui && params.uri === uri)
      return ok({
        contents: [
          {
            uri,
            mimeType,
            text: html,
            _meta: { ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [] } } },
          },
        ],
      })

    if (method !== 'tools/call') return fail(-32_601)

    try {
      return ok(await call(params))
    } catch (error) {
      const stale =
        error instanceof Error && (error.message === 'Refresh required' || error.message === 'Stale inventory')

      return ok({
        isError: true,
        content: text(stale ? 'Refresh required.' : 'Unavailable. Refresh before retrying.'),
      })
    }
  }
}
