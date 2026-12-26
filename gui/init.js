const plugin = require('@opencode/plugin')
const ui = require('@opencode/ui')
const version = require('./version')
const { renderInfoDialog, renderNativeConfigDialog, renderPresetDialog } = require('./dialogs')
const { renderPanel, composerPill } = require('./panel')
const { registerPicker } = require('./picker-dialog')
const { createRuntime } = require('./runtime')
const { renderSettingsActions, renderSettingsPage } = require('./settings')

module.exports = plugin.defineWindow((ctx) => {
  const runtime = createRuntime(ctx)
  const Toast = ctx.GetService('Toast')
  const t = runtime.t

  runtime.start()
  ctx.AddComposerPill?.(composerPill(runtime, ui))

  ctx.AddCommand({
    id: 'open',
    title: t('Open MCP Deck'),
    group: t('MCP Deck'),
    requiresSession: true,
    run: () => runtime.openPanel(),
  })
  ctx.AddCommand({
    id: 'settings',
    title: t('MCP Deck settings'),
    group: t('MCP Deck'),
    run: () => runtime.openSettings(),
  })
  ctx.AddCommand({
    id: 'version',
    title: t('MCP Deck version'),
    group: t('MCP Deck'),
    run: () => Toast.Show({ title: t('MCP Deck {{version}}', { version }), variant: 'default' }),
  })

  ctx.AddPanel({
    id: 'mcpDeck',
    title: t('MCP Deck'),
    icon: 'mcp',
    width: 340,
    mobile: { title: t('MCP Deck'), order: 50, kind: 'drawer', icon: 'mcp' },
    render: (view, props) => renderPanel(view, runtime, ui, props),
  })

  ctx.AddSettingsPage({
    id: 'settings',
    title: t('MCP Deck'),
    icon: 'mcp',
    renderActions: (view) => renderSettingsActions(view, runtime, ui),
    render: (view, props) => {
      runtime.checkSettingsServer()

      return renderSettingsPage(view, runtime, ui, props)
    },
  })

  ctx.AddDialog({
    id: 'mcp-deck-info',
    title: t('MCP server details'),
    size: 'tall',
    render: (view) => renderInfoDialog(view, runtime, ui),
  })

  ctx.AddDialog({
    id: 'mcp-deck-presets',
    title: t('MCP presets'),
    size: 'tall',
    render: (view) => renderPresetDialog(view, runtime, ui),
  })

  ctx.AddDialog({
    id: 'mcp-deck-native-config',
    title: t('MCP settings'),
    size: 'tall',
    onDismiss: () => runtime.nativeConfigDismissed(),
    render: (view) => renderNativeConfigDialog(view, runtime, ui),
  })

  registerPicker(ctx, runtime, ui)
})
