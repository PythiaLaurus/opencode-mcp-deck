export function mcpToggleAction(status: string): 'connect' | 'disconnect' | undefined {
  if (status === 'disabled') return 'connect'

  if (
    status === 'connected' ||
    status === 'failed' ||
    status === 'needs_auth' ||
    status === 'needs_client_registration' ||
    status === 'pending'
  )
    return 'disconnect'

  return undefined
}
