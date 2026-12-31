import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { opencodeStateRoot } from '../../../shared/lib/xdg'

export function stateRoot() {
  return opencodeStateRoot()
}

export async function readRegisteredService(root = stateRoot()) {
  const source = await readFile(join(root, 'service.json'), 'utf8')
  const service = JSON.parse(source) as Record<string, unknown>

  if (
    service.pid !== process.pid ||
    typeof service.password !== 'string' ||
    !service.password ||
    typeof service.url !== 'string' ||
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/u.test(service.url)
  )
    throw new Error('Not the registered OpenCode service')

  const port = Number(new URL(service.url).port || 80)

  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) throw new Error('Not the registered OpenCode service')

  const id = typeof service.id === 'string' && /^[a-zA-Z0-9._-]{1,128}$/u.test(service.id) ? service.id : undefined

  return { source, url: service.url, password: service.password, ...(id && { id }) }
}
