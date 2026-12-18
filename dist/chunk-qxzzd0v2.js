// @bun
import {
  PLUGIN_ID
} from "./chunk-g1wvkbk3.js";

// src/features/keyboard-help/model/open-keyboard-help.tsx
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { createDialogStack } from "./tui.js";

// src/features/keyboard-help/ui/keyboard-help-loader.tsx
import { insert as _$insert } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { Suspense, lazy } from "solid-js";
var HelpView = lazy(async () => {
  const path = import.meta.url.includes("/dist/tui.js") ? "./sidebar-shortcuts.js" : "../../../sidebar-shortcuts";
  const module = await import(path);
  return {
    default: module.KeyboardHelpDialog
  };
});
// src/features/keyboard-help/ui/keyboard-help-dialog.tsx
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/solid";
import { Index, onCleanup } from "solid-js";
import { DialogSurface, useIcons } from "./tui.js";
function KeyboardHelpDialog2(props) {
  const dimensions = useTerminalDimensions();
  const icons = useIcons();
  let body;
  const keys = ["up", "down", "pageup", "pagedown"];
  const unregister = props.api.keymap.registerLayer({
    mode: "modal",
    commands: keys.map((_key, index) => ({
      name: `opencode-navigator.keyboard-help.scroll.${index}`,
      run: () => body?.scrollBy([-1, 1, -8, 8][index])
    })),
    bindings: keys.map((key, index) => ({
      key,
      cmd: `opencode-navigator.keyboard-help.scroll.${index}`
    }))
  });
  onCleanup(unregister);
  const theme = () => props.api.theme.current;
  const hints = () => [`${icons.key("up")}/k and ${icons.key("down")}/j move \xB7 ${icons.key("enter")} activates`, `${icons.key("enter")} on a filter starts typing \xB7 ${icons.key("esc")} returns`, `Todo: ${icons.key("enter")} on All / Active / Finished changes the view`, `MCP: ${icons.key("enter")} toggles a group`, "Show all / Show less expands or limits the filtered list", `Skills: ${icons.key("enter")} shows description and source \xB7 ${icons.icon("recent")} marks recent skills`, "Navigator Settings: Ctrl+,", `Navigator shortcuts: ${props.shortcuts?.map(({
    key,
    label
  }) => `${key} ${label}`).join(" \xB7 ") || "use the configured sidebar shortcut"}`, `Search Everything: shortcut in Settings ${icons.icon("right")} Behavior`, `Search: type \xB7 ${icons.key("up/down")} results \xB7 ${icons.key("tab/shift+tab")} tabs \xB7 ${icons.key("enter")} run`, `${icons.key("esc")} leaves the sidebar \xB7 ${icons.key("?")} opens this help`];
  return _$createComponent3(DialogSurface, {
    get api() {
      return props.api;
    },
    lift: true,
    get children() {
      return [(() => {
        var _el$ = _$createElement2("text"), _el$2 = _$createTextNode(` Navigator keyboard help`);
        _$insertNode(_el$, _el$2);
        _$insert2(_el$, () => icons.icon("help"), _el$2);
        _$effect((_p$) => {
          var _v$ = TextAttributes.BOLD, _v$2 = theme().text;
          _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "attributes", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp(_el$, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$;
      })(), (() => {
        var _el$3 = _$createElement2("scrollbox");
        _$use((node) => {
          body = node;
        }, _el$3);
        _$setProp(_el$3, "id", "opencode-navigator.keyboard-help.body");
        _$setProp(_el$3, "scrollX", false);
        _$insert2(_el$3, _$createComponent3(Index, {
          get each() {
            return hints();
          },
          children: (hint) => (() => {
            var _el$7 = _$createElement2("text");
            _$setProp(_el$7, "wrapMode", "word");
            _$insert2(_el$7, hint);
            _$effect((_$p) => _$setProp(_el$7, "fg", theme().textMuted, _$p));
            return _el$7;
          })()
        }));
        _$effect((_$p) => _$setProp(_el$3, "height", Math.max(1, Math.min(16, dimensions().height - 13)), _$p));
        return _el$3;
      })(), (() => {
        var _el$4 = _$createElement2("text"), _el$5 = _$createTextNode(` scroll \xB7 `), _el$6 = _$createTextNode(` close`);
        _$insertNode(_el$4, _el$5);
        _$insertNode(_el$4, _el$6);
        _$insert2(_el$4, () => icons.key("up/down"), _el$5);
        _$insert2(_el$4, () => icons.key("esc"), _el$6);
        _$effect((_$p) => _$setProp(_el$4, "fg", theme().textMuted, _$p));
        return _el$4;
      })()];
    }
  });
}
// src/features/sidebar-shortcuts/model/sidebar-shortcut-mode.ts
import { createSignal } from "solid-js";

// src/features/sidebar-shortcuts/model/shortcut-actions.ts
import { supportsSidebarSection } from "./tui.js";
var ACTIONS = [
  {
    key: "h",
    label: "Toggle sidebar",
    icon: "sections",
    group: "navigate",
    command: "session.sidebar.toggle",
    section: undefined
  },
  { key: "t", label: "Todo", icon: "todo", group: "navigate", command: `${PLUGIN_ID}.focus.todo`, section: "todo" },
  {
    key: "a",
    label: "Subagents",
    icon: "subagents",
    group: "navigate",
    command: `${PLUGIN_ID}.focus.subagents`,
    section: "subagents"
  },
  {
    key: "s",
    label: "Skills",
    icon: "skills",
    group: "navigate",
    command: `${PLUGIN_ID}.focus.skills`,
    section: "skills"
  },
  {
    key: "q",
    label: "Quick actions",
    icon: "actions",
    group: "navigate",
    command: `${PLUGIN_ID}.focus.quick_actions`,
    section: "quick_actions"
  },
  { key: "l", label: "LSP", icon: "lsp", group: "navigate", command: `${PLUGIN_ID}.focus.lsp`, section: "lsp" },
  { key: "m", label: "MCP", icon: "mcp", group: "navigate", command: `${PLUGIN_ID}.focus.mcp`, section: "mcp" },
  {
    key: "c",
    label: "Check update",
    icon: "search",
    group: "updates",
    command: `${PLUGIN_ID}.check-update`,
    section: undefined
  },
  {
    key: "u",
    label: "Update Navigator",
    icon: "update",
    group: "updates",
    command: `${PLUGIN_ID}.update-navigator`,
    section: undefined
  }
];

// src/features/sidebar-shortcuts/model/sidebar-shortcut-mode.ts
var ENTRY_COMMAND = `${PLUGIN_ID}.sidebar-shortcuts.enter`;
var CANCEL_COMMAND = `${PLUGIN_ID}.sidebar-shortcuts.cancel`;
var MODE = `${PLUGIN_ID}.sidebar-shortcuts`;
// src/features/sidebar-shortcuts/ui/shortcut-hint-loader.tsx
import { lazy as lazy2 } from "solid-js";
var SidebarShortcutHint2 = lazy2(() => {
  const path = import.meta.url.includes("/dist/tui.js") ? "./sidebar-shortcuts.js" : "../../../sidebar-shortcuts";
  return import(path);
});
// src/features/sidebar-shortcuts/ui/shortcut-hint.tsx
import { createComponent as _$createComponent6 } from "@opentui/solid";
import { effect as _$effect4 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { insert as _$insert5 } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement5 } from "@opentui/solid";
import { TextAttributes as TextAttributes3 } from "@opentui/core";
import { useTerminalDimensions as useTerminalDimensions2 } from "@opentui/solid";
import { Show as Show3 } from "solid-js";
import { SelectionBox as SelectionBox2, useIcons as useIcons3 } from "./tui.js";

// src/features/sidebar-shortcuts/ui/shortcut-group.tsx
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { effect as _$effect3 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";
import { For, Show as Show2 } from "solid-js";

// src/features/sidebar-shortcuts/ui/shortcut-key.tsx
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { effect as _$effect2 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";
import { TextAttributes as TextAttributes2 } from "@opentui/core";
import { Show } from "solid-js";
import { SelectionBox, useIcons as useIcons2 } from "./tui.js";
function ShortcutKey(props) {
  const icons = useIcons2();
  const theme = () => props.api.theme.current;
  const keyWidth = () => props.keyLabel.length + 2;
  return (() => {
    var _el$ = _$createElement3("box"), _el$3 = _$createElement3("box"), _el$5 = _$createElement3("text");
    _$insertNode2(_el$, _el$3);
    _$setProp2(_el$, "height", 1);
    _$setProp2(_el$, "flexDirection", "row");
    _$setProp2(_el$, "gap", 1);
    _$setProp2(_el$, "overflow", "hidden");
    _$insert3(_el$, _$createComponent4(SelectionBox, {
      get width() {
        return keyWidth();
      },
      height: 1,
      flexShrink: 0,
      get backgroundColor() {
        return theme().backgroundElement;
      },
      get children() {
        var _el$2 = _$createElement3("text");
        _$insert3(_el$2, () => props.keyLabel);
        _$effect2((_p$) => {
          var _v$ = theme().accent, _v$2 = TextAttributes2.BOLD;
          _v$ !== _p$.e && (_p$.e = _$setProp2(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp2(_el$2, "attributes", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$2;
      }
    }), _el$3);
    _$insertNode2(_el$3, _el$5);
    _$setProp2(_el$3, "flexDirection", "row");
    _$setProp2(_el$3, "gap", 1);
    _$setProp2(_el$3, "flexShrink", 1);
    _$setProp2(_el$3, "minWidth", 0);
    _$setProp2(_el$3, "overflow", "hidden");
    _$insert3(_el$3, _$createComponent4(Show, {
      get when() {
        return props.width >= 16;
      },
      get children() {
        var _el$4 = _$createElement3("text");
        _$insert3(_el$4, () => icons.icon(props.icon));
        _$effect2((_$p) => _$setProp2(_el$4, "fg", theme().textMuted, _$p));
        return _el$4;
      }
    }), _el$5);
    _$setProp2(_el$5, "wrapMode", "none");
    _$insert3(_el$5, () => props.label);
    _$effect2((_p$) => {
      var _v$3 = props.width, _v$4 = theme().text;
      _v$3 !== _p$.e && (_p$.e = _$setProp2(_el$, "width", _v$3, _p$.e));
      _v$4 !== _p$.t && (_p$.t = _$setProp2(_el$5, "fg", _v$4, _p$.t));
      return _p$;
    }, {
      e: undefined,
      t: undefined
    });
    return _el$;
  })();
}

// src/features/sidebar-shortcuts/ui/shortcut-group.tsx
function ShortcutGroup(props) {
  const itemWidth = () => Math.max(1, Math.floor((props.width - (props.columns - 1) * 2) / props.columns));
  return (() => {
    var _el$ = _$createElement4("box"), _el$3 = _$createElement4("box");
    _$insertNode3(_el$, _el$3);
    _$setProp3(_el$, "gap", 0);
    _$insert4(_el$, _$createComponent5(Show2, {
      get when() {
        return !props.compact;
      },
      get children() {
        var _el$2 = _$createElement4("text");
        _$insert4(_el$2, () => props.title);
        _$effect3((_$p) => _$setProp3(_el$2, "fg", props.api.theme.current.textMuted, _$p));
        return _el$2;
      }
    }), _el$3);
    _$setProp3(_el$3, "flexDirection", "row");
    _$setProp3(_el$3, "flexWrap", "wrap");
    _$setProp3(_el$3, "columnGap", 2);
    _$insert4(_el$3, _$createComponent5(For, {
      get each() {
        return props.actions;
      },
      children: (action) => _$createComponent5(ShortcutKey, {
        get api() {
          return props.api;
        },
        get keyLabel() {
          return action.key;
        },
        get label() {
          return action.label;
        },
        get icon() {
          return action.icon;
        },
        get width() {
          return itemWidth();
        }
      })
    }));
    return _el$;
  })();
}

// src/features/sidebar-shortcuts/ui/shortcut-hint.tsx
function SidebarShortcutHint(props) {
  const dimensions = useTerminalDimensions2();
  const icons = useIcons3();
  const theme = () => props.api.theme.current;
  const width = () => Math.max(1, Math.min(66, dimensions().width - 2));
  const contentWidth = () => Math.max(1, width() - 2);
  const compact = () => dimensions().height < 20;
  const columns = () => compact() ? width() >= 50 ? 3 : 2 : width() >= 50 ? 2 : 1;
  const navigation = () => props.actions.filter((action) => action.group === "navigate");
  const updates = () => props.actions.filter((action) => action.group === "updates");
  const rows = () => Math.ceil(navigation().length / columns()) + Math.ceil(updates().length / columns()) + (compact() ? 0 : 3);
  const bodyHeight = () => Math.min(rows(), Math.max(1, dimensions().height - 8));
  return (() => {
    var _el$ = _$createElement5("box");
    _$setProp4(_el$, "position", "absolute");
    _$setProp4(_el$, "top", 1);
    _$setProp4(_el$, "right", 1);
    _$setProp4(_el$, "zIndex", 2000);
    _$setProp4(_el$, "overflow", "hidden");
    _$insert5(_el$, _$createComponent6(SelectionBox2, {
      id: "opencode-navigator.shortcuts.hint",
      width: "100%",
      get backgroundColor() {
        return theme().backgroundPanel;
      },
      get paddingTop() {
        return dimensions().height < 8 ? 0 : 1;
      },
      get paddingBottom() {
        return dimensions().height < 8 ? 0 : 1;
      },
      get gap() {
        return dimensions().height < 8 ? 0 : 1;
      },
      get children() {
        return [(() => {
          var _el$2 = _$createElement5("text"), _el$3 = _$createTextNode2(` Navigator shortcuts`);
          _$insertNode4(_el$2, _el$3);
          _$setProp4(_el$2, "wrapMode", "none");
          _$insert5(_el$2, () => icons.icon("help"), _el$3);
          _$effect4((_p$) => {
            var _v$ = theme().text, _v$2 = TextAttributes3.BOLD;
            _v$ !== _p$.e && (_p$.e = _$setProp4(_el$2, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = _$setProp4(_el$2, "attributes", _v$2, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$2;
        })(), _$createComponent6(Show3, {
          get when() {
            return dimensions().height >= 10;
          },
          get children() {
            var _el$4 = _$createElement5("scrollbox"), _el$5 = _$createElement5("box");
            _$insertNode4(_el$4, _el$5);
            _$setProp4(_el$4, "scrollX", false);
            _$setProp4(_el$4, "verticalScrollbarOptions", {
              visible: false
            });
            _$setProp4(_el$4, "horizontalScrollbarOptions", {
              visible: false
            });
            _$insert5(_el$5, _$createComponent6(ShortcutGroup, {
              get api() {
                return props.api;
              },
              title: "Navigate",
              get actions() {
                return navigation();
              },
              get width() {
                return contentWidth();
              },
              get columns() {
                return columns();
              },
              get compact() {
                return compact();
              }
            }), null);
            _$insert5(_el$5, _$createComponent6(ShortcutGroup, {
              get api() {
                return props.api;
              },
              title: "Updates",
              get actions() {
                return updates();
              },
              get width() {
                return contentWidth();
              },
              get columns() {
                return columns();
              },
              get compact() {
                return compact();
              }
            }), null);
            _$effect4((_p$) => {
              var _v$3 = bodyHeight(), _v$4 = compact() ? 0 : 1;
              _v$3 !== _p$.e && (_p$.e = _$setProp4(_el$4, "height", _v$3, _p$.e));
              _v$4 !== _p$.t && (_p$.t = _$setProp4(_el$5, "gap", _v$4, _p$.t));
              return _p$;
            }, {
              e: undefined,
              t: undefined
            });
            return _el$4;
          }
        }), _$createComponent6(ShortcutKey, {
          get api() {
            return props.api;
          },
          keyLabel: "Esc",
          label: "Cancel",
          icon: "close",
          get width() {
            return contentWidth();
          }
        })];
      }
    }));
    _$effect4((_p$) => {
      var _v$5 = width(), _v$6 = Math.max(1, dimensions().height - 2), _v$7 = theme().background;
      _v$5 !== _p$.e && (_p$.e = _$setProp4(_el$, "width", _v$5, _p$.e));
      _v$6 !== _p$.t && (_p$.t = _$setProp4(_el$, "maxHeight", _v$6, _p$.t));
      _v$7 !== _p$.a && (_p$.a = _$setProp4(_el$, "backgroundColor", _v$7, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}
export { KeyboardHelpDialog2, SidebarShortcutHint };
