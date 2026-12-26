const { preferencesCall } = require('./rpc')

// Only send each server its own label. Keep this independent of group sync:
// a rename must work even if the user never enabled sharing group layouts.
function watchPresentation(ctx, scheduler = task, repeat = setInterval) {
  const servers = ctx.GetService('Servers')
  const server = ctx.GetService('Server')
  const i18n = ctx.GetService('I18n')
  const sent = new Map()
  const running = new Set()

  function refresh() {
    const language = /^zh(?:[-_]|$)/iu.test(i18n.Locale().id) ? 'zh' : 'en'
    const visible = new Set()

    for (const { key, name, state } of servers.List()) {
      if (state !== 'ready' || !name || /[?#@]/u.test(key) || /:\/\/[^/]*@/u.test(name)) continue

      visible.add(key)
      const input = { server: key, name, language }
      const signature = JSON.stringify(input)

      if (sent.get(key) === signature || running.has(key)) continue

      running.add(key)
      scheduler.spawn(async () => {
        let success = false

        try {
          const plugins = await server.RequestAsync('GET', '/api/plugin', undefined, { server: key })

          if (
            !plugins?.ok ||
            !plugins.json?.data?.some(
              (entry) => entry.id === 'opencode-mcp-deck.todo-server' && entry.state?.status === 'active',
            )
          )
            return

          await preferencesCall(server, { serverId: key }, 'desktopPresentation', input)
          sent.set(key, signature)
          success = true
        } catch {
          // The peer may be offline, still activating or on an older version.
        } finally {
          running.delete(key)

          if (success) refresh()
        }
      })
    }
    for (const key of sent.keys()) if (!visible.has(key)) sent.delete(key)
  }

  servers.Changed.Connect(refresh)
  i18n.Changed.Connect(refresh)
  repeat(refresh, 30_000)
  refresh()
}

module.exports = { watchPresentation }
