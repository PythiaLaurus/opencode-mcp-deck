import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { desktopPresentation } from '../sidebar-settings/server/desktop'
import { readSessionLayout, stateRoot } from '../sidebar-settings/server/mcp-deck-preferences'

import { allowedNames, changeConnection, localApi, localInventory, sanitize, switchable } from './backend'
import { type Target, targets } from './groups'
import { mobileLabels } from './labels'

import type { Row } from './backend'
import type { Context } from '@opencode/plugin/promise/plugin'

type Choice = { value: string; label: string }
type Question = { title: string; options: Choice[]; answer: (choice: string) => Promise<void> }
type Pending = {
  id: string
  expire: ReturnType<typeof setTimeout>
  question: Question
  until: number
  creating: boolean
  consumed: boolean
}

function menuLabel(language: unknown) {
  return language ? mobileLabels(language).command : 'MCP Deck'
}

function matches(actual: Row[], expected: Row[]) {
  const byName = new Map(expected.map((row) => [row.name, row]))

  return (
    actual.length === expected.length &&
    actual.every((row) => {
      const item = byName.get(row.name)

      return item?.status === row.status && item.action === row.action
    })
  )
}

// Inspect the host's resolved documents for this directory, never command input.
// Retain only names and a digest to invalidate a review on a same-name edit.
async function configured(api: ReturnType<typeof localApi>, directory: string) {
  const documents = await api(`/api/config?location[directory]=${encodeURIComponent(directory)}`)

  if (!Array.isArray(documents)) throw new Error('Missing configuration')

  const allowed = new Set<string>()
  const revision = createHash('sha256')

  for (const document of documents) {
    if (document?.type !== 'document') continue

    const definitions = document.info?.mcp?.servers

    if (definitions === undefined) continue

    if (!definitions || typeof definitions !== 'object' || Array.isArray(definitions))
      throw new Error('Invalid MCP configuration')

    revision.update(JSON.stringify(definitions))
    for (const [name, value] of Object.entries(definitions)) {
      if (
        value &&
        typeof value === 'object' &&
        'type' in value &&
        (value.type === 'local' || value.type === 'remote') &&
        switchable(name)
      )
        allowed.add(name)
    }
  }

  return { allowed, revision: revision.digest('hex') }
}

async function scope(host: Context, makeApi: typeof localApi) {
  if (host.location.workspaceID) return null

  const file: unknown = host.options?.mobileSettings
  const folder = host.location.directory

  try {
    if (file === undefined) {
      const names = host.options?.mobileWritable

      if (names !== undefined && (!Array.isArray(names) || names.length === 0)) return null

      const source = await readFile(join(stateRoot(), 'service.json'), 'utf8')
      const service = JSON.parse(source)

      if (
        service.pid !== process.pid ||
        typeof service.password !== 'string' ||
        !service.password ||
        !isAbsolute(folder)
      )
        return null

      const api = makeApi({ origin: service.url, password: service.password })

      if (names !== undefined)
        return { source, allowed: allowedNames(folder, names), api, registered: String(service.url) }

      const { allowed, revision } = await configured(api, folder)

      if (allowed.size === 0) return null

      return { source: source + revision, allowed, api, registered: String(service.url) }
    }

    if (typeof file !== 'string' || !isAbsolute(file)) return null

    const source = await readFile(file, 'utf8')
    const settings = JSON.parse(source.replace(/^\u{FEFF}/u, ''))

    if (settings.directory !== folder || !settings.writable?.length) return null

    return { source, allowed: allowedNames(folder, settings.writable), api: makeApi(settings) }
  } catch {
    return null
  }
}

