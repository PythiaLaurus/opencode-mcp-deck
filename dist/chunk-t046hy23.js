// @bun
import {
  SECTION_DEFINITIONS,
  PLUGIN_ID
} from "./chunk-2m4sr9ab.js";
import {
  mcpPresetPreview
} from "./chunk-4j3yh7h0.js";

// src/features/sidebar-settings/ui/layout-preset-preview.tsx
import { mergeProps as _$mergeProps2 } from "@opentui/solid";
import { createComponent as _$createComponent6 } from "@opentui/solid";
import { memo as _$memo4 } from "@opentui/solid";
import { For as For3, createMemo as createMemo3, onMount as onMount2 } from "solid-js";
import { useDialogs as useDialogs3, useIcons as useIcons6 } from "./tui.js";

// src/features/sidebar-settings/model/preset-preview.ts
import { createMemo } from "solid-js";
var alwaysCurrent = () => true;
function createLayoutPresetPreview(preferences, name) {
  const scope = preferences.selectedScopeKey();
  const valid = () => preferences.selectedScopeKey() === scope;
  const preset = createMemo(() => preferences.layoutPresets()[name]);
  const preview = createMemo(() => {
    const value = preset();
    return value ? preferences.previewLayoutPreset(value) : undefined;
  });
  return {
    valid,
    preview,
    scope: preferences.preferenceScopeLabel,
    blocked: () => preset() ? "" : "Preset no longer exists.",
    apply() {
      const value = preset();
      if (!valid() || !value)
        return false;
      preferences.applyLayoutPreset(value);
      return true;
    }
  };
}
function createMcpPresetPreview(controller, preferences, name, isCurrent = alwaysCurrent) {
  const target = controller.target();
  const valid = () => {
    const current = controller.target();
    return isCurrent() && current.key === target.key && current.scope === target.scope;
  };
  const preset = createMemo(() => preferences.mcpPresets()[name]);
  const preview = createMemo(() => mcpPresetPreview(valid() ? controller.list(target) : [], preset() ?? {}));
  const state = createMemo(() => controller.state(target));
  const blocked = createMemo(() => {
    if (!valid())
      return "Session or server changed; reopen the preview.";
    if (!preset())
      return "Preset no longer exists.";
    if (controller.mutating(target))
      return "Wait for the current MCP operation to finish.";
    if (state().error)
      return `Could not refresh MCP: ${state().error.message}. Retry to update the preview.`;
    return state().status === "ready" ? "" : "Refreshing MCP states\u2026";
  });
  return {
    valid,
    preview,
    blocked,
    scope: target.scope,
    refresh() {
      if (valid() && !controller.mutating(target))
        controller.refresh(target, true).catch(() => {});
    },
    apply() {
      const value = preset();
      return value && valid() && !blocked() ? controller.applyPreset(name, value, target) : undefined;
    }
  };
}

// src/features/sidebar-settings/model/workspace-preset-preview.ts
var alwaysCurrent2 = () => true;
function createWorkspacePresetPreview(preferences, name, controller, current = alwaysCurrent2) {
  const layout = createLayoutPresetPreview(preferences, name);
  const linked = preferences.workspaceProfiles()[name];
  const mcp = controller && linked ? createMcpPresetPreview(controller, preferences, linked, current) : undefined;
  const valid = () => current() && layout.valid() && preferences.workspaceProfiles()[name] === linked && (!mcp || mcp.valid());
  const blocked = () => {
    if (!valid())
      return "Profile, scope, session or server changed. Reopen the preview.";
    if (linked && !mcp)
      return "Open the matching server session before applying its linked MCP preset.";
    return layout.blocked() || mcp?.blocked() || "";
  };
  return {
    layout,
    mcp,
    linked,
    valid,
    blocked,
    apply() {
      if (blocked())
        return;
      const request = mcp?.apply();
      if (mcp && !request)
        return;
      if (!layout.apply())
        return;
      return Promise.resolve(request).then(() => {
        if (controller && mcp && controller.bulkState().failed.length > 0)
          throw new Error("Layout applied, but some MCP servers could not change. Review MCP failures and retry them.");
      });
    }
  };
}

// src/features/sidebar-settings/ui/mcp-preset-preview.tsx
import { mergeProps as _$mergeProps } from "@opentui/solid";
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { memo as _$memo3 } from "@opentui/solid";
import { For as For2, createMemo as createMemo2, onMount } from "solid-js";
import { useDialogs as useDialogs2, useIcons as useIcons5 } from "./tui.js";

