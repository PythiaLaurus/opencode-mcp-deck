import { createContext, useContext } from 'solid-js'

import type { McpItem } from '../../../../entities/mcp/model'
import type { ToolbarPin } from '../../../../entities/preferences/model'
import type { SkillInfo } from '../../../../entities/skill/model'
import type { PinnedToolbarModel } from '../../../../features/pinned-toolbar/model'
import type { Notifications } from '../../../../shared/lib/lifecycle'
import type { LoadingLayoutCache } from '../../../../shared/ui/gui'
import type { MonitoringRuntime } from '../../model'
import type { Ui } from '@opencode/plugin/gui'

export type McpDeckGuiServices = {
  ui: Ui
  runtime: MonitoringRuntime
  notifications: Notifications
  toolbar: PinnedToolbarModel
  sectionLayouts?: LoadingLayoutCache
  onPin(pin: ToolbarPin): void
  onConfigurePin(key: string): void
  onManageToolbar(): void
  onLinkAccount?(): void
  onBankedResets?(): void
  onSettings?(): void
  onEnableTodo(): void
  onArchive(): void
  onSkill(skill: SkillInfo): void
  onMcpInformation(item: McpItem): void
  onCodeModeRun?(id: string): void
  onCodeModeRouting?(server: string): void
  onMcpPresets?(): void
}

export const McpDeckGuiContext = createContext<McpDeckGuiServices>()

export function useMcpDeckGui() {
  const services = useContext(McpDeckGuiContext)

  if (!services) throw new Error('MCP Deck GUI services are unavailable')

  return services
}

export type McpGuiServices = Pick<
  McpDeckGuiServices,
  'ui' | 'onMcpInformation' | 'onCodeModeRouting' | 'onMcpPresets'
> & {
  runtime: {
    catalogs: Pick<NonNullable<MonitoringRuntime['catalogs']>, 'mcp' | 'preferences'> & {
      views: Pick<NonNullable<MonitoringRuntime['catalogs']>['views'], 'mcp'>
    }
    codeMode?: MonitoringRuntime['codeMode']
  }
}

export const McpGuiContext = createContext<McpGuiServices>()

export function useMcpGui(): McpGuiServices {
  const mcp = useContext(McpGuiContext)

  if (mcp) return mcp

  const services = useMcpDeckGui()

  return {
    ...services,
    runtime: {
      get catalogs() {
        return services.runtime.catalogs!
      },
      get codeMode() {
        return services.runtime.codeMode
      },
    },
  }
}