export async function setupDeckCommand(host: Context, makeApi = localApi, readLayout = readSessionLayout) {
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
          // Phones display the message and title. Desktop uses the description alone.
          metadata: { message: directory },
          fields: [
            {
              key: 'choice',
              type: 'string',
              title: question.title,
              description: `${question.title} · ${directory}`,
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

      return sanitize(listing.data, allowed, true)
    }
    async function report(title: string) {
      await ask({ title, options: [close, refresh], answer: async () => list() })
    }
    let text = mobileLabels(host.options?.mobileLanguage)
    const close = { value: 'close', label: text.close }
    const refresh = { value: 'refresh', label: text.refresh }

    async function snapshot(access: Awaited<ReturnType<typeof scope>>) {
      const layout = await readLayout(host, sessionID)
      const display = await desktopPresentation(host, access?.registered, layout.mcpServerGroups)

      return { layout, display }
    }

    async function review(
      target: Target,
      rows: Row[],
      layout: string,
      access: NonNullable<Awaited<ReturnType<typeof scope>>>,
    ) {
      const { changes, group } = target
      const names = changes.map((row) => row.name).join(', ')
      const action = changes[0].action!
      const label = text[action]
      const expected = action === 'connect' ? 'connected' : 'disabled'
      const deadline = Date.now() + 60_000
      const remaining = rows.map((row) => ({ ...row }))
      let verified = 0

      async function apply() {
        await check()
        await host.permission.assert({
          sessionID,
          action: 'deck_change',
          resources: ['*'],
          metadata: { name: names, action, directory },
        })

        if (writing) throw new Error('Busy')

        writing = true
        try {
          for (const row of changes) {
            const current = await scope(host, makeApi)

            if (!current || current.source !== access.source) throw new Error('Review expired')

            await check()
            const remote = await localInventory(current.api, directory, sessionID, current.allowed, true)
            const native = await inventory(current.allowed)

            if (
              !matches(remote.rows, remaining) ||
              !matches(native, remaining) ||
              JSON.stringify(await snapshot(current)) !== layout
            )
              throw new Error('Inventory changed')

            await check()

            if (!active() || Date.now() >= deadline) throw new Error('Review expired')

            await changeConnection(current.api, directory, row)
            const next = await inventory(current.allowed)

            if (next.every((item) => !(item.name === row.name && item.status === expected)))
              throw new Error('Unverified')

            verified++
            const changed = remaining.find((item) => item.name === row.name)!

            changed.status = expected
            changed.action = action === 'connect' ? 'disconnect' : 'connect'
          }
        } finally {
          writing = false
        }
      }

      await ask({
        title: text.review(label, group ?? names),
        options: [{ value: 'refresh', label: text.back }, { value: 'apply', label: text.confirm(label, names) }, close],
        answer: async (decision) => {
          if (decision === 'refresh') return list()

          try {
            await apply()
          } catch {
            if (active()) await report(text.unverified(verified, changes.length))

            return
          }
          const result = text.status[expected]

          const summary = group ? `${group} · ${verified}/${changes.length}` : names

          await report(`${summary} · ${result}`)
        },
      })
    }
    async function list() {
      await check()
      await host.permission.assert({ sessionID, action: 'deck_inventory', resources: ['*'] })
      const access = await scope(host, makeApi)
      const current = await snapshot(access)
      const { server, name, language } = current.display
      // OpenCode caches commands separately for each directory. Desktop may
      // have delivered a new language through a different location's RPC.
      const next = menuLabel(language)

      if (description !== next) {
        description = next
        await host.command.reload().catch(() => {})
      }

      text = mobileLabels(language)
      close.label = text.close
      refresh.label = text.refresh
      const rows = await inventory(access?.allowed ?? new Set<string>())

      if (rows.length === 0) return report(text.empty)

      const entries = targets(rows, current.layout, server, text, name || text.ungrouped)
      // Native option descriptions always occupy a separate, unindented line.
      const options = entries.map(({ value, label, changes, group }) => {
        const action = changes[0]?.action

        if (!action) return { value, label: access ? `${label} · ${text.readOnly}` : label }

        const suffix = group ? `${text[action]} × ${changes.length}` : text[action]

        return { value, label: `${label} → ${suffix}` }
      })

      await ask({
        title: access ? name || hostname() : text.statusOnly,
        options: [...options, refresh, close],
        answer: async (value) => {
          if (value === 'refresh') return list()

          const entry = entries.find((item) => item.value === value)!

          if (!access || entry.changes.length === 0) return report(entry.label.trim())

          await review(entry, rows, JSON.stringify(current), access)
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
  const display = await desktopPresentation(host)
  let description = menuLabel(display.language)
  const registration = await host.command.transform((editor) =>
    editor.add({
      name: 'deck',
      description,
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
