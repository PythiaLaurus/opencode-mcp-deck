import { hostname } from 'node:os'

import type { Context } from '@opencode/plugin/promise/plugin'

// Track ownership per Location. A native MCP also named deck belongs to the user.
export const panelOwners = new WeakSet<Context>()

const key = 'desktop.presentation'

type Presentation = { server: string; name: string; language: string }

function parse(value: unknown): Presentation | undefined {
  if (!value || typeof value !== 'object') return

  const { server, name, language } = value as Presentation

  if (
    typeof server !== 'string' ||
    !server.trim() ||
    server.startsWith('srv:') ||
    typeof name !== 'string' ||
    !name.trim() ||
    typeof language !== 'string' ||
    !/^(?:en|zh)$/u.test(language) ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(server + name) ||
    /[?#@]/u.test(server) ||
    /:\/\/[^/]*@/u.test(name)
  )
    return

  return { server, name, language }
}

// Presentation only: never use a Desktop key or label as a network address.
export async function saveDesktop(host: Context, input: unknown) {
  const value = parse(input)

  if (!value) throw new Error('Invalid Desktop presentation')

  const previous = await readDesktopServer(host)

  if (previous && previous !== value.server && previous !== 'local' && value.server !== 'local')
    await host.storage.set('desktop.previousServer', previous)

  await host.storage.set(key, value)

  return 'true'
}

// Before Desktop's first update a peer may already have scoped assignments.
// Match only this service's verified address, never another saved peer.
function initialServer(registered?: string, assignments?: Record<string, string>) {
  if (!registered || !assignments) return 'local'

  const keys = Object.keys(assignments)

  if (keys.some((id) => id.startsWith('["local",'))) return 'local'

  const prefix = `[${JSON.stringify(registered)},`

  return keys.some((id) => id.startsWith(prefix)) ? registered : 'local'
}

export async function readDesktopServer(host: Context) {
  const desktop = parse(await host.storage?.get(key).catch(() => {}))

  return desktop?.server
}

export async function desktopPresentation(host: Context, registered?: string, assignments?: Record<string, string>) {
  const desktop = parse(await host.storage?.get(key).catch(() => {}))
  const server = desktop?.server || initialServer(registered, assignments)
  const name = desktop?.name || hostname()

  return { server, name, language: desktop?.language }
}
