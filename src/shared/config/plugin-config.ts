import { type PluginSettings, parseSectionItemLimits } from './contracts'

export type PluginConfig = PluginSettings

export function pluginConfig(options: Record<string, unknown> | undefined): PluginConfig {
  const iconStyle =
    options?.icon_style === 'nerd' || options?.icon_style === 'text' ? options.icon_style : options?.lsp_icon_style

  return {
    focusKey:
      typeof options?.focus_key === 'string' && options.focus_key.trim() ? options.focus_key.trim() : 'ctrl+shift+f',
    persistMcp: options?.persist_mcp !== false,
    cornerFont: options?.corner_font !== false,
    iconStyle: iconStyle === 'text' ? 'text' : 'nerd',
    rowDensity: options?.row_density === 'comfortable' ? 'comfortable' : 'compact',
    sectionItemLimits: parseSectionItemLimits(options?.section_item_limits),
  }
}
