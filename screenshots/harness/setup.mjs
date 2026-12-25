import { mkdir, writeFile } from 'node:fs/promises'

const scene = process.env.SCREENSHOT_SCENE ?? 'hero'
const hasCornerFont = process.env.SCREENSHOT_NO_CORNER_FONT !== 'true'
const textStyle = scene === 'text-fallback'
const stateRoot = process.env.XDG_STATE_HOME
const workspace = '/workspace/atlas-console'
const sessionID = 'ses_01J00000000000000000000000'
const preferenceDirectory = `${stateRoot}/opencode/opencode-mcp-deck`
const layout = { sections: { mcp: true }, expanded: { mcp: true }, order: ['mcp'] }
const preferences = {
  global: {
    behavior: {
      persistMcp: false,
      cornerFont: hasCornerFont,
      lspIconStyle: textStyle ? 'text' : 'nerd',
      sectionItemLimits: { mcp: scene === 'sidebar-mcp' ? 3 : 0 },
    },
    layout,
  },
  worktrees: { [workspace]: { layout } },
  user: {
    favoriteMcpServers: ['docs'],
    mcpServerGroups: {
      browser: 'Research',
      issue_tracker: 'Project tools',
      metrics: 'Operations',
      repository: 'Project tools',
      'archived-docs': 'Research',
    },
    mcpPresets: {
      'Documentation only': {
        browser: 'disabled',
        docs: 'enabled',
        issue_tracker: 'disabled',
        metrics: 'disabled',
        repository: 'disabled',
      },
      'Full workspace': {
        browser: 'enabled',
        docs: 'enabled',
        issue_tracker: 'enabled',
        metrics: 'enabled',
        repository: 'enabled',
      },
    },
  },
}
const config = {
  $schema: 'https://opencode.ai/tui.json',
  theme: 'tokyonight',
  plugin: [
    [
      'file:///harness/fixture-plugin.mjs',
      {
        persist_mcp: false,
        icon_style: textStyle ? 'text' : 'nerd',
        focus_key: 'ctrl+shift+f',
        search_key: 'alt+y',
        toggle_key: 'ctrl+shift+b',
      },
    ],
  ],
  plugin_enabled: {
    'internal:sidebar-context': false,
    'internal:sidebar-mcp': false,
    'internal:sidebar-lsp': false,
    'internal:sidebar-todo': false,
  },
}
const session = {
  info: {
    id: sessionID,
    slug: 'mcp-deck-product-tour',
    projectID: 'fixture-project',
    directory: workspace,
    title: 'MCP Deck product tour',
    version: '1.18.30',
    time: { created: 1_893_455_100_000, updated: 1_893_456_000_000 },
  },
  messages: [],
}

await Promise.all([
  mkdir(preferenceDirectory, { recursive: true }),
  mkdir(workspace, { recursive: true }),
  mkdir(process.env.HOME, { recursive: true }),
  mkdir(process.env.XDG_CACHE_HOME, { recursive: true }),
  mkdir(process.env.XDG_CONFIG_HOME, { recursive: true }),
  mkdir(process.env.XDG_DATA_HOME, { recursive: true }),
])
await Promise.all([
  writeFile(`${preferenceDirectory}/preferences.json`, `${JSON.stringify(preferences, null, 2)}\n`),
  writeFile(process.env.OPENCODE_TUI_CONFIG, `${JSON.stringify(config, null, 2)}\n`),
  writeFile('/tmp/mcp-deck-session.json', `${JSON.stringify(session, null, 2)}\n`),
])
