export {
  type GroupTransition,
  recordTransition,
  groupFields,
  layoutKey,
  restoreGroups,
  moveGroup,
} from './model/group-edit'
export { applyPreferencesUpdate } from './model/reducer'
export { builtInPreferences } from './model/built-ins'
export { groupLayout, parseGroupLayout, applyGroupLayout, mergeGroupLayouts } from './model/group-sync'
export {
  MAX_GROUP_NAME_LENGTH,
  MAX_GROUP_STORED_LENGTH,
  SERVER_GROUP_PREFIX,
  canonicalGroupStoragePath,
  groupPathKey,
  normalizeGroupStorageValue,
  normalizeMcpGroupPath,
  parseServerGroupIdentity,
  serverGroupScopeKey,
  scopedMcpIdentity,
  validGroupOrderName,
} from './model/group-assignments'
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
