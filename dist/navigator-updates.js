// @bun
import {
  PLUGIN_ID
} from "./chunk-g1wvkbk3.js";
import {
  parseTree,
  findNodeAtLocation,
  getNodeValue
} from "./chunk-v6qckzat.js";
import {
  readBundledChangelog2
} from "./chunk-sm9ej5ac.js";
import {
  isNewerVersion,
  isSameMajorVersion,
  parseChangelog2
} from "./chunk-4rh7rb74.js";
import {
  serverFileTarget
} from "./chunk-33r0f861.js";

// src/features/version-footer/model/version-status.ts
import { createSignal } from "solid-js";
var NAVIGATOR_PACKAGE_URL = "https://registry.npmjs.org/opencode-navigator/latest";
var REQUEST_TIMEOUT_MS = 5000;
async function readNavigatorVersion(request, signal) {
  const response = await request(NAVIGATOR_PACKAGE_URL, { headers: { accept: "application/json" }, signal });
  if (!response.ok)
    throw new Error("Update source unavailable");
  const metadata = await response.json();
  if (typeof metadata.version !== "string" || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(metadata.version))
    throw new Error("Invalid update version");
  return metadata.version;
}
function createVersionStatus(api, navigatorVersion, request = fetch, timeoutMs = REQUEST_TIMEOUT_MS) {
  const [openCodeUpdate, setOpenCodeUpdate] = createSignal();
  const [navigatorUpdate, setNavigatorUpdate] = createSignal();
  const [navigatorCheckState, setNavigatorCheckState] = createSignal({ status: "idle" });
  let controller;
  let pending;
  let disposed = false;
  const unsubscribe = api.event.on("installation.update-available", (event) => {
    const version = event.properties.version;
    setOpenCodeUpdate(isSameMajorVersion(version, api.app.version) && isNewerVersion(version, api.app.version) ? version : undefined);
  });
  api.lifecycle.onDispose(() => {
    disposed = true;
    controller?.abort();
    unsubscribe();
  });
  function refreshNavigator() {
    if (disposed)
      return Promise.resolve("unavailable");
    if (pending)
      return pending;
    setNavigatorCheckState((previous) => ({ ...previous, status: "checking" }));
    const active = new AbortController;
    controller = active;
    const timeout = setTimeout(() => active.abort(), timeoutMs);
    let abort;
    const cancelled = new Promise((_, reject) => {
      abort = () => reject(new Error("Update check interrupted"));
      active.signal.addEventListener("abort", abort, { once: true });
    });
    const reading = Promise.race([readNavigatorVersion(request, active.signal), cancelled]).then((version) => {
      if (disposed || active.signal.aborted)
        return "unavailable";
      const newer = isNewerVersion(version, navigatorVersion);
      setNavigatorUpdate(newer ? version : undefined);
      setNavigatorCheckState({ status: newer ? "available" : "current", latest: version, checkedAt: Date.now() });
      return newer ? "update" : "current";
    }).catch(() => {
      if (!disposed)
        setNavigatorCheckState((previous) => ({ ...previous, status: "error", checkedAt: Date.now() }));
      return "unavailable";
    }).finally(() => {
      clearTimeout(timeout);
      active.signal.removeEventListener("abort", abort);
      if (controller === active)
        controller = undefined;
      if (pending === reading)
        pending = undefined;
    });
    pending = reading;
    return reading;
  }
  refreshNavigator();
  return { openCodeUpdate, navigatorUpdate, refreshNavigator, navigatorCheckState };
}
// src/features/version-footer/ui/version-footer.tsx
import { effect as _$effect4 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";

// src/features/version-footer/ui/version-summary.tsx
import { createTextNode as _$createTextNode3 } from "@opentui/solid";
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { effect as _$effect3 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { memo as _$memo2 } from "@opentui/solid";
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";

// src/features/version-footer/ui/version-control.tsx
import { effect as _$effect2 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { useIcons } from "./tui.js";

// src/features/version-footer/ui/install-progress.tsx
import { setProp as _$setProp } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { createEffect, createSignal as createSignal2, onCleanup } from "solid-js";
// src/features/version-footer/ui/version-update.tsx
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { createSignal as createSignal3 } from "solid-js";

// src/features/version-footer/model/manual-update-check.ts
function createManualUpdateCheck(api, status, current, onUpdate) {
  let checking = false;
  async function read() {
    try {
      return await status.refreshNavigator?.() ?? "unavailable";
    } catch {
      return "unavailable";
    }
  }
  return {
    checking: () => checking,
    async run(offerUpdate = false) {
      if (!current() || checking)
        return;
      checking = true;
      api.ui.toast({ variant: "info", title: "Navigator update", message: "Checking for updates\u2026" });
      try {
        const result = await read();
        if (!current())
          return;
        if (result === "update" && offerUpdate) {
          onUpdate();
          return;
        }
        api.ui.toast({
          variant: result === "unavailable" ? "warning" : "info",
          title: "Navigator update",
          message: {
            update: `Navigator ${status.navigatorUpdate()} is available. Use u in Navigator shortcuts to update.`,
            current: "Navigator is up to date.",
            unavailable: "Could not check Navigator updates. Try again."
          }[result]
        });
      } finally {
        checking = false;
      }
    }
  };
}

// src/features/version-footer/ui/nested-version-confirmation.tsx
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { onCleanup as onCleanup2 } from "solid-js";
import { GuardedConfirmation, SelectionMenu } from "./tui.js";
function NestedVersionConfirmation(props) {
  onCleanup2(props.dismiss);
  return _$createComponent4(GuardedConfirmation, {
    get api() {
      return props.api;
    },
    get current() {
      return props.current;
    },
    get title() {
      return `Update ${props.name}`;
    },
    get message() {
      return `Install ${props.version} using the current installation method?`;
    },
    get onConfirm() {
      return props.confirm;
    },
    render: ({
      confirm
    }) => _$createComponent4(SelectionMenu, {
      get api() {
        return props.api;
      },
      get title() {
        return `Update ${props.name}`;
      },
      get options() {
        return [{
          title: "Cancel",
          value: "cancel",
          description: "Return without installing an update"
        }, {
          title: `Install ${props.name} ${props.version}`,
          value: "install",
          description: "Keep the current installation method and scope; restart OpenCode afterward"
        }];
      },
      onSelect: (option) => option.value === "install" ? confirm() : props.cancel()
    })
  });
}

// src/features/version-footer/ui/version-update.tsx
function createVersionUpdateActions(api, status, updater, rememberNavigatorVersion) {
  const busy = new Set;
  const [navigatorUpdating, setNavigatorUpdating] = createSignal3(false);
  const [navigatorInstalled, setNavigatorInstalled] = createSignal3();
  const [navigatorError, setNavigatorError] = createSignal3();
  const [progress, setProgress] = createSignal3({});
  const installed = {};
  let disposed = false;
  let confirmation = 0;
  function target(kind) {
    return kind === "openCode" ? status.openCodeUpdate() : status.navigatorUpdate();
  }
  function label(kind) {
    return kind === "openCode" ? "OpenCode" : "Navigator";
  }
  function update(kind, version, navigation) {
    if (disposed || busy.has(kind))
      return;
    if (version !== target(kind)) {
      api.ui.toast({
        variant: "warning",
        title: "Update changed",
        message: "Check for updates again before confirming."
      });
      return;
    }
    if (navigation)
      navigation.back();
    else
      api.ui.dialog.clear();
    busy.add(kind);
    setProgress((previous) => ({
      ...previous,
      [kind]: {
        phase: "preparing"
      }
    }));
    if (kind === "navigator") {
      setNavigatorUpdating(true);
      setNavigatorError(undefined);
    }
    api.ui.toast({
      variant: "info",
      title: `Updating ${label(kind)}`,
      message: `Installing ${version}...`
    });
    (async () => {
      if (kind === "navigator")
        await rememberNavigatorVersion?.();
      if (disposed || version !== target(kind))
        throw new Error("Update target changed; check again");
      const report = (value) => {
        if (!disposed && busy.has(kind))
          setProgress((previous) => ({
            ...previous,
            [kind]: value
          }));
      };
      report({
        phase: "installing"
      });
      await updater[kind](version, report);
    })().then(() => {
      installed[kind] = version;
      if (kind === "navigator")
        setNavigatorInstalled(version);
      if (disposed)
        return;
      api.ui.toast({
        variant: "success",
        title: `${label(kind)} updated`,
        message: "Restart OpenCode to use the new version.",
        duration: 6000
      });
    }).catch((error) => {
      if (disposed)
        return;
      if (kind === "navigator")
        setNavigatorError(error instanceof Error ? error.message : "Update failed");
      api.ui.toast({
        variant: "error",
        title: `Could not update ${label(kind)}`,
        message: error instanceof Error ? error.message : "Update failed",
        duration: 6000
      });
    }).finally(() => {
      busy.delete(kind);
      setProgress((previous) => ({
        ...previous,
        [kind]: undefined
      }));
      if (kind === "navigator")
        setNavigatorUpdating(false);
    });
  }
  function open(kind, version = target(kind), navigation) {
    if (disposed || !version || version !== target(kind) || busy.has(kind))
      return;
    if (installed[kind] === version) {
      api.ui.toast({
        variant: "info",
        title: `${label(kind)} updated`,
        message: "Restart OpenCode to use the installed update."
      });
      return;
    }
    const id = ++confirmation;
    const onConfirm = () => {
      if (id !== confirmation)
        return;
      confirmation++;
      update(kind, version, navigation);
    };
    if (navigation) {
      navigation.open(() => _$createComponent5(NestedVersionConfirmation, {
        api,
        get name() {
          return label(kind);
        },
        version,
        current: () => !disposed && id === confirmation && version === target(kind),
        confirm: onConfirm,
        cancel: () => {
          if (id !== confirmation)
            return;
          confirmation++;
          navigation.back();
        },
        dismiss: () => {
          if (id === confirmation)
            confirmation++;
        }
      }));
      return;
    }
    api.ui.dialog.replace(() => _$createComponent5(api.ui.DialogConfirm, {
      get title() {
        return `Update ${label(kind)}`;
      },
      message: `Update to ${version} using the current installation method? OpenCode must be restarted afterward.`,
      onConfirm: () => {
        if (id !== confirmation)
          return;
        confirmation++;
        update(kind, version);
      },
      onCancel: () => {
        if (id !== confirmation)
          return;
        confirmation++;
        api.ui.dialog.clear();
      }
    }));
  }
  const manual = createManualUpdateCheck(api, status, () => !disposed && !busy.has("navigator"), () => open("navigator"));
  const unregister = api.keymap.registerLayer({
    commands: [{
      name: `${PLUGIN_ID}.check-update`,
      title: "Check Navigator updates",
      category: "Navigator",
      namespace: "palette",
      enabled: () => !manual.checking() && !busy.has("navigator"),
      run: () => void manual.run()
    }, {
      name: `${PLUGIN_ID}.update-opencode`,
      title: "Update OpenCode",
      category: "Navigator",
      namespace: "palette",
      enabled: () => Boolean(target("openCode")) && !busy.has("openCode"),
      run: () => open("openCode")
    }, {
      name: `${PLUGIN_ID}.update-navigator`,
      title: "Update Navigator",
      category: "Navigator",
      namespace: "palette",
      enabled: () => !manual.checking() && !busy.has("navigator"),
      run: () => void manual.run(true)
    }]
  });
  api.lifecycle.onDispose(() => {
    disposed = true;
    unregister();
  });
  return {
    openCode: (version) => open("openCode", version),
    navigator: (version, navigation) => open("navigator", version, navigation),
    navigatorUpdating,
    navigatorInstalled,
    navigatorError,
    navigatorProgress: () => progress().navigator,
    openCodeProgress: () => progress().openCode
  };
}
// src/app/version-updaters.ts
import { homedir as homedir2 } from "os";
import { basename, dirname, isAbsolute, join as join2 } from "path";
import { fileURLToPath } from "url";

// src/app/cli-pin.ts
import { randomUUID } from "crypto";
import { readFile, realpath, rename, stat, unlink, writeFile } from "fs/promises";
import { homedir } from "os";
import { join } from "path";

// src/app/plugin-pin.ts
function exactNavigatorPin(target) {
  return /^opencode-navigator@(\d+\.\d+\.\d+)$/.exec(target)?.[1];
}
function pluginPinEdit(text, target, version) {
  const old = exactNavigatorPin(target);
  if (!old || !isNewerVersion(version, old))
    throw new Error("Invalid pinned Navigator update target");
  const errors = [];
  const root = parseTree(text, errors, { allowTrailingComma: true });
  if (!root || errors.length > 0)
    throw new Error("Navigator configuration is invalid; no changes were made");
  const paths = [];
  for (const key of ["plugins", "plugin"]) {
    const list = findNodeAtLocation(root, [key]);
    const nodes = list?.type === "array" ? list.children ?? [] : [];
    for (const [index, node] of nodes.entries()) {
      const value = getNodeValue(node);
      const path = [key, index];
      if (value === target)
        paths.push(path);
      else if (Array.isArray(value) && value[0] === target)
        paths.push([...path, 0]);
      else if (value?.package === target)
        paths.push([...path, "package"]);
    }
  }
  if (paths.length === 0)
    return;
  if (paths.length !== 1)
    throw new Error("Navigator pin is ambiguous; no changes were made");
  const node = findNodeAtLocation(root, paths[0]);
  return text.slice(0, node.offset) + JSON.stringify(`opencode-navigator@${version}`) + text.slice(node.offset + node.length);
}
async function advanceServerPin(client, location, target, version, signal, valid = () => true) {
  const entries = await client.config.get(location, { signal });
  const candidates = [];
  for (const entry of entries) {
    if (entry.type !== "document" || !entry.path)
      continue;
    const file = serverFileTarget(entry.path);
    const text = new TextDecoder().decode(await client.file.read(file, { signal }));
    const next = pluginPinEdit(text, target, version);
    if (next)
      candidates.push({ file, text, next });
  }
  if (candidates.length !== 1)
    throw new Error("Cannot identify one owning Navigator configuration; no changes were made");
  const selected = candidates[0];
  const current = new TextDecoder().decode(await client.file.read(selected.file, { signal }));
  if (current !== selected.text)
    throw new Error("Navigator configuration changed; check again before updating");
  const active = await client.plugin.list(location, { signal });
  if (!valid() || active.data.every((item) => !(item.source.type === "package" && item.source.target === target)))
    throw new Error("Navigator installation changed; check again before updating");
  if (new TextDecoder().decode(await client.file.read(selected.file, { signal })) !== selected.text || !valid())
    throw new Error("Navigator configuration changed; check again before updating");
  signal.throwIfAborted();
  await client.experimental.file.write({ ...selected.file, payload: new TextEncoder().encode(selected.next) }, { signal });
  if (new TextDecoder().decode(await client.file.read(selected.file, { signal })) !== selected.next)
    throw new Error("Could not verify the Navigator configuration update; inspect it before retrying");
}

// src/app/cli-pin.ts
async function advanceCliPin(target, version, path = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "opencode", "cli.json"), valid = () => true) {
  if (process.env.OPENCODE_CLI_CONFIG_CONTENT !== undefined)
    throw new Error("Inline CLI configuration is active; update its Navigator pin explicitly");
  let resolved;
  try {
    resolved = await realpath(path);
  } catch (error) {
    if (error.code === "ENOENT")
      return false;
    throw error;
  }
  const original = await readFile(resolved, "utf8");
  const next = pluginPinEdit(original, target, version);
  if (!next)
    return false;
  const temporary = `${resolved}.navigator-${randomUUID()}`;
  const metadata = await stat(resolved);
  const mode = metadata.mode;
  try {
    await writeFile(temporary, next, { flag: "wx", mode });
    if (await readFile(resolved, "utf8") !== original || await realpath(path) !== resolved || !valid())
      throw new Error("CLI configuration changed; check again before updating");
    await rename(temporary, resolved);
    if (await readFile(resolved, "utf8") !== next)
      throw new Error("Could not verify the Navigator configuration update");
  } finally {
    await unlink(temporary).catch(() => {});
  }
  return true;
}

// src/app/snapshot-update-process.ts
var prefix = "navigator-update-progress:";
function reportLine(line, report) {
  if (!line.startsWith(prefix) || line.length > 1024)
    return;
  try {
    const data = JSON.parse(line.slice(prefix.length));
    if (["preparing", "downloading", "installing", "verifying"].includes(data.phase ?? ""))
      report({ phase: data.phase });
  } catch {}
}
async function runSnapshotUpdate(command, report) {
  const child = Bun.spawn([...command], { stdout: "pipe", stderr: "pipe" });
  const error = new Response(child.stderr).text();
  const reader = child.stdout.getReader();
  const decoder = new TextDecoder;
  let buffer = "";
  const reading = (async () => {
    while (true) {
      const { done, value } = await reader.read();
      if (done)
        return;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(`
`);
      buffer = (lines.pop() ?? "").slice(-1024);
      for (const line of lines)
        reportLine(line, report);
    }
  })().catch(() => {});
  const exit = await child.exited;
  await reader.cancel().catch(() => {});
  await reading;
  const message = await error;
  if (exit !== 0)
    throw new Error(message.trim() || `Snapshot installer failed (${exit})`);
}

// src/app/version-updaters.ts
async function upgradeHost(current, target, execute) {
  if (!isSameMajorVersion(current, target))
    throw new Error("OpenCode updates must stay on the current major version");
  await execute([process.execPath, "upgrade", target]);
}
var run = async (command, progress) => {
  if (progress && command[1]?.endsWith("/update-local-snapshot.mjs"))
    return runSnapshotUpdate(command, progress);
  const child = Bun.spawn([...command], { stdout: "ignore", stderr: "pipe" });
  const error = new Response(child.stderr).text();
  const exitCode = await child.exited;
  if (exitCode === 0)
    return;
  const message = await error;
  throw new Error(message.trim() || `Command failed with exit code ${child.exitCode}`);
};
var readConfig = async (path) => {
  const file = Bun.file(path);
  return await file.exists() ? Bun.JSONC.parse(await file.text()) : undefined;
};
function pinnedUpdate(wrapper, target, execute, progress) {
  if (basename(wrapper) !== "tui.js" || basename(dirname(wrapper)) !== "opencode-navigator")
    throw new Error("Unrecognized local Navigator source");
  const installer = fileURLToPath(new URL("../scripts/update-local-snapshot.mjs", import.meta.url));
  const command = ["node", installer, wrapper, target];
  if (progress)
    return execute([...command, "--progress-json"], progress);
  return execute(command);
}
function configHasPlugin(value, spec) {
  if (!value || typeof value !== "object")
    return false;
  const plugins = value.plugin;
  return Array.isArray(plugins) && plugins.some((item) => {
    let configured = item;
    if (Array.isArray(item))
      configured = item[0];
    else if (item && typeof item === "object")
      configured = item.package;
    return configured === spec;
  });
}
async function v1Global(api, spec, read) {
  const configRoot = process.env.OPENCODE_CONFIG_DIR ?? join2(process.env.XDG_CONFIG_HOME ?? join2(homedir2(), ".config"), "opencode");
  const global = join2(configRoot, "tui.json");
  const configured = api.state.path.config.endsWith(".json") ? api.state.path.config : join2(api.state.path.config, "tui.json");
  const local = new Set([configured, join2(api.state.path.worktree, ".opencode", "tui.json")]);
  local.delete(global);
  for (const path of local)
    if (configHasPlugin(await read(path), spec))
      return false;
  return configHasPlugin(await read(global), spec);
}
function createOpenCodeV1VersionUpdater(api, meta, execute = run, read = readConfig) {
  return {
    openCode: (target) => upgradeHost(api.app.version, target, execute),
    async navigator(target, progress) {
      if (meta.source === "file") {
        const wrapper = meta.spec.startsWith("file://") ? fileURLToPath(meta.spec) : meta.spec;
        return pinnedUpdate(wrapper, target, execute, progress);
      }
      if (meta.source !== "npm")
        throw new Error("Unrecognized local Navigator source");
      const result = await api.plugins.install(`opencode-navigator@${target}`, {
        global: await v1Global(api, meta.spec, read)
      });
      if (!result.ok)
        throw new Error(result.message);
    }
  };
}
function createOpenCodeV2VersionUpdater(context, execute = run) {
  return {
    openCode: (target) => upgradeHost(context.app.version, target, execute),
    async navigator(target, progress) {
      progress?.({ phase: "preparing" });
      const client = context.client;
      const location = JSON.stringify(context.location);
      const response = await client.plugin.list(context.location ? { location: context.location } : {});
      const item = response.data.find((plugin) => plugin.id === "opencode-navigator.todo-server" || plugin.id === PLUGIN_ID);
      if (!item)
        throw new Error("Navigator is not in the active plugin list");
      if (item.source.type === "local")
        return pinnedUpdate(basename(item.source.path) === "tui.js" ? item.source.path : join2(item.source.path, "tui.js"), target, execute, progress);
      if (item.source.type !== "package")
        throw new Error("Unrecognized local Navigator source");
      if (isAbsolute(item.source.target))
        return pinnedUpdate(join2(item.source.target, "tui.js"), target, execute, progress);
      if (item.source.target.startsWith("file://"))
        return pinnedUpdate(join2(fileURLToPath(item.source.target), "tui.js"), target, execute, progress);
      if (item.source.target.startsWith("."))
        throw new Error("Unrecognized local Navigator source");
      if (exactNavigatorPin(item.source.target)) {
        if (context.client !== client || JSON.stringify(context.location) !== location)
          throw new Error("Navigator installation changed; check again");
        const loadedPin = typeof __NAVIGATOR_VERSION__ === "string" ? `opencode-navigator@${__NAVIGATOR_VERSION__}` : item.source.target;
        if (exactNavigatorPin(loadedPin) !== target && await advanceCliPin(loadedPin, target, undefined, () => context.client === client && JSON.stringify(context.location) === location)) {
          progress?.({ phase: "verifying" });
          return;
        }
        if (exactNavigatorPin(item.source.target) !== target)
          await advanceServerPin(client, { location: response.location }, item.source.target, target, AbortSignal.timeout(120000), () => context.client === client && JSON.stringify(context.location) === location);
        progress?.({ phase: "verifying" });
        return;
      }
      progress?.({ phase: "installing" });
      await context.client.plugin.update({ location: response.location, targets: [item.source.target] });
    }
  };
}
export {
  createOpenCodeV1VersionUpdater,
  createOpenCodeV2VersionUpdater,
  createVersionStatus,
  createVersionUpdateActions,
  parseChangelog2 as parseChangelog,
  readBundledChangelog2 as readBundledChangelog
};
