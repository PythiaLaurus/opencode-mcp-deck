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
  const type = typeof response?.json?.type === 'string' ? response.json.type : ''

  return Object.assign(new Error(errorMessage(response, localize)), {
    status: response?.status ?? 0,
    ...(type && { type }),
  })
}

function isTransientRpcUnavailable(error) {
  if (!error) return false

  if (error.type === 'rpc.unavailable') return true

  return error.status === 400 && /rpc is unavailable/iu.test(typeof error.message === 'string' ? error.message : '')
}

function targetOptions(target) {
  if (!target) return {}

  return { server: target.serverId, ...(target.directory && { directory: target.directory }) }
}

async function preferencesCall(Server, target, method, input, localize = t) {
  const response = await Server.RpcAsync(PREFERENCES_RPC, method, input, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)

  const output = response.json?.output ?? response.json

  if (typeof output !== 'string') throw new Error(localize('MCP Deck preferences response was invalid.'))

  return JSON.parse(output)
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

  return response.json?.data ?? []
}

async function mcpChange(Server, target, action, name, localize = t) {
  const path = `/api/experimental/mcp/${encodeURIComponent(name)}/${action}`
  const response = await Server.RequestAsync('POST', path, undefined, targetOptions(target))

  if (!response?.ok) throw rpcError(response, localize)
}

module.exports = {
  errorMessage,
  isTransientRpcUnavailable,
  mcpChange,
  mcpList,
  nativeConfigCall,
  nativeConfigEntries,
  preferencesCall,
}
