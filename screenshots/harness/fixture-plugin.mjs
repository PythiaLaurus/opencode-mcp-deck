import mcpDeck from '/workspace/dist/tui.js'
import { createFixtureDispatch } from './fixture-commands.mjs'

const FIXTURE_NOW = 1_893_456_000_000
const DIRECTORY = '/workspace/atlas-console'
const SCENE = process.env.SCREENSHOT_SCENE ?? 'hero'
const mcpStatuses = SCENE === 'mcp-error' ? {
  metrics: { status: 'failed', error: 'HTTP 403: Synthetic authentication failure. Check the workspace token and reconnect.' },
} : {
  browser: { status: 'connected' },
  docs: { status: 'connected' },
  issue_tracker: { status: 'disabled' },
  metrics: { status: 'failed', error: 'Synthetic authentication error' },
  repository: { status: 'disabled' },
}

function service(target, methods) {
  return new Proxy(target, {
    get(value, property) {
      if (property in methods) return methods[property]

      const member = Reflect.get(value, property, value)

      return typeof member === 'function' ? member.bind(value) : member
    },
  })
}

async function openScene(api) {
  const { dispatch } = createFixtureDispatch(api, { settle: 180 })

  if (SCENE === 'mcp-error') {
    await dispatch('opencode-mcp-deck.focus.mcp')
    for (let i = 0; i < 4; i++) await dispatch('opencode-mcp-deck.navigation.next')
    // Move from the favorite control past the server toggle to error details.
    for (let i = 0; i < 2; i++) await dispatch('opencode-mcp-deck.navigation.right')

    return dispatch('opencode-mcp-deck.navigation.activate')
  }

  if (['hero', 'sidebar-mcp', 'text-fallback'].includes(SCENE)) return

  // Zero-based menu choices starting at MCP settings.
  const path = {
    'settings-mcp': [],
    'settings-mcp-groups': [0],
    'mcp-assignment': [0, 1],
    'settings-scope': [2],
    'mcp-clear': [6],
    'mcp-presets': [1],
    'mcp-preset-actions': [1, 1],
    'mcp-preset-preview': [1, 1, 0],
  }[SCENE]

  if (!path) throw new Error(`Unknown MCP scene: ${SCENE}`)

  await dispatch('opencode-mcp-deck.settings')
  for (const index of path) {
    for (let i = 0; i < index; i++) await dispatch('opencode-mcp-deck.selection-menu.next')
    await dispatch('opencode-mcp-deck.selection-menu.select')
  }
}

export default {
  id: 'opencode-mcp-deck-screenshot-fixture',
  async tui(api, options, meta) {
    Date.now = () => FIXTURE_NOW
    api.kv.set('dismissed_getting_started', true)
    const state = service(api.state, {
      ready: true,
      path: { ...api.state.path, directory: DIRECTORY, worktree: DIRECTORY },
      mcp: () => Object.entries(mcpStatuses).map(([name, status]) => ({ name, ...status })),
    })
    const client = service(api.client, {
      mcp: service(api.client.mcp, {
        status: () => Promise.resolve({ data: mcpStatuses }),
        connect: () => Promise.resolve({ data: true }),
        disconnect: () => Promise.resolve({ data: true }),
      }),
    })

    await mcpDeck.tui(service(api, { state, client }), options, meta)
    setTimeout(() => {
      void openScene(api).then(() => {
        api.renderer.requestRender()

        return Bun.write('/tmp/mcp-deck-fixture.ready', 'ready\n')
      }).catch((error) => Bun.write('/tmp/mcp-deck-fixture.error', String(error)))
    }, 1800)
  },
}
