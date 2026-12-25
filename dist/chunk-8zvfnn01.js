// @bun
import {
  GroupAssignmentDialog
} from "./chunk-c1kw6ktv.js";

// src/features/sidebar-settings/ui/mcp-groups-dialog.tsx
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { SelectionMenu, useDialogs } from "./tui.js";

// src/features/sidebar-settings/ui/mcp-group-assignment-dialog.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
function McpGroupAssignmentDialog(props) {
  return _$createComponent(GroupAssignmentDialog, {
    get api() {
      return props.api;
    },
    get title() {
      return `Group for ${props.server}`;
    },
    assigned: () => props.preferences.mcpServerGroups?.()[props.server],
    groups: () => [...new Set(Object.values(props.preferences.mcpServerGroups?.() ?? {}))].sort((a, b) => a.localeCompare(b)),
    onAssign: (group) => props.preferences.setMcpServerGroup?.(props.server, group)
  });
}

// src/features/sidebar-settings/ui/mcp-groups-dialog.tsx
function isScopedGroupKey(key) {
  try {
    const value = JSON.parse(key);
    return Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === "string");
  } catch {
    return false;
  }
}
function McpGroupsDialog2(props) {
  const dialogs = useDialogs(props.api);
  const options = () => {
    const live = new Set(props.mcp.list(props.mcp.target()).map((item) => item.name));
    const assigned = Object.keys(props.preferences.mcpServerGroups?.() ?? {}).filter((key) => !isScopedGroupKey(key));
    return [...new Set([...live, ...assigned])].sort((a, b) => a.localeCompare(b)).map((name) => ({
      title: name,
      value: name,
      description: [props.preferences.mcpServerGroups?.()[name] ?? "Ungrouped", !live.has(name) && "not in this folder"].filter(Boolean).join(" \xB7 ")
    }));
  };
  return _$createComponent2(SelectionMenu, {
    get api() {
      return props.api;
    },
    title: "MCP groups",
    get options() {
      return options();
    },
    onSelect: (option) => dialogs.open(() => _$createComponent2(McpGroupAssignmentDialog, {
      get api() {
        return props.api;
      },
      get preferences() {
        return props.preferences;
      },
      get server() {
        return option.value;
      }
    }))
  });
}

export { McpGroupsDialog2 };
