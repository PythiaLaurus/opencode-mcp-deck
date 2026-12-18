// Canonical paths and explicit migration sources for persisted user data.
export const USER_SETTINGS_DIRECTORY = '.opencode-mcp-deck'
export const USER_SETTINGS_FILENAME = 'settings.json'
export const PROJECT_SETTINGS_FILE = '.opencode/mcp-deck.json'

export const LEGACY_STATE_DIRECTORIES = ['opencode-pretty-sidebar', 'opencode-navigator'] as const
export const LEGACY_USER_SETTINGS_DIRECTORIES = ['.opencode-navigator'] as const
export const LEGACY_PROJECT_SETTINGS_FILES = ['.opencode/navigator.json'] as const
export const LEGACY_PORTABLE_SETTINGS_FORMATS = ['opencode-navigator/settings'] as const
export const LEGACY_SNAPSHOT_DIRECTORIES = ['opencode-navigator'] as const
export const LEGACY_VERSION_FIELDS = {
  last: 'lastNavigatorVersion',
  previous: 'previousNavigatorVersion',
} as const
