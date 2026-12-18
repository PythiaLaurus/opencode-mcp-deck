// @bun
// src/shared/config/contracts.ts
var SIDEBAR_SECTIONS = [
  "limits",
  "todo",
  "subagents",
  "skills",
  "quick_actions",
  "lsp",
  "mcp",
  "code_mode"
];
var QUICK_ACTION_IDS = [
  "session.rename",
  "session.timeline",
  "session.copy",
  "session.export",
  "session.compact",
  "session.list",
  "session.new",
  "session.fork",
  "messages.copy",
  "session.first",
  "session.last",
  "session.messages_last_user",
  "session.message.next",
  "session.message.previous",
  "permission.mode"
];
var SECTION_DEFINITIONS = [
  { name: "limits", label: "Limits" },
  { name: "todo", label: "Todo" },
  { name: "subagents", label: "Subagents" },
  { name: "skills", label: "Skills" },
  { name: "quick_actions", label: "Quick actions" },
  { name: "lsp", label: "LSP" },
  { name: "mcp", label: "MCP" },
  { name: "code_mode", label: "Code Mode" }
];
// src/shared/config/legacy-migration.ts
var LEGACY_SNAPSHOT_DIRECTORIES = ["opencode-navigator"];
var LEGACY_VERSION_FIELDS = {
  last: "lastNavigatorVersion",
  previous: "previousNavigatorVersion"
};
// src/shared/config/limits-refresh.ts
var MAX_LIMITS_REFRESH_MINUTES = Math.floor(2147483647 / 60000);
// src/shared/config/plugin-identity.ts
var PLUGIN_ID = "opencode-mcp-deck";
var TOGGLE_COMMAND = `${PLUGIN_ID}.toggle`;
var FOCUS_COMMAND = `${PLUGIN_ID}.focus`;
var SEARCH_COMMAND = `${PLUGIN_ID}.search`;
var DEFAULT_SEARCH_KEY = "ctrl+shift+k";
export { SIDEBAR_SECTIONS, QUICK_ACTION_IDS, SECTION_DEFINITIONS, LEGACY_SNAPSHOT_DIRECTORIES, LEGACY_VERSION_FIELDS, PLUGIN_ID, DEFAULT_SEARCH_KEY };
