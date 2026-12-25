export type IconStyle = 'nerd' | 'text'
export type SectionIconName = 'mcp'

// Nerd Font glyphs, paired with font-independent ASCII fallbacks.
const ICONS = {
  mcp: ['\u{EB2D}', '[M]'],
  scope: ['\u{EB01}', '@'],
  presets: ['\u{EBD2}', '#'],
  settings: ['\u{EAF8}', '[=]'],
  save: ['\u{EB4B}', 'S'],
  edit: ['\u{EA73}', '[R]'],
  compact: ['\u{EAF5}', '[-]'],
  expanded: ['\u{EAB4}', 'v'],
  collapsed: ['\u{EAB6}', '>'],
  done: ['\u{EAB2}', 'v'],
  busy: ['\u{EA71}', '*'],
  idle: ['\u{EABC}', '-'],
  close: ['\u{EA76}', 'x'],
  error: ['\u{EA87}', '!'],
  retry: ['\u{EA77}', '~'],
  pending: ['\u{F1978}', '...'],
  connected: ['\u{F043E}', '(*)'],
  disconnected: ['\u{F043D}', '( )'],
  favorite: ['\u{EB59}', '*'],
  bookmark: ['\u{F00C0}', '*'],
  bookmarkEmpty: ['\u{F00C3}', '+'],
  info: ['\u{EA74}', 'i'],
  search: ['\u{EA6D}', '/'],
  update: ['\u{F005F}', '^'],
  up: ['\u{EAA1}', '^'],
  down: ['\u{EA9A}', 'v'],
  left: ['\u{EA9B}', '<'],
  right: ['\u{EA9C}', '>'],
  keyEnter: ['\u{EBEA}', 'enter'],
  keyTab: ['\u{F0312}', 'tab'],
  keyEscape: ['\u{F12B7}', 'esc'],
  keySpace: ['\u{F1050}', 'space'],
  delete: ['\u{EA81}', 'del'],
  help: ['\u{EB32}', '?'],
  selectionLeft: ['\u{E0B6}', ' '],
  selectionRight: ['\u{E0B4}', ' '],
  // Inverse corner masks: paint the outside in the backdrop color over a solid selection.
  // Requires OpenCode MCP Deck Corners 1.001; see the installation guide.
  selectionTopLeft: ['\u{10F004}', ' '],
  selectionTopRight: ['\u{10F005}', ' '],
  selectionBottomLeft: ['\u{10F006}', ' '],
  selectionBottomRight: ['\u{10F007}', ' '],
} as const

export type UiIcon = keyof typeof ICONS

export function uiIcon(name: UiIcon, style: IconStyle = 'nerd') {
  return ICONS[name][style === 'text' ? 1 : 0]
}

const KEY_ICONS = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  enter: 'keyEnter',
  tab: 'keyTab',
  esc: 'keyEscape',
  space: 'keySpace',
  '?': 'help',
} as const

export function keyHint(keys: string, style: IconStyle = 'nerd') {
  if (style === 'text') return keys

  return keys
    .split(/([+/])/)
    .map((key) => {
      const icon = KEY_ICONS[key as keyof typeof KEY_ICONS]

      return icon ? uiIcon(icon, style) : key
    })
    .join('')
}

export function sectionIcon(section: SectionIconName, style: IconStyle = 'nerd') {
  return uiIcon(section, style)
}
