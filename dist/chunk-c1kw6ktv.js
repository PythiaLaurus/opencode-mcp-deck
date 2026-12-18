// @bun
// src/features/sidebar-settings/ui/group-assignment-dialog.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { SelectionMenu, useDialogs } from "./tui.js";
function GroupAssignmentDialog(props) {
  const dialogs = useDialogs(props.api);
  const options = () => [...props.groups().map((group) => ({
    title: group,
    value: `:${group}`,
    description: group === props.assigned() ? "Current" : "Existing group"
  })), {
    title: "Create new group",
    value: "+",
    description: "Type a name"
  }, {
    title: "Ungrouped",
    value: ":",
    description: props.assigned() ? "Remove assignment" : "No group"
  }];
  return _$createComponent(SelectionMenu, {
    get api() {
      return props.api;
    },
    get title() {
      return props.title;
    },
    get options() {
      return options();
    },
    onSelect: (option) => {
      if (option.value !== "+") {
        props.onAssign(option.value.slice(1) || undefined);
        dialogs.back();
        return;
      }
      dialogs.prompt({
        title: props.title,
        value: "",
        onConfirm(value) {
          if (!value.trim())
            throw new Error("Group name is required");
          props.onAssign(value);
          dialogs.back();
          dialogs.back();
        }
      });
    }
  });
}

export { GroupAssignmentDialog };
