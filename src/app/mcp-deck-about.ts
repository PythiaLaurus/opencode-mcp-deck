import { registerMcpDeckAboutServices } from '../features/sidebar-settings'

import type { ChangelogEntry } from '../entities/mcp-deck-release'
import type { VersionStatus, createVersionUpdateActions } from '../features/version-footer'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function bindMcpDeckAbout(
  api: TuiPluginApi,
  status: VersionStatus,
  updates: ReturnType<typeof createVersionUpdateActions>,
  notes: { readBundledChangelog(): Promise<string>; parseChangelog(source: string): ChangelogEntry[] },
) {
  const dispose = registerMcpDeckAboutServices(api, {
    mcpDeckVersion: __MCP_DECK_VERSION__,
    openCodeVersion: api.app.version,
    checkState: () => status.mcpDeckCheckState?.() ?? { status: 'idle' },
    checking: () => status.mcpDeckCheckState?.().status === 'checking',
    updating: updates.mcpDeckUpdating,
    installed: updates.mcpDeckInstalled,
    installation: updates,
    check: () => status.refreshMcpDeck?.() ?? Promise.resolve('unavailable'),
    update(dialogs) {
      const target = status.mcpDeckUpdate()

      if (target) updates.mcpDeck(target, dialogs)
    },
    changelog: async () => notes.parseChangelog(await notes.readBundledChangelog()),
  })

  api.lifecycle.onDispose(dispose)
}
