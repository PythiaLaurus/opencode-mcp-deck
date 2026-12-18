// @bun
// src/features/sidebar-settings/ui/first-run-wizard.tsx
import { insert as _$insert } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { Suspense, lazy } from "solid-js";
import { createDialogStack } from "./tui.js";
var Content = lazy(async () => {
  const path = import.meta.url.includes("/dist/") ? "./onboarding.js" : "./first-run-wizard-content";
  const module = await import(path);
  return {
    default: module.FirstRunWizard
  };
});
function FirstRunWizard2(props) {
  return (() => {
    var _el$ = _$createElement("box");
    _$insert(_el$, _$createComponent(Suspense, {
      get children() {
        return _$createComponent(Content, props);
      }
    }));
    return _el$;
  })();
}

// src/features/sidebar-settings/model/toolbar-dialog-loader.ts
async function load(input) {
  const path = import.meta.url.includes("/dist/") ? "./toolbar-settings.js" : "./open-toolbar";
  try {
    return await import(path);
  } catch (error) {
    input.api.ui.toast({ variant: "error", title: "Toolbar", message: String(error) });
    return;
  }
}
async function openToolbarManager2(input) {
  const route = JSON.stringify(input.api.route.current);
  const target = input.skills?.target().key;
  const wasOpen = input.api.ui.dialog.open;
  const module = await load(input);
  if (route === JSON.stringify(input.api.route.current) && target === input.skills?.target().key && (!wasOpen || input.api.ui.dialog.open) && !input.api.lifecycle?.signal?.aborted)
    module?.openToolbarManager(input);
}
async function openToolbarPin2(input) {
  const route = JSON.stringify(input.api.route.current);
  const target = input.skills?.target().key;
  const wasOpen = input.api.ui.dialog.open;
  const module = await load(input);
  if (route === JSON.stringify(input.api.route.current) && target === input.skills?.target().key && (!wasOpen || input.api.ui.dialog.open) && !input.api.lifecycle?.signal?.aborted)
    module?.openToolbarPin(input);
}

export { FirstRunWizard2, openToolbarManager2, openToolbarPin2 };
