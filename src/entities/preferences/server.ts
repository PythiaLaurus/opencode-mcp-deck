export { builtInPreferences } from './model/built-ins'
export { normalizeMcpGroupPath } from './model/group-assignments'
export { normalizePresetName } from './model/preset-name'
export { type PreferencesDocument, parseDesiredMcpStates, resolvePreferences } from './model/schema'
export type { PreferenceTarget, PreferencesUpdate } from './model/updates'
export { previewProjectProfile, saveProjectProfile } from './model/project-profile'
export { createPreferencesStore } from './model/store'
export {
  migrateProjectSettingsFile,
  migrateUserSettingsFile,
  projectSettingsPath,
  userSettingsPath,
} from './model/config-file-migration'
