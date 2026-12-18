// @bun
import {
  GroupAssignmentDialog
} from "./chunk-c1kw6ktv.js";

// src/features/sidebar-settings/ui/skill-groups-dialog.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { SelectionMenu, useDialogs } from "./tui.js";

// src/features/sidebar-settings/model/skill-groups.ts
import { createEffect, createMemo, untrack } from "solid-js";
function createSkillGroupsModel(skills, preferences) {
  const target = createMemo(() => skills.target());
  createEffect(() => {
    const current = target();
    untrack(() => void skills.refresh(current).catch(() => {}));
  });
  const options = createMemo(() => {
    const live = new Map(skills.list(target()).map((skill) => [skill.location, skill]));
    const assigned = preferences.skillGroups?.() ?? {};
    const entries = [...new Set([...live.keys(), ...Object.keys(assigned)])].filter(Boolean).sort((left, right) => {
      const label = (location) => live.get(location)?.name ?? location.split("/").at(-2) ?? location;
      return label(left).localeCompare(label(right)) || left.localeCompare(right);
    }).map((location) => ({
      title: live.get(location)?.name ?? location.split("/").at(-2) ?? location,
      value: location,
      description: [assigned[location] ?? "Ungrouped", !live.has(location) && "not in workspace", location].filter(Boolean).join(" \xB7 ")
    }));
    const state = skills.state(target());
    if (state.error)
      entries.push({ title: "Retry loading skills", value: "__retry__", description: state.error.message });
    if (entries.length === 0)
      entries.push({
        title: state.status === "loading" ? "Loading skills\u2026" : "No skills in this workspace",
        value: "__empty__",
        description: ""
      });
    return entries;
  });
  return { options, retry: () => skills.refresh(target(), true) };
}

// src/features/sidebar-settings/ui/skill-groups-dialog.tsx
function SkillGroupsDialog2(props) {
  const dialogs = useDialogs(props.api);
  const model = createSkillGroupsModel(props.skills, props.preferences);
  return _$createComponent(SelectionMenu, {
    get api() {
      return props.api;
    },
    title: "Skill groups \xB7 user-wide",
    get options() {
      return model.options();
    },
    onSelect: (option) => {
      if (option.value === "__retry__") {
        model.retry().catch(() => {});
        return;
      }
      if (option.value === "__empty__")
        return;
      const location = option.value;
      dialogs.open(() => _$createComponent(GroupAssignmentDialog, {
        get api() {
          return props.api;
        },
        get title() {
          return `Group for ${option.title}`;
        },
        assigned: () => props.preferences.skillGroups?.()[location],
        groups: () => [...new Set(Object.values(props.preferences.skillGroups?.() ?? {}))].sort((a, b) => a.localeCompare(b)),
        onAssign: (group) => props.preferences.setSkillGroup?.(location, group)
      }));
    }
  });
}

export { SkillGroupsDialog2 };
