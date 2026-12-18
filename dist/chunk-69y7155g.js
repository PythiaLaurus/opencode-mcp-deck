// @bun
// src/features/sidebar-settings/ui/trusted-skills-dialog.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { createMemo } from "solid-js";
import { SelectionMenu } from "./tui.js";
var RESET_ALL = "__reset_all__";
function TrustedSkillsDialog2(props) {
  const options = createMemo(() => {
    const locations = props.preferences.trustedSkillLocations();
    if (locations.length === 0)
      return [{
        title: "Every skill requires confirmation",
        value: "empty",
        description: "No trusted skills",
        icon: "info"
      }];
    return [{
      title: "Require confirmation for all",
      value: RESET_ALL,
      description: `Revoke trust for ${locations.length} skill${locations.length === 1 ? "" : "s"}`,
      icon: "reset"
    }, ...locations.map((location) => ({
      title: location.split("/").at(-2) ?? location,
      value: location,
      description: location,
      icon: "checked"
    }))];
  });
  return _$createComponent(SelectionMenu, {
    get api() {
      return props.api;
    },
    title: "Trusted skills",
    get options() {
      return options();
    },
    onSelect: (option) => {
      if (option.value === RESET_ALL)
        props.preferences.resetSkillConfirmations();
      else if (option.value !== "empty")
        props.preferences.revokeSkillConfirmation(option.value);
    }
  });
}

export { TrustedSkillsDialog2 };