// src/features/sidebar-settings/ui/preset-preview-frame.tsx
import { memo as _$memo } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { effect as _$effect3 } from "@opentui/solid";
import { createTextNode as _$createTextNode3 } from "@opentui/solid";
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { useTerminalDimensions } from "@opentui/solid";
import { Show as Show2, createEffect, createSignal, onCleanup } from "solid-js";
import { DialogHeader, DialogSurface, useDialogScroll, useDialogs, useIcons as useIcons3 } from "./tui.js";

// src/features/sidebar-settings/ui/preset-preview-actions.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { Show } from "solid-js";
import { DialogAction, useIcons } from "./tui.js";
function PresetPreviewActions(props) {
  const icons = useIcons();
  return (() => {
    var _el$ = _$createElement("box"), _el$2 = _$createElement("box"), _el$6 = _$createElement("box");
    _$insertNode(_el$, _el$2);
    _$insertNode(_el$, _el$6);
    _$setProp(_el$, "flexDirection", "row");
    _$setProp(_el$, "justifyContent", "space-between");
    _$setProp(_el$2, "flexGrow", 1);
    _$insert(_el$2, _$createComponent(Show, {
      get when() {
        return props.onRefresh;
      },
      get children() {
        var _el$3 = _$createElement("text"), _el$4 = _$createTextNode(` Refresh (`), _el$5 = _$createTextNode(`)`);
        _$insertNode(_el$3, _el$4);
        _$insertNode(_el$3, _el$5);
        _$setProp(_el$3, "onMouseUp", (event) => {
          event.stopPropagation();
          props.onRefresh?.();
        });
        _$insert(_el$3, () => icons.icon("retry"), _el$4);
        _$insert(_el$3, () => icons.key("ctrl+r"), _el$5);
        _$effect((_$p) => _$setProp(_el$3, "fg", props.api.theme.current.accent, _$p));
        return _el$3;
      }
    }));
    _$setProp(_el$6, "flexDirection", "row");
    _$setProp(_el$6, "gap", 1);
    _$insert(_el$6, _$createComponent(DialogAction, {
      get api() {
        return props.api;
      },
      get id() {
        return `${props.prefix}.cancel`;
      },
      label: "Cancel",
      icon: "close",
      get selected() {
        return props.active === "cancel";
      },
      onSelect: () => props.onSelect("cancel"),
      onActivate: () => props.onActivate("cancel")
    }), null);
    _$insert(_el$6, _$createComponent(DialogAction, {
      get api() {
        return props.api;
      },
      get id() {
        return `${props.prefix}.apply`;
      },
      label: "Apply",
      icon: "done",
      get selected() {
        return props.active === "apply";
      },
      get disabled() {
        return props.disabled;
      },
      onSelect: () => props.onSelect("apply"),
      onActivate: () => props.onActivate("apply")
    }), null);
    return _el$;
  })();
}

