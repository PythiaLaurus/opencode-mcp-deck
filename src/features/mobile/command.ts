import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { isAbsolute } from 'node:path'

import { allowedNames, changeConnection, localApi, localInventory, sanitize } from './backend'

import type { Row } from './backend'
import type { Context } from '@opencode/plugin/promise/plugin'

type Choice = { value: string; label: string; description?: string }
type Question = { title: string; options: Choice[]; answer: (choice: string) => Promise<void> }
type Pending = {
  id: string
  expire: ReturnType<typeof setTimeout>
  question: Question
  until: number
  creating: boolean
  consumed: boolean
}
const close = { value: 'close', label: '关闭 · Close' }
const refresh = { value: 'refresh', label: '刷新 · Refresh' }
const status: Record<string, string> = {
  connected: '已连接 · Connected',
  disabled: '已关闭 · Off',
  failed: '失败 · Failed',
  needs_auth: '需要登录 · Sign in',
  pending: '等待中 · Pending',
  unknown: '未知 · Unknown',
}
const verb = (row: Row) => (row.action === 'connect' ? '连接 · Connect' : '断开 · Disconnect')

// Only the server operator supplies this path. The command accepts no connection parameters.
async function scope(host: Context, makeApi: typeof localApi) {
  const file: unknown = host.options?.mobileSettings
  const folder = host.location.directory

  if (host.location.workspaceID || typeof file !== 'string' || !isAbsolute(file)) return null

  try {
    const source = await readFile(file, 'utf8')
    const settings = JSON.parse(source.replace(/^\u{FEFF}/u, ''))

    if (settings.directory !== folder || !settings.writable?.length) return null

    return { source, allowed: allowedNames(folder, settings.writable), api: makeApi(settings) }
  } catch {
    return null
  }
}

