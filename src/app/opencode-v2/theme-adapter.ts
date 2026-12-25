import type { TuiThemeCurrent } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

export function legacyTheme(theme: Plugin.Context['theme']) {
  return {
    primary: theme.hue.interactive[200],
    secondary: theme.categorical[0]?.[200] ?? theme.hue.accent[200],
    accent: theme.hue.accent[200],
    error: theme.text.feedback.error.base,
    warning: theme.text.feedback.warning.base,
    success: theme.text.feedback.success.base,
    info: theme.text.feedback.info.base,
    text: theme.text.base,
    textMuted: theme.text.muted,
    selectedListItemText: theme.text.action.primary.focused,
    background: theme.background.base,
    backgroundPanel: theme.background.raised.base,
    backgroundElement: theme.background.raised.high,
    backgroundMenu: theme.background.raised.max,
    border: theme.border.base,
    borderActive: theme.scrollbar.base,
    borderSubtle: theme.hue.neutral[500],
  } satisfies Partial<TuiThemeCurrent>
}
