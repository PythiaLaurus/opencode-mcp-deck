// Local launch routing adapted from Session Orbit (MIT, see LICENSE).
import { Model, type Plugin } from '@opencode/plugin'
import { randomUUID } from 'node:crypto'

import { desktopPresentation } from '../sidebar-settings/server/desktop'

import { servePanel } from './endpoint'
import { type RefreshBlockedReason, enableDefaultApps, launchAccess, offerLauncher, refreshLauncher } from './service'

import type { AISDKHooks } from '@opencode/plugin/promise/aisdk'
import type { Session } from '@opencode/schema/session'

type LanguageModelV3 = NonNullable<AISDKHooks['language']['language']>

const local = Model.ID.make('mcp-deck-local-v1')
const adapter = 'mcp-deck-panel-v1'
const tool = 'deck_open'
const marker = '/deck'
const unavailable = 'MCP Deck · Panel unavailable'

// OpenCode renders MCP Apps on completed tool messages. No network transport,
// credentials or user prompts are used by this two-step local adapter.
function launcher(provider: string): LanguageModelV3 {
  return {
    specificationVersion: 'v3',
    provider,
    modelId: local,
    supportedUrls: {},
    async doGenerate() {
      throw new Error('MCP Deck only handles panel launches')
    },
    async doStream({ prompt, tools }) {
      const part = prompt.at(-1)
      const input = part?.role === 'user' && part.content.length === 1 ? part.content[0] : undefined
      const text = input?.type === 'text' ? input.text : ''
      const show = /^deck-[0-9a-f-]{36}$/.test(text) && tools?.some((t) => t.name === tool)

      return {
        stream: new ReadableStream({
          start(c) {
            c.enqueue({ type: 'stream-start', warnings: [] })

            if (show) c.enqueue({ type: 'tool-call', toolCallId: text, toolName: tool, input: '{}' })
            else {
              c.enqueue({ type: 'text-start', id: 'ack' })
              c.enqueue({
                type: 'text-delta',
                id: 'ack',
                delta: text === 'done' ? 'MCP Deck' : unavailable,
              })
              c.enqueue({ type: 'text-end', id: 'ack' })
            }

            c.enqueue({
              type: 'finish',
              finishReason: { unified: show ? 'tool-calls' : 'stop', raw: undefined },
              usage: {
                inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 0, text: 0, reasoning: 0 },
              },
            })
            c.close()
          },
        }),
      }
    },
  }
}

