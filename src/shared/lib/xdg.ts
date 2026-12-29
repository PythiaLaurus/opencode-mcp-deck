import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

function absoluteEnv(name: string) {
  const value = process.env[name]

  return typeof value === 'string' && value.length > 0 && isAbsolute(value) ? value : undefined
}

export function xdgConfigHome() {
  return absoluteEnv('XDG_CONFIG_HOME') ?? join(homedir(), '.config')
}

export function xdgStateHome() {
  return (
    absoluteEnv('XDG_STATE_HOME') ??
    (process.platform === 'win32' ? absoluteEnv('LOCALAPPDATA') : undefined) ??
    join(homedir(), '.local', 'state')
  )
}

export function opencodeConfigRoot() {
  return absoluteEnv('OPENCODE_CONFIG_DIR') ?? join(xdgConfigHome(), 'opencode')
}

export function opencodeStateRoot() {
  return join(xdgStateHome(), 'opencode')
}
