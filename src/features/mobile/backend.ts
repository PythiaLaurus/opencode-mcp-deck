import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { hostname } from 'node:os'
import { isAbsolute } from 'node:path'

import { mcpToggleAction } from '../../../gui/mcp-logic'

import { type Entry, type Layout, targets } from './groups'

export type Row = { name: string; title?: string; status: string; action?: 'connect' | 'disconnect' }
export type Inventory = { directory: string; rows: Row[] }
type Settings = { origin: string; username?: string; password?: string }
type Write = { method: 'POST' | 'DELETE' } | { method: 'PATCH'; body: { experimental: { mcp_apps: true } } }
type Api = (path: string, write?: Write) => Promise<unknown>
const safeName = /^[A-Za-z0-9_-]{1,128}$/u

export function switchable(name: string) {
  return /^[\p{L}\p{M}\p{N}_.-]{1,256}$/u.test(name) && name !== '.' && name !== '..' && name.toLowerCase() !== 'deck'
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

export function sanitize(input: unknown, allowed: Access, exact = false): Row[] {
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
    const action = mcpToggleAction(status)
    const visible = action ? status : 'unknown'

    const title =
      typeof item.title === 'string' &&
      item.title !== name &&
      item.title.length <= 256 &&
      !/[\p{Cc}\p{Cf}]/u.test(item.title)
        ? item.title
        : undefined

    return { name, title, status: visible, ...(action && status !== 'pending' && allowed.has(name) && { action }) }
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

export function locationQuery(folder: string) {
  return `?location[directory]=${encodeURIComponent(folder)}`
}

export async function localInventory(api: Api, folder: string, session: string, allowed: Access, exact = false) {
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
  language?: string
  remember?: (names: string[], action: NonNullable<Row['action']>) => Promise<void>
  write?: (row: Row) => Promise<unknown>
}

type Ticket = { token: string; until: number; state: Snapshot; entries: Entry[] }

export function reviews(
  directory: string,
  inspect: (session: string, verify: boolean) => Promise<Snapshot>,
  clock = Date.now,
) {
  const tickets = new Map<string, Ticket>()
  let writing = false

  async function list(session: string) {
    tickets.delete(session)
    const state = await inspect(session, false)
    const entries = targets(state.rows, state.layout, state.server, state.name)
    const token = randomUUID()

    if (tickets.size >= 64) tickets.clear()

    tickets.set(session, { token, until: clock() + 60_000, state, entries })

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

    if (writing || !ticket || input.token !== ticket.token || clock() >= ticket.until)
      throw new Error('Refresh required')

    tickets.delete(session)
    const entry = ticket.entries.find((item) => (item.group ? item.group === input.group : item.name === input.name))

    if (!entry?.action || entry.action !== input.action || entry.changes.length === 0) throw new Error('Invalid change')

    const expected = new Map(ticket.state.rows.map((row) => [row.name, row]))
    const matches = (state: Snapshot) =>
      state.revision === ticket.state.revision &&
      state.name === ticket.state.name &&
      state.server === ticket.state.server &&
      JSON.stringify(state.layout) === JSON.stringify(ticket.state.layout) &&
      state.rows.length === expected.size &&
      state.rows.every((row) => {
        const item = expected.get(row.name)

        return item?.status === row.status && item.action === row.action && item.title === row.title
      })
    const status = entry.action === 'connect' ? 'connected' : 'disabled'
    let completed = 0

    writing = true
    try {
      for (const name of entry.changes) {
        const current = await inspect(session, true)
        const row = current.rows.find((item) => item.name === name)

        if (!matches(current) || !current.write || !row || row.action !== entry.action || clock() >= ticket.until)
          throw new Error('Stale inventory')

        if (!completed && current.remember) {
          // Desktop saves the whole writable subtree once, including members
          // already in the desired state, before starting runtime changes.
          await current.remember(entry.members ?? [entry.name], entry.action)

          if (clock() >= ticket.until) throw new Error('Expired inventory')
        }

        await current.write(row)
        const next = await inspect(session, false)
        const updated = next.rows.find((item) => item.name === name)

        if (updated?.status !== status) break

        completed++
        expected.set(name, updated)
      }
    } catch (error) {
      if (!completed) throw error
    } finally {
      writing = false
    }

    return {
      ...(await list(session)),
      verified: completed === entry.changes.length,
      completed,
      total: entry.changes.length,
    }
  }

  return { list, change }
}

// Standalone stdio installations keep their explicit, folder-bound policy.
export function controller(api: Api, folder: string, writable: string[] = [], clock = Date.now) {
  const allowed = allowedNames(folder, writable)

  return reviews(
    folder,
    async (session) => {
      const { rows } = await localInventory(api, folder, session, allowed)

      if (rows.every((row) => !(row.name === 'deck' && row.status === 'connected')))
        throw new Error('Missing local app')

      return {
        rows,
        layout: {},
        name: hostname(),
        server: 'local',
        revision: '',
        write: (row) => changeConnection(api, folder, row),
      }
    },
    clock,
  )
}
