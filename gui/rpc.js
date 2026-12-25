const { translate: t } = require('./i18n')

const PREFERENCES_RPC = 'opencode-mcp-deck.preferences'
const NATIVE_CONFIG_RPC = 'opencode-mcp-deck.native-config'

function errorMessage(response) {
  if (response instanceof Error && response.message) return response.message

  const json = response?.json

  if (json && typeof json === 'object') {
    if (typeof json.message === 'string' && json.message) return json.message

    if (typeof json.error === 'string' && json.error) return json.error
  }

  if (typeof response?.error === 'string' && response.error) return response.error

  if (typeof response?.text === 'string' && response.text) return response.text.slice(0, 500)

  return t('Request failed ({{status}})', { status: response?.status ?? 0 })
}

function targetOptions(target) {
  if (!target) return {}

  return { server: target.serverId, ...(target.directory && { directory: target.directory }) }
}

async function preferencesCall(Server, target, method, input, localize = t) {
  const response = await Server.RpcAsync(PREFERENCES_RPC, method, input, targetOptions(target))

  if (!response?.ok) throw Object.assign(new Error(localize(errorMessage(response))), { status: response?.status })

  const output = response.json?.output ?? response.json

  if (typeof output !== 'string') throw new Error(localize('MCP Deck preferences response was invalid.'))

  return JSON.parse(output)
}

async function nativeConfigCall(Server, target, method, input, parseJson = false) {
  const response = await Server.RpcAsync(NATIVE_CONFIG_RPC, method, input, targetOptions(target))

  if (!response?.ok) throw new Error(errorMessage(response))

  const output = response.json?.output ?? response.json

  if (parseJson) {
    if (typeof output !== 'string') throw new Error(t('Native MCP configuration response was invalid.'))

    return JSON.parse(output)
  }

  return output
}

async function nativeConfigEntries(Server, target) {
  const response = await Server.RequestAsync('GET', '/api/config', undefined, targetOptions(target))

  if (!response?.ok) throw new Error(errorMessage(response))

  if (Array.isArray(response.json)) return response.json

  try {
    const parsed = JSON.parse(response.text ?? '')

    if (Array.isArray(parsed)) return parsed
  } catch {
    // Report the invalid response below.
  }

  throw new Error(t('OpenCode configuration response was invalid.'))
}

async function mcpList(Server, target) {
  const response = await Server.RequestAsync('GET', '/api/mcp', undefined, targetOptions(target))

  if (!response?.ok) throw new Error(errorMessage(response))

  return response.json?.data ?? []
}

async function mcpChange(Server, target, action, name) {
  const path = `/api/experimental/mcp/${encodeURIComponent(name)}/${action}`
  const response = await Server.RequestAsync('POST', path, undefined, targetOptions(target))

  if (!response?.ok) throw new Error(errorMessage(response))
}

module.exports = {
  errorMessage,
  mcpChange,
  mcpList,
  nativeConfigCall,
  nativeConfigEntries,
  preferencesCall,
}
