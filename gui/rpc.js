const { translate: t } = require('./i18n')

const PREFERENCES_RPC = 'opencode-mcp-deck.preferences'
const NATIVE_CONFIG_RPC = 'opencode-mcp-deck.native-config'

function errorMessage(response, localize = t) {
  if (response instanceof Error && response.message) return localize(response.message)

  const json = response?.json

  if (json && typeof json === 'object') {
    if (typeof json.message === 'string' && json.message) return localize(json.message)

    if (typeof json.error === 'string' && json.error) return localize(json.error)
  }

  if (typeof response?.error === 'string' && response.error) return localize(response.error)

  if (typeof response?.text === 'string' && response.text) return localize(response.text)

  return localize('Request failed ({{status}})', { status: response?.status ?? 0 })
}

function rpcError(response, localize = t) {
  const body = response?.json
  const detail = body?.error
  const type = detail?.type ?? body?.type ?? body?.code ?? response?.type

  return Object.assign(new Error(errorMessage(response, localize)), {
    status: response?.status ?? 0,
    raw: detail?.message ?? body?.message ?? response?.text,
    ...(typeof type === 'string' && { type }),
  })
}

function isTransientRpcUnavailable(error) {
  if (!error || [401, 403, 405].includes(error.status)) return false

  if (/invalid|denied|forbidden|unsupported|method_not_found/iu.test(error.type ?? '')) return false

  if ([0, 408, 429, 502, 503, 504].includes(error.status)) return true

  if (
    [
      'rpc.unavailable',
      'location.initializing',
      'location.reloading',
      'location.replaced',
      'location.unavailable',
    ].includes(error.type)
  )
    return true

  return /rpc(?: is |[. ])unavailable|location.{0,24}(?:initializ|reload|replaced|unavailable)|network error|failed to fetch|connection (?:reset|closed|lost)|timed? ?out|econnreset|disconnected/iu.test(
    error.raw ?? error.message ?? error.code ?? '',
  )
}

function diagnostic(operation, attempt, started, error, count) {
  const failure = isTransientRpcUnavailable(error) ? 'transient' : 'failed'

  // oxlint-disable-next-line no-console -- Only fixed operation labels, counts and status codes.
  console.debug('MCP Deck', operation, {
    attempt,
    ms: Date.now() - started,
    status: Number(error?.status) || 0,
    result: error ? failure : 'ok',
    count,
  })
}

async function retryRead(operation, current, read) {
  const { signal } = task
  const start = Date.now()

  for (let attempt = 0; ; attempt++) {
    try {
      const result = await read()

      if (attempt || operation === 'migration')
        diagnostic(operation, attempt, start, undefined, result?.length ?? result?.paths?.length)

      return result
    } catch (error) {
      if (!current() || signal?.aborted) throw error

      diagnostic(operation, attempt, start, error)

      if (attempt >= 4 || !isTransientRpcUnavailable(error)) throw error

      await new Promise((resolve) => setTimeout(resolve, 120 * 2 ** attempt))

      if (!current() || signal?.aborted) throw error
    }
  }
}

function targetOptions(target) {
  if (!target) return {}

  return { server: target.serverId, ...(target.directory && { directory: target.directory }) }
}

async function preferencesCall(Server, target, method, input, localize = t) {
  const response = await Server.RpcAsync(PREFERENCES_RPC, method, input, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)

  const output = response.json?.output ?? response.json

  const invalid = () =>
    Object.assign(new Error(localize('MCP Deck preferences response was invalid.')), { status: 502 })

  if (typeof output !== 'string') throw invalid()

  let value

  try {
    value = JSON.parse(output)
  } catch {
    throw invalid()
  }

  if (method === 'state') {
    const groups = value?.mcpServerGroups

    if (
      !groups ||
      typeof groups !== 'object' ||
      Array.isArray(groups) ||
      !Array.isArray(value.mcpGroupPaths) ||
      !Array.isArray(value.mcpRowOrder) ||
      typeof value.persistMcp !== 'boolean'
    )
      throw invalid()
  }

  return value
}

async function nativeConfigCall(Server, target, method, input, parseJson = false, localize = t) {
  const response = await Server.RpcAsync(NATIVE_CONFIG_RPC, method, input, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)

  const output = response.json?.output ?? response.json

  if (parseJson) {
    if (typeof output !== 'string') throw new Error(localize('Native MCP configuration response was invalid.'))

    return JSON.parse(output)
  }

  return output
}

async function nativeConfigEntries(Server, target, localize = t) {
  const response = await Server.RequestAsync('GET', '/api/config', undefined, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)

  if (Array.isArray(response.json)) return response.json

  try {
    const parsed = JSON.parse(response.text ?? '')

    if (Array.isArray(parsed)) return parsed
  } catch {
    // Report the invalid response below.
  }

  throw new Error(localize('OpenCode configuration response was invalid.'))
}

async function mcpList(Server, target, localize = t) {
  const response = await Server.RequestAsync('GET', '/api/mcp', undefined, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)

  const data = response.json?.data

  if (!Array.isArray(data) || data.some((item) => typeof item?.name !== 'string' || !item.name))
    throw rpcError({ status: 502 }, localize)

  return data
}

async function mcpChange(Server, target, action, name, localize = t) {
  const path = `/api/experimental/mcp/${encodeURIComponent(name)}/${action}`
  const response = await Server.RequestAsync('POST', path, undefined, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)
}

module.exports = {
  errorMessage,
  diagnostic,
  retryRead,
  isTransientRpcUnavailable,
  mcpChange,
  mcpList,
  nativeConfigCall,
  nativeConfigEntries,
  preferencesCall,
}
