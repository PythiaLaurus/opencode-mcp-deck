// @bun
import {
  PLUGIN_ID
} from "./chunk-g1wvkbk3.js";

// src/features/sidebar-settings/ui/quick-actions-dialog.tsx
import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/solid";
import { For, createEffect, createMemo, onCleanup } from "solid-js";
import { QUICK_ACTIONS, quickActionLabel } from "./tui.js";
import { DialogSurface, SelectionBox, useDialogScroll, useDialogState, useDialogs, useIcons } from "./tui.js";
function QuickActionsDialog2(props) {
  const order = props.preferences.selectedQuickActionOrder;
  const dialogs = useDialogs(props.api);
  const scroll = useDialogScroll();
  const [selected, setSelected] = useDialogState("selection", order()[0]);
  const actions = createMemo(() => order().map((id) => ({
    ...QUICK_ACTIONS.find((action) => action.command === id)
  })));
  const theme = () => props.api.theme.current;
  const icons = useIcons();
  const dimensions = useTerminalDimensions();
  let body;
  function move(offset) {
    const index = order().indexOf(selected());
    setSelected(order()[(index + offset + order().length) % order().length]);
  }
  const prefix = `${PLUGIN_ID}.quick-actions-settings`;
  createEffect(() => {
    order();
    const id = selected();
    queueMicrotask(() => {
      if (body && !body.isDestroyed)
        body.scrollChildIntoView(`${prefix}.${id}`);
    });
  });
  const unregister = props.api.keymap.registerLayer({
    mode: "modal",
    priority: 1000,
    commands: [{
      name: `${prefix}.previous`,
      run: () => move(-1)
    }, {
      name: `${prefix}.next`,
      run: () => move(1)
    }, {
      name: `${prefix}.toggle`,
      run: () => props.preferences.toggleQuickAction(selected())
    }, {
      name: `${prefix}.up`,
      run: () => props.preferences.moveQuickAction(selected(), -1)
    }, {
      name: `${prefix}.down`,
      run: () => props.preferences.moveQuickAction(selected(), 1)
    }, {
      name: `${prefix}.back`,
      run: dialogs.back
    }],
    bindings: [{
      key: "up",
      cmd: `${prefix}.previous`
    }, {
      key: "down",
      cmd: `${prefix}.next`
    }, {
      key: "return",
      cmd: `${prefix}.toggle`
    }, {
      key: "space",
      cmd: `${prefix}.toggle`
    }, {
      key: "left",
      cmd: `${prefix}.up`
    }, {
      key: "right",
      cmd: `${prefix}.down`
    }, {
      key: "shift+up",
      cmd: `${prefix}.up`
    }, {
      key: "shift+down",
      cmd: `${prefix}.down`
    }, {
      key: "escape",
      cmd: `${prefix}.back`
    }]
  });
  onCleanup(unregister);
  return _$createComponent(DialogSurface, {
    get api() {
      return props.api;
    },
    id: prefix,
    lift: true,
    get children() {
      return [(() => {
        var _el$ = _$createElement("box"), _el$2 = _$createElement("text"), _el$3 = _$createTextNode(` Quick actions`), _el$4 = _$createElement("text"), _el$5 = _$createTextNode(` Back (`), _el$6 = _$createTextNode(`)`);
        _$insertNode(_el$, _el$2);
        _$insertNode(_el$, _el$4);
        _$setProp(_el$, "flexDirection", "row");
        _$setProp(_el$, "justifyContent", "space-between");
        _$insertNode(_el$2, _el$3);
        _$insert(_el$2, () => icons.icon("actions"), _el$3);
        _$insertNode(_el$4, _el$5);
        _$insertNode(_el$4, _el$6);
        _$setProp(_el$4, "onMouseUp", (event) => {
          event.stopPropagation();
          dialogs.back();
        });
        _$insert(_el$4, () => icons.icon("left"), _el$5);
        _$insert(_el$4, () => icons.key("esc"), _el$6);
        _$effect((_p$) => {
          var _v$ = TextAttributes.BOLD, _v$2 = theme().text, _v$3 = theme().textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp(_el$2, "attributes", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp(_el$2, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp(_el$4, "fg", _v$3, _p$.a));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined
        });
        return _el$;
      })(), (() => {
        var _el$7 = _$createElement("text"), _el$8 = _$createTextNode(`Scope: `), _el$9 = _$createTextNode(`. Changes save immediately.`);
        _$insertNode(_el$7, _el$8);
        _$insertNode(_el$7, _el$9);
        _$setProp(_el$7, "wrapMode", "word");
        _$insert(_el$7, () => props.preferences.preferenceScopeLabel(), _el$9);
        _$effect((_$p) => _$setProp(_el$7, "fg", theme().textMuted, _$p));
        return _el$7;
      })(), (() => {
        var _el$0 = _$createElement("scrollbox"), _el$1 = _$createElement("box");
        _$insertNode(_el$0, _el$1);
        _$use((node) => {
          body = node;
          scroll.ref(node);
        }, _el$0);
        _$setProp(_el$0, "scrollX", false);
        _$setProp(_el$1, "gap", 1);
        _$insert(_el$1, _$createComponent(For, {
          get each() {
            return actions();
          },
          children: (action, index) => _$createComponent(SelectionBox, {
            get id() {
              return `${prefix}.${action.command}`;
            },
            flexDirection: "row",
            gap: 1,
            paddingLeft: 1,
            paddingRight: 1,
            get backgroundColor() {
              return _$memo(() => selected() === action.command)() ? theme().backgroundElement : undefined;
            },
            onMouseOver: () => setSelected(action.command),
            onMouseDown: () => {
              setSelected(action.command);
              props.preferences.toggleQuickAction(action.command);
            },
            get children() {
              return [(() => {
                var _el$16 = _$createElement("text"), _el$17 = _$createTextNode(` `), _el$18 = _$createTextNode(`. `), _el$19 = _$createTextNode(` `);
                _$insertNode(_el$16, _el$17);
                _$insertNode(_el$16, _el$18);
                _$insertNode(_el$16, _el$19);
                _$setProp(_el$16, "flexGrow", 1);
                _$insert(_el$16, () => icons.icon(props.preferences.selectedQuickActionVisible(action.command) ? "checked" : "unchecked"), _el$17);
                _$insert(_el$16, () => index() + 1, _el$18);
                _$insert(_el$16, () => icons.action(action.command), _el$19);
                _$insert(_el$16, () => quickActionLabel(props.api, action), null);
                _$effect((_$p) => _$setProp(_el$16, "fg", theme().text, _$p));
                return _el$16;
              })(), (() => {
                var _el$20 = _$createElement("text");
                _$setProp(_el$20, "onMouseDown", (event) => {
                  event.stopPropagation();
                  setSelected(action.command);
                  props.preferences.moveQuickAction(action.command, -1);
                });
                _$insert(_el$20, () => icons.icon("up"));
                _$effect((_$p) => _$setProp(_el$20, "fg", theme().accent, _$p));
                return _el$20;
              })(), (() => {
                var _el$21 = _$createElement("text");
                _$setProp(_el$21, "onMouseDown", (event) => {
                  event.stopPropagation();
                  setSelected(action.command);
                  props.preferences.moveQuickAction(action.command, 1);
                });
                _$insert(_el$21, () => icons.icon("down"));
                _$effect((_$p) => _$setProp(_el$21, "fg", theme().accent, _$p));
                return _el$21;
              })()];
            }
          })
        }));
        _$effect((_$p) => _$setProp(_el$0, "height", Math.min(actions().length * 2 - 1, Math.max(3, Math.floor(dimensions().height * 0.75) - 8)), _$p));
        return _el$0;
      })(), (() => {
        var _el$10 = _$createElement("text"), _el$11 = _$createTextNode(` navigate \xB7 `), _el$12 = _$createTextNode(` toggle \xB7 `), _el$13 = _$createTextNode(` or `), _el$15 = _$createTextNode(` reorder`);
        _$insertNode(_el$10, _el$11);
        _$insertNode(_el$10, _el$12);
        _$insertNode(_el$10, _el$13);
        _$insertNode(_el$10, _el$15);
        _$setProp(_el$10, "wrapMode", "word");
        _$insert(_el$10, () => icons.key("up/down"), _el$11);
        _$insert(_el$10, () => icons.key("enter"), _el$12);
        _$insert(_el$10, () => icons.key("left/right"), _el$13);
        _$insert(_el$10, () => icons.key("shift+up/down"), _el$15);
        _$effect((_$p) => _$setProp(_el$10, "fg", theme().textMuted, _$p));
        return _el$10;
      })()];
    }
  });
}

export { QuickActionsDialog2 };
