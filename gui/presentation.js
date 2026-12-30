const { preferencesCall } = require('./rpc')

const BOOT_RETRY_MS = [1000, 2000, 4000, 8000]

// Only send each server its own label. Keep this independent of group sync:
// a rename must work even if the user disabled sharing group layouts.
function watchPresentation(ctx, scheduler = task, repeat = setInterval) {
  const servers = ctx.GetService('Servers')
  const server = ctx.GetService('Server')
  const i18n = ctx.GetService('I18n')
  const sent = new Map()
  const inflight = new Map()
  const pending = new Set()
  const retries = new Map()
  const retryTimers = new Map()
  let disposed = false

  function clearRetry(key) {
    const timer = retryTimers.get(key)

    if (timer !== undefined) {
      clearTimeout(timer)
      retryTimers.delete(key)
    }
  }

  function localeLanguage() {
    const locale = i18n.Locale?.()
    const id = locale?.id ?? ''
    const tag = locale?.tag ?? ''

    return id === 'zh' || id === 'zht' || /^zh(?:[-_]|$)/iu.test(id) || /^zh\b/iu.test(tag) ? 'zh' : 'en'
  }

  function scheduleRetry(key) {
    clearRetry(key)

    if (disposed) return

    if (servers.List().every((info) => info.key !== key || info.state !== 'ready')) return

    const attempt = retries.get(key) ?? 0

    if (attempt >= BOOT_RETRY_MS.length) return

    retries.set(key, attempt + 1)
    const timer = setTimeout(() => {
      retryTimers.delete(key)

      if (!disposed && servers.List().some((info) => info.key === key && info.state === 'ready')) refresh()
    }, BOOT_RETRY_MS[attempt])

    timer?.unref?.()
    retryTimers.set(key, timer)
  }

  function refresh() {
    if (disposed) return

    const language = localeLanguage()
    const visible = new Set()

    for (const { key, name, state } of servers.List()) {
      if (state !== 'ready' || !name || /[?#@]/u.test(key) || /:\/\/[^/]*@/u.test(name)) continue

      visible.add(key)
      const input = { server: key, name, language }
      const signature = JSON.stringify(input)

      if (sent.get(key) === signature) continue

      if (inflight.has(key)) {
        if (inflight.get(key) !== signature) pending.add(key)

        continue
      }

      inflight.set(key, signature)
      scheduler.spawn(async () => {
        try {
          const plugins = await server.RequestAsync('GET', '/api/plugin', undefined, { server: key })

          if (
            !plugins?.ok ||
            !plugins.json?.data?.some(
              (entry) => entry.id === 'opencode-mcp-deck.todo-server' && entry.state?.status === 'active',
            )
          ) {
            scheduleRetry(key)

            return
          }

          await preferencesCall(server, { serverId: key }, 'desktopPresentation', input)
          sent.set(key, signature)
          retries.delete(key)
          clearRetry(key)
        } catch {
          scheduleRetry(key)
        } finally {
          inflight.delete(key)

          if (pending.delete(key) && !disposed) refresh()
        }
      })
    }
    for (const key of sent.keys()) if (!visible.has(key)) sent.delete(key)
    for (const key of retries.keys()) {
      if (visible.has(key)) continue

      retries.delete(key)
      clearRetry(key)
    }
  }

  servers.Changed.Connect(refresh)
  i18n.Changed.Connect(refresh)
  const interval = repeat(refresh, 30_000)
  const signal = scheduler?.signal

  function dispose() {
    if (disposed) return

    disposed = true

    if (interval !== undefined) clearInterval(interval)

    for (const timer of retryTimers.values()) clearTimeout(timer)

    retryTimers.clear()
  }

  if (signal?.aborted) dispose()
  else signal?.addEventListener?.('abort', dispose, { once: true })

  refresh()
}

module.exports = { watchPresentation }
