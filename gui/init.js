const plugin = require('@opencode/plugin')
const ui = require('@opencode/ui')
const version = require('./version')
const { renderInfoDialog, renderNativeConfigDialog, renderPresetDialog } = require('./dialogs')
const { renderPanel } = require('./panel')
const { registerOrganization } = require('./organization')
const { createRuntime } = require('./runtime')
const { renderSettingsActions, renderSettingsPage } = require('./settings')

module.exports = plugin.defineWindow((ctx) => {
  const runtime = createRuntime(ctx)
  const Toast = ctx.GetService('Toast')
  const t = runtime.t

  runtime.start()

  const commands = []
  const dialogs = new Map()
  const Dialog = ctx.GetService('Dialog')

  function dialog(spec) {
    if (dialogs.has(spec.id) && Dialog.IsOpen(spec.id)) return

    dialogs.get(spec.id)?.Withdraw()
    dialogs.set(spec.id, ctx.AddDialog(spec))
  }

  // The host snapshots these strings at registration. Keep the panel,
  // settings, any active dialog and the runtime mounted across locale changes.
  function localize() {
    for (const entry of commands) entry.Withdraw()
    commands.length = 0
    commands.push(
      ctx.AddCommand({
        id: 'open',
        title: t('Open MCP Deck'),
        group: t('MCP Deck'),
        requiresSession: true,
        run: () => runtime.openPanel(),
      }),
      ctx.AddCommand({
        id: 'settings',
        title: t('MCP Deck settings'),
        group: t('MCP Deck'),
        run: () => runtime.openSettings(),
      }),
      ctx.AddCommand({
        id: 'version',
        title: t('MCP Deck version'),
        group: t('MCP Deck'),
        run: () => Toast.Show({ title: t('MCP Deck {{version}}', { version }), variant: 'default' }),
      }),
    )

    dialog({
      id: 'mcp-deck-info',
      title: t('MCP server details'),
      size: 'tall',
      render: (view) => renderInfoDialog(view, runtime, ui),
    })

    dialog({
      id: 'mcp-deck-presets',
      title: t('MCP presets'),
      size: 'tall',
      render: (view) => renderPresetDialog(view, runtime, ui),
    })

    dialog({
      id: 'mcp-deck-native-config',
      title: t('MCP settings'),
      size: 'tall',
      onDismiss: () => runtime.nativeConfigDismissed(),
      render: (view) => renderNativeConfigDialog(view, runtime, ui),
    })
  }
  localize()
  ctx.GetService('I18n').Changed.Connect(localize)

  ctx.AddPanel({
    id: 'mcpDeck',
    title: t('MCP Deck'),
    icon: 'mcp',
    width: 340,
    mobile: { title: t('MCP Deck'), order: 50, kind: 'drawer', icon: 'mcp' },
    render: (view, props) => renderPanel(view, runtime, ui, props?.width),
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

  registerOrganization(ctx, runtime)
})