// src/features/sidebar-settings/ui/preset-preview-summary.tsx
import { effect as _$effect2 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { For } from "solid-js";
import { SelectionBox, useIcons as useIcons2 } from "./tui.js";
function PresetPreviewSummary(props) {
  const icons = useIcons2();
  const theme = () => props.api.theme.current;
  const color = (tone) => tone === "accent" ? theme().accent : tone === "warning" ? theme().warning : theme().textMuted;
  return (() => {
    var _el$ = _$createElement2("box");
    _$setProp2(_el$, "flexDirection", "row");
    _$setProp2(_el$, "flexWrap", "wrap");
    _$setProp2(_el$, "gap", 1);
    _$insert2(_el$, _$createComponent2(For, {
      get each() {
        return props.stats;
      },
      children: (stat) => _$createComponent2(SelectionBox, {
        height: 1,
        get backgroundColor() {
          return theme().backgroundElement;
        },
        paddingLeft: 1,
        paddingRight: 1,
        get children() {
          var _el$2 = _$createElement2("text"), _el$3 = _$createTextNode2(` `);
          _$insertNode2(_el$2, _el$3);
          _$setProp2(_el$2, "wrapMode", "none");
          _$setProp2(_el$2, "height", 1);
          _$insert2(_el$2, () => icons.icon(stat.icon), _el$3);
          _$insert2(_el$2, () => stat.label, null);
          _$effect2((_$p) => _$setProp2(_el$2, "fg", color(stat.tone), _$p));
          return _el$2;
        }
      })
    }));
    return _el$;
  })();
}

// src/features/sidebar-settings/ui/preset-preview-frame.tsx
function PresetPreviewFrame(props) {
  const icons = useIcons3();
  const dialogs = useDialogs(props.api);
  const theme = () => props.api.theme.current;
  const dimensions = useTerminalDimensions();
  const scroll = useDialogScroll();
  const [active, setActive] = createSignal("apply");
  let body;
  const prefix = `${PLUGIN_ID}.preset-preview`;
  function activate(action) {
    if (!props.valid()) {
      dialogs.close();
      return;
    }
    if (action === "cancel") {
      dialogs.back();
      return;
    }
    if (props.blocked)
      return;
    try {
      props.onApply();
    } catch (error) {
      props.api.ui.toast({
        variant: "error",
        title: props.title,
        message: error instanceof Error ? error.message : "Could not apply preset",
        duration: 4000
      });
    }
  }
  const unregister = props.api.keymap.registerLayer({
    mode: "modal",
    priority: 1000,
    commands: [{
      name: `${prefix}.up`,
      run: () => body?.scrollBy(-1)
    }, {
      name: `${prefix}.down`,
      run: () => body?.scrollBy(1)
    }, {
      name: `${prefix}.move`,
      run: () => {
        setActive((value) => value === "apply" ? "cancel" : "apply");
      }
    }, {
      name: `${prefix}.submit`,
      run: () => activate(active())
    }, {
      name: `${prefix}.refresh`,
      run: () => props.onRefresh?.()
    }],
    bindings: [{
      key: "up",
      cmd: `${prefix}.up`
    }, {
      key: "down",
      cmd: `${prefix}.down`
    }, {
      key: "tab",
      cmd: `${prefix}.move`
    }, {
      key: "left",
      cmd: `${prefix}.move`
    }, {
      key: "right",
      cmd: `${prefix}.move`
    }, {
      key: "return",
      cmd: `${prefix}.submit`
    }, {
      key: "ctrl+r",
      cmd: `${prefix}.refresh`
    }]
  });
  onCleanup(unregister);
  createEffect(() => {
    if (!props.valid())
      dialogs.close();
  });
  return _$createComponent3(DialogSurface, {
    get api() {
      return props.api;
    },
    lift: true,
    get children() {
      return [_$createComponent3(DialogHeader, {
        get api() {
          return props.api;
        },
        get title() {
          return props.title;
        },
        get onBack() {
          return dialogs.back;
        }
      }), (() => {
        var _el$ = _$createElement3("box"), _el$2 = _$createElement3("text"), _el$3 = _$createTextNode3(` Scope`), _el$4 = _$createElement3("text");
        _$insertNode3(_el$, _el$2);
        _$insertNode3(_el$, _el$4);
        _$setProp3(_el$, "flexDirection", "row");
        _$setProp3(_el$, "gap", 1);
        _$insertNode3(_el$2, _el$3);
        _$setProp3(_el$2, "flexShrink", 0);
        _$insert3(_el$2, () => icons.icon("scope"), _el$3);
        _$setProp3(_el$4, "flexGrow", 1);
        _$setProp3(_el$4, "wrapMode", "none");
        _$setProp3(_el$4, "truncate", true);
        _$setProp3(_el$4, "height", 1);
        _$insert3(_el$4, () => props.scope);
        _$effect3((_p$) => {
          var _v$ = theme().accent, _v$2 = theme().textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp3(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp3(_el$4, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$;
      })(), _$createComponent3(PresetPreviewSummary, {
        get api() {
          return props.api;
        },
        get stats() {
          return props.stats;
        }
      }), (() => {
        var _el$5 = _$createElement3("scrollbox"), _el$6 = _$createElement3("box");
        _$insertNode3(_el$5, _el$6);
        _$use((node) => {
          body = node;
          scroll.ref(node);
        }, _el$5);
        _$setProp3(_el$5, "scrollX", false);
        _$setProp3(_el$5, "contentOptions", {
          minHeight: 0
        });
        _$setProp3(_el$6, "gap", 1);
        _$insert3(_el$6, () => props.children);
        _$effect3((_$p) => _$setProp3(_el$5, "height", Math.min(Math.max(2, Math.floor(dimensions().height * 0.75) - 14), Math.max(1, props.rowCount * 3 - 1)), _$p));
        return _el$5;
      })(), _$createComponent3(Show2, {
        get when() {
          return props.blocked || props.notice;
        },
        get children() {
          var _el$7 = _$createElement3("box"), _el$8 = _$createElement3("text"), _el$9 = _$createElement3("text");
          _$insertNode3(_el$7, _el$8);
          _$insertNode3(_el$7, _el$9);
          _$setProp3(_el$7, "flexDirection", "row");
          _$setProp3(_el$7, "gap", 1);
          _$setProp3(_el$8, "flexShrink", 0);
          _$insert3(_el$8, () => icons.icon(props.blocked ? "error" : "info"));
          _$setProp3(_el$9, "flexGrow", 1);
          _$setProp3(_el$9, "wrapMode", "word");
          _$setProp3(_el$9, "height", 2);
          _$insert3(_el$9, () => props.blocked || props.notice);
          _$effect3((_p$) => {
            var _v$3 = props.blocked ? theme().warning : theme().accent, _v$4 = props.blocked ? theme().warning : theme().textMuted;
            _v$3 !== _p$.e && (_p$.e = _$setProp3(_el$8, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = _$setProp3(_el$9, "fg", _v$4, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$7;
        }
      }), _$createComponent3(PresetPreviewActions, {
        get api() {
          return props.api;
        },
        prefix,
        get active() {
          return active();
        },
        get disabled() {
          return Boolean(props.blocked);
        },
        onSelect: setActive,
        onActivate: activate,
        get onRefresh() {
          return props.onRefresh;
        }
      }), (() => {
        var _el$0 = _$createElement3("text"), _el$1 = _$createTextNode3(` scroll \xB7 `), _el$10 = _$createTextNode3(` select \xB7 `), _el$11 = _$createTextNode3(` confirm`);
        _$insertNode3(_el$0, _el$1);
        _$insertNode3(_el$0, _el$10);
        _$insertNode3(_el$0, _el$11);
        _$insert3(_el$0, () => icons.key("up/down"), _el$1);
        _$insert3(_el$0, () => icons.key("tab"), _el$10);
        _$insert3(_el$0, () => icons.key("enter"), _el$11);
        _$effect3((_$p) => _$setProp3(_el$0, "fg", theme().textMuted, _$p));
        return _el$0;
      })()];
    }
  });
}

// src/features/sidebar-settings/ui/preset-preview-row.tsx
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { effect as _$effect4 } from "@opentui/solid";
import { createTextNode as _$createTextNode4 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";
import { memo as _$memo2 } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
import { SelectionBox as SelectionBox2, useIcons as useIcons4 } from "./tui.js";
function PresetPreviewRow(props) {
  const icons = useIcons4();
  const theme = () => props.api.theme.current;
  const emphasized = () => props.status !== "unchanged";
  const statusColor = () => props.status === "changed" ? theme().accent : props.status === "skipped" ? theme().warning : theme().textMuted;
  return _$createComponent4(SelectionBox2, {
    get backgroundColor() {
      return _$memo2(() => !!emphasized())() ? theme().backgroundElement : theme().backgroundPanel;
    },
    paddingLeft: 1,
    paddingRight: 1,
    get children() {
      return [(() => {
        var _el$ = _$createElement4("box"), _el$2 = _$createElement4("text"), _el$3 = _$createElement4("text"), _el$4 = _$createElement4("text"), _el$5 = _$createTextNode4(` `);
        _$insertNode4(_el$, _el$2);
        _$insertNode4(_el$, _el$3);
        _$insertNode4(_el$, _el$4);
        _$setProp4(_el$, "flexDirection", "row");
        _$setProp4(_el$, "gap", 1);
        _$setProp4(_el$2, "flexShrink", 0);
        _$insert4(_el$2, () => props.icon);
        _$setProp4(_el$3, "flexGrow", 1);
        _$setProp4(_el$3, "wrapMode", "none");
        _$setProp4(_el$3, "truncate", true);
        _$setProp4(_el$3, "height", 1);
        _$insert4(_el$3, () => props.title);
        _$insertNode4(_el$4, _el$5);
        _$setProp4(_el$4, "flexShrink", 0);
        _$insert4(_el$4, () => icons.icon(props.statusIcon), _el$5);
        _$insert4(_el$4, () => props.statusLabel, null);
        _$effect4((_p$) => {
          var _v$ = statusColor(), _v$2 = emphasized() ? theme().text : theme().textMuted, _v$3 = emphasized() ? TextAttributes.BOLD : undefined, _v$4 = statusColor(), _v$5 = emphasized() ? TextAttributes.BOLD : undefined;
          _v$ !== _p$.e && (_p$.e = _$setProp4(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp4(_el$3, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp4(_el$3, "attributes", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp4(_el$4, "fg", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp4(_el$4, "attributes", _v$5, _p$.i));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined,
          i: undefined
        });
        return _el$;
      })(), (() => {
        var _el$6 = _$createElement4("text"), _el$7 = _$createTextNode4(` `);
        _$insertNode4(_el$6, _el$7);
        _$setProp4(_el$6, "wrapMode", "none");
        _$setProp4(_el$6, "truncate", true);
        _$setProp4(_el$6, "height", 1);
        _$insert4(_el$6, () => icons.icon("right"), _el$7);
        _$insert4(_el$6, () => props.description, null);
        _$effect4((_$p) => _$setProp4(_el$6, "fg", theme().textMuted, _$p));
        return _el$6;
      })()];
    }
  });
}

// src/features/sidebar-settings/ui/mcp-preset-preview.tsx
function McpPresetPreview(props) {
  const dialogs = useDialogs2(props.api);
  const icons = useIcons5();
  const model = createMcpPresetPreview(props.controller, props.preferences, props.name);
  onMount(model.refresh);
  const rows = createMemo2(() => mcpPreviewRows(model, icons));
  const count = (change) => model.preview().rows.filter((row) => row.change === change).length;
  return _$createComponent5(PresetPreviewFrame, {
    get api() {
      return props.api;
    },
    get title() {
      return `MCP preview: ${props.name}`;
    },
    get scope() {
      return model.scope;
    },
    get stats() {
      return [{
        icon: "connected",
        label: `${count("connect")} connect`,
        tone: "accent"
      }, {
        icon: "disconnected",
        label: `${count("disconnect")} disconnect`,
        tone: "accent"
      }, {
        icon: "pending",
        label: `${count("missing") + count("unavailable")} skipped`,
        tone: "warning"
      }, {
        icon: "done",
        label: `${count("unchanged")} unchanged`,
        tone: "muted"
      }];
    },
    get rowCount() {
      return rows().length;
    },
    get valid() {
      return model.valid;
    },
    get blocked() {
      return model.blocked();
    },
    get onRefresh() {
      return model.refresh;
    },
    get notice() {
      return props.controller.persist() ? "Desired states will be remembered for this scope, including unavailable servers." : "MCP state persistence is off; desired states will not be saved.";
    },
    onApply: () => {
      const request = model.apply();
      if (!request)
        return;
      dialogs.close();
      reportMcpApplyError(props.api, request);
    },
    get children() {
      return _$createComponent5(For2, {
        get each() {
          return rows();
        },
        children: (row) => _$createComponent5(PresetPreviewRow, _$mergeProps({
          get api() {
            return props.api;
          }
        }, row))
      });
    }
  });
}
function reportMcpApplyError(api, request) {
  request.catch((error) => api.ui.toast({
    variant: "error",
    title: "Preset apply",
    message: error instanceof Error ? error.message : "MCP preset failed",
    duration: 4000
  }));
}
function mcpPreviewRows(model, icons) {
  return model.preview().rows.map((row) => {
    const unchanged = `${row.status ?? "not available"} \xB7 unchanged`;
    const description = row.desired ? {
      missing: `Not available in this workspace \xB7 target ${row.desired} \xB7 skipped`,
      unavailable: `${row.status} \xB7 target ${row.desired} \xB7 skipped`,
      connect: `${row.status} -> enabled \xB7 connect`,
      disconnect: `${row.status} -> disabled \xB7 disconnect`,
      unchanged
    }[row.change] : `${unchanged} (not in preset)`;
    return {
      icon: icons.icon("mcp"),
      title: row.name,
      description,
      changed: row.change === "connect" || row.change === "disconnect",
      skipped: row.change === "missing" || row.change === "unavailable",
      status: row.change === "connect" || row.change === "disconnect" ? "changed" : row.change === "missing" || row.change === "unavailable" ? "skipped" : "unchanged",
      statusIcon: row.change === "connect" ? "connected" : row.change === "disconnect" ? "disconnected" : row.change === "missing" || row.change === "unavailable" ? "pending" : "done",
      statusLabel: row.change === "connect" ? "CONNECT" : row.change === "disconnect" ? "DISCONNECT" : row.change === "missing" || row.change === "unavailable" ? "SKIPPED" : "UNCHANGED"
    };
  }).sort((a, b) => Number(b.changed) - Number(a.changed) || Number(b.skipped) - Number(a.skipped));
}

// src/features/sidebar-settings/ui/layout-preset-preview.tsx
function LayoutPresetPreview(props) {
  const dialogs = useDialogs3(props.api);
  const icons = useIcons6();
  const combined = createWorkspacePresetPreview(props.preferences, props.name, props.controller);
  const model = combined.layout;
  const mcpModel = combined.mcp;
  const rows = createMemo3(() => model.preview()?.rows.map((row) => {
    const changes = [];
    if (row.visibility[0] !== row.visibility[1])
      changes.push(`${row.visibility[0] ? "visible" : "hidden"} -> ${row.visibility[1] ? "visible" : "hidden"}`);
    if (row.expansion[0] !== row.expansion[1])
      changes.push(`${row.expansion[0] ? "expanded" : "collapsed"} -> ${row.expansion[1] ? "expanded" : "collapsed"}`);
    if (row.position[0] !== row.position[1])
      changes.push(`position ${row.position[0]} -> ${row.position[1]}`);
    return {
      icon: icons.section(row.section),
      title: `${row.position[1]}. ${SECTION_DEFINITIONS.find((section) => section.name === row.section).label}`,
      description: changes.join(" \xB7 ") || "No changes",
      changed: changes.length > 0,
      status: changes.length > 0 ? "changed" : "unchanged",
      statusIcon: changes.length > 0 ? "edit" : "done",
      statusLabel: changes.length > 0 ? "CHANGED" : "UNCHANGED"
    };
  }).sort((a, b) => Number(b.changed) - Number(a.changed)) ?? []);
  const mcpRows = createMemo3(() => mcpModel ? mcpPreviewRows(mcpModel, icons) : []);
  const changed = () => rows().filter((row) => row.changed).length;
  onMount2(() => mcpModel?.refresh());
  return _$createComponent6(PresetPreviewFrame, {
    get api() {
      return props.api;
    },
    get title() {
      return `${mcpModel ? "Workspace profile" : "Layout preview"}: ${props.name}`;
    },
    get scope() {
      return mcpModel ? `${model.scope()} \xB7 MCP ${mcpModel.scope}` : model.scope();
    },
    get stats() {
      return [{
        icon: "edit",
        label: `${changed()} layout changed`,
        tone: "accent"
      }, {
        icon: "done",
        label: `${rows().length - changed()} layout unchanged`,
        tone: "muted"
      }];
    },
    get rowCount() {
      return rows().length + mcpRows().length;
    },
    get valid() {
      return combined.valid;
    },
    get blocked() {
      return combined.blocked();
    },
    get onRefresh() {
      return mcpModel?.refresh;
    },
    notice: mcpModel ? "Applies both presets; layout stays session-only." : "Applies layout changes. Save current layout as default to persist them.",
    onApply: () => {
      const request = combined.apply();
      if (!request)
        return;
      if (mcpModel)
        dialogs.close();
      else {
        dialogs.back();
        dialogs.back();
      }
      props.api.ui.toast({
        variant: "success",
        title: mcpModel ? "Workspace profile" : "Layout presets",
        message: `${props.name} applied to ${model.scope()}`,
        duration: 3000
      });
      reportMcpApplyError(props.api, request);
    },
    get children() {
      return [_$createComponent6(For3, {
        get each() {
          return rows();
        },
        children: (row) => _$createComponent6(PresetPreviewRow, _$mergeProps2({
          get api() {
            return props.api;
          }
        }, row))
      }), _$createComponent6(For3, {
        get each() {
          return mcpRows();
        },
        children: (row) => _$createComponent6(PresetPreviewRow, _$mergeProps2({
          get api() {
            return props.api;
          }
        }, row))
      })];
    }
  });
}

export { McpPresetPreview, LayoutPresetPreview };
