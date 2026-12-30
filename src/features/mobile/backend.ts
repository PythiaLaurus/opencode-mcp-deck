import { createHash, randomUUID } from 'node:crypto'
import { request } from 'node:http'

import { mcpSwitchState, mcpToggleAction } from '../../../gui/mcp-logic'

import { type Layout, targets } from './groups'
import { BoundedLru } from './lru'

export type Row = { name: string; title?: string; status: string; action?: 'connect' | 'disconnect' }
export type Inventory = { directory: string; rows: Row[] }
type Settings = { origin: string; username?: string; password?: string }
type Write = { method: 'POST' | 'DELETE' } | { method: 'PATCH'; body: { experimental: { mcp_apps: true } } }
type Api = (path: string, write?: Write) => Promise<unknown>
export function switchable(name: string) {
  return /^[\p{L}\p{M}\p{N}_.-]+$/u.test(name) && name !== '.' && name !== '..' && name.toLowerCase() !== 'deck'
}

function requestTimeout(path: string, write?: Write) {
  if (!write) return 10_000

  if (write.method === 'POST' && path.includes('/connect')) return 60_000

  return 20_000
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
          signal: AbortSignal.timeout(requestTimeout(path, write)),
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

export type ReadonlyReason = 'workspace' | 'unregistered' | 'config'

export type Snapshot = {
  rows: Row[]
  name: string
  server: string
  layout: Layout
  revision: string
  desired?: Choices
  language?: string
  readonlyReason?: ReadonlyReason
  remember?: (names: string[], action: NonNullable<Row['action']>) => Promise<void>
  write?: (row: Row) => Promise<unknown>
}

type Choices = Record<string, string>
type Ticket = { token: string; fingerprint: string; server: string }
type TransientState = { server: string; choices: Choices }

export class SessionUnavailableError extends Error {
  readonly definitive: boolean

  constructor(message: string, definitive: boolean) {
    super(message)
    this.name = 'SessionUnavailableError'
    this.definitive = definitive
  }
}

export type ReviewOptions = {
  isAlive?: (session: string) => Promise<boolean>
  maxTransient?: number
  maxTransientBytes?: number
  ticketPruneThreshold?: number
  maxPruneBatch?: number
}

const DEFAULT_MAX_TRANSIENT = 256
const DEFAULT_MAX_TRANSIENT_BYTES = 256 * 1024
const DEFAULT_TICKET_PRUNE_THRESHOLD = 128
const DEFAULT_MAX_PRUNE_BATCH = 128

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

function setChoice(target: Choices, name: string, value: string) {
  Object.defineProperty(target, name, { value, enumerable: true, configurable: true })
}

function cloneChoices(source?: Choices): Choices {
  const copy: Choices = Object.create(null)

  if (!source) return copy

  for (const [name, value] of Object.entries(source)) setChoice(copy, name, value)

  return copy
}

function deriveTransient(state: Snapshot, previous?: TransientState): Choices {
  const transient: Choices = Object.create(null)

  if (state.desired || previous?.server !== state.server) return transient

  for (const row of state.rows) {
    const intent = previous.choices[row.name]

    if (intent && mcpSwitchState(row.status, intent).result) setChoice(transient, row.name, intent)
  }

  return transient
}

function measureTransient(value: TransientState, session: string) {
  let bytes = 64 + (session.length + value.server.length) * 2

  for (const [name, intent] of Object.entries(value.choices)) bytes += 32 + (name.length + intent.length) * 2

  return bytes
}

type InspectFn = (session: string, verify: boolean) => Promise<Snapshot>

async function readbackAfterWrite(
  inspect: InspectFn,
  session: string,
  name: string,
  status: string,
  hasMore: boolean,
): Promise<{ next: Snapshot; verifiedNext: boolean }> {
  try {
    return { next: await inspect(session, hasMore), verifiedNext: hasMore }
  } catch (error) {
    if (!hasMore || (error instanceof SessionUnavailableError && error.definitive)) throw error

    // When a non-final write failed and plugin/loopback inventories temporarily diverged,
    // fall back to read-only readback to preserve visible partial failure reporting
    // without weakening pre-write verification for any subsequent write.
    const fallback = await inspect(session, false)
    const fallbackRow = fallback.rows.find((item) => item.name === name)

    if (fallbackRow?.status === status) throw error

    return { next: fallback, verifiedNext: false }
  }
}

async function applyChanges(params: {
  inspect: InspectFn
  session: string
  expected: Snapshot
  changes: string[]
  action: NonNullable<Row['action']>
  status: string
  recheckFirst: boolean
  isCancelled: () => boolean
}) {
  const { inspect, session, expected, changes, action, status, recheckFirst, isCancelled } = params
  const expectedRows = new Map(expected.rows.map((row) => [row.name, row]))
  let expectedDigest = fingerprint(expected)
  let current: Snapshot | undefined = recheckFirst ? undefined : expected
  let latest = expected
  let completed = 0
  const failed: string[] = []

  const recordUnattempted = (fromIndex: number) => {
    if (isCancelled()) return

    for (const remaining of changes.slice(fromIndex)) {
      const candidate = latest.rows.find((item) => item.name === remaining)

      if (candidate?.status !== status && candidate?.action) failed.push(remaining)
    }
  }

  for (let i = 0; i < changes.length; i++) {
    const name = changes[i]
    const hasMore = i + 1 < changes.length

    if (!current) {
      current = await inspect(session, true)
      latest = current
    }

    const row = current.rows.find((item) => item.name === name)

    if (
      isCancelled() ||
      !current.write ||
      !row?.action ||
      (current !== expected && fingerprint(current) !== expectedDigest)
    ) {
      recordUnattempted(i)
      break
    }

    // Cancelling a failed choice can be a preference-only operation.
    if (row.status !== status) {
      const runWrite = current.write

      current = undefined
      try {
        await runWrite({ ...row, action })
      } catch {
        // The request might have reached the host. Only read back; never retry automatically.
      }

      const { next, verifiedNext } = await readbackAfterWrite(inspect, session, name, status, hasMore)

      latest = next
      const updated = next.rows.find((item) => item.name === name)
      const original = expectedRows.get(name)!

      if (updated) {
        original.status = updated.status
        original.action = updated.action
        original.title = updated.title
        expectedDigest = fingerprint(expected)
      }

      if (updated?.status !== status) {
        failed.push(name)

        // Stop if plugin and loopback inventories diverged; otherwise continue remaining verified siblings.
        if (!verifiedNext) {
          recordUnattempted(i + 1)
          break
        }

        current = next
        continue
      }

      if (verifiedNext) current = next
    }

    completed++
  }

  return { latest, completed, failed }
}

export function reviews(
  directory: string,
  inspect: (session: string, verify: boolean) => Promise<Snapshot>,
  options: ReviewOptions = {},
) {
  const isAlive = options.isAlive
  const ticketPruneThreshold = options.ticketPruneThreshold ?? DEFAULT_TICKET_PRUNE_THRESHOLD
  const maxPruneBatch = Math.max(
    1,
    options.maxPruneBatch ?? Math.min(ticketPruneThreshold * 2, DEFAULT_MAX_PRUNE_BATCH),
  )
  const tickets = new Map<string, Ticket>()
  const transients = new BoundedLru<string, TransientState>({
    max: options.maxTransient ?? DEFAULT_MAX_TRANSIENT,
    maxSize: options.maxTransientBytes ?? DEFAULT_MAX_TRANSIENT_BYTES,
    sizeCalculation: measureTransient,
  })
  const activeLists = new Map<string, { latest: number; committed: number; count: number }>()
  let seq = 0
  let writeEpoch = 0
  let writing = false
  let activeWrite: { session: string; forgotten: boolean } | undefined
  let disposed = false
  let pruning = false
  let nextPruneAt = ticketPruneThreshold
  let highWaterTickets = 0

  function invalidateActiveLists(session: string) {
    const slot = activeLists.get(session)

    if (!slot) return

    const next = ++seq

    slot.latest = next
    slot.committed = next
  }

  function deleteTicket(session: string) {
    tickets.delete(session)

    if (tickets.size <= ticketPruneThreshold) nextPruneAt = ticketPruneThreshold
  }

  function schedulePrune() {
    if (pruning || !isAlive || disposed || tickets.size <= nextPruneAt) return

    pruning = true
    void (async () => {
      let removed = 0

      try {
        const candidates: [string, Ticket][] = []

        for (const entry of tickets) {
          candidates.push(entry)

          if (candidates.length >= maxPruneBatch) break
        }

        for (const [session, ticket] of candidates) {
          if (disposed) break

          if (tickets.get(session) !== ticket || activeLists.has(session) || activeWrite?.session === session) continue

          let alive = true

          try {
            alive = await isAlive(session)
          } catch {
            // Never silently expire a potentially valid authorization on probe error.
            alive = true
          }

          if (
            disposed ||
            tickets.get(session) !== ticket ||
            activeLists.has(session) ||
            activeWrite?.session === session
          )
            continue

          // Rotate checked live tickets to the back so later bounded sweeps inspect unchecked sessions.
          tickets.delete(session)

          if (alive) tickets.set(session, ticket)
          else {
            transients.delete(session)
            removed++
          }
        }
      } finally {
        pruning = false

        if (tickets.size <= ticketPruneThreshold) nextPruneAt = ticketPruneThreshold
        else if (removed > 0) {
          nextPruneAt = ticketPruneThreshold
          schedulePrune()
        } else {
          // Back off geometrically under sustained all-live growth to avoid O(n^2) re-scans.
          nextPruneAt = Math.max(ticketPruneThreshold, tickets.size * 2)
        }
      }
    })()
  }

  function commit(session: string, state: Snapshot, previous?: TransientState, retain = true) {
    const transient = deriveTransient(state, previous)
    const entries = targets(state.rows, state.layout, state.server, state.name, state.desired ?? transient)
    const writable = Boolean(state.write) && entries.some((entry) => entry.action)
    let token = ''

    if (retain && !disposed) {
      if (Object.keys(transient).length > 0) transients.set(session, { server: state.server, choices: transient })
      else transients.delete(session)

      if (writable) {
        token = randomUUID()
        tickets.set(session, { token, fingerprint: fingerprint(state), server: state.server })

        if (tickets.size > highWaterTickets) highWaterTickets = tickets.size

        schedulePrune()
      } else deleteTicket(session)
    } else {
      deleteTicket(session)
      transients.delete(session)
    }

    return {
      token,
      directory,
      name: state.name,
      language: state.language,
      ...(!writable && state.readonlyReason && { readonlyReason: state.readonlyReason }),
      entries: entries.map(({ members: _members, ...entry }) => entry),
    }
  }

  async function list(session: string) {
    if (disposed || writing) throw new Error('Refresh required')

    const startEpoch = writeEpoch
    const gen = ++seq
    let slot = activeLists.get(session)

    if (!slot) {
      slot = { latest: gen, committed: 0, count: 0 }
      activeLists.set(session, slot)
    }

    slot.latest = gen
    slot.count++
    deleteTicket(session)

    try {
      const state = await inspect(session, false)

      if (disposed || writing || gen < slot.committed || writeEpoch !== startEpoch) throw new Error('Stale inventory')

      slot.committed = gen

      return commit(session, state, transients.get(session))
    } catch (error) {
      if (
        error instanceof SessionUnavailableError &&
        error.definitive &&
        !disposed &&
        !writing &&
        slot.latest === gen &&
        writeEpoch === startEpoch &&
        !tickets.has(session)
      )
        transients.delete(session)

      throw error
    } finally {
      slot.count--

      if (slot.count === 0 && activeLists.get(session) === slot) activeLists.delete(session)
    }
  }

  async function change(session: string, input: Record<string, unknown>) {
    const ticket = tickets.get(session)

    if (disposed || writing || !ticket || input.token !== ticket.token) throw new Error('Refresh required')

    deleteTicket(session)
    invalidateActiveLists(session)

    writing = true
    const currentWrite = { session, forgotten: false }

    activeWrite = currentWrite
    try {
      const expected = await inspect(session, true)

      if (disposed || currentWrite.forgotten || !expected.write || fingerprint(expected) !== ticket.fingerprint)
        throw new Error('Stale inventory')

      const previousTransient = transients.get(session)
      const pendingTransient = cloneChoices(
        previousTransient?.server === expected.server ? previousTransient.choices : undefined,
      )
      const choices = expected.desired ?? pendingTransient
      const entries = targets(expected.rows, expected.layout, expected.server, expected.name, choices)

      let action: NonNullable<Row['action']>
      let targetChanges: string[]
      let members: string[]

      if (Array.isArray(input.names)) {
        const requestedAction = input.action === 'connect' || input.action === 'disconnect' ? input.action : undefined

        if (!requestedAction || input.names.length === 0 || input.names.length > 500) throw new Error('Invalid change')

        const unique = [...new Set(input.names)]
        const writableRows = new Map(
          expected.rows.filter((row) => row.action && row.name !== 'deck').map((row) => [row.name, row]),
        )

        if (unique.some((name) => typeof name !== 'string' || !writableRows.has(name)))
          throw new Error('Invalid change')

        action = requestedAction
        targetChanges = unique as string[]
        members = targetChanges
      } else {
        const entry = entries.find((item) => (item.group ? item.group === input.group : item.name === input.name))

        if (!entry?.action || entry.action !== input.action || entry.changes.length === 0)
          throw new Error('Invalid change')

        action = entry.action
        targetChanges = entry.changes
        members = entry.members ?? [entry.name]
      }

      const desired = action === 'connect' ? 'enabled' : 'disabled'
      const status = action === 'connect' ? 'connected' : 'disabled'

      writeEpoch++

      // Remember the entire writable subtree, including already matching rows.
      if (expected.remember) await expected.remember(members, action)

      for (const name of members) setChoice(choices, name, desired)

      if (!expected.desired && !disposed && !currentWrite.forgotten && Object.keys(pendingTransient).length > 0)
        transients.set(session, { server: expected.server, choices: cloneChoices(pendingTransient) })

      const { latest, completed, failed } = await applyChanges({
        inspect,
        session,
        expected,
        changes: targetChanges,
        action,
        status,
        recheckFirst: Boolean(expected.remember),
        isCancelled: () => disposed || currentWrite.forgotten,
      })

      const nextTransient = expected.desired ? undefined : { server: expected.server, choices: pendingTransient }

      return {
        ...commit(session, latest, nextTransient, !currentWrite.forgotten),
        verified: failed.length === 0 && completed === targetChanges.length,
        completed,
        total: targetChanges.length,
        ...(failed.length > 0 && { failed, failedAction: action }),
      }
    } catch (error) {
      if (error instanceof SessionUnavailableError && error.definitive && !disposed) transients.delete(session)

      throw error
    } finally {
      writing = false
      activeWrite = undefined
    }
  }

  function forget(session: string) {
    deleteTicket(session)
    transients.delete(session)
    invalidateActiveLists(session)

    if (activeWrite?.session === session) activeWrite.forgotten = true
  }

  function dispose() {
    disposed = true
    tickets.clear()
    transients.clear()
    nextPruneAt = ticketPruneThreshold
    for (const slot of activeLists.values()) {
      const next = ++seq

      slot.latest = next
      slot.committed = next
    }

    if (activeWrite) activeWrite.forgotten = true
  }

  function stats() {
    return {
      tickets: tickets.size,
      highWaterTickets,
      transients: transients.size,
      transientBytes: transients.calculatedSize,
      highWaterTransients: transients.highWaterEntries,
      highWaterTransientBytes: transients.highWaterBytes,
      inFlight: activeLists.size,
    }
  }

  return { list, change, forget, dispose, stats }
}
