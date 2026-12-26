import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { isAbsolute } from 'node:path'

export type Row = { name: string; status: string; action?: 'connect' | 'disconnect' }
export type Inventory = { directory: string; rows: Row[] }
type Settings = { origin: string; username?: string; password?: string }
type Get = (path: string, write?: boolean) => Promise<unknown>
const safeName = /^[A-Za-z0-9_-]{1,128}$/u

export function switchable(name: string) {
  return /^[\p{L}\p{M}\p{N}_.-]{1,256}$/u.test(name) && name !== '.' && name !== '..' && name.toLowerCase() !== 'deck'
}

export function localApi({ origin, username = 'opencode', password }: Settings): Get {
  if (typeof origin !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/u.test(origin))
    throw new Error('Invalid loopback origin')

  if (typeof username !== 'string' || (password !== undefined && typeof password !== 'string'))
    throw new Error('Invalid auth')

  const port = Number(new URL(origin).port || 80)

  return (path, write = false) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: write ? 'POST' : 'GET',
          signal: AbortSignal.timeout(10_000),
          ...(password && { auth: `${username}:${password}` }),
        },
        (response) => {
          response.on('error', reject)

          if (response.statusCode !== (write ? 204 : 200)) {
            response.resume()
            reject(new Error('Host refused request'))

            return
          }

          let text = ''

          response.setEncoding('utf8')
          response.on('data', (part: string) => {
            text += part

            if (text.length > 2_000_000) response.destroy(new Error('Response too large'))
          })
          response.on('end', () => {
            try {
              resolve(write ? null : JSON.parse(text))
            } catch {
              reject(new Error('Invalid response'))
            }
          })
        },
      )

      req.on('error', reject)
      req.end()
    })
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid record')

  return value as Record<string, unknown>
}

function connectionAction(status: string) {
  if (status === 'disabled') return 'connect'

  return ['connected', 'failed', 'needs_auth'].includes(status) ? 'disconnect' : null
}

export function sanitize(input: unknown, allowed: Set<string>, exact = false): Row[] {
  if (!Array.isArray(input) || input.length > 1000) throw new Error('Invalid list')

  const names = new Set<string>()

  return input.map((entry) => {
    const item = record(entry)
    const { name } = item

    if (typeof name !== 'string') throw new Error('Invalid name')

    const status = record(item.status).status
    const key = exact ? name : name.toLowerCase()

    if (
      !name.trim() ||
      name.length > 256 ||
      /[\p{Cc}\p{Cf}]/u.test(name) ||
      names.has(key) ||
      typeof status !== 'string'
    )
      throw new Error('Ambiguous list')

    names.add(key)
    const action = allowed.has(name) ? connectionAction(status) : undefined
    const visible = ['disabled', 'connected', 'pending', 'failed', 'needs_auth'].includes(status) ? status : 'unknown'

    return { name, status: visible, ...(action && { action }) }
  })
}

export function allowedNames(folder: string, writable: string[] = []) {
  if (
    !isAbsolute(folder) ||
    !Array.isArray(writable) ||
    writable.some((name) => typeof name !== 'string' || !safeName.test(name) || name.toLowerCase() === 'deck')
  )
    throw new Error('Invalid scope')

  return new Set(writable)
}

function locationQuery(folder: string) {
  return `?location[directory]=${encodeURIComponent(folder)}`
}

export async function localInventory(api: Get, folder: string, session: string, allowed: Set<string>, exact = false) {
  if (!/^ses_[A-Za-z0-9_-]{1,180}$/u.test(session)) throw new Error('Invalid session')

  const query = locationQuery(folder)
  const info = record(record(await api(`/api/session/${session}`)).data)

  if (info.id !== session || record(info.location).directory !== folder || record(info.time).archived != null)
    throw new Error('Stale session')

  const data = record(await api(`/api/mcp${query}`))

  if (record(data.location).directory !== folder) throw new Error('Stale folder')

  const rows = sanitize(data.data, allowed, exact)

  return { directory: folder, rows }
}

export function changeConnection(api: Get, folder: string, row: Row) {
  if (!row.action || !switchable(row.name)) throw new Error('Invalid server')

  return api(`/api/experimental/mcp/${encodeURIComponent(row.name)}/${row.action}${locationQuery(folder)}`, true)
}

// One context per unpooled stdio child. Only the host supplies the session ID.
// A review belongs to one listing and one session. Consume it before awaiting I/O.
export function controller(api: Get, folder: string, writable: string[] = [], clock = Date.now) {
  const allowed = allowedNames(folder, writable)
  const tickets = new Map<string, { token: string; until: number; inventory: Inventory }>()

  async function inspect(session: string) {
    const { rows } = await localInventory(api, folder, session, allowed)

    if (rows.every((r) => !(r.name === 'deck' && r.status === 'connected'))) throw new Error('Missing local app')

    return { directory: folder, rows }
  }
  async function list(session: string) {
    tickets.delete(session)
    const inventory = await inspect(session)

    if (tickets.size >= 64) tickets.clear()

    const token = randomUUID()

    tickets.set(session, { inventory, token, until: clock() + 60_000 })

    return { ...inventory, token }
  }
  async function change(session: string, args: Record<string, unknown>) {
    const ticket = tickets.get(session)

    tickets.delete(session)
    const row = ticket?.inventory.rows.find((r) => r.name === args.name)

    if (!ticket || ticket.token !== args.token || !row?.action || row.action !== args.action || clock() >= ticket.until)
      throw new Error('Review required')

    const current = await inspect(session)

    if (JSON.stringify(current) !== JSON.stringify(ticket.inventory) || clock() >= ticket.until)
      throw new Error('Stale review')

    tickets.clear()
    await changeConnection(api, folder, row)
    const next = await list(session)
    const expected = row.action === 'connect' ? 'connected' : 'disabled'

    return { ...next, verified: next.rows.some((item) => item.name === row.name && item.status === expected) }
  }

  return { list, change }
}
