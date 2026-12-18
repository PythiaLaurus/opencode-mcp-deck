const plugin = require('@opencode/plugin')
const ui = require('@opencode/ui')
const version = require('./version')
const { renderInfoDialog, renderPresetDialog } = require('./dialogs')
const { renderPanel } = require('./panel')
const { createRuntime } = require('./runtime')
const { renderSettingsActions, renderSettingsPage } = require('./settings')

module.exports = plugin.defineWindow((ctx) => {
  const runtime = createRuntime(ctx)
  const Toast = ctx.GetService('Toast')

  runtime.start()

  ctx.AddCommand({
    id: 'open',
    title: 'Open MCP Deck',
    group: 'MCP Deck',
    requiresSession: true,
    run: () => runtime.openPanel(),
  })
  ctx.AddCommand({
    id: 'settings',
    title: 'MCP Deck settings',
    group: 'MCP Deck',
    run: () => runtime.openSettings(),
  })
  ctx.AddCommand({
    id: 'version',
    title: 'MCP Deck version',
    group: 'MCP Deck',
    run: () => Toast.Show({ title: `MCP Deck ${version}`, variant: 'default' }),
  })

  ctx.AddPanel({
    id: 'mcpDeck',
    title: 'MCP Deck',
    icon: 'mcp',
    width: 340,
    mobile: { title: 'MCP Deck', order: 50, kind: 'drawer', icon: 'mcp' },
    render: (view) => renderPanel(view, runtime, ui),
  })

  ctx.AddSettingsPage({
    id: 'settings',
    title: 'MCP Deck',
    description: 'MCP management settings.',
    icon: 'mcp',
    renderActions: (view) => renderSettingsActions(view, runtime, ui),
    render: (view, props) => renderSettingsPage(view, runtime, ui, props),
  })

  ctx.AddDialog({
    id: 'mcp-deck-info',
    title: 'MCP server details',
    size: 'large',
    render: (view) => renderInfoDialog(view, runtime, ui),
  })

  ctx.AddDialog({
    id: 'mcp-deck-presets',
    title: 'MCP presets',
    size: 'large',
    render: (view) => renderPresetDialog(view, runtime, ui),
  })
})