export async function setupDeckCommand(ctx: Plugin.Context) {
  if (
    ctx.options?.deckCommand === false ||
    ctx.options?.mobile === false ||
    !ctx.command?.transform ||
    !ctx.aisdk?.hook ||
    !ctx.mcp?.transform ||
    !ctx.session?.hook
  )
    return

  const commands = await ctx.command.list()

  if (commands.data.some((item) => item.name === 'deck')) return

  await enableDefaultApps(ctx)

  let zh = false

  async function updateLanguage() {
    const { language } = await desktopPresentation(ctx)
    const next = typeof language === 'string' && /^zh/iu.test(language)

    if (next === zh) return

    zh = next
    await ctx.command.reload?.().catch(() => {})
  }
  await updateLanguage()
  const active = new Map<string, string>()
  // Reloading a Location cancels a pending permission but OpenCode may still
  // run the tool-result step. Persist only the two IDs until the turn settles.
  const prefix = 'panel-launch/'
  const key = (session: string, token: string) => `${prefix}${session}/${token}`
  const recovering = new Map<string, Set<string>>()
  let after: string | undefined

  do {
    const page = await ctx.storage.scan({ prefix, after })

    for (const entry of page.entries) {
      const [session, token] = entry.key.slice(prefix.length).split('/', 2)

      if (session && token) {
        const tokens = recovering.get(session) ?? new Set<string>()

        tokens.add(token)
        recovering.set(session, tokens)
      }
    }
    after = page.next
  } while (after)
  const launching = new Set<string>()
  const forget = async (session: string, token: string) => {
    if (active.get(session) === token) active.delete(session)

    const tokens = recovering.get(session)

    if (tokens) {
      tokens.delete(token)

      if (tokens.size === 0) recovering.delete(session)
    }

    await ctx.storage.remove(key(session, token)).catch(() => {})
  }
  const panel = servePanel(ctx)
  let stopped = false
  const registrations: { dispose: () => Promise<void> }[] = [panel]
  // Track each hook as soon as it registers so partial setup is disposable.
  const track = (registration: { dispose: () => Promise<void> }) => {
    registrations.push(registration)
  }
  const stop = async () => {
    stopped = true
    active.clear()
    launching.clear()
    recovering.clear()
    await Promise.allSettled(registrations.map((r) => r.dispose()))
    registrations.length = 0
  }

  // Prune orphaned panel-launch keys left behind by deleted or archived sessions.
  if (recovering.size > 0) {
    void (async () => {
      const snapshotEntries = Array.from(recovering, ([sessionID, tokens]) => [sessionID, [...tokens]] as const)

      for (const [sessionID, tokens] of snapshotEntries) {
        if (stopped) return

        const alive = await ctx.session
          .get({ sessionID })
          .then(
            (info) =>
              info.id === sessionID && info.location.directory === ctx.location.directory && info.time.archived == null,
          )
          .catch((error: unknown) => {
            const info = error as { _tag?: unknown; name?: unknown }

            return info?._tag !== 'SessionNotFoundError' && info?.name !== 'SessionNotFoundError'
          })

        if (!alive && !stopped) {
          for (const token of tokens) await forget(sessionID, token)
        }
      }
    })()
  }

  try {
    track(
      await ctx.aisdk.hook('sdk', (e) => {
        if (e.package === adapter && e.model.id === local) e.sdk = { languageModel: () => launcher(e.model.providerID) }
      }),
    )
    track(
      await ctx.model.transform((ed) => {
        for (const {
          provider: { id },
        } of ed.provider.list()) {
          if (ed.get(id, local)) continue

          ed.update(id, local, (m) => {
            m.enabled = false
            m.package = `aisdk:${adapter}`
            // OpenCode checks the inherited transcript BEFORE the context hook.
            // Zero means no finite input window in 2.6.7. The local adapter only
            // reads a marker; the default 200k window can compact away its ID.
            m.limit = { context: 0, output: 256 }
          })
        }
      }),
    )
    // Keep concurrent ordinary inputs in the native inbox until after the tool
    // result. Never change the selection saved on the session.
    track(
      await ctx.session.hook('prompt', (e) => {
        const token = active.get(e.sessionID)

        if (token && e.metadata?.mcpDeckPanel !== token) e.delivery = 'queue'
      }),
    )
    track(
      await ctx.session.hook('experimental.model.resolve', async (e) => {
        if (stopped) return

        const current = active.get(e.sessionID)

        if (e.kind === 'title' && current) {
          e.model = { providerID: e.model.providerID, id: local }

          return
        }

        const recovered = recovering.get(e.sessionID)

        if (e.kind !== 'primary' || (!current && !recovered?.size)) return

        // Resolution follows inbox promotion. A session ID alone cannot
        // distinguish the command from a concurrent prompt or a later turn.
        const history = await ctx.session.context({ sessionID: e.sessionID })

        if (stopped) return

        let last = history.at(-1)

        for (let i = history.length - 2; i >= 0 && last?.type === 'synthetic'; i--) last = history.at(i)

        let token: unknown

        if (last?.type === 'user' && last.text === marker) token = last.metadata?.mcpDeckPanel

        if (last?.type === 'assistant' && last.model.id === local)
          token = last.content.filter((p) => p.type === 'tool').find((p) => p.name === tool)?.id

        if (recovered) {
          for (const old of recovered) if (old !== token) await forget(e.sessionID, old)

          if (stopped) return
        }

        if (typeof token !== 'string' || (active.get(e.sessionID) !== token && !recovered?.has(token))) return

        if (recovered?.has(token)) {
          await forget(e.sessionID, token)

          if (stopped) return

          active.set(e.sessionID, token)
          const release = async () => {
            if (!stopped) await forget(e.sessionID, token)
          }

          void ctx.session.wait({ sessionID: e.sessionID }).then(release).catch(release)
        }

        e.model = { providerID: e.model.providerID, id: local }
      }),
    )
    track(
      await ctx.session.hook('title', (e) => {
        if (e.model.id === local || active.has(e.sessionID)) e.result = 'MCP Deck'
      }),
    )
    const hideLauncher = (e: { tools: Record<string, unknown> }) => {
      if (panel.owned()) delete e.tools[tool]
    }

    track(await ctx.session.hook('generate', hideLauncher))
    track(await ctx.session.hook('compaction', hideLauncher))
    track(
      await ctx.session.hook('context', (e) => {
        if (e.model.id !== local) return hideLauncher(e)

        const token = active.get(e.sessionID)
        const last = e.messages.at(-1)
        const open =
          token &&
          last?.role === 'user' &&
          last.metadata?.mcpDeckPanel === token &&
          panel.ready() &&
          Object.hasOwn(e.tools, tool)
        const done =
          token &&
          last?.role === 'tool' &&
          last.content.some(
            (p) => p.type === 'tool-result' && p.name === tool && p.id === token && !p.result.type.startsWith('error'),
          )

        for (const name of Object.keys(e.tools)) if (!open || name !== tool) delete e.tools[name]
        const result = done ? 'done' : 'failed'

        e.messages = [
          {
            role: 'user',
            content: [{ type: 'text', text: open ? token : result }],
          },
        ]
        e.system = []

        if (!open) active.delete(e.sessionID)
      }),
    )

    function blockedRefreshMessage(reason: RefreshBlockedReason) {
      if (reason === 'busy:terminals')
        return zh
          ? '此项目有打开的终端，暂时无法自动刷新 MCP Apps。请先关闭该项目中的终端后再选 /deck。'
          : 'This project has open terminals blocking first-use refresh. Close its terminals when safe and select /deck again.'

      if (reason === 'busy:requests')
        return zh
          ? '此项目有待处理的授权请求或表单。请先处理后再选 /deck。'
          : 'This project has pending permission requests or forms. Resolve them and select /deck again.'

      if (reason === 'busy:work')
        return zh
          ? '此项目仍有运行中的会话或后台任务。请等待完成后再选 /deck。'
          : 'This project has active sessions or background jobs. Wait for them to finish and select /deck again.'

      return zh
        ? '此项目仍有任务、授权请求、表单或终端。请等项目空闲后再选 /deck。'
        : 'This project has active work, pending requests or open terminals. Select /deck again when it is idle.'
    }

    async function launchPanel(sessionID: Session.ID, refreshed = false): Promise<void> {
      if (stopped || active.has(sessionID) || launching.has(sessionID)) return

      launching.add(sessionID)
      try {
        const session = await ctx.session.get({ sessionID })

        if (
          session.id !== sessionID ||
          session.location.directory !== ctx.location.directory ||
          session.time.archived != null
        )
          throw new Error('MCP Deck: session unavailable')

        if (session.revert || (session.time.busy ?? 0) > (session.time.idle ?? 0))
          throw new Error(zh ? '请等当前回复结束后再打开 MCP Deck' : 'Wait until the session is idle')

        await updateLanguage()
        await panel.start()

        if (!panel.ready() && !refreshed) {
          const launch = await refreshLauncher(ctx, sessionID).catch(() => {})

          if (typeof launch === 'string') throw new Error(blockedRefreshMessage(launch))

          if (launch) {
            launching.delete(sessionID)

            return launch(sessionID)
          }
        }

        const access = panel.ready() ? await launchAccess(ctx, sessionID) : 'off'

        if (access === 'off')
          throw new Error(
            zh
              ? '无法打开 MCP Apps。请确认服务器支持此功能。如有「设置 → MCP Deck → MCP Apps（实验性）」开关，请检查是否已开启。'
              : 'MCP Apps unavailable. Check server support and, if present, the switch in Settings → MCP Deck → MCP Apps (Experimental).',
          )

        if (access === 'pending')
          throw new Error(
            zh
              ? '此会话有待处理的输入。请在空闲会话中选择 /deck。'
              : 'This session has pending input. Select /deck in an idle session.',
          )

        if (stopped || active.has(sessionID)) return

        const token = `deck-${randomUUID()}`

        active.set(sessionID, token)
        const release = async () => {
          if (!stopped) await forget(sessionID, token)
        }

        try {
          await ctx.storage.set(key(sessionID, token), true)

          if (stopped) {
            await forget(sessionID, token)

            return
          }

          await ctx.session.prompt({
            sessionID,
            text: marker,
            metadata: { mcpDeckPanel: token },
            // Join dormant shell notifications in the same local step.
            delivery: 'steer',
          })
          // Return control to the mobile client before permission UI is
          // needed. Waiting here would also block on queued ordinary chat.
          void ctx.session.wait({ sessionID }).then(release).catch(release)
        } catch (error) {
          await release()
          throw error
        }
      } finally {
        launching.delete(sessionID)
      }
    }

    track(
      await ctx.command.transform((ed) =>
        ed.add({
          name: 'deck',
          description: zh ? 'MCP Deck · 分组与开关' : 'MCP Deck',
          execute: ({ sessionID }) => launchPanel(sessionID),
        }),
      ),
    )

    if (ctx.options?.mobile === true) await panel.prepare().catch(() => {})

    offerLauncher(ctx, (id) => launchPanel(id, true))

    return stop
  } catch (error) {
    await stop()
    throw error
  }
}
