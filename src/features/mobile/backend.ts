import { createHash, randomUUID } from 'node:crypto'
import { request } from 'node:http'

import { mcpSwitchState, mcpToggleAction } from '../../../gui/mcp-logic'

import { type Layout, targets } from './groups'

export type Row = { name: string; title?: string; status: string; action?: 'connect' | 'disconnect' }
export type Inventory = { directory: string; rows: Row[] }
type Settings = { origin: string; username?: string; password?: string }
type Write = { method: 'POST' | 'DELETE' } | { method: 'PATCH'; body: { experimental: { mcp_apps: true } } }
type Api = (path: string, write?: Write) => Promise<unknown>
export function switchable(name: string) {
  return /^[\p{L}\p{M}\p{N}_.-]+$/u.test(name) && name !== '.' && name !== '..' && name.toLowerCase() !== 'deck'
}

export function localApi({ origin, username = 'opencode', password }: Settings): Api {
  if (typeof origin !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/u.test(origin))
    throw new Error('Invalid loopback origin')

  if (typeof username !== 'string' || (password !== undefined && typeof password !== 'string'))
    throw new Error('Invalid auth')

  const port = Number(new URL(origin).port || 80)

  return (path, write) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: write?.method ?? 'GET',
          ...(write?.method === 'PATCH' && { headers: { 'Content-Type': 'application/json' } }),
          signal: AbortSignal.timeout(10_000),
          ...(password && { auth: `${username}:${password}` }),
        },
        (response) => {
          response.on('error', reject)

          if (response.statusCode !== (write ? 204 : 200)) {
            response.resume()
            reject(Object.assign(new Error('Host refused request'), { status: response.statusCode }))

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
      req.end(write?.method === 'PATCH' ? JSON.stringify(write.body) : undefined)
    })
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid record')

  return value as Record<string, unknown>
}

type Access = Pick<Set<string>, 'has'>

export function sanitize(input: unknown, allowed: Access): Row[] {
  if (!Array.isArray(input)) throw new Error('Invalid list')

  const names = new Set<string>()

  return input.map((entry) => {
    const item = record(entry)
    const { name } = item

    if (typeof name !== 'string') throw new Error('Invalid name')

    const status = record(item.status).status

    if (!name.trim() || /[\p{Cc}\p{Cf}]/u.test(name) || names.has(name) || typeof status !== 'string')
      throw new Error('Ambiguous list')

    names.add(name)
    const action = mcpToggleAction(status)
    const visible = action ? status : 'unknown'

    const title =
      typeof item.title === 'string' && item.title !== name && !/[\p{Cc}\p{Cf}]/u.test(item.title)
        ? item.title
        : undefined

    return { name, title, status: visible, ...(action && status !== 'pending' && allowed.has(name) && { action }) }
  })
}

export function locationQuery(folder: string) {
  return `?location[directory]=${encodeURIComponent(folder)}`
}

export async function localInventory(api: Api, folder: string, session: string, allowed: Access) {
  if (!/^ses_[A-Za-z0-9_-]{1,180}$/u.test(session)) throw new Error('Invalid session')

  const query = locationQuery(folder)
  const info = record(record(await api(`/api/session/${session}`)).data)

  if (info.id !== session || record(info.location).directory !== folder || record(info.time).archived != null)
    throw new Error('Stale session')

  const data = record(await api(`/api/mcp${query}`))

  if (record(data.location).directory !== folder) throw new Error('Stale folder')

  const rows = sanitize(data.data, allowed)

  return { directory: folder, rows }
}

export function changeConnection(api: Api, folder: string, row: Row) {
  if (!row.action || !switchable(row.name)) throw new Error('Invalid server')

  return api(`/api/experimental/mcp/${encodeURIComponent(row.name)}/${row.action}${locationQuery(folder)}`, {
    method: 'POST',
  })
}