export async function setupDeckCommand(host: Context, makeApi = localApi) {
  const forms = host.session?.form

  if (
    host.options?.deckCommand === false ||
    !host.command?.transform ||
    !forms?.create ||
    !forms.get ||
    !forms.cancel ||
    !host.event?.subscribe ||
    !host.permission?.assert ||
    !host.mcp?.list
  )
    return () => Promise.resolve()

  const existing = await host.command.list?.()

  if (existing?.data.some((item) => item.name === 'deck')) return () => Promise.resolve()

  const directory = host.location.directory
  const stop = new AbortController()
  const sessions = new Map<string, { pending?: Pending }>()
  let writing = false

  async function cancel(sessionID: string, pending?: Pending) {
    if (!pending || pending.consumed) return

    clearTimeout(pending.expire)

    if (pending.creating) return

    pending.consumed = true
    await forms.cancel({ sessionID, formID: pending.id }).catch(() => {})
  }

  async function open(sessionID: string) {
    const previous = sessions.get(sessionID)
    const run: { pending?: Pending } = {}

    sessions.set(sessionID, run)
    const active = () => !stop.signal.aborted && sessions.get(sessionID) === run
    const finish = () => {
      if (active()) sessions.delete(sessionID)
    }

    await cancel(sessionID, previous?.pending)

    async function check() {
      if (!active()) throw new Error('Closed')

      const session = await host.session.get({ sessionID })

      if (
        !active() ||
        session.id !== sessionID ||
        session.location.directory !== directory ||
        session.time.archived != null
      )
        throw new Error('Session unavailable')
    }
    async function ask(question: Question) {
      await check()
      const id = `frm_${randomUUID()}`
      const expire = setTimeout(() => {
        if (run.pending?.id !== id) return

        finish()
        void cancel(sessionID, run.pending)
      }, 60_000)

      expire.unref()
      const pending: Pending = { id, question, expire, until: Date.now() + 60_000, creating: true, consumed: false }

      run.pending = pending
      try {
        const form = await forms.create({
          id,
          sessionID,
          title: 'MCP Deck',
          // Both phone apps show metadata.message above a single field's title.
          // They only use its description when the title is missing.
          metadata: { message: directory },
          fields: [
            {
              key: 'choice',
              type: 'string',
              title: question.title,
              description: directory,
              required: true,
              custom: false,
              options: question.options,
            },
          ],
        })

        if (form.id !== id || form.sessionID !== sessionID) throw new Error('Foreign form')

        pending.creating = false

        if (!active()) await cancel(sessionID, pending)
      } catch {
        clearTimeout(expire)
        finish()
        throw new Error('MCP Deck: form unavailable')
      }
    }

    async function inventory(allowed: Set<string>) {
      await check()
      const listing = await host.mcp.list()

      if (listing.location.directory !== directory) throw new Error('Location changed')

      return sanitize(listing.data, allowed)
    }
    async function report(title: string) {
      await ask({ title, options: [close, refresh], answer: async () => list() })
    }
    async function review(row: Row, rows: Row[], access: NonNullable<Awaited<ReturnType<typeof scope>>>) {
      const allowed = access.allowed
      const deadline = Date.now() + 60_000

      async function apply(decision: string) {
        await check()

        if (decision !== 'apply' || writing) return report('请刷新 · Refresh required')

        await host.permission.assert({
          sessionID,
          action: 'deck_change',
          resources: ['*'],
          metadata: { name: row.name, action: row.action, directory },
        })
        const current = await scope(host, makeApi)

        if (!current || current.source !== access.source) throw new Error('Review expired')

        await check()
        const remote = await localInventory(current.api, directory, sessionID, allowed)
        const native = await inventory(allowed)

        if (JSON.stringify(remote.rows) !== JSON.stringify(rows) || JSON.stringify(native) !== JSON.stringify(rows))
          throw new Error('Inventory changed')

        await check()

        if (!active() || writing || Date.now() >= deadline) throw new Error('Review expired')

        writing = true
        try {
          await changeConnection(current.api, directory, row)
          const next = await inventory(allowed)
          const expected = row.action === 'connect' ? 'connected' : 'disabled'
          const verified = next.some((item) => item.name === row.name && item.status === expected)

          await report(verified ? `${row.name} · ${status[expected]}` : '未确认，请刷新 · Unverified, refresh')
        } finally {
          writing = false
        }
      }
      await ask({
        title: `${verb(row)} ${row.name}? 影响本目录全部会话 · All sessions in this folder`,
        options: [close, { value: 'apply', label: `确认 · ${verb(row)} ${row.name}` }],
        answer: async (decision) => {
          try {
            await apply(decision)
          } catch {
            if (active()) await report('未确认，请刷新 · Unverified, refresh')
          }
        },
      })
    }
    async function list() {
      await check()
      await host.permission.assert({ sessionID, action: 'deck_inventory', resources: ['*'] })
      const access = await scope(host, makeApi)
      const allowed = access?.allowed ?? new Set<string>()
      const rows = await inventory(allowed)

      if (rows.length === 0) return report('没有服务 · No servers')

      const options = rows.map((row, i) => ({
        value: String(i),
        label: `${row.name} · ${status[row.status]}`,
        ...(row.action && { description: verb(row) }),
      }))

      await ask({
        title: access ? '选择服务 · Choose server' : '只读 · Server status',
        options: [...options, refresh, close],
        answer: async (value) => {
          if (value === 'refresh') return list()

          const row = rows[Number(value)]

          if (!access || !row?.action) return report(`${row.name} · ${status[row.status]}`)

          await review(row, rows, access)
        },
      })
    }
    try {
      await list()
    } catch {
      finish()
      throw new Error('MCP Deck: check session and permissions')
    }
  }

  async function receive(sessionID: string, id: string, replied: boolean) {
    const run = sessions.get(sessionID)
    const pending = run?.pending

    if (!run || !pending || pending.id !== id || pending.consumed) return

    clearTimeout(pending.expire)
    pending.consumed = true
    try {
      if (!replied || Date.now() >= pending.until) return

      // Treat the event as a wake-up only. Read the settled answer from its owning session.
      const form = await forms.get({ sessionID, formID: id })

      if (
        sessions.get(sessionID) !== run ||
        form.id !== id ||
        form.sessionID !== sessionID ||
        form.state.status !== 'answered'
      )
        return

      const choice = form.state.answer.choice

      if (
        typeof choice !== 'string' ||
        choice === 'close' ||
        pending.question.options.every((option) => option.value !== choice)
      )
        return

      await pending.question.answer(choice)
    } catch {
      // No retry or raw transport/permission error. The user can reopen /deck.
    } finally {
      // A fast client can answer the next form before the previous create() resolves.
      if (sessions.get(sessionID) === run && run.pending === pending) sessions.delete(sessionID)
    }
  }

  async function listen() {
    const events = host.event.subscribe({
      types: ['form.replied', 'form.cancelled'],
      signal: stop.signal,
    })

    for await (const event of events) {
      if (stop.signal.aborted) return

      void receive(event.data.sessionID, event.data.id, event.type === 'form.replied')
    }
  }
  async function shutdown() {
    stop.abort()
    const pending = [...sessions].map(([sid, run]) => cancel(sid, run.pending))

    sessions.clear()
    await Promise.allSettled(pending)
  }
  const registration = await host.command.transform((editor) =>
    editor.add({
      name: 'deck',
      description: 'MCP Deck · 服务状态 / Server status',
      execute: async ({ sessionID }) => {
        if (stop.signal.aborted) throw new Error('MCP Deck unavailable')

        await open(sessionID)
      },
    }),
  )

  void listen().then(shutdown).catch(shutdown)

  return async () => {
    await shutdown()
    await registration.dispose()
  }
}