export type Snapshot = {
  rows: Row[]
  name: string
  server: string
  layout: Layout
  revision: string
  desired?: Choices
  language?: string
  remember?: (names: string[], action: NonNullable<Row['action']>) => Promise<void>
  write?: (row: Row) => Promise<unknown>
}

type Choices = Record<string, string>
type Ticket = { token: string; fingerprint: string; transient: Choices; server: string }

// Store a digest rather than a live Snapshot: a snapshot holds the host API,
// session closures and every row. Refresh replaces only this session's token.
function fingerprint(state: Snapshot) {
  const { revision, server, name, layout, rows, desired } = state
  const inventory = rows.map((row) => [row.name, row.title, row.status, row.action, desired?.[row.name]] as const)

  inventory.sort(([a], [b]) => {
    if (a === b) return 0

    return a < b ? -1 : 1
  })

  return createHash('sha256')
    .update(JSON.stringify([revision, server, name, layout, !!desired, inventory]))
    .digest('hex')
}

export function reviews(directory: string, inspect: (session: string, verify: boolean) => Promise<Snapshot>) {
  const tickets = new Map<string, Ticket>()
  let writing = false

  async function list(session: string, previous = tickets.get(session)) {
    tickets.delete(session)
    const state = await inspect(session, false)
    const transient: Choices = Object.create(null)

    if (!state.desired && previous?.server === state.server) {
      for (const row of state.rows) {
        const intent = previous.transient[row.name]

        if (intent && mcpSwitchState(row.status, intent).result) transient[row.name] = intent
      }
    }

    const entries = targets(state.rows, state.layout, state.server, state.name, state.desired ?? transient)
    const token = randomUUID()

    tickets.set(session, { token, fingerprint: fingerprint(state), transient, server: state.server })

    return {
      token,
      directory,
      name: state.name,
      language: state.language,
      entries: entries.map(({ members: _members, ...entry }) => entry),
    }
  }

  async function change(session: string, input: Record<string, unknown>) {
    const ticket = tickets.get(session)

    if (writing || !ticket || input.token !== ticket.token) throw new Error('Refresh required')

    tickets.delete(session)
    writing = true
    try {
      const expected = await inspect(session, true)

      if (!expected.write || fingerprint(expected) !== ticket.fingerprint) throw new Error('Stale inventory')

      const choices = expected.desired ?? ticket.transient
      const entries = targets(expected.rows, expected.layout, expected.server, expected.name, choices)
      const entry = entries.find((item) => (item.group ? item.group === input.group : item.name === input.name))

      if (!entry?.action || entry.action !== input.action || entry.changes.length === 0)
        throw new Error('Invalid change')

      const action = entry.action
      const desired = action === 'connect' ? 'enabled' : 'disabled'
      const status = action === 'connect' ? 'connected' : 'disabled'
      const members = entry.members ?? [entry.name]

      // Remember the entire writable subtree, including already matching rows.
      await expected.remember?.(members, action)
      for (const name of members)
        Object.defineProperty(choices, name, { value: desired, enumerable: true, configurable: true })

      let completed = 0

      for (const name of entry.changes) {
        const current = await inspect(session, true)
        const row = current.rows.find((item) => item.name === name)

        if (!current.write || !row?.action || fingerprint(current) !== fingerprint(expected)) break

        // Cancelling a failed choice can be a preference-only operation.
        if (row.status !== status) {
          try {
            await current.write({ ...row, action })
          } catch {
            // The request might have reached the host. Only read back; never retry.
          }
          const next = await inspect(session, false)
          const updated = next.rows.find((item) => item.name === name)

          if (updated?.status !== status) break

          const original = expected.rows.find((item) => item.name === name)!

          original.status = updated.status
          original.action = updated.action
        }

        completed++
      }

      return {
        ...(await list(session, ticket)),
        verified: completed === entry.changes.length,
        completed,
        total: entry.changes.length,
      }
    } finally {
      writing = false
    }
  }

  return { list, change }
}
