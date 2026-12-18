// @bun
import {
  parseTree,
  findNodeAtLocation,
  getNodeValue,
  modify,
  applyEdits
} from "./chunk-v6qckzat.js";
import"./chunk-rq4w21ht.js";
import {
  PLUGIN_ID
} from "./chunk-2m4sr9ab.js";
import {
  isAbortError,
  useSidebarItem,
  Section,
  SectionWithHeaderAction
} from "./chunk-8nyz16sp.js";
import {
  McpPresetPreview
} from "./chunk-65vm3cne.js";
import {
  openToolbarPin2
} from "./chunk-m8nnk44g.js";
import"./chunk-c1kw6ktv.js";
import"./chunk-w5w1xqzf.js";
import"./chunk-0qtshs3p.js";
import"./chunk-9yzq2xbn.js";
import"./chunk-69y7155g.js";
import {
  toolbarPinKey,
  toolbarPinIcons
} from "./chunk-xr9gk4pg.js";
import {
  configurationFileCapabilities
} from "./chunk-wpg75aah.js";
import {
  serverFileTarget
} from "./chunk-33r0f861.js";
import"./chunk-qmntexwm.js";
import"./chunk-4j3yh7h0.js";

// src/code-mode.tsx
import { createComponent as _$createComponent55 } from "@opentui/solid";
import { Show as Show32, onCleanup as onCleanup19, untrack as untrack11 } from "solid-js";

// src/app/native/code-mode-runs.ts
function nativeExecuteRuns(messages, boundary) {
  const index = boundary ? messages.findIndex((message) => message.id === boundary) : -1;
  return (index < 0 ? messages : messages.slice(0, index)).flatMap((message) => message.type === "assistant" ? message.content.flatMap((part) => {
    if (part.type !== "tool" || part.name !== "execute")
      return [];
    return [
      {
        id: `${message.id}:${part.id}`,
        messageID: message.id,
        status: part.state.status,
        created: part.time.created,
        started: part.time.ran,
        completed: part.time.completed,
        input: part.state.input,
        output: "content" in part.state ? part.state.content : undefined,
        error: "error" in part.state ? part.state.error : undefined,
        nested: "unavailable"
      }
    ];
  }) : []).sort((left, right) => right.created - left.created || left.id.localeCompare(right.id));
}

// src/app/native/session-message-capability.ts
function sessionMessagesUnavailable(data, feature = "native Todo") {
  const session = data?.session;
  if (typeof session?.get === "function" && typeof session.sync === "function" && typeof session.message?.list === "function" && typeof session.message.sync === "function")
    return;
  return `This OpenCode host does not expose the session messages needed to show ${feature}.`;
}

// src/app/native/code-mode-source.ts
function createNativeCodeModeSource(target, access) {
  function isCurrent() {
    try {
      return access().current();
    } catch {
      return false;
    }
  }
  function request() {
    const current = access();
    if (!current.current())
      throw new Error("Code Mode server or location changed.");
    return current;
  }
  async function read(signal, run) {
    const current = request();
    signal.throwIfAborted();
    const result = await run(current.client);
    signal.throwIfAborted();
    if (!current.current())
      throw new Error("Code Mode connection changed.");
    return result;
  }
  function unavailable() {
    try {
      return sessionMessagesUnavailable(access(false).data, "Code Mode activity");
    } catch {
      return;
    }
  }
  return {
    identity: () => request().client,
    get supported() {
      return !unavailable();
    },
    get reason() {
      return unavailable();
    },
    routingUnavailable() {
      try {
        return configurationFileCapabilities(access(false).client).edit ? undefined : "This OpenCode server does not expose routing configuration editing.";
      } catch {
        return;
      }
    },
    current: isCurrent,
    runs: () => {
      const data = request().data;
      if (sessionMessagesUnavailable(data, "Code Mode activity"))
        return [];
      return nativeExecuteRuns(data.session.message.list(target.sessionID), data.session.get(target.sessionID)?.revert?.messageID);
    },
    async refresh(signal) {
      const current = request();
      await Promise.all([
        current.data.session.sync(target.sessionID),
        current.data.session.message.sync(target.sessionID)
      ]);
      signal.throwIfAborted();
      if (!current.current())
        throw new Error("Code Mode connection changed.");
    },
    async entries(signal) {
      const entries = await read(signal, async (client) => typeof client.config?.get === "function" ? client.config.get({ location: { directory: target.directory } }, { signal }) : []);
      return entries.flatMap((entry) => entry.type === "document" ? [{ path: entry.path, servers: entry.info.mcp?.servers }] : []);
    },
    async read(path, signal) {
      const bytes = await read(signal, (client) => {
        if (typeof client.file?.read !== "function")
          throw new Error("This OpenCode server does not expose file reads.");
        return client.file.read(serverFileTarget(path), { signal });
      });
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    },
    async write(path, text, signal) {
      await read(signal, (client) => {
        if (typeof client.experimental?.file?.write !== "function")
          throw new Error("This OpenCode server does not expose routing configuration writes.");
        return client.experimental.file.write({ ...serverFileTarget(path), payload: new TextEncoder().encode(text) }, { signal });
      });
    },
    subscribe(listener) {
      const current = access(false);
      const unsubscribe = current.data.listen(({ details }) => {
        if (!isCurrent())
          return;
        if ("location" in details && details.location?.directory && details.location.directory !== target.directory)
          return;
        if ("data" in details && details.data && typeof details.data === "object" && "sessionID" in details.data && details.data.sessionID !== target.sessionID)
          return;
        if (details.type.startsWith("session.message.") || details.type.startsWith("session.tool.") || details.type.startsWith("session.revert."))
          listener("activity");
        else if (details.type === "config.updated" || details.type === "server.connected")
          listener("configuration");
      });
      return unsubscribe;
    }
  };
}

// src/features/code-mode/ui/details.tsx
import { memo as _$memo } from "@opentui/solid";
import { effect as _$effect3 } from "@opentui/solid";
import { createTextNode as _$createTextNode3 } from "@opentui/solid";
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { useTerminalDimensions } from "@opentui/solid";
import { For as For2, Show as Show3, createMemo as createMemo4 } from "solid-js";
import { DialogHeader, DialogSurface, Tab, useDialogs, useIcons as useIcons2 } from "./tui.js";

// src/features/code-mode/model/controller.ts
import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";

// src/features/code-mode/model/routing.ts
function serverObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function routingState(entries, server) {
  const definitions = entries.filter((entry) => entry.servers && Object.hasOwn(entry.servers, server));
  const definition = definitions.at(-1);
  let value = {};
  for (const entry of definitions) {
    const next = entry.servers?.[server];
    if (serverObject(next))
      value = { ...value, ...next };
  }
  if (!serverObject(value) || value.type !== "local" && value.type !== "remote")
    return { mode: "unknown", explicit: false, reason: "No public server configuration is available." };
  if (value.codemode !== undefined && typeof value.codemode !== "boolean")
    return { mode: "unknown", explicit: false, reason: "The configured routing mode is invalid." };
  return {
    mode: value.codemode === false ? "direct" : "code",
    explicit: typeof value.codemode === "boolean",
    source: definition?.path,
    ...!definition?.path && { reason: "This configuration source is not a writable file." }
  };
}
function patchRouting(text, server, mode) {
  if (text.length > 1e6)
    throw new Error("The configuration is too large to edit safely.");
  const prefix = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  text = text.slice(prefix.length);
  const errors = [];
  const tree = parseTree(text, errors, { allowTrailingComma: true });
  if (!tree || errors.length > 0 || tree.type !== "object")
    throw new Error("The configuration is not valid JSONC. No changes were made.");
  const paths = [
    ["mcp", "servers", server],
    ["mcp", server]
  ];
  const matches = paths.filter((candidate) => findNodeAtLocation(tree, candidate));
  if (matches.length > 1)
    throw new Error("The server definition is ambiguous. Review the source file manually.");
  const path = matches[0];
  const node = path && findNodeAtLocation(tree, path);
  const value = node && getNodeValue(node);
  if (!path || !node || node.type !== "object" || !serverObject(value))
    throw new Error("The exact server definition is absent or the JSONC is invalid. No changes were made.");
  if (value.type !== undefined && value.type !== "local" && value.type !== "remote")
    throw new Error("This server definition cannot be edited safely.");
  for (const [index, key] of [...path, "codemode"].entries()) {
    const parentPath = [...path, "codemode"].slice(0, index);
    const parent = findNodeAtLocation(tree, [...parentPath]);
    const matching = parent?.children?.filter((child) => child.children?.[0].value === key) ?? [];
    if (matching.length > 1)
      throw new Error("Duplicate configuration keys require manual review. No changes were made.");
  }
  const edits = modify(text, [...path, "codemode"], mode === "code", {
    formattingOptions: { insertSpaces: !text.includes("\t"), tabSize: 2, eol: text.includes(`\r
`) ? `\r
` : `
` }
  });
  return prefix + applyEdits(text, edits);
}
function payloadText(payload) {
  if (payload === undefined)
    return "Not exposed by this host.";
  return typeof payload === "string" ? payload : JSON.stringify(payload, undefined, 2);
}
function executeDuration(run, now) {
  const start = run.started;
  const end = run.completed ?? (run.status === "running" || run.status === "streaming" ? now : undefined);
  if (start === undefined || end === undefined || !Number.isFinite(start) || !Number.isFinite(end) || end < start)
    return "Duration unavailable";
  return `${((end - start) / 1000).toFixed(1)}s`;
}
function executeTimestamp(value) {
  if (value === undefined || !Number.isFinite(value))
    return "Not exposed by this host.";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Invalid host timestamp." : date.toISOString();
}

// src/features/code-mode/model/controller.ts
function createCodeModeController(source, target, lifecycle) {
  const [entries, setEntries] = createSignal([]);
  const [error, setError] = createSignal();
  const [busy, setBusy] = createSignal(false);
  const [revision, setRevision] = createSignal(0);
  const [now, setNow] = createSignal(Date.now());
  const [tab, setTab] = createSignal();
  const [showAll, setShowAll] = createSignal(false);
  let refreshTask;
  let applying = false;
  const valid = () => !lifecycle.signal.aborted && source.current();
  const runs = createMemo(() => {
    revision();
    return valid() && source.supported ? source.runs() : [];
  });
  const active = createMemo(() => runs().filter((run) => run.status === "running" || run.status === "streaming"));
  let clock;
  const stopClock = () => {
    clearInterval(clock);
    clock = undefined;
  };
  createEffect(() => {
    if (active().length > 0 && !clock)
      clock = setInterval(() => setNow(Date.now()), 1000);
    else if (active().length === 0)
      stopClock();
  });
  lifecycle.onDispose(stopClock);
  onCleanup(stopClock);
  function assertCurrent() {
    if (!valid())
      throw new Error("The selected server, session or location changed. Open a new preview.");
  }
  function assertRoutingAvailable() {
    const reason = source.routingUnavailable?.();
    if (reason)
      throw new Error(reason);
  }
  async function refresh() {
    if (!source.supported || !valid())
      return;
    if (refreshTask)
      return refreshTask;
    const operation = (async () => {
      setBusy(true);
      try {
        const [, next] = await Promise.all([source.refresh(lifecycle.signal), source.entries(lifecycle.signal)]);
        assertCurrent();
        setEntries(next);
        setError(undefined);
        setRevision((value) => value + 1);
      } catch (error_) {
        if (valid())
          setError(error_ instanceof Error ? error_.message : String(error_));
      } finally {
        setBusy(false);
        refreshTask = undefined;
      }
    })();
    refreshTask = operation;
    return operation;
  }
  lifecycle.onDispose(source.subscribe((kind) => {
    if (!valid()) {
      return;
    }
    setRevision((value) => value + 1);
    if (kind === "configuration")
      refresh();
  }));
  refresh();
  return {
    get supported() {
      return source.supported;
    },
    get reason() {
      return source.reason;
    },
    target,
    current: valid,
    now,
    tab: () => tab() ?? (active().length > 0 || runs().length === 0 ? "active" : "recent"),
    setTab,
    showAll,
    toggleAll: () => setShowAll(!showAll()),
    runs,
    active,
    recent: createMemo(() => runs().filter((run) => run.status === "completed" || run.status === "error")),
    busy,
    error,
    refresh,
    routing(server) {
      const state = routingState(entries(), server);
      const reason = source.routingUnavailable?.();
      return reason ? { ...state, source: undefined, reason } : state;
    },
    async preview(server, mode) {
      assertCurrent();
      assertRoutingAvailable();
      const connection = source.identity?.() ?? source;
      const currentEntries = await source.entries(lifecycle.signal);
      const state = routingState(currentEntries, server);
      if (state.mode === "unknown" || !state.source)
        throw new Error(state.reason ?? "No editable configuration source.");
      const before = await source.read(state.source, lifecycle.signal);
      assertCurrent();
      if ((source.identity?.() ?? source) !== connection)
        throw new Error("The server connection changed. Preview again.");
      return { connection, target, server, mode, path: state.source, before, after: patchRouting(before, server, mode) };
    },
    async apply(preview) {
      assertCurrent();
      assertRoutingAvailable();
      if (applying)
        throw new Error("A routing update is already in progress.");
      if (preview.target !== target)
        throw new Error("This preview belongs to another server or session.");
      if (preview.connection !== (source.identity?.() ?? source))
        throw new Error("The server connection changed. Preview again.");
      applying = true;
      try {
        const state = routingState(await source.entries(lifecycle.signal), preview.server);
        if (state.source !== preview.path || state.mode === "unknown")
          throw new Error("Configuration precedence changed. Preview again.");
        const before = await source.read(preview.path, lifecycle.signal);
        assertCurrent();
        if (preview.connection !== (source.identity?.() ?? source))
          throw new Error("The server connection changed. Preview again.");
        if (before !== preview.before || patchRouting(before, preview.server, preview.mode) !== preview.after)
          throw new Error("The configuration file changed. Preview again.");
        await source.write(preview.path, preview.after, lifecycle.signal);
        assertCurrent();
        if (await source.read(preview.path, lifecycle.signal) !== preview.after)
          throw new Error("Could not verify the saved routing configuration. Inspect it before retrying.");
        await refresh();
      } finally {
        applying = false;
      }
    }
  };
}
// src/features/code-mode/model/reference-tokens.ts
function quoted(source, start) {
  let escaped = false;
  let hasEscape = false;
  for (let index = start + 1;index < source.length; index++) {
    if (!escaped && source[index] === source[start])
      return {
        token: { kind: "string", text: hasEscape ? "" : source.slice(start + 1, index) },
        next: index + 1
      };
    if (!escaped && source[index] === "\\") {
      escaped = true;
      hasEscape = true;
    } else
      escaped = false;
  }
  return { next: source.length };
}
function referenceTokens(source) {
  const tokens = [];
  const end = Math.min(source.length, 200000);
  let limited = source.length > end;
  source = source.slice(0, end);
  let index = 0;
  while (index < end && tokens.length < 50000) {
    const char = source[index];
    if (/\s/u.test(char)) {
      index++;
      continue;
    }
    if (source.startsWith("//", index)) {
      const next = source.indexOf(`
`, index + 2);
      index = next === -1 ? end : next + 1;
      continue;
    }
    if (source.startsWith("/*", index)) {
      const next = source.indexOf("*/", index + 2);
      if (next === -1) {
        limited = true;
        break;
      }
      index = next + 2;
      continue;
    }
    if (char === "/" || char === "`" || char === "#" || char.codePointAt(0) > 127) {
      limited = true;
      break;
    }
    if (char === '"' || char === "'") {
      const value = quoted(source, index);
      if (!value.token) {
        limited = true;
        break;
      }
      tokens.push(value.token);
      index = value.next;
      continue;
    }
    if (/[\w$]/u.test(char)) {
      const start = index++;
      while (index < end && /[\w$]/u.test(source[index]))
        index++;
      tokens.push({ kind: "name", text: source.slice(start, index) });
      continue;
    }
    const text = source.startsWith("?.", index) ? "?." : char;
    tokens.push({ kind: "symbol", text });
    index += text.length;
  }
  return { tokens, limited: limited || index < end };
}

// src/features/code-mode/model/code-references.ts
function property(tokens, index) {
  let cursor = index;
  if (tokens[cursor]?.text === "." || tokens[cursor]?.text === "?.") {
    cursor++;
    if (tokens[cursor]?.kind === "name" && /^[A-Za-z_$]/u.test(tokens[cursor].text))
      return { value: tokens[cursor].text, next: cursor + 1 };
  }
  if (tokens[cursor]?.text === "[" && tokens[cursor + 1]?.kind === "string" && tokens[cursor + 2]?.text === "]")
    return { value: tokens[cursor + 1].text, next: cursor + 3 };
  return { value: "", next: index };
}
function executeCodeReferences(input) {
  if (!input || typeof input !== "object" || !("code" in input) || typeof input.code !== "string")
    return { items: [], incomplete: true };
  const { tokens, limited } = referenceTokens(input.code);
  const items = [];
  const seen = new Set;
  let incomplete = limited;
  for (const [index, token] of tokens.entries()) {
    if (token.kind !== "name" || token.text !== "tools" || [".", "?."].includes(tokens[index - 1]?.text))
      continue;
    const namespace = property(tokens, index + 1);
    const method = property(tokens, namespace.next);
    if (!namespace.value || !method.value || /[\p{Cc}\p{Cf}]/u.test(namespace.value + method.value)) {
      incomplete = true;
      continue;
    }
    const key = JSON.stringify([namespace.value, method.value]);
    if (seen.has(key))
      continue;
    if (items.length === 64) {
      incomplete = true;
      break;
    }
    seen.add(key);
    items.push({ namespace: namespace.value, method: method.value });
  }
  return { items, incomplete };
}
function executeReferenceView(references, limit = references.items.length, origin = true) {
  const visible = references.items.slice(0, limit);
  const caption = [];
  if (origin)
    caption.push(references.items.length > 0 ? "In code" : "No static reference identified");
  if (references.incomplete && references.items.length > 0)
    caption.push("Some references unresolved");
  if (visible.length < references.items.length)
    caption.push(`+${references.items.length - visible.length} code references`);
  return { visible, caption: caption.join(" \xB7 ") };
}
// src/features/code-mode/model/execute-inspector.ts
import { createMemo as createMemo2, createSignal as createSignal2, untrack } from "solid-js";
var EXECUTE_PAYLOADS = ["input", "output", "error"];
function executePayloadLabel(kind) {
  if (kind === "input")
    return "Code";
  return kind === "output" ? "Response" : "Error";
}
function executePayloadAction(kind, expanded) {
  if (kind === "input")
    return expanded ? "Show code" : "All execute parameters";
  if (kind === "output")
    return expanded ? "Show response" : "Full response JSON";
  return expanded ? "Show error" : "Full error JSON";
}
function initialTab(run) {
  if (run.error !== undefined)
    return "error";
  return run.output === undefined ? "input" : "output";
}
function object(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function executePayloadContent(kind, value, raw) {
  if (value === undefined)
    return { text: "", language: undefined, available: false };
  if (raw)
    return { text: JSON.stringify(value, undefined, 2), language: "json", available: true };
  if (kind === "input" && object(value) && typeof value.code === "string")
    return { text: value.code, language: "javascript", available: true };
  if (kind === "output" && Array.isArray(value) && value.length === 1) {
    const part = value[0];
    if (object(part) && Object.keys(part).length === 2 && part.type === "text" && typeof part.text === "string")
      return { text: part.text, language: undefined, available: true };
  }
  return { text: payloadText(value), language: typeof value === "string" ? undefined : "json", available: true };
}
function createExecuteInspector(run) {
  const initial = untrack(() => initialTab(run()));
  const [tab, setTab] = createSignal2(initial);
  const [raw, setRaw] = createSignal2({});
  const [metadata, setMetadata] = createSignal2(false);
  const positions = new Map;
  const key = () => `${tab()}:${raw()[tab()] ? "raw" : "formatted"}`;
  const canExpand = createMemo2(() => executePayloadContent(tab(), run()[tab()], false).text !== executePayloadContent(tab(), run()[tab()], true).text);
  return {
    tab,
    setTab,
    raw: () => raw()[tab()] === true,
    canExpand,
    toggleRaw: () => {
      if (canExpand())
        setRaw((current) => ({ ...current, [tab()]: !current[tab()] }));
    },
    metadata,
    toggleMetadata: () => setMetadata(!metadata()),
    key,
    content: createMemo2(() => executePayloadContent(tab(), run()[tab()], raw()[tab()] === true)),
    move(delta) {
      setTab(EXECUTE_PAYLOADS[(EXECUTE_PAYLOADS.indexOf(tab()) + delta + 3) % 3]);
    },
    position: (value) => positions.get(value) ?? 0,
    savePosition(value, top) {
      positions.set(value, Math.max(0, top));
    }
  };
}
// src/features/code-mode/ui/code-references.tsx
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { For, Show, createMemo as createMemo3 } from "solid-js";
import { useIcons } from "./tui.js";
function ExecuteReferences(props) {
  const icons = useIcons();
  const view = createMemo3(() => executeReferenceView(props.references, props.limit, props.showOrigin !== false));
  return (() => {
    var _el$ = _$createElement("box");
    _$setProp(_el$, "minWidth", 0);
    _$insert(_el$, _$createComponent(For, {
      get each() {
        return view().visible;
      },
      get fallback() {
        return (() => {
          var _el$3 = _$createElement("text");
          _$insertNode(_el$3, _$createTextNode(`MCP / method not identified`));
          _$setProp(_el$3, "height", 1);
          _$setProp(_el$3, "wrapMode", "none");
          _$setProp(_el$3, "truncate", true);
          _$effect((_$p) => _$setProp(_el$3, "fg", props.foreground ?? props.api.theme.current.text, _$p));
          return _el$3;
        })();
      },
      children: (item) => (() => {
        var _el$5 = _$createElement("text"), _el$6 = _$createTextNode(` `), _el$7 = _$createTextNode(` `);
        _$insertNode(_el$5, _el$6);
        _$insertNode(_el$5, _el$7);
        _$setProp(_el$5, "height", 1);
        _$setProp(_el$5, "wrapMode", "none");
        _$setProp(_el$5, "truncate", true);
        _$insert(_el$5, () => item.namespace, _el$6);
        _$insert(_el$5, () => icons.icon("right"), _el$7);
        _$insert(_el$5, () => item.method, null);
        _$effect((_$p) => _$setProp(_el$5, "fg", props.foreground ?? props.api.theme.current.text, _$p));
        return _el$5;
      })()
    }), null);
    _$insert(_el$, _$createComponent(Show, {
      get when() {
        return view().caption;
      },
      get children() {
        var _el$2 = _$createElement("text");
        _$setProp(_el$2, "height", 1);
        _$setProp(_el$2, "wrapMode", "none");
        _$setProp(_el$2, "truncate", true);
        _$insert(_el$2, () => view().caption);
        _$effect((_$p) => _$setProp(_el$2, "fg", props.muted ?? props.api.theme.current.textMuted, _$p));
        return _el$2;
      }
    }), null);
    return _el$;
  })();
}

// src/features/code-mode/ui/execute-keymap.ts
import { onCleanup as onCleanup2 } from "solid-js";
function executeKeymap(api, model, body) {
  function select(kind) {
    model.setTab(kind);
    if (model.metadata())
      model.toggleMetadata();
  }
  function move(delta) {
    model.move(delta);
    select(model.tab());
  }
  function view() {
    select(model.tab());
    model.toggleRaw();
  }
  const keys = [
    { key: "left", run: () => move(-1) },
    { key: "right", run: () => move(1) },
    { key: "shift+tab", run: () => move(-1) },
    { key: "tab", run: () => move(1) },
    { key: "1", run: () => select("input") },
    { key: "2", run: () => select("output") },
    { key: "3", run: () => select("error") },
    { key: "v", run: view },
    { key: "i", run: model.toggleMetadata },
    ...[
      ["up", -1],
      ["down", 1],
      ["k", -1],
      ["j", 1],
      ["pageup", -8],
      ["pagedown", 8]
    ].map(([key, delta]) => ({ key: String(key), run: () => body()?.scrollBy(Number(delta)) }))
  ];
  const unregister = api.keymap.registerLayer({
    mode: "modal",
    commands: keys.map(({ run }, index) => ({ name: `opencode-mcp-deck.execute.${index}`, run })),
    bindings: keys.map(({ key }, index) => ({ key, cmd: `opencode-mcp-deck.execute.${index}` }))
  });
  onCleanup2(unregister);
  return { select, view };
}

// src/features/code-mode/ui/execute-payload.tsx
import { effect as _$effect2 } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { Show as Show2, onCleanup as onCleanup3, untrack as untrack2 } from "solid-js";
import { useDialogScroll } from "./tui.js";
function ExecutePayload(props) {
  const key = untrack2(() => props.model.metadata() ? "metadata" : props.model.key());
  const scroll = useDialogScroll(`execute.${key}`, untrack2(() => props.model.position(key)));
  let body;
  onCleanup3(() => {
    if (body && !body.isDestroyed)
      props.model.savePosition(key, body.scrollTop);
  });
  return (() => {
    var _el$ = _$createElement2("scrollbox");
    _$use((node) => {
      body = node;
      scroll.ref(node);
      props.body(node);
    }, _el$);
    _$setProp2(_el$, "id", "mcpDeck.execute.payload");
    _$setProp2(_el$, "scrollX", false);
    _$insert2(_el$, _$createComponent2(Show2, {
      get when() {
        return props.model.metadata();
      },
      get fallback() {
        return _$createComponent2(Show2, {
          get when() {
            return props.model.content().available;
          },
          get fallback() {
            return (() => {
              var _el$14 = _$createElement2("text"), _el$15 = _$createTextNode2(` is unavailable. This payload has not been exposed by the host.`);
              _$insertNode2(_el$14, _el$15);
              _$insert2(_el$14, () => executePayloadLabel(props.model.tab()), _el$15);
              _$effect2((_$p) => _$setProp2(_el$14, "fg", props.api.theme.current.textMuted, _$p));
              return _el$14;
            })();
          },
          get children() {
            var _el$13 = _$createElement2("text");
            _$setProp2(_el$13, "wrapMode", "word");
            _$insert2(_el$13, () => props.model.content().text);
            _$effect2((_$p) => _$setProp2(_el$13, "fg", props.api.theme.current.text, _$p));
            return _el$13;
          }
        });
      },
      get children() {
        var _el$2 = _$createElement2("box"), _el$3 = _$createElement2("text"), _el$4 = _$createTextNode2(`Operation: `), _el$5 = _$createElement2("text"), _el$6 = _$createTextNode2(`Message: `), _el$7 = _$createElement2("text"), _el$8 = _$createTextNode2(`Created: `), _el$9 = _$createElement2("text"), _el$0 = _$createTextNode2(`Started: `), _el$1 = _$createElement2("text"), _el$10 = _$createTextNode2(`Finished: `), _el$11 = _$createElement2("text");
        _$insertNode2(_el$2, _el$3);
        _$insertNode2(_el$2, _el$5);
        _$insertNode2(_el$2, _el$7);
        _$insertNode2(_el$2, _el$9);
        _$insertNode2(_el$2, _el$1);
        _$insertNode2(_el$2, _el$11);
        _$setProp2(_el$2, "gap", 1);
        _$insert2(_el$2, _$createComponent2(ExecuteReferences, {
          get api() {
            return props.api;
          },
          get references() {
            return executeCodeReferences(props.run().input);
          }
        }), _el$3);
        _$insertNode2(_el$3, _el$4);
        _$insert2(_el$3, () => props.run().id, null);
        _$insertNode2(_el$5, _el$6);
        _$insert2(_el$5, () => props.run().messageID, null);
        _$insertNode2(_el$7, _el$8);
        _$insert2(_el$7, () => executeTimestamp(props.run().created), null);
        _$insertNode2(_el$9, _el$0);
        _$insert2(_el$9, () => executeTimestamp(props.run().started), null);
        _$insertNode2(_el$1, _el$10);
        _$insert2(_el$1, () => executeTimestamp(props.run().completed), null);
        _$insertNode2(_el$11, _$createTextNode2(`Nested MCP calls and payloads are not exposed by this host.`));
        _$effect2((_p$) => {
          var _v$ = props.api.theme.current.text, _v$2 = props.api.theme.current.text, _v$3 = props.api.theme.current.textMuted, _v$4 = props.api.theme.current.textMuted, _v$5 = props.api.theme.current.textMuted, _v$6 = props.api.theme.current.textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp2(_el$3, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp2(_el$5, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp2(_el$7, "fg", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp2(_el$9, "fg", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp2(_el$1, "fg", _v$5, _p$.i));
          _v$6 !== _p$.n && (_p$.n = _$setProp2(_el$11, "fg", _v$6, _p$.n));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined,
          i: undefined,
          n: undefined
        });
        return _el$2;
      }
    }));
    _$effect2((_$p) => _$setProp2(_el$, "height", props.height, _$p));
    return _el$;
  })();
}

// src/features/code-mode/ui/details.tsx
function ExecuteDetails(props) {
  const dialogs = useDialogs(props.api);
  const dimensions = useTerminalDimensions();
  const icons = useIcons2();
  const model = createExecuteInspector(props.run);
  const references = createMemo4(() => executeCodeReferences(props.run().input));
  let body;
  const navigation = executeKeymap(props.api, model, () => body);
  const now = () => props.now?.() ?? props.run().completed ?? Date.now();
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
        title: "Code Mode run",
        icon: "mcp",
        get onBack() {
          return dialogs.back;
        }
      }), _$createComponent3(ExecuteReferences, {
        get api() {
          return props.api;
        },
        get references() {
          return references();
        },
        limit: 2
      }), (() => {
        var _el$ = _$createElement3("box"), _el$2 = _$createElement3("text"), _el$3 = _$createElement3("b"), _el$4 = _$createTextNode3(` `), _el$5 = _$createElement3("text");
        _$insertNode3(_el$, _el$2);
        _$insertNode3(_el$, _el$5);
        _$setProp3(_el$, "flexDirection", "row");
        _$setProp3(_el$, "justifyContent", "space-between");
        _$setProp3(_el$, "gap", 1);
        _$insertNode3(_el$2, _el$3);
        _$insertNode3(_el$3, _el$4);
        _$insert3(_el$3, () => icons.icon(props.run().status === "error" ? "error" : props.run().status === "completed" ? "checked" : "pending"), _el$4);
        _$insert3(_el$3, () => props.run().status, null);
        _$insert3(_el$5, () => executeDuration(props.run(), now()));
        _$effect3((_p$) => {
          var _v$ = props.run().status === "error" ? props.api.theme.current.error : props.api.theme.current.text, _v$2 = props.api.theme.current.textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp3(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp3(_el$5, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$;
      })(), (() => {
        var _el$6 = _$createElement3("box");
        _$setProp3(_el$6, "flexDirection", "row");
        _$setProp3(_el$6, "gap", 1);
        _$insert3(_el$6, _$createComponent3(For2, {
          each: EXECUTE_PAYLOADS,
          children: (kind) => _$createComponent3(Tab, {
            get api() {
              return props.api;
            },
            get selected() {
              return _$memo(() => !!!model.metadata())() && model.tab() === kind;
            },
            onMouseDown: (event) => event.stopPropagation(),
            onMouseUp: (event) => {
              event.stopPropagation();
              navigation.select(kind);
            },
            get children() {
              return executePayloadLabel(kind);
            }
          })
        }));
        return _el$6;
      })(), (() => {
        var _el$7 = _$createElement3("box");
        _$setProp3(_el$7, "flexDirection", "row");
        _$setProp3(_el$7, "justifyContent", "space-between");
        _$setProp3(_el$7, "gap", 1);
        _$insert3(_el$7, _$createComponent3(Show3, {
          get when() {
            return model.canExpand();
          },
          get fallback() {
            return (() => {
              var _el$11 = _$createElement3("text");
              _$setProp3(_el$11, "height", 1);
              _$insert3(_el$11, () => model.content().available ? "Full JSON" : "Payload unavailable");
              _$effect3((_$p) => _$setProp3(_el$11, "fg", props.api.theme.current.textMuted, _$p));
              return _el$11;
            })();
          },
          get children() {
            return _$createComponent3(Tab, {
              get api() {
                return props.api;
              },
              get selected() {
                return model.raw();
              },
              onMouseDown: (event) => event.stopPropagation(),
              onMouseUp: (event) => {
                event.stopPropagation();
                navigation.view();
              },
              get children() {
                return executePayloadAction(model.tab(), model.raw());
              }
            });
          }
        }), null);
        _$insert3(_el$7, _$createComponent3(Tab, {
          get api() {
            return props.api;
          },
          get selected() {
            return model.metadata();
          },
          onMouseDown: (event) => event.stopPropagation(),
          onMouseUp: (event) => {
            event.stopPropagation();
            model.toggleMetadata();
          },
          children: "Details"
        }), null);
        return _el$7;
      })(), _$createComponent3(Show3, {
        keyed: true,
        get when() {
          return _$memo(() => !!model.metadata())() ? "metadata" : model.key();
        },
        children: (_key) => _$createComponent3(ExecutePayload, {
          get api() {
            return props.api;
          },
          model,
          get run() {
            return props.run;
          },
          get height() {
            return Math.max(1, Math.min(18, dimensions().height - 23));
          },
          body: (node) => {
            body = node;
          }
        })
      }), (() => {
        var _el$8 = _$createElement3("text"), _el$9 = _$createTextNode3(` tabs \xB7 `), _el$0 = _$createTextNode3(` scroll \xB7 v JSON \xB7 i details`);
        _$insertNode3(_el$8, _el$9);
        _$insertNode3(_el$8, _el$0);
        _$setProp3(_el$8, "wrapMode", "word");
        _$insert3(_el$8, () => icons.key("left/right"), _el$9);
        _$insert3(_el$8, () => icons.key("up/down"), _el$0);
        _$effect3((_$p) => _$setProp3(_el$8, "fg", props.api.theme.current.textMuted, _$p));
        return _el$8;
      })(), (() => {
        var _el$1 = _$createElement3("text");
        _$insertNode3(_el$1, _$createTextNode3(`Source references only \xB7 nested calls unconfirmed`));
        _$setProp3(_el$1, "wrapMode", "word");
        _$effect3((_$p) => _$setProp3(_el$1, "fg", props.api.theme.current.textMuted, _$p));
        return _el$1;
      })()];
    }
  });
}
// src/features/code-mode/ui/routing-dialog.tsx
import { memo as _$memo2 } from "@opentui/solid";
import { mergeProps as _$mergeProps } from "@opentui/solid";
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { createSignal as createSignal3, onCleanup as onCleanup4 } from "solid-js";
import { SelectionMenu, useDialogs as useDialogs2 } from "./tui.js";
function RoutingConfirmation(props) {
  const dialogs = useDialogs2(props.api);
  const [busy, setBusy] = createSignal3(false);
  const [error, setError] = createSignal3("");
  let disposed = false;
  onCleanup4(() => {
    disposed = true;
  });
  async function apply() {
    if (busy())
      return;
    setBusy(true);
    try {
      await props.model.apply(props.preview);
      if (!disposed)
        dialogs.close();
    } catch (error_) {
      if (!disposed)
        setError(String(error_));
    } finally {
      if (!disposed)
        setBusy(false);
    }
  }
  return _$createComponent4(SelectionMenu, {
    get api() {
      return props.api;
    },
    get title() {
      return `Routing preview \xB7 ${props.preview.server}`;
    },
    lift: true,
    adaptive: true,
    get description() {
      return `Source: ${props.preview.path}
Scope: server configuration file; may be shared with other projects.
Selected location: ${props.preview.target.directory}
${props.preview.server}: codemode \u2192 ${String(props.preview.mode === "code")}
Only this field changes. Connection and permission rules stay unchanged. OpenCode watches the file; in-flight work is not cancelled.
${error()}`;
    },
    get options() {
      return [{
        title: busy() ? "Saving\u2026" : "Apply routing change",
        value: "apply",
        description: "Save to the selected server configuration"
      }, {
        title: "Cancel",
        value: "cancel",
        description: "Return without saving"
      }];
    },
    onSelect: (option) => {
      if (option.value === "cancel")
        dialogs.back();
      else
        apply();
    }
  });
}
function CodeModeRoutingDialog(props) {
  const dialogs = useDialogs2(props.api);
  const [error, setError] = createSignal3("");
  const [busy, setBusy] = createSignal3(false);
  const state = () => props.model.routing(props.server);
  let disposed = false;
  onCleanup4(() => {
    disposed = true;
  });
  async function prepare(mode) {
    if (busy())
      return;
    setBusy(true);
    try {
      const preview = await props.model.preview(props.server, mode);
      if (!disposed)
        dialogs.open(() => _$createComponent4(RoutingConfirmation, _$mergeProps(props, {
          preview
        })), "large");
    } catch (error_) {
      if (!disposed)
        setError(String(error_));
    } finally {
      if (!disposed)
        setBusy(false);
    }
  }
  return _$createComponent4(SelectionMenu, {
    get api() {
      return props.api;
    },
    get title() {
      return `MCP routing \xB7 ${props.server}`;
    },
    lift: true,
    adaptive: true,
    get description() {
      return `Configured: ${state().mode === "code" ? "Code Mode" : state().mode === "direct" ? "Direct" : "Unknown"}${state().explicit ? "" : " (default/unknown)"}
Tool availability is not exposed.
${state().reason ?? ""}
${error()}`;
    },
    get options() {
      return state().source ? [{
        title: "Code Mode",
        value: "code",
        description: "Preview codemode: true"
      }, {
        title: "Direct",
        value: "direct",
        description: "Preview codemode: false"
      }] : [{
        title: "Back",
        value: "back",
        description: "Return without changing routing"
      }];
    },
    onSelect: (option) => {
      if (option.value === "back")
        dialogs.back();
      else
        prepare(option.value === "code" ? "code" : "direct");
    }
  });
}
// src/features/code-mode/ui/context.tsx
import { createContext, useContext } from "solid-js";
var TuiCodeModeContext = createContext();
var useCodeModeTui = () => useContext(TuiCodeModeContext);
// src/shared/lib/text-filter/index.ts
function matchesFilter(query, ...values) {
  const needle = query.trim().toLocaleLowerCase();
  return !needle || values.some((value) => value?.toLocaleLowerCase().includes(needle));
}
// src/pages/session-sidebar/model/sidebar-interaction.ts
import { ScrollBoxRenderable } from "@opentui/core";
import { createSignal as createSignal4 } from "solid-js";
import { supportsSidebarSection } from "./tui.js";
// src/pages/session-sidebar/ui/lsp-badge.tsx
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { memo as _$memo3 } from "@opentui/solid";
import { effect as _$effect4 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";
import { Show as Show4, createSignal as createSignal5 } from "solid-js";
import { SelectionBox, lspIcon, lspIconName, useIcons as useIcons3 } from "./tui.js";
function LspBadge(props) {
  const icons = useIcons3();
  const isKnown = lspIconName(props.id) !== undefined;
  const [showName, setShowName] = createSignal5(false);
  const statusColor = () => props.status === "connected" ? props.api.theme.current.success : props.api.theme.current.error;
  if (!isKnown) {
    return (() => {
      var _el$ = _$createElement4("text");
      _$setProp4(_el$, "flexShrink", 1);
      _$setProp4(_el$, "wrapMode", "none");
      _$insert4(_el$, () => props.id);
      _$effect4((_$p) => _$setProp4(_el$, "fg", statusColor(), _$p));
      return _el$;
    })();
  }
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.navigationId ?? `${PLUGIN_ID}.lsp.${props.id}`,
    position: () => props.position ?? {
      section: 0,
      row: 0,
      column: 0
    },
    activate: () => setShowName((value) => !value)
  }, statusColor);
  return _$createComponent5(SelectionBox, {
    get iconOnly() {
      return isKnown && !showName();
    },
    ref: (node) => item.ref(node),
    get id() {
      return props.navigationId ?? `${PLUGIN_ID}.lsp.${props.id}`;
    },
    flexDirection: "row",
    gap: 1,
    flexShrink: 0,
    get backgroundColor() {
      return item.backgroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseDown: (event) => {
      event.stopPropagation();
      item.activate(event);
    },
    get children() {
      return [(() => {
        var _el$2 = _$createElement4("text");
        _$setProp4(_el$2, "flexShrink", 0);
        _$insert4(_el$2, () => lspIcon(props.id, props.iconStyle ?? icons.style()));
        _$effect4((_$p) => _$setProp4(_el$2, "fg", item.foregroundColor(), _$p));
        return _el$2;
      })(), _$createComponent5(Show4, {
        get when() {
          return showName();
        },
        get children() {
          var _el$3 = _$createElement4("text");
          _$setProp4(_el$3, "flexShrink", 0);
          _$setProp4(_el$3, "wrapMode", "none");
          _$insert4(_el$3, () => props.id);
          _$effect4((_$p) => _$setProp4(_el$3, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.textMuted, _$p));
          return _el$3;
        }
      })];
    }
  });
}
// src/pages/session-sidebar/ui/lsp-section.tsx
import { effect as _$effect6 } from "@opentui/solid";
import { memo as _$memo5 } from "@opentui/solid";
import { insert as _$insert6 } from "@opentui/solid";
import { createComponent as _$createComponent7 } from "@opentui/solid";
import { setProp as _$setProp6 } from "@opentui/solid";
import { createElement as _$createElement6 } from "@opentui/solid";
import { For as For3, Show as Show6, createMemo as createMemo6 } from "solid-js";

// src/shared/lib/list-visibility/model.ts
import { createComputed, createMemo as createMemo5, createSignal as createSignal6, untrack as untrack3 } from "solid-js";
function createListVisibility(options) {
  const [expanded, setExpanded] = createSignal6(false);
  let previousKey;
  let previousLimit;
  const canToggle = createMemo5(() => options.limit() > 0 && options.items().length > options.limit());
  createComputed(() => {
    const key = options.resetKey();
    const limit = options.limit();
    const isToggle = canToggle();
    if (key !== previousKey || limit !== previousLimit || !isToggle)
      untrack3(() => setExpanded(false));
    previousKey = key;
    previousLimit = limit;
  });
  const visible = createMemo5(() => !canToggle() || expanded() ? options.items() : options.items().slice(0, options.limit()));
  return {
    visible,
    expanded,
    canToggle,
    hiddenCount: () => options.items().length - visible().length,
    showAll: () => setExpanded(canToggle()),
    showLess: () => setExpanded(false)
  };
}
// src/shared/lib/location/model.ts
function currentLocation(api) {
  const route = api.route.current;
  const params = "params" in route ? route.params : undefined;
  const sessionID = typeof params?.sessionID === "string" ? params.sessionID : undefined;
  const session = sessionID ? api.state.session.get(sessionID) : undefined;
  const directory = session?.directory ?? api.state.path.directory;
  const workspace = session?.workspaceID;
  return {
    key: JSON.stringify([directory, workspace ?? null]),
    routing: { directory, ...workspace && { workspace } }
  };
}
// src/pages/session-sidebar/ui/list-visibility.tsx
import { createComponent as _$createComponent6 } from "@opentui/solid";
import { setProp as _$setProp5 } from "@opentui/solid";
import { effect as _$effect5 } from "@opentui/solid";
import { createTextNode as _$createTextNode4 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { insert as _$insert5 } from "@opentui/solid";
import { memo as _$memo4 } from "@opentui/solid";
import { createElement as _$createElement5 } from "@opentui/solid";
import { Show as Show5, createComputed as createComputed2, untrack as untrack4 } from "solid-js";
import { SelectionBox as SelectionBox2, useIcons as useIcons4 } from "./tui.js";
function ListVisibilityControl(props) {
  const icons = useIcons4();
  const id = `${PLUGIN_ID}.list.${props.section}`;
  createComputed2(() => {
    const isVisible = props.visibility.canToggle();
    untrack4(() => {
      if (!isVisible && props.interaction?.selectedId() === id) {
        props.interaction.select(`${PLUGIN_ID}.section.${props.section}`);
      }
    });
  });
  const item = useSidebarItem(props.api, props.interaction, {
    id,
    position: () => ({
      section: props.navigationSection,
      row: props.row,
      column: 0
    }),
    activate: () => {
      if (props.visibility.expanded())
        props.visibility.showLess();
      else
        props.visibility.showAll();
      queueMicrotask(() => props.interaction?.select(id));
    }
  });
  return _$createComponent6(Show5, {
    get when() {
      return props.visibility.canToggle();
    },
    get children() {
      return _$createComponent6(SelectionBox2, {
        ref(r$) {
          var _ref$ = item.ref;
          typeof _ref$ === "function" ? _ref$(r$) : item.ref = r$;
        },
        id,
        paddingLeft: 1,
        paddingRight: 1,
        get backgroundColor() {
          return item.backgroundColor();
        },
        get onMouseOver() {
          return item.onMouseOver;
        },
        get onMouseOut() {
          return item.onMouseOut;
        },
        onMouseUp: (event) => {
          event.stopPropagation();
          item.activate(event);
        },
        get children() {
          var _el$ = _$createElement5("text"), _el$2 = _$createTextNode4(` `);
          _$insertNode4(_el$, _el$2);
          _$insert5(_el$, () => icons.icon(props.visibility.expanded() ? "up" : "down"), _el$2);
          _$insert5(_el$, (() => {
            var _c$ = _$memo4(() => !!props.visibility.expanded());
            return () => _c$() ? "Show less" : `Show all (${props.visibility.hiddenCount()} more)`;
          })(), null);
          _$effect5((_$p) => _$setProp5(_el$, "fg", item.foregroundColor(), _$p));
          return _el$;
        }
      });
    }
  });
}

// src/pages/session-sidebar/ui/lsp-section.tsx
function LspSection(props) {
  const list = createMemo6(() => [...props.api.state.lsp()].sort((a, b) => Number(b.status === "error") - Number(a.status === "error") || a.id.localeCompare(b.id) || a.root.localeCompare(b.root)));
  const visibility = createListVisibility({
    items: list,
    limit: () => props.preferences.sectionItemLimit?.("lsp") ?? 0,
    resetKey: () => currentLocation(props.api).key
  });
  const connected = createMemo6(() => list().filter((item) => item.status === "connected").length);
  const disabled = createMemo6(() => props.api.state.config.lsp === false);
  const navigationSection = () => props.navigationSection ?? 5;
  return _$createComponent7(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.lsp`,
    get navigationSection() {
      return navigationSection();
    },
    title: "LSP",
    section: "lsp",
    get summary() {
      return `${connected()}/${list().length}`;
    },
    get open() {
      return props.preferences.expanded().lsp;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("lsp"),
    get children() {
      return [_$createComponent7(Show6, {
        get when() {
          return list().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$2 = _$createElement6("text");
            _$insert6(_el$2, () => disabled() ? "LSP is disabled" : "Activates as files are read");
            _$effect6((_$p) => _$setProp6(_el$2, "fg", props.api.theme.current.textMuted, _$p));
            return _el$2;
          })();
        },
        get children() {
          var _el$ = _$createElement6("box");
          _$setProp6(_el$, "flexDirection", "row");
          _$setProp6(_el$, "flexWrap", "wrap");
          _$setProp6(_el$, "gap", 1);
          _$setProp6(_el$, "paddingLeft", 1);
          _$setProp6(_el$, "paddingRight", 1);
          _$insert6(_el$, _$createComponent7(For3, {
            get each() {
              return visibility.visible();
            },
            children: (item, index) => _$createComponent7(LspBadge, {
              get api() {
                return props.api;
              },
              get interaction() {
                return props.interaction;
              },
              get id() {
                return item.id;
              },
              get navigationId() {
                return `${PLUGIN_ID}.lsp.${item.id}.${item.root}`;
              },
              get position() {
                return {
                  section: navigationSection(),
                  row: 10,
                  column: index()
                };
              },
              get status() {
                return item.status;
              }
            })
          }));
          return _el$;
        }
      }), _$createComponent7(ListVisibilityControl, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        section: "lsp",
        get navigationSection() {
          return navigationSection();
        },
        row: 11,
        visibility
      })];
    }
  });
}
// src/pages/session-sidebar/ui/mcp-section.tsx
import { insert as _$insert18 } from "@opentui/solid";
import { mergeProps as _$mergeProps4 } from "@opentui/solid";
import { setProp as _$setProp19 } from "@opentui/solid";
import { createElement as _$createElement22 } from "@opentui/solid";
import { memo as _$memo17 } from "@opentui/solid";
import { createComponent as _$createComponent29 } from "@opentui/solid";
import { Show as Show14, createMemo as createMemo8, createSignal as createSignal11 } from "solid-js";
// src/features/sidebar-settings/ui/mcp-presets-dialog.tsx
import { createComponent as _$createComponent10 } from "@opentui/solid";
import { SelectionMenu as SelectionMenu4, createDialogStack } from "./tui.js";

// src/features/sidebar-settings/ui/mcp-preset-actions-menu.tsx
import { createComponent as _$createComponent8 } from "@opentui/solid";
import { SelectionMenu as SelectionMenu2 } from "./tui.js";
function McpPresetActionsMenu(props) {
  return _$createComponent8(SelectionMenu2, {
    get api() {
      return props.api;
    },
    get title() {
      return props.name;
    },
    options: [{
      title: "Preview & apply",
      value: "apply",
      description: "review server changes before applying",
      icon: "info"
    }, {
      title: "Update from current",
      value: "update",
      description: "replace the saved states",
      icon: "save"
    }, {
      title: "Rename",
      value: "rename",
      description: "change the preset name",
      icon: "edit"
    }, {
      title: "Delete",
      value: "delete",
      description: "remove this preset",
      icon: "delete"
    }],
    onSelect: (option) => {
      switch (option.value) {
        case "apply": {
          props.onApply();
          break;
        }
        case "update": {
          props.onUpdate();
          break;
        }
        case "rename": {
          props.onRename();
          break;
        }
        default: {
          props.onDelete();
        }
      }
    }
  });
}

// src/features/sidebar-settings/ui/mcp-preset-prompt.tsx
import { setProp as _$setProp7 } from "@opentui/solid";
import { effect as _$effect7 } from "@opentui/solid";
import { createTextNode as _$createTextNode5 } from "@opentui/solid";
import { insertNode as _$insertNode5 } from "@opentui/solid";
import { createElement as _$createElement7 } from "@opentui/solid";
function promptMcpPreset(input) {
  const {
    api,
    controller,
    preferences,
    dialogs,
    notify,
    renameFrom,
    value = ""
  } = input;
  dialogs.prompt({
    title: renameFrom ? "Rename MCP preset" : "Save MCP preset",
    description: () => (() => {
      var _el$ = _$createElement7("text");
      _$insertNode5(_el$, _$createTextNode5(`Save the current enabled and disabled servers.`));
      _$effect7((_$p) => _$setProp7(_el$, "fg", api.theme.current.textMuted, _$p));
      return _el$;
    })(),
    placeholder: "Preset name",
    value,
    onConfirm(content) {
      const name = renameFrom ? preferences.renameMcpPreset(renameFrom, content) : preferences.saveMcpPreset(content, controller.capturePreset());
      if (renameFrom)
        controller.renameSelectedPreset(renameFrom);
      notify(renameFrom ? `Renamed to ${name}` : `Saved ${name}`);
      dialogs.back();
      if (renameFrom)
        dialogs.back();
    }
  });
}

// src/features/sidebar-settings/ui/preset-confirm-menu.tsx
import { createComponent as _$createComponent9 } from "@opentui/solid";
import { SelectionMenu as SelectionMenu3 } from "./tui.js";
function PresetConfirmMenu(props) {
  return _$createComponent9(SelectionMenu3, {
    get api() {
      return props.api;
    },
    get title() {
      return props.title;
    },
    get description() {
      return props.description;
    },
    get options() {
      return [{
        title: "Cancel",
        value: "cancel",
        description: "Go back without changes",
        icon: "close"
      }, {
        title: props.confirmLabel,
        value: "confirm",
        description: props.confirmDescription,
        icon: props.confirmIcon
      }];
    },
    onSelect: (choice) => choice.value === "confirm" ? props.onConfirm() : props.onCancel()
  });
}

// src/features/sidebar-settings/ui/mcp-presets-dialog.tsx
import { SelectionMenu as SelectionMenu5, SelectionMenu as SelectionMenu6 } from "./tui.js";
function openMcpPresets(api, controller, preferences) {
  const target = controller.target();
  const dialogs = createDialogStack(api, preferences.lspIconStyle, () => {
    const current = controller.target();
    return current.key === target.key && current.scope === target.scope;
  }, preferences.cornerFont);
  function notify(message) {
    api.ui.toast({
      variant: "success",
      title: "MCP presets",
      message,
      duration: 3000
    });
  }
  function prompt(value = "", renameFrom) {
    promptMcpPreset({
      api,
      controller,
      preferences,
      dialogs,
      notify,
      value,
      renameFrom
    });
  }
  function confirmUpdate(name) {
    dialogs.open(() => _$createComponent10(PresetConfirmMenu, {
      api,
      title: `Update ${name}?`,
      description: "Save the current connection states into this shared preset. Connections will not change.",
      confirmLabel: "Update preset",
      confirmDescription: "Replace the saved states with current states",
      confirmIcon: "save",
      onCancel: () => dialogs.back(),
      onConfirm: () => {
        try {
          const states = controller.capturePreset();
          if (!preferences.updateMcpPreset(name, states))
            throw new Error("MCP preset no longer exists");
          controller.updateSelectedPreset(name);
          notify(`Updated ${name}`);
        } catch (error) {
          api.ui.toast({
            variant: "error",
            title: "MCP presets",
            message: error instanceof Error ? error.message : "Could not update the preset",
            duration: 4000
          });
        }
        dialogs.back();
        dialogs.back();
      }
    }));
  }
  function confirmDelete(name) {
    dialogs.open(() => _$createComponent10(PresetConfirmMenu, {
      api,
      title: `Delete ${name}?`,
      description: "Delete this shared preset? This cannot be undone. Current connections will not change.",
      confirmLabel: "Delete preset",
      confirmDescription: "Remove this preset permanently",
      confirmIcon: "delete",
      onCancel: () => dialogs.back(),
      onConfirm: () => {
        if (preferences.deleteMcpPreset(name)) {
          controller.clearSelectedPreset(name);
          notify(`Deleted ${name}`);
        } else {
          api.ui.toast({
            variant: "warning",
            title: "MCP presets",
            message: "MCP preset no longer exists",
            duration: 4000
          });
        }
        dialogs.back();
        dialogs.back();
      }
    }));
  }
  function actions(name) {
    dialogs.open(() => _$createComponent10(McpPresetActionsMenu, {
      api,
      name,
      onApply: () => dialogs.open(() => _$createComponent10(McpPresetPreview, {
        api,
        controller,
        preferences,
        name
      }), "large"),
      onUpdate: () => confirmUpdate(name),
      onRename: () => prompt(name, name),
      onDelete: () => confirmDelete(name)
    }));
  }
  dialogs.open(() => _$createComponent10(SelectionMenu4, {
    api,
    title: "MCP presets",
    get options() {
      return [{
        title: "Save current",
        value: "save",
        description: "Create a preset from the current server states",
        icon: "save"
      }, ...Object.entries(preferences.mcpPresets()).map(([name, states]) => ({
        title: name,
        value: `preset:${name}`,
        icon: "presets",
        description: `${Object.values(states).filter((state) => state === "enabled").length}/${Object.keys(states).length} enabled`
      }))];
    },
    onSelect: (option) => option.value === "save" ? prompt() : actions(option.value.slice("preset:".length))
  }));
}
// src/features/sidebar-settings/ui/settings-dialog.tsx
import { insert as _$insert7 } from "@opentui/solid";
import { createComponent as _$createComponent11 } from "@opentui/solid";
import { createElement as _$createElement8 } from "@opentui/solid";
import { Suspense, lazy } from "solid-js";
import { createDialogStack as createDialogStack2 } from "./tui.js";
var Content = lazy(async () => {
  const path = import.meta.url.includes("/dist/") ? "./sidebar-settings.js" : "./settings-dialog-content";
  const module = await import(path);
  return {
    default: module.SettingsDialog
  };
});
// src/features/sidebar-settings/ui/settings-binding.tsx
import { createElement as _$createElement9 } from "@opentui/solid";
import { onCleanup as onCleanup5 } from "solid-js";
// src/features/sidebar-settings/ui/permission-mode-binding.tsx
import { createElement as _$createElement10 } from "@opentui/solid";
import { createEffect as createEffect2, onCleanup as onCleanup6 } from "solid-js";
import { currentPermissionMode } from "./tui.js";
// src/features/sidebar-settings/ui/settings-footer-button.tsx
import { createComponent as _$createComponent12 } from "@opentui/solid";
import { memo as _$memo6 } from "@opentui/solid";
import { createSignal as createSignal7 } from "solid-js";
import { IconControl, useIcons as useIcons5 } from "./tui.js";

// src/features/sidebar-settings/index.ts
import {
  registerMcpDeckAboutServices,
  getMcpDeckAboutServices
} from "./tui.js";

// src/features/sidebar-settings/ui/mcp-only-settings.tsx
import { createComponent as _$createComponent13 } from "@opentui/solid";
import { SelectionMenu as SelectionMenu7, createDialogStack as createDialogStack3 } from "./tui.js";
// src/pages/session-sidebar/ui/mcp-section.tsx
import { useIcons as useIcons11 } from "./tui.js";

// src/pages/session-sidebar/model/mcp-section-model.ts
import { createMemo as createMemo7 } from "solid-js";

// src/entities/mcp/model/mcp-controller.ts
import { createSignal as createSignal8 } from "solid-js";

// src/entities/mcp/model/status.ts
function mcpToggleAction(status) {
  if (status === "disabled")
    return "connect";
  if (status === "connected" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" || status === "pending")
    return "disconnect";
  return;
}

// src/entities/mcp/model/grouping.ts
var BUCKET_RANK = { Favorites: 0, Ungrouped: 2 };
function mcpGroupToggleAction(items) {
  if (items.some((item) => mcpToggleAction(item.status) === "connect"))
    return "connect";
  return items.some((item) => mcpToggleAction(item.status) === "disconnect") ? "disconnect" : undefined;
}
function mcpGroupStatus(items, busy = false) {
  if (busy || items.some((item) => item.status === "pending"))
    return "pending";
  if (items.length > 0 && items.every((item) => item.status === "connected"))
    return "connected";
  return items.find((item) => item.status !== "connected" && item.status !== "disabled")?.status ?? "disabled";
}
function buildMcpGroupedView(items, favorites, assignments) {
  return items.map((item) => ({
    ...item,
    assignedGroup: assignments[item.name],
    bucket: favorites.has(item.name) ? "Favorites" : assignments[item.name] ?? "Ungrouped"
  })).sort((left, right) => {
    const leftRank = BUCKET_RANK[left.bucket] ?? 1;
    const rightRank = BUCKET_RANK[right.bucket] ?? 1;
    return leftRank - rightRank || left.bucket.localeCompare(right.bucket) || left.name.localeCompare(right.name);
  });
}

// src/entities/mcp/model/mcp-controller.ts
function matchingMcpPreset(items, presets) {
  if (items.length === 0)
    return;
  return Object.keys(presets).sort((left, right) => left.localeCompare(right)).find((name) => {
    const states = presets[name];
    return Object.keys(states).length === items.length && items.every((item) => item.status === "connected" && states[item.name] === "enabled" || item.status === "disabled" && states[item.name] === "disabled");
  });
}
// src/entities/mcp/ui/mcp-error-dialog.tsx
import { createComponent as _$createComponent14 } from "@opentui/solid";
import { SelectionMenu as SelectionMenu8 } from "./tui.js";
function McpErrorDialog(props) {
  return _$createComponent14(SelectionMenu8, {
    get api() {
      return props.api;
    },
    get title() {
      return `MCP error \xB7 ${props.name}`;
    },
    height: 12,
    get options() {
      return [{
        title: `Status \xB7 ${props.status}`,
        value: "error",
        description: props.error,
        icon: "error"
      }];
    },
    onSelect: () => {}
  });
}
// src/pages/session-sidebar/model/mcp-section-model.ts
function createMcpSectionModel(props, query) {
  const target = createMemo7(() => props.controller.target());
  const favorites = createMemo7(() => props.preferences.favoriteMcpServers?.() ?? new Set);
  const groups = createMemo7(() => props.preferences.mcpServerGroups?.() ?? {});
  const grouped = createMemo7(() => Object.keys(groups()).length > 0);
  const list = createMemo7(() => buildMcpGroupedView(props.controller.list(target()), favorites(), groups()));
  const groupItems = (bucket) => list().filter((item) => item.bucket === bucket);
  const filtered = createMemo7(() => list().filter((item) => matchesFilter(query(), `${item.name} ${item.assignedGroup ?? ""}`)));
  const visibility = createListVisibility({
    items: filtered,
    limit: () => props.preferences.sectionItemLimit?.("mcp") ?? 0,
    resetKey: () => JSON.stringify([target().key, query()])
  });
  const active = createMemo7(() => list().filter((item) => item.status === "connected").length);
  const state = createMemo7(() => props.controller.state(target()));
  const bulk = createMemo7(() => props.controller.bulkState?.(target()) ?? {
    action: "connect",
    status: "idle",
    completed: 0,
    total: 0,
    failed: []
  });
  const bulkRunning = createMemo7(() => bulk().status === "running");
  const mutationRunning = createMemo7(() => props.controller.mutating?.(target()));
  const canChange = (action) => !action || props.controller.canChange?.(action, target()) !== false;
  const connectable = createMemo7(() => canChange("connect") ? list().filter((item) => mcpToggleAction(item.status) === "connect").length : 0);
  const disconnectable = createMemo7(() => canChange("disconnect") ? list().filter((item) => mcpToggleAction(item.status) === "disconnect").length : 0);
  const errors = createMemo7(() => list().filter((item) => item.status === "failed" || item.status === "needs_auth" || item.status === "needs_client_registration").length);
  const presetName = createMemo7(() => {
    const presets = props.preferences.mcpPresets?.() ?? {};
    const selected = props.controller.selectedPreset?.(target());
    return selected && Object.hasOwn(presets, selected) ? selected : matchingMcpPreset(list(), presets);
  });
  return {
    target,
    canChange,
    canChangeGroup: (bucket) => canChange(mcpGroupToggleAction(groupItems(bucket))),
    favorites,
    groups,
    grouped,
    list,
    groupNames(bucket) {
      return groupItems(bucket).map((item) => item.name);
    },
    groupStatus(bucket) {
      const items = groupItems(bucket);
      const operation = bulk();
      const busy = operation.status === "running" && "group" in operation && operation.group === bucket || items.some((item) => ["loading", "refreshing"].includes(props.controller.serverState(item.name, target()).status));
      return mcpGroupStatus(items, busy);
    },
    filtered,
    visibility,
    active,
    state,
    bulk,
    bulkRunning,
    mutationRunning,
    connectable,
    disconnectable,
    errors,
    presetName
  };
}

// src/pages/session-sidebar/ui/code-mode-action.tsx
import { effect as _$effect8 } from "@opentui/solid";
import { insert as _$insert8 } from "@opentui/solid";
import { setProp as _$setProp8 } from "@opentui/solid";
import { createElement as _$createElement11 } from "@opentui/solid";
import { createComponent as _$createComponent15 } from "@opentui/solid";
import { memo as _$memo7 } from "@opentui/solid";
import { SelectionBox as SelectionBox3 } from "./tui.js";
function CodeModeAction(props) {
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => props.disabled === true,
    activate: props.activate
  });
  return _$createComponent15(SelectionBox3, {
    get id() {
      return props.id;
    },
    ref(r$) {
      var _ref$ = item.ref;
      typeof _ref$ === "function" ? _ref$(r$) : item.ref = r$;
    },
    minWidth: 0,
    get width() {
      return props.width;
    },
    get height() {
      return props.render ? undefined : 1;
    },
    get backgroundColor() {
      return item.backgroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseDown: (event) => {
      event.stopPropagation();
      item.select(event);
    },
    onMouseUp: (event) => {
      event.stopPropagation();
      item.activate(event);
    },
    get children() {
      return props.render?.(item.foregroundColor(), item.focused()) ?? (() => {
        var _el$ = _$createElement11("text");
        _$setProp8(_el$, "wrapMode", "none");
        _$setProp8(_el$, "truncate", true);
        _$insert8(_el$, () => props.label);
        _$effect8((_$p) => _$setProp8(_el$, "fg", item.foregroundColor(), _$p));
        return _el$;
      })();
    }
  });
}

// src/pages/session-sidebar/ui/code-mode-activity.tsx
import { mergeProps as _$mergeProps2 } from "@opentui/solid";
import { memo as _$memo9 } from "@opentui/solid";
import { insert as _$insert9 } from "@opentui/solid";
import { createComponent as _$createComponent18 } from "@opentui/solid";
import { effect as _$effect10 } from "@opentui/solid";
import { createTextNode as _$createTextNode7 } from "@opentui/solid";
import { insertNode as _$insertNode7 } from "@opentui/solid";
import { setProp as _$setProp10 } from "@opentui/solid";
import { createElement as _$createElement13 } from "@opentui/solid";
import { For as For4, Show as Show8 } from "solid-js";

// src/pages/session-sidebar/ui/code-mode-run.tsx
import { setProp as _$setProp9 } from "@opentui/solid";
import { effect as _$effect9 } from "@opentui/solid";
import { createTextNode as _$createTextNode6 } from "@opentui/solid";
import { insertNode as _$insertNode6 } from "@opentui/solid";
import { createElement as _$createElement12 } from "@opentui/solid";
import { createComponent as _$createComponent16 } from "@opentui/solid";
import { Show as Show7, useContext as useContext2 } from "solid-js";

// src/pages/session-sidebar/ui/code-mode-run-view.tsx
import { createContext as createContext2 } from "solid-js";
var CodeModeRunView = createContext2();

// src/pages/session-sidebar/ui/code-mode-run.tsx
function CodeModeRun(props) {
  const Render = useContext2(CodeModeRunView);
  return _$createComponent16(Show7, {
    when: Render,
    get fallback() {
      return (() => {
        var _el$ = _$createElement12("text");
        _$insertNode6(_el$, _$createTextNode6(`Code Mode view unavailable`));
        _$effect9((_$p) => _$setProp9(_el$, "fg", props.api.theme.current.textMuted, _$p));
        return _el$;
      })();
    },
    children: (View) => {
      const Content = View();
      return _$createComponent16(Content, props);
    }
  });
}

// src/pages/session-sidebar/ui/section-tab.tsx
import { createComponent as _$createComponent17 } from "@opentui/solid";
import { memo as _$memo8 } from "@opentui/solid";
import { Tab as Tab2 } from "./tui.js";
function SectionTab(props) {
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => props.disabled === true,
    activate: props.onActivate
  });
  const focused = () => item.focused();
  return _$createComponent17(Tab2, {
    get api() {
      return props.api;
    },
    get selected() {
      return props.selected;
    },
    get focused() {
      return _$memo8(() => !!!props.disabled)() && focused();
    },
    get count() {
      return props.count;
    },
    ref: (node) => item.ref(node),
    get id() {
      return props.id;
    },
    height: 1,
    minWidth: 0,
    paddingLeft: 1,
    paddingRight: 1,
    get backgroundColor() {
      return item.backgroundColor();
    },
    get foregroundColor() {
      return item.foregroundColor();
    },
    get onMouseOver() {
      return _$memo8(() => !!props.disabled)() ? undefined : item.onMouseOver;
    },
    get onMouseOut() {
      return _$memo8(() => !!props.disabled)() ? undefined : item.onMouseOut;
    },
    onMouseDown: (event) => {
      if (!props.disabled)
        item.select(event);
    },
    onMouseUp: (event) => {
      event.stopPropagation();
      if (!props.disabled)
        item.activate(event);
    },
    get children() {
      return props.label;
    }
  });
}

// src/pages/session-sidebar/ui/code-mode-activity.tsx
function CodeModeActivity(props) {
  const model = useCodeModeTui();
  const selected = model.tab;
  const rows = () => selected() === "active" ? model.active() : model.recent();
  const position = (row, column = 0) => ({
    section: props.navigationSection,
    row: row + (props.rowOffset ?? 1),
    column
  });
  return (() => {
    var _el$ = _$createElement13("box");
    _$setProp10(_el$, "gap", 1);
    _$insert9(_el$, _$createComponent18(Show8, {
      get when() {
        return model?.supported;
      },
      get fallback() {
        return (() => {
          var _el$8 = _$createElement13("text");
          _$insert9(_el$8, () => model?.reason ?? "Code Mode runtime is unavailable.");
          _$effect10((_$p) => _$setProp10(_el$8, "fg", props.api.theme.current.textMuted, _$p));
          return _el$8;
        })();
      },
      get children() {
        return [_$createComponent18(Show8, {
          get when() {
            return !model.current();
          },
          get children() {
            var _el$2 = _$createElement13("text");
            _$insertNode7(_el$2, _$createTextNode7(`The selected server or session is unavailable. Reconnect before changing routing.`));
            _$effect10((_$p) => _$setProp10(_el$2, "fg", props.api.theme.current.textMuted, _$p));
            return _el$2;
          }
        }), (() => {
          var _el$4 = _$createElement13("box");
          _$setProp10(_el$4, "flexDirection", "row");
          _$setProp10(_el$4, "gap", 1);
          _$insert9(_el$4, _$createComponent18(For4, {
            each: ["active", "recent"],
            children: (value, index) => _$createComponent18(SectionTab, {
              get api() {
                return props.api;
              },
              get interaction() {
                return props.interaction;
              },
              id: `mcpDeck.code-mode.${value}`,
              get position() {
                return position(0, index());
              },
              label: value === "active" ? "Active" : "Recent",
              get count() {
                return value === "active" ? model.active().length : model.recent().length;
              },
              get selected() {
                return selected() === value;
              },
              onActivate: () => model.setTab(value)
            })
          }));
          return _el$4;
        })(), _$createComponent18(Show8, {
          get when() {
            return model.error();
          },
          get children() {
            var _el$5 = _$createElement13("text");
            _$insert9(_el$5, () => model.error());
            _$effect10((_$p) => _$setProp10(_el$5, "fg", props.api.theme.current.error, _$p));
            return _el$5;
          }
        }), _$createComponent18(For4, {
          get each() {
            return (model.showAll() ? rows() : rows().slice(0, 5)).map((run) => run.id);
          },
          get fallback() {
            return (() => {
              var _el$9 = _$createElement13("text");
              _$insertNode7(_el$9, _$createTextNode7(`No observed execute runs.`));
              _$effect10((_$p) => _$setProp10(_el$9, "fg", props.api.theme.current.textMuted, _$p));
              return _el$9;
            })();
          },
          children: (id, index) => _$createComponent18(CodeModeRun, _$mergeProps2(props, {
            id,
            get position() {
              return position(1 + index());
            }
          }))
        }), _$createComponent18(Show8, {
          get when() {
            return rows().length > 5;
          },
          get children() {
            return _$createComponent18(CodeModeAction, _$mergeProps2(props, {
              id: "mcpDeck.execute.more",
              get position() {
                return position(rows().length + 2);
              },
              get label() {
                return _$memo9(() => !!model.showAll())() ? "Show less" : `Show ${rows().length - 5} more\u2026`;
              },
              get activate() {
                return model.toggleAll;
              }
            }));
          }
        }), _$createComponent18(CodeModeAction, _$mergeProps2(props, {
          id: "mcpDeck.execute.refresh",
          get position() {
            return position(rows().length + 3);
          },
          get label() {
            return model.busy() ? "Refreshing\u2026" : "Refresh activity";
          },
          get disabled() {
            return model.busy();
          },
          activate: () => void model.refresh()
        })), (() => {
          var _el$6 = _$createElement13("text");
          _$insertNode7(_el$6, _$createTextNode7(`Execute runs, not MCP call counts.`));
          _$effect10((_$p) => _$setProp10(_el$6, "fg", props.api.theme.current.textMuted, _$p));
          return _el$6;
        })()];
      }
    }));
    return _el$;
  })();
}

// src/pages/session-sidebar/ui/mcp-section-content.tsx
import { insert as _$insert17 } from "@opentui/solid";
import { createComponent as _$createComponent28 } from "@opentui/solid";
import { effect as _$effect18 } from "@opentui/solid";
import { createTextNode as _$createTextNode10 } from "@opentui/solid";
import { insertNode as _$insertNode11 } from "@opentui/solid";
import { setProp as _$setProp18 } from "@opentui/solid";
import { memo as _$memo16 } from "@opentui/solid";
import { createElement as _$createElement21 } from "@opentui/solid";
import { For as For5, Show as Show13 } from "solid-js";

// src/pages/session-sidebar/ui/mcp-bulk-controls.tsx
import { effect as _$effect12 } from "@opentui/solid";
import { insert as _$insert11 } from "@opentui/solid";
import { createComponent as _$createComponent20 } from "@opentui/solid";
import { memo as _$memo10 } from "@opentui/solid";
import { setProp as _$setProp12 } from "@opentui/solid";
import { createElement as _$createElement15 } from "@opentui/solid";
import { Show as Show9 } from "solid-js";
import { useIcons as useIcons6 } from "./tui.js";

// src/pages/session-sidebar/ui/mcp-bulk-action.tsx
import { createComponent as _$createComponent19 } from "@opentui/solid";
import { effect as _$effect11 } from "@opentui/solid";
import { insert as _$insert10 } from "@opentui/solid";
import { setProp as _$setProp11 } from "@opentui/solid";
import { createElement as _$createElement14 } from "@opentui/solid";
import { SelectionBox as SelectionBox4 } from "./tui.js";
function McpBulkAction(props) {
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => props.disabled,
    activate: props.onActivate
  });
  return _$createComponent19(SelectionBox4, {
    ref: (node) => item.ref(node),
    get id() {
      return props.id;
    },
    height: 1,
    minWidth: 0,
    paddingLeft: 1,
    paddingRight: 1,
    get backgroundColor() {
      return item.backgroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseDown: (event) => item.activate(event),
    get children() {
      var _el$ = _$createElement14("text");
      _$setProp11(_el$, "wrapMode", "none");
      _$setProp11(_el$, "truncate", true);
      _$setProp11(_el$, "height", 1);
      _$insert10(_el$, () => props.label);
      _$effect11((_$p) => _$setProp11(_el$, "fg", item.foregroundColor(), _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/mcp-bulk-controls.tsx
function McpBulkControls(props) {
  const icons = useIcons6();
  const model = props.model;
  return [(() => {
    var _el$ = _$createElement15("box");
    _$setProp12(_el$, "flexDirection", "row");
    _$setProp12(_el$, "gap", 1);
    _$insert11(_el$, _$createComponent20(McpBulkAction, {
      get api() {
        return props.api;
      },
      get interaction() {
        return props.interaction;
      },
      id: `${PLUGIN_ID}.mcp.connect-all`,
      get position() {
        return {
          section: props.navigationSection,
          row: 2,
          column: 0
        };
      },
      get label() {
        return `${icons.icon("connected")} Connect all`;
      },
      get disabled() {
        return model.bulkRunning() || model.mutationRunning() || model.connectable() === 0;
      },
      onActivate: () => void props.controller.connectAll(model.target())
    }), null);
    _$insert11(_el$, _$createComponent20(McpBulkAction, {
      get api() {
        return props.api;
      },
      get interaction() {
        return props.interaction;
      },
      id: `${PLUGIN_ID}.mcp.disconnect-all`,
      get position() {
        return {
          section: props.navigationSection,
          row: 2,
          column: 1
        };
      },
      get label() {
        return `${icons.icon("disconnected")} Disconnect all`;
      },
      get disabled() {
        return model.bulkRunning() || model.mutationRunning() || model.disconnectable() === 0;
      },
      onActivate: () => void props.controller.disconnectAll(model.target())
    }), null);
    _$effect12((_$p) => _$setProp12(_el$, "paddingBottom", model.bulk().status === "error" ? 1 : 0, _$p));
    return _el$;
  })(), _$createComponent20(Show9, {
    get when() {
      return model.bulk().status === "error";
    },
    get children() {
      return _$createComponent20(McpBulkAction, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.mcp.retry-all`,
        get position() {
          return {
            section: props.navigationSection,
            row: 3,
            column: 0
          };
        },
        get label() {
          return `${icons.icon("retry")} Retry ${model.bulk().failed.length} failed`;
        },
        disabled: false,
        onActivate: () => void props.controller.retryBulk(model.target())
      });
    }
  })];
}

// src/pages/session-sidebar/ui/mcp-group-header.tsx
import { createComponent as _$createComponent21 } from "@opentui/solid";
import { effect as _$effect13 } from "@opentui/solid";
import { createTextNode as _$createTextNode8 } from "@opentui/solid";
import { insertNode as _$insertNode8 } from "@opentui/solid";
import { insert as _$insert12 } from "@opentui/solid";
import { setProp as _$setProp13 } from "@opentui/solid";
import { createElement as _$createElement16 } from "@opentui/solid";
import { SelectionBox as SelectionBox5, useIcons as useIcons7 } from "./tui.js";

// src/pages/session-sidebar/model/mcp-status.ts
function mcpColor(api, status) {
  const theme = api.theme.current;
  if (status === "connected")
    return theme.success;
  if (status === "failed" || status === "needs_client_registration")
    return theme.error;
  if (status === "needs_auth")
    return theme.warning;
  return theme.textMuted;
}
function mcpToggle(status, busy) {
  if (busy || status === "pending")
    return "pending";
  return status === "connected" ? "connected" : "disconnected";
}

// src/pages/session-sidebar/ui/mcp-group-header.tsx
function McpGroupHeader(props) {
  const icons = useIcons7();
  const id = () => `${PLUGIN_ID}.mcp.group.${props.bucket}`;
  const item = useSidebarItem(props.api, props.interaction, {
    id: id(),
    position: () => props.position,
    disabled: () => props.disabled,
    activate: props.onToggle
  });
  return _$createComponent21(SelectionBox5, {
    ref: (node) => item.ref(node),
    get id() {
      return id();
    },
    height: 1,
    get marginTop() {
      return props.marginTop;
    },
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 1,
    paddingRight: 1,
    get backgroundColor() {
      return item.backgroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseUp: (event) => {
      event.stopPropagation();
      item.activate(event);
    },
    get children() {
      return [(() => {
        var _el$ = _$createElement16("text"), _el$2 = _$createTextNode8(` (`), _el$3 = _$createTextNode8(`)`);
        _$insertNode8(_el$, _el$2);
        _$insertNode8(_el$, _el$3);
        _$setProp13(_el$, "flexGrow", 1);
        _$setProp13(_el$, "minWidth", 0);
        _$setProp13(_el$, "wrapMode", "none");
        _$setProp13(_el$, "truncate", true);
        _$insert12(_el$, () => props.bucket, _el$2);
        _$insert12(_el$, () => props.count, _el$3);
        _$effect13((_$p) => _$setProp13(_el$, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.textMuted, _$p));
        return _el$;
      })(), (() => {
        var _el$4 = _$createElement16("text"), _el$5 = _$createElement16("b");
        _$insertNode8(_el$4, _el$5);
        _$setProp13(_el$4, "flexShrink", 0);
        _$setProp13(_el$4, "wrapMode", "none");
        _$insert12(_el$5, () => icons.icon(mcpToggle(props.status, false)));
        _$effect13((_$p) => _$setProp13(_el$4, "fg", item.focused() ? item.foregroundColor() : mcpColor(props.api, props.status), _$p));
        return _el$4;
      })()];
    }
  });
}

// src/pages/session-sidebar/ui/mcp-row.tsx
import { insertNode as _$insertNode10 } from "@opentui/solid";
import { effect as _$effect16 } from "@opentui/solid";
import { insert as _$insert15 } from "@opentui/solid";
import { setProp as _$setProp16 } from "@opentui/solid";
import { createElement as _$createElement19 } from "@opentui/solid";
import { memo as _$memo14 } from "@opentui/solid";
import { createComponent as _$createComponent26 } from "@opentui/solid";
import { IconControl as IconControl2, ListRow, useDialogs as useDialogs4, useIcons as useIcons9 } from "./tui.js";

// src/pages/session-sidebar/ui/mcp-routing-control.tsx
import { createComponent as _$createComponent22 } from "@opentui/solid";
import { mergeProps as _$mergeProps3 } from "@opentui/solid";
import { memo as _$memo11 } from "@opentui/solid";
import { Show as Show10 } from "solid-js";
import { useDialogs as useDialogs3 } from "./tui.js";
function McpRoutingControl(props) {
  const model = useCodeModeTui();
  const dialogs = useDialogs3(props.api);
  const state = () => model?.routing(props.server);
  return _$createComponent22(Show10, {
    get when() {
      return model?.supported;
    },
    get children() {
      return _$createComponent22(CodeModeAction, _$mergeProps3(props, {
        width: 11,
        get label() {
          return _$memo11(() => state()?.mode === "code")() ? "Code Mode" : state()?.mode === "direct" ? "Direct" : "Mode ?";
        },
        activate: () => dialogs.open(() => _$createComponent22(CodeModeRoutingDialog, {
          get api() {
            return props.api;
          },
          model,
          get server() {
            return props.server;
          }
        }), "large")
      }));
    }
  });
}

// src/pages/session-sidebar/ui/request-body.tsx
import { memo as _$memo12 } from "@opentui/solid";
import { effect as _$effect14 } from "@opentui/solid";
import { createTextNode as _$createTextNode9 } from "@opentui/solid";
import { insertNode as _$insertNode9 } from "@opentui/solid";
import { insert as _$insert13 } from "@opentui/solid";
import { setProp as _$setProp14 } from "@opentui/solid";
import { createElement as _$createElement17 } from "@opentui/solid";
import { createComponent as _$createComponent23 } from "@opentui/solid";
import { Show as Show11 } from "solid-js";
import { SelectionBox as SelectionBox6, useIcons as useIcons8 } from "./tui.js";
function RequestErrorRow(props) {
  const icons = useIcons8();
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => !props.state.error?.retryable || props.state.status === "loading" || props.state.status === "refreshing",
    activate: props.onRetry
  });
  return _$createComponent23(Show11, {
    get when() {
      return props.state.error;
    },
    children: (error) => _$createComponent23(SelectionBox6, {
      ref: (node) => item.ref(node),
      get id() {
        return props.id;
      },
      flexDirection: "row",
      gap: 1,
      paddingLeft: 1,
      paddingRight: 1,
      get backgroundColor() {
        return item.backgroundColor();
      },
      get onMouseOver() {
        return item.onMouseOver;
      },
      get onMouseOut() {
        return item.onMouseOut;
      },
      onMouseDown: (event) => {
        event.stopPropagation();
        item.activate(event);
      },
      get children() {
        return [(() => {
          var _el$ = _$createElement17("text"), _el$2 = _$createTextNode9(` `);
          _$insertNode9(_el$, _el$2);
          _$setProp14(_el$, "flexGrow", 1);
          _$setProp14(_el$, "wrapMode", "word");
          _$insert13(_el$, () => icons.icon("error"), _el$2);
          _$insert13(_el$, () => error().message, null);
          _$effect14((_$p) => _$setProp14(_el$, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.error, _$p));
          return _el$;
        })(), _$createComponent23(Show11, {
          get when() {
            return error().retryable;
          },
          get children() {
            var _el$3 = _$createElement17("text"), _el$4 = _$createTextNode9(` Retry`);
            _$insertNode9(_el$3, _el$4);
            _$setProp14(_el$3, "flexShrink", 0);
            _$insert13(_el$3, () => icons.icon("retry"), _el$4);
            _$effect14((_$p) => _$setProp14(_el$3, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.accent, _$p));
            return _el$3;
          }
        })];
      }
    })
  });
}
function SectionRequestBody(props) {
  const icons = useIcons8();
  const pending = () => props.state.status === "loading";
  return (() => {
    var _el$5 = _$createElement17("box");
    _$insert13(_el$5, _$createComponent23(RequestErrorRow, props), null);
    _$insert13(_el$5, _$createComponent23(Show11, {
      get when() {
        return _$memo12(() => !!pending())() && !props.hasItems;
      },
      get children() {
        var _el$6 = _$createElement17("text"), _el$7 = _$createTextNode9(` `);
        _$insertNode9(_el$6, _el$7);
        _$insert13(_el$6, () => icons.icon("pending"), _el$7);
        _$insert13(_el$6, () => props.loading, null);
        _$effect14((_$p) => _$setProp14(_el$6, "fg", props.api.theme.current.textMuted, _$p));
        return _el$6;
      }
    }), null);
    _$insert13(_el$5, _$createComponent23(Show11, {
      get when() {
        return props.hasItems;
      },
      get children() {
        return props.children;
      }
    }), null);
    _$insert13(_el$5, _$createComponent23(Show11, {
      get when() {
        return _$memo12(() => !!((props.state.status === "ready" || props.state.status === "refreshing") && !props.hasItems))() && !props.state.error;
      },
      get children() {
        var _el$8 = _$createElement17("text"), _el$9 = _$createTextNode9(` `);
        _$insertNode9(_el$8, _el$9);
        _$insert13(_el$8, () => icons.icon("info"), _el$9);
        _$insert13(_el$8, () => props.empty, null);
        _$effect14((_$p) => _$setProp14(_el$8, "fg", props.api.theme.current.textMuted, _$p));
        return _el$8;
      }
    }), null);
    return _el$5;
  })();
}

// src/pages/session-sidebar/ui/sidebar-bookmark.tsx
import { createComponent as _$createComponent24 } from "@opentui/solid";
import { memo as _$memo13 } from "@opentui/solid";
import { createSignal as createSignal9 } from "solid-js";
import { BookmarkControl } from "./tui.js";
function createSidebarBookmark(input) {
  const {
    api,
    interaction,
    row,
    position,
    favorite,
    disabled,
    onToggle
  } = input;
  const id = `${input.id}.favorite`;
  const [rowHovered, setRowHovered] = createSignal9(false);
  const [controlHovered, setControlHovered] = createSignal9(false);
  const control = useSidebarItem(api, interaction, {
    id,
    position: () => ({
      ...position(),
      column: 0
    }),
    disabled,
    activate: () => {
      onToggle();
      queueMicrotask(() => interaction?.select(id));
    }
  }, () => api.theme.current.warning, "control");
  const visible = () => favorite() || row.focused() || control.focused() || rowHovered() || controlHovered();
  return {
    onRowOver: () => {
      row.onMouseOver();
      setRowHovered(true);
    },
    onRowOut: () => {
      row.onMouseOut();
      setRowHovered(false);
    },
    render: () => _$createComponent24(BookmarkControl, {
      ref: (node) => control.ref(node),
      id,
      get bookmarked() {
        return favorite();
      },
      visible,
      get backgroundColor() {
        return _$memo13(() => control.backgroundColor() === "transparent")() ? row.backgroundColor() : control.backgroundColor();
      },
      get foregroundColor() {
        return _$memo13(() => !!row.focused())() ? row.foregroundColor() : control.foregroundColor();
      },
      onMouseOver: () => {
        control.onMouseOver();
        setControlHovered(true);
      },
      onMouseOut: () => {
        control.onMouseOut();
        setControlHovered(false);
      },
      onMouseUp: (event) => control.activate(event)
    })
  };
}

// src/pages/session-sidebar/ui/sidebar-row-list.tsx
import { createComponent as _$createComponent25 } from "@opentui/solid";
import { setProp as _$setProp15 } from "@opentui/solid";
import { effect as _$effect15 } from "@opentui/solid";
import { insert as _$insert14 } from "@opentui/solid";
import { createElement as _$createElement18 } from "@opentui/solid";
import { createContext as createContext3, useContext as useContext3 } from "solid-js";
var Context = createContext3();
function useSidebarList() {
  const value = useContext3(Context);
  if (!value)
    throw new Error("No sidebar list");
  return value;
}
function SidebarRowList(props) {
  return _$createComponent25(Context.Provider, {
    get value() {
      return {
        api: props.api,
        interaction: props.interaction,
        grouped: props.grouped ?? (() => false)
      };
    },
    get children() {
      var _el$ = _$createElement18("box");
      _$insert14(_el$, () => props.children);
      _$effect15((_$p) => _$setProp15(_el$, "gap", props.density === "comfortable" ? 1 : 0, _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/mcp-row.tsx
function McpRow(props) {
  const {
    api,
    interaction,
    grouped
  } = useSidebarList();
  const icons = useIcons9();
  const dialogs = useDialogs4(api);
  const theme = () => api.theme.current;
  const busy = () => props.state.status === "loading" || props.state.status === "refreshing";
  const error = () => props.state.error;
  const disabled = () => props.disabled || busy();
  const id = () => `${PLUGIN_ID}.mcp.${props.item.name}`;
  const row = useSidebarItem(api, interaction, {
    id: id(),
    position: () => ({
      ...props.position,
      column: 1
    }),
    disabled,
    activate: props.onToggle
  });
  const bookmark = createSidebarBookmark({
    api,
    interaction,
    id: id(),
    position: () => props.position,
    row,
    favorite: () => props.favorite,
    disabled: () => props.favoriteDisabled,
    onToggle: props.onToggleFavorite
  });
  const info = useSidebarItem(api, interaction, {
    id: `${id()}.info`,
    position: () => ({
      ...props.position,
      column: 3
    }),
    activate: () => {
      if (!props.item.error)
        return;
      dialogs.open(() => _$createComponent26(McpErrorDialog, {
        api,
        get name() {
          return props.item.name;
        },
        get status() {
          return props.item.status;
        },
        get error() {
          return props.item.error;
        }
      }), "medium");
    }
  }, () => theme().error, "control");
  const nestedBackground = (background) => background === "transparent" ? row.backgroundColor() : background;
  return _$createComponent26(ListRow, {
    ref: (node) => row.ref(node),
    get id() {
      return id();
    },
    get backgroundColor() {
      return row.backgroundColor();
    },
    get paddingLeft() {
      return grouped() ? 0 : 1;
    },
    paddingRight: 1,
    contentGap: 0,
    get paddingTop() {
      return error() ? 1 : 0;
    },
    get paddingBottom() {
      return error() ? 1 : 0;
    },
    get marginTop() {
      return props.separator ? 1 : 0;
    },
    get onMouseOver() {
      return bookmark.onRowOver;
    },
    get onMouseOut() {
      return bookmark.onRowOut;
    },
    onMouseDown: (event) => row.activate(event),
    get leading() {
      return bookmark.render();
    },
    get content() {
      return (() => {
        var _el$ = _$createElement19("text");
        _$setProp16(_el$, "flexGrow", 1);
        _$setProp16(_el$, "wrapMode", "none");
        _$insert15(_el$, () => props.item.name);
        _$effect16((_$p) => _$setProp16(_el$, "fg", row.focused() || disabled() ? row.foregroundColor() : props.item.status === "connected" ? theme().text : theme().textMuted, _$p));
        return _el$;
      })();
    },
    get trailing() {
      return (() => {
        var _el$2 = _$createElement19("box"), _el$3 = _$createElement19("box"), _el$4 = _$createElement19("text"), _el$5 = _$createElement19("b");
        _$insertNode10(_el$2, _el$3);
        _$insertNode10(_el$2, _el$4);
        _$setProp16(_el$2, "flexDirection", "row");
        _$setProp16(_el$2, "flexShrink", 0);
        _$setProp16(_el$2, "gap", 1);
        _$insert15(_el$2, _$createComponent26(McpRoutingControl, {
          api,
          interaction,
          get id() {
            return `${id()}.routing`;
          },
          get position() {
            return {
              ...props.position,
              column: 2
            };
          },
          get server() {
            return props.item.name;
          }
        }), _el$3);
        _$setProp16(_el$3, "width", 3);
        _$setProp16(_el$3, "flexShrink", 0);
        _$insert15(_el$3, (() => {
          var _c$ = _$memo14(() => !!props.item.error);
          return () => _c$() ? _$createComponent26(IconControl2, {
            ref: (node) => info.ref(node),
            get id() {
              return `${id()}.info`;
            },
            get icon() {
              return icons.icon("info");
            },
            get backgroundColor() {
              return nestedBackground(info.backgroundColor());
            },
            get foregroundColor() {
              return info.foregroundColor();
            },
            get onMouseOver() {
              return info.onMouseOver;
            },
            get onMouseOut() {
              return info.onMouseOut;
            },
            onMouseUp: (event) => info.activate(event)
          }) : null;
        })());
        _$insertNode10(_el$4, _el$5);
        _$insert15(_el$5, () => icons.icon(mcpToggle(props.item.status, busy())));
        _$effect16((_$p) => _$setProp16(_el$4, "fg", row.focused() ? row.foregroundColor() : mcpColor(api, busy() ? "pending" : props.item.status), _$p));
        return _el$2;
      })();
    },
    get details() {
      return _$createComponent26(RequestErrorRow, {
        api,
        interaction,
        get id() {
          return `${id()}.retry`;
        },
        get position() {
          return {
            ...props.position,
            row: props.position.row + 1,
            column: 0
          };
        },
        get state() {
          return props.state;
        },
        get onRetry() {
          return props.onRetry;
        }
      });
    }
  });
}

// src/pages/session-sidebar/ui/section-filter.tsx
import { createComponent as _$createComponent27 } from "@opentui/solid";
import { use as _$use2 } from "@opentui/solid";
import { effect as _$effect17 } from "@opentui/solid";
import { insert as _$insert16 } from "@opentui/solid";
import { setProp as _$setProp17 } from "@opentui/solid";
import { createElement as _$createElement20 } from "@opentui/solid";
import { memo as _$memo15 } from "@opentui/solid";
import { Show as Show12, createSignal as createSignal10, onCleanup as onCleanup7 } from "solid-js";
import { SelectionBox as SelectionBox7, useIcons as useIcons10 } from "./tui.js";
function SectionFilter(props) {
  const icons = useIcons10();
  let input;
  let unregisterInput;
  const [inputFocused, setInputFocused] = createSignal10(false);
  const theme = () => props.api.theme.current;
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id ?? `filter.${props.placeholder}`,
    position: () => props.position ?? {
      section: 0,
      row: 0,
      column: 0
    },
    activate: () => {
      if (!input)
        return;
      setInputFocused(true);
      props.interaction?.focusFilter(input);
      if (!props.interaction)
        input.focus();
    }
  });
  const highlighted = () => item.focused() || inputFocused();
  const textColor = () => highlighted() ? theme().selectedListItemText : theme().text;
  const mutedColor = () => highlighted() ? theme().selectedListItemText : theme().textMuted;
  function leaveInput(event) {
    event?.preventDefault();
    event?.stopPropagation();
    setInputFocused(false);
    if (input && props.interaction)
      props.interaction.leaveFilter(input);
    else
      input?.blur();
  }
  onCleanup7(() => unregisterInput?.());
  return _$createComponent27(SelectionBox7, {
    ref: (node) => item.ref(node),
    get id() {
      return props.id;
    },
    flexDirection: "row",
    gap: 1,
    marginTop: 1,
    marginBottom: 1,
    paddingLeft: 1,
    paddingRight: 1,
    get backgroundColor() {
      return _$memo15(() => !!highlighted())() ? theme().primary : item.backgroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseDown: (event) => item.activate(event),
    get children() {
      return [(() => {
        var _el$ = _$createElement20("text");
        _$setProp17(_el$, "flexShrink", 0);
        _$insert16(_el$, () => icons.icon("search"));
        _$effect17((_$p) => _$setProp17(_el$, "fg", mutedColor(), _$p));
        return _el$;
      })(), (() => {
        var _el$2 = _$createElement20("input");
        _$use2((node) => {
          input = node;
          unregisterInput?.();
          unregisterInput = props.interaction?.registerFilter(node, props.id ?? `filter.${props.placeholder}`, () => leaveInput());
        }, _el$2);
        _$setProp17(_el$2, "flexGrow", 1);
        _$setProp17(_el$2, "backgroundColor", "transparent");
        _$setProp17(_el$2, "focusedBackgroundColor", "transparent");
        _$setProp17(_el$2, "on:focused", () => setInputFocused(true));
        _$setProp17(_el$2, "on:blurred", () => setInputFocused(false));
        _$setProp17(_el$2, "onSubmit", () => leaveInput());
        _$setProp17(_el$2, "onKeyDown", (event) => {
          if (event.name !== "escape")
            return;
          leaveInput(event);
        });
        _$effect17((_p$) => {
          var { query: _v$, placeholder: _v$2 } = props, _v$3 = mutedColor(), _v$4 = textColor(), _v$5 = textColor(), _v$6 = highlighted() ? theme().selectedListItemText : theme().accent, _v$7 = inputFocused(), _v$8 = props.onInput;
          _v$ !== _p$.e && (_p$.e = _$setProp17(_el$2, "value", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp17(_el$2, "placeholder", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp17(_el$2, "placeholderColor", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp17(_el$2, "textColor", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp17(_el$2, "focusedTextColor", _v$5, _p$.i));
          _v$6 !== _p$.n && (_p$.n = _$setProp17(_el$2, "cursorColor", _v$6, _p$.n));
          _v$7 !== _p$.s && (_p$.s = _$setProp17(_el$2, "focused", _v$7, _p$.s));
          _v$8 !== _p$.h && (_p$.h = _$setProp17(_el$2, "onInput", _v$8, _p$.h));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined,
          i: undefined,
          n: undefined,
          s: undefined,
          h: undefined
        });
        return _el$2;
      })(), _$createComponent27(Show12, {
        get when() {
          return props.query;
        },
        get children() {
          var _el$3 = _$createElement20("text");
          _$setProp17(_el$3, "flexShrink", 0);
          _$setProp17(_el$3, "onMouseDown", () => props.onInput(""));
          _$insert16(_el$3, () => icons.icon("close"));
          _$effect17((_$p) => _$setProp17(_el$3, "fg", mutedColor(), _$p));
          return _el$3;
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/mcp-section-content.tsx
function McpSectionContent(props) {
  const model = props.model;
  return _$createComponent28(SectionRequestBody, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    id: `${PLUGIN_ID}.retry.mcp`,
    get position() {
      return {
        section: props.navigationSection,
        row: 1,
        column: 0
      };
    },
    get state() {
      return model.state();
    },
    get hasItems() {
      return model.list().length > 0;
    },
    empty: "No MCP servers",
    loading: "Loading MCP servers\u2026",
    onRetry: () => void props.controller.retry(model.target()),
    get children() {
      var _el$ = _$createElement21("box");
      _$insert17(_el$, _$createComponent28(Show13, {
        get when() {
          return !model.canChange("connect") || !model.canChange("disconnect");
        },
        get children() {
          var _el$2 = _$createElement21("text");
          _$insertNode11(_el$2, _$createTextNode10(`Some MCP connection actions are not supported here.`));
          _$setProp18(_el$2, "wrapMode", "word");
          _$effect18((_$p) => _$setProp18(_el$2, "fg", props.api.theme.current.textMuted, _$p));
          return _el$2;
        }
      }), null);
      _$insert17(_el$, _$createComponent28(McpBulkControls, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        get controller() {
          return props.controller;
        },
        get navigationSection() {
          return props.navigationSection;
        },
        model
      }), null);
      _$insert17(_el$, _$createComponent28(SectionFilter, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.filter.mcp`,
        get position() {
          return {
            section: props.navigationSection,
            row: 4,
            column: 0
          };
        },
        get query() {
          return props.query;
        },
        placeholder: "Filter MCP...",
        get onInput() {
          return props.onQuery;
        }
      }), null);
      _$insert17(_el$, _$createComponent28(Show13, {
        get when() {
          return model.filtered().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$4 = _$createElement21("text");
            _$insertNode11(_el$4, _$createTextNode10(`No matching MCP servers`));
            _$effect18((_$p) => _$setProp18(_el$4, "fg", props.api.theme.current.textMuted, _$p));
            return _el$4;
          })();
        },
        get children() {
          return [_$createComponent28(SidebarRowList, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            get grouped() {
              return model.grouped;
            },
            get density() {
              return props.preferences.rowDensity?.() ?? "compact";
            },
            get children() {
              return _$createComponent28(For5, {
                get each() {
                  return model.visibility.visible();
                },
                children: (item, index) => [_$createComponent28(Show13, {
                  get when() {
                    return _$memo16(() => !!model.grouped())() && (index() === 0 || model.visibility.visible()[index() - 1]?.bucket !== item.bucket);
                  },
                  get children() {
                    return _$createComponent28(McpGroupHeader, {
                      get api() {
                        return props.api;
                      },
                      get interaction() {
                        return props.interaction;
                      },
                      get bucket() {
                        return item.bucket;
                      },
                      get count() {
                        return model.groupNames(item.bucket).length;
                      },
                      get status() {
                        return model.groupStatus(item.bucket);
                      },
                      get disabled() {
                        return model.bulkRunning() || model.mutationRunning() || !model.canChangeGroup(item.bucket);
                      },
                      get marginTop() {
                        return index() > 0 ? 1 : 0;
                      },
                      get position() {
                        return {
                          section: props.navigationSection,
                          row: 9 + index() * 3,
                          column: 0
                        };
                      },
                      onToggle: () => void props.controller.toggleGroup(item.bucket, model.groupNames(item.bucket), model.target())
                    });
                  }
                }), _$createComponent28(McpRow, {
                  item,
                  get position() {
                    return {
                      section: props.navigationSection,
                      row: 10 + index() * 3,
                      column: 0
                    };
                  },
                  get state() {
                    return props.controller.serverState(item.name, model.target());
                  },
                  get disabled() {
                    return model.bulkRunning() || !model.canChange(mcpToggleAction(item.status));
                  },
                  onToggle: () => void props.controller.toggle(item.name).catch(() => {}),
                  onRetry: () => void props.controller.retryServer(item.name, model.target())?.catch(() => {}),
                  get favorite() {
                    return model.favorites().has(item.name);
                  },
                  get favoriteDisabled() {
                    return props.preferences.ready?.() === false;
                  },
                  get separator() {
                    return _$memo16(() => !!(!model.grouped() && index() > 0 && model.favorites().has(model.visibility.visible()[index() - 1].name)))() && !model.favorites().has(item.name);
                  },
                  onToggleFavorite: () => props.preferences.toggleFavoriteMcpServer?.(item.name)
                })]
              });
            }
          }), _$createComponent28(ListVisibilityControl, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            section: "mcp",
            get navigationSection() {
              return props.navigationSection;
            },
            get row() {
              return 10 + model.visibility.visible().length * 3;
            },
            get visibility() {
              return model.visibility;
            }
          })];
        }
      }), null);
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/mcp-section.tsx
function McpSection(props) {
  const icons = useIcons11();
  const codeMode = useCodeModeTui();
  const [query, setQuery] = createSignal11("");
  const model = createMcpSectionModel(props, query);
  const navigationSection = () => props.navigationSection ?? 6;
  const summary = createMemo8(() => `${model.active()}/${model.list().length}${model.errors() ? ` \xB7 ${model.errors()} ${icons.icon("error")}` : ""}`);
  return _$createComponent29(SectionWithHeaderAction, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.mcp`,
    get navigationSection() {
      return navigationSection();
    },
    title: "MCP",
    section: "mcp",
    get summary() {
      return summary();
    },
    headerAction: {
      id: `${PLUGIN_ID}.mcp.presets`,
      label: () => `${icons.icon("presets")} ${model.presetName() ?? "Preset"}`,
      disabled: () => model.bulkRunning() || model.mutationRunning() || props.preferences.ready?.() === false,
      onActivate: () => openMcpPresets(props.api, props.controller, props.preferences)
    },
    get open() {
      return props.preferences.expanded().mcp;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("mcp"),
    get children() {
      return [_$createComponent29(McpSectionContent, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        get controller() {
          return props.controller;
        },
        get preferences() {
          return props.preferences;
        },
        get navigationSection() {
          return navigationSection();
        },
        get query() {
          return query();
        },
        onQuery: setQuery,
        model
      }), _$createComponent29(Show14, {
        get when() {
          return _$memo17(() => !!(codeMode && props.preferences.sections().code_mode))() && props.preferences.codeModePlacement() === "mcp";
        },
        get children() {
          var _el$ = _$createElement22("box");
          _$setProp19(_el$, "marginTop", 1);
          _$insert18(_el$, _$createComponent29(CodeModeAction, _$mergeProps4(props, {
            id: "mcpDeck.code-mode.inline",
            get position() {
              return {
                section: navigationSection(),
                row: model.list().length * 3 + 9,
                column: 0
              };
            },
            get label() {
              return `${icons.icon(props.preferences.expanded().code_mode ? "expanded" : "collapsed")} Code Mode activity`;
            },
            activate: () => props.preferences.toggleSectionExpanded("code_mode")
          })), null);
          _$insert18(_el$, _$createComponent29(Show14, {
            get when() {
              return props.preferences.expanded().code_mode;
            },
            get children() {
              return _$createComponent29(CodeModeActivity, _$mergeProps4(props, {
                get navigationSection() {
                  return navigationSection();
                },
                get rowOffset() {
                  return model.list().length * 3 + 10;
                }
              }));
            }
          }), null);
          return _el$;
        }
      })];
    }
  });
}
// src/pages/session-sidebar/ui/quick-actions-section.tsx
import { createComponent as _$createComponent33 } from "@opentui/solid";
import { setProp as _$setProp21 } from "@opentui/solid";
import { effect as _$effect20 } from "@opentui/solid";
import { createTextNode as _$createTextNode11 } from "@opentui/solid";
import { insertNode as _$insertNode12 } from "@opentui/solid";
import { createElement as _$createElement24 } from "@opentui/solid";
import { memo as _$memo19 } from "@opentui/solid";
import { For as For6, Show as Show16, createMemo as createMemo10 } from "solid-js";
import { QUICK_ACTIONS, createQuickActionRevision, orderQuickActionIds, quickActionDisabledReason, quickActionLabel } from "./tui.js";

// src/pages/session-sidebar/ui/quick-action-row.tsx
import { effect as _$effect19 } from "@opentui/solid";
import { insert as _$insert19 } from "@opentui/solid";
import { setProp as _$setProp20 } from "@opentui/solid";
import { createElement as _$createElement23 } from "@opentui/solid";
import { createComponent as _$createComponent32 } from "@opentui/solid";
import { memo as _$memo18 } from "@opentui/solid";
import { Show as Show15, createMemo as createMemo9, createSignal as createSignal12 } from "solid-js";
import { ListRow as ListRow2, useIcons as useIcons13 } from "./tui.js";

// src/pages/session-sidebar/model/toolbar-context.tsx
import { createComponent as _$createComponent30 } from "@opentui/solid";
import { createContext as createContext4, useContext as useContext4 } from "solid-js";
var ToolbarContext = createContext4();
var useToolbar = () => useContext4(ToolbarContext);
function ToolbarProvider(props) {
  const value = {
    pinned: (pin) => Boolean(props.preferences.toolbarPins?.().some((item) => toolbarPinKey(item) === toolbarPinKey(pin))),
    configure: (pin, dialogs) => {
      if (pin.kind === "skill" && !pin.location) {
        props.api.ui.toast({
          variant: "warning",
          title: "Toolbar",
          message: "This Skill has no host-provided source location"
        });
        return;
      }
      openToolbarPin2({
        api: props.api,
        preferences: props.preferences,
        skills: props.skills,
        pin,
        dialogs
      });
    }
  };
  return _$createComponent30(ToolbarContext.Provider, {
    value,
    get children() {
      return props.children;
    }
  });
}

// src/pages/session-sidebar/ui/sidebar-pin-control.tsx
import { createComponent as _$createComponent31 } from "@opentui/solid";
import { IconControl as IconControl3, terminalIcon, useIcons as useIcons12 } from "./tui.js";
function SidebarPinControl(props) {
  const toolbar = useToolbar();
  const {
    api,
    interaction
  } = useSidebarList();
  const icons = useIcons12();
  const item = useSidebarItem(api, interaction, {
    id: `${props.id}.pin`,
    position: () => ({
      ...props.position,
      column: 2
    }),
    activate: () => toolbar?.configure(props.pin)
  }, () => toolbar?.pinned(props.pin) ? api.theme.current.accent : api.theme.current.textMuted, "control");
  return _$createComponent31(IconControl3, {
    get id() {
      return `${props.id}.pin`;
    },
    ref(r$) {
      var _ref$ = item.ref;
      typeof _ref$ === "function" ? _ref$(r$) : item.ref = r$;
    },
    get icon() {
      return terminalIcon("pin", icons.style());
    },
    get backgroundColor() {
      return item.backgroundColor();
    },
    get foregroundColor() {
      return item.foregroundColor();
    },
    get onMouseOver() {
      return item.onMouseOver;
    },
    get onMouseOut() {
      return item.onMouseOut;
    },
    onMouseUp: (event) => item.activate(event)
  });
}

// src/pages/session-sidebar/ui/quick-action-row.tsx
function QuickActionRow(props) {
  const {
    api,
    interaction
  } = useSidebarList();
  const icons = useIcons13();
  const toolbar = useToolbar();
  const theme = () => api.theme.current;
  const [width, setWidth] = createSignal12(0);
  const shortcut = createMemo9(() => {
    const bindings = api.keymap.getCommandBindings({
      visibility: "registered",
      commands: [props.action.command]
    });
    return api.keys.formatBindings(bindings.get(props.action.command));
  });
  const visibleShortcut = createMemo9(() => {
    const value = shortcut();
    return value && width() >= Bun.stringWidth(props.action.label) + Bun.stringWidth(value) + (toolbar ? 11 : 8) ? value : undefined;
  });
  function run() {
    if (props.action.command === "session.new" && props.onNewSession?.())
      return;
    const result = interaction ? interaction.dispatchFromReturnTarget(props.action.command) : api.keymap.dispatchCommand(props.action.command);
    if (result.ok)
      return;
    api.ui.toast({
      variant: "warning",
      title: props.action.label,
      message: `Command is ${result.reason}`,
      duration: 3000
    });
  }
  const id = () => `${PLUGIN_ID}.quick-action.${props.action.command}`;
  const row = useSidebarItem(api, interaction, {
    id: id(),
    position: () => ({
      ...props.position,
      column: 1
    }),
    activate: run,
    disabled: () => Boolean(props.disabled)
  });
  const bookmark = createSidebarBookmark({
    api,
    interaction,
    id: id(),
    position: () => props.position,
    row,
    favorite: () => props.favorite,
    disabled: () => props.favoriteDisabled,
    onToggle: props.onToggleFavorite
  });
  return _$createComponent32(ListRow2, {
    ref: (node) => row.ref(node),
    get id() {
      return id();
    },
    paddingLeft: 1,
    paddingRight: 1,
    get marginTop() {
      return props.separator ? 1 : 0;
    },
    onSizeChange: function() {
      setWidth(this.width);
    },
    get backgroundColor() {
      return row.backgroundColor();
    },
    get onMouseOver() {
      return bookmark.onRowOver;
    },
    get onMouseOut() {
      return bookmark.onRowOut;
    },
    onMouseUp: (event) => {
      event.stopPropagation();
      row.activate(event);
    },
    get leading() {
      return [_$memo18(() => bookmark.render()), (() => {
        var _el$ = _$createElement23("text");
        _$setProp20(_el$, "flexShrink", 0);
        _$insert19(_el$, () => icons.action(props.action.command));
        _$effect19((_$p) => _$setProp20(_el$, "fg", props.disabled ? theme().textMuted : row.focused() ? row.foregroundColor() : theme().accent, _$p));
        return _el$;
      })()];
    },
    get content() {
      return (() => {
        var _el$2 = _$createElement23("text");
        _$setProp20(_el$2, "flexGrow", 1);
        _$setProp20(_el$2, "wrapMode", "none");
        _$setProp20(_el$2, "truncate", true);
        _$insert19(_el$2, () => props.action.label);
        _$effect19((_$p) => _$setProp20(_el$2, "fg", row.foregroundColor(), _$p));
        return _el$2;
      })();
    },
    get metadata() {
      return _$createComponent32(Show15, {
        get when() {
          return visibleShortcut();
        },
        children: (value) => (() => {
          var _el$3 = _$createElement23("text");
          _$setProp20(_el$3, "flexShrink", 0);
          _$setProp20(_el$3, "wrapMode", "none");
          _$insert19(_el$3, value);
          _$effect19((_$p) => _$setProp20(_el$3, "fg", row.focused() ? row.foregroundColor() : theme().textMuted, _$p));
          return _el$3;
        })()
      });
    },
    get trailing() {
      return _$createComponent32(Show15, {
        when: toolbar,
        get children() {
          return _$createComponent32(SidebarPinControl, {
            get id() {
              return id();
            },
            get position() {
              return props.position;
            },
            get pin() {
              return {
                kind: "action",
                id: props.action.command,
                icon: "bolt"
              };
            }
          });
        }
      });
    },
    get details() {
      return _$createComponent32(Show15, {
        get when() {
          return props.disabled;
        },
        children: (reason) => (() => {
          var _el$4 = _$createElement23("text");
          _$setProp20(_el$4, "wrapMode", "word");
          _$insert19(_el$4, reason);
          _$effect19((_$p) => _$setProp20(_el$4, "fg", row.focused() ? row.foregroundColor() : theme().textMuted, _$p));
          return _el$4;
        })()
      });
    }
  });
}

// src/pages/session-sidebar/ui/quick-actions-section.tsx
function QuickActionsSection(props) {
  const commandRevision = createQuickActionRevision(props.api);
  const actions = createMemo10(() => {
    commandRevision();
    return orderQuickActionIds(props.preferences.quickActionOrder?.() ?? QUICK_ACTIONS.map((action) => action.command), props.preferences.favoriteQuickActions?.() ?? new Set).flatMap((id) => {
      const action = QUICK_ACTIONS.find((candidate) => candidate.command === id);
      return action && props.preferences.quickActionVisible?.(id) !== false ? [{
        ...action,
        label: quickActionLabel(props.api, action),
        disabled: quickActionDisabledReason(props.api, action)
      }] : [];
    });
  });
  const visibility = createListVisibility({
    items: actions,
    limit: () => props.preferences.sectionItemLimit?.("quick_actions") ?? 0,
    resetKey: () => currentLocation(props.api).key
  });
  const navigationSection = () => props.navigationSection ?? 4;
  return _$createComponent33(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.quick_actions`,
    get navigationSection() {
      return navigationSection();
    },
    title: "QUICK ACTIONS",
    section: "quick_actions",
    get summary() {
      return String(actions().length);
    },
    get open() {
      return props.preferences.expanded().quick_actions;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("quick_actions"),
    get children() {
      return [_$createComponent33(SidebarRowList, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        get density() {
          return props.preferences.rowDensity?.() ?? "compact";
        },
        get children() {
          return [_$createComponent33(Show16, {
            get when() {
              return actions().length === 0;
            },
            get children() {
              var _el$ = _$createElement24("text");
              _$insertNode12(_el$, _$createTextNode11(`No quick actions selected`));
              _$effect20((_$p) => _$setProp21(_el$, "fg", props.api.theme.current.textMuted, _$p));
              return _el$;
            }
          }), _$createComponent33(For6, {
            get each() {
              return visibility.visible().map((action) => action.command);
            },
            children: (id, index) => _$createComponent33(QuickActionRow, {
              get onNewSession() {
                return props.onNewSession;
              },
              get action() {
                return visibility.visible()[index()];
              },
              get disabled() {
                return visibility.visible()[index()].disabled;
              },
              get favorite() {
                return props.preferences.favoriteQuickActions?.().has(id) ?? false;
              },
              get favoriteDisabled() {
                return _$memo19(() => !!props.preferences.ready)() ? !props.preferences.ready() : false;
              },
              get separator() {
                return _$memo19(() => !!(index() > 0 && (props.preferences.favoriteQuickActions?.().has(visibility.visible()[index() - 1].command) ?? false)))() && !(props.preferences.favoriteQuickActions?.().has(id) ?? false);
              },
              onToggleFavorite: () => props.preferences.toggleFavoriteQuickAction?.(id),
              get position() {
                return {
                  section: navigationSection(),
                  row: 10 + index(),
                  column: 0
                };
              }
            })
          })];
        }
      }), _$createComponent33(ListVisibilityControl, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        section: "quick_actions",
        get navigationSection() {
          return navigationSection();
        },
        get row() {
          return 10 + visibility.visible().length;
        },
        visibility
      })];
    }
  });
}
// src/pages/session-sidebar/ui/section-boundary.tsx
import { insert as _$insert20 } from "@opentui/solid";
import { spread as _$spread } from "@opentui/solid";
import { mergeProps as _$mergeProps5 } from "@opentui/solid";
import { createElement as _$createElement25 } from "@opentui/solid";
import { subtleLineColor } from "./tui.js";
function SectionBoundary(props) {
  const dividerColor = () => {
    const {
      backgroundPanel,
      borderSubtle
    } = props.api.theme.current;
    return subtleLineColor(backgroundPanel, borderSubtle);
  };
  return (() => {
    var _el$ = _$createElement25("box");
    _$spread(_el$, _$mergeProps5(() => props.divided ? {
      border: ["bottom"],
      borderColor: dividerColor(),
      paddingBottom: 1
    } : {}), true);
    _$insert20(_el$, () => props.children);
    return _el$;
  })();
}
// src/pages/session-sidebar/ui/sidebar-bindings.tsx
import { effect as _$effect21 } from "@opentui/solid";
import { insert as _$insert21 } from "@opentui/solid";
import { createComponent as _$createComponent34 } from "@opentui/solid";
import { setProp as _$setProp22 } from "@opentui/solid";
import { createElement as _$createElement26 } from "@opentui/solid";
import { Show as Show17, Suspense as Suspense2, createEffect as createEffect3, onCleanup as onCleanup8, untrack as untrack5 } from "solid-js";
// src/pages/session-sidebar/ui/sidebar-content.tsx
import { mergeProps as _$mergeProps8 } from "@opentui/solid";
import { effect as _$effect37 } from "@opentui/solid";
import { insert as _$insert37 } from "@opentui/solid";
import { createComponent as _$createComponent52 } from "@opentui/solid";
import { setProp as _$setProp38 } from "@opentui/solid";
import { use as _$use4 } from "@opentui/solid";
import { createElement as _$createElement42 } from "@opentui/solid";
import { For as For12, Match, Switch, createMemo as createMemo16, onCleanup as onCleanup16 } from "solid-js";
import { supportsSidebarSection as supportsSidebarSection2 } from "./tui.js";

// src/pages/session-sidebar/ui/code-mode-section.tsx
import { mergeProps as _$mergeProps6 } from "@opentui/solid";
import { createComponent as _$createComponent35 } from "@opentui/solid";
function CodeModeSection(props) {
  return _$createComponent35(Section, _$mergeProps6(props, {
    sectionId: "mcpDeck.code-mode",
    section: "code_mode",
    title: "Code Mode",
    summary: "",
    get open() {
      return props.preferences.expanded().code_mode;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("code_mode"),
    get children() {
      return _$createComponent35(CodeModeActivity, props);
    }
  }));
}

// src/pages/session-sidebar/ui/sidebar-toolbar.tsx
import { effect as _$effect26 } from "@opentui/solid";
import { mergeProps as _$mergeProps7 } from "@opentui/solid";
import { memo as _$memo26 } from "@opentui/solid";
import { insert as _$insert26 } from "@opentui/solid";
import { setProp as _$setProp27 } from "@opentui/solid";
import { createElement as _$createElement31 } from "@opentui/solid";
import { createComponent as _$createComponent41 } from "@opentui/solid";
import { For as For7, Show as Show20, createMemo as createMemo12, createSignal as createSignal15 } from "solid-js";
import { SelectionMenu as SelectionMenu9, createDialogStack as createDialogStack5, useIcons as useIcons19 } from "./tui.js";

// src/pages/session-sidebar/model/toolbar-layout.ts
function toolbarLayout(keys, width, mode, widths) {
  const capacity = Math.max(3, Math.floor(width));
  const columns = Math.max(1, Math.floor((capacity + 1) / 4));
  const sizes = {};
  const size = (key) => Math.max(3, Math.min(capacity, widths?.get(key) ?? 3));
  const rows = [];
  let overflow = [];
  if (mode === "wrap") {
    let used = 0;
    for (const key of keys) {
      const value = size(key);
      if (rows.length === 0 || used > 0 && used + 1 + value > capacity) {
        rows.push([]);
        used = 0;
      }
      rows.at(-1).push(key);
      sizes[key] = value;
      used += (used ? 1 : 0) + value;
    }
  } else if (keys.length > 0) {
    const fits = keys.reduce((total, key) => total + size(key), 0) + keys.length - 1 <= capacity;
    const visible = [];
    let used = 0;
    for (const key of keys) {
      const remaining = (fits ? capacity : capacity - 4) - used - (visible.length > 0 ? 1 : 0);
      if (remaining < 3)
        break;
      sizes[key] = Math.min(size(key), remaining);
      used += (visible.length > 0 ? 1 : 0) + sizes[key];
      visible.push(key);
    }
    overflow = keys.slice(visible.length);
    if (overflow.length > 0) {
      visible.push("toolbar:more");
      sizes["toolbar:more"] = 3;
    }
    rows.push(visible);
  }
  return { columns, overflow, rows, ...widths && { sizes } };
}

// src/pages/session-sidebar/model/toolbar-model.ts
import { createEffect as createEffect4, createMemo as createMemo11, onCleanup as onCleanup10, untrack as untrack6 } from "solid-js";
import {
  QUICK_ACTIONS as QUICK_ACTIONS2,
  createQuickActionRevision as createQuickActionRevision2,
  quickActionDisabledReason as quickActionDisabledReason2,
  quickActionLabel as quickActionLabel2,
  quickActionState,
  quickActionStates
} from "./tui.js";

// src/entities/skill/model/skill-controller.ts
import { createSignal as createSignal13 } from "solid-js";
// src/entities/skill/model/grouping.ts
var BUCKET_RANK2 = { Favorites: 0, Ungrouped: 2 };
function buildSkillGroupedView(items, favorites, groups, recent) {
  return items.map((item) => ({
    ...item,
    assignedGroup: groups[item.location],
    bucket: favorites.has(item.location) ? "Favorites" : groups[item.location] ?? "Ungrouped"
  })).sort((left, right) => {
    const rank = (BUCKET_RANK2[left.bucket] ?? 1) - (BUCKET_RANK2[right.bucket] ?? 1);
    return rank || left.bucket.localeCompare(right.bucket) || (left.bucket === "Favorites" ? 0 : (recent.get(left.location) ?? Infinity) - (recent.get(right.location) ?? Infinity)) || left.name.localeCompare(right.name);
  });
}
// src/entities/skill/model/activation.tsx
import { createComponent as _$createComponent39 } from "@opentui/solid";
import { memo as _$memo24 } from "@opentui/solid";

// src/entities/skill/ui/skill-dialog.tsx
import { createComponent as _$createComponent38 } from "@opentui/solid";
import { memo as _$memo23 } from "@opentui/solid";
import { onCleanup as onCleanup9 } from "solid-js";
import { DialogSurface as DialogSurface2, useDialogState, useDialogs as useDialogs5 } from "./tui.js";

// src/entities/skill/ui/skill-confirmation.tsx
import { createComponent as _$createComponent36 } from "@opentui/solid";
import { effect as _$effect22 } from "@opentui/solid";
import { memo as _$memo20 } from "@opentui/solid";
import { createTextNode as _$createTextNode12 } from "@opentui/solid";
import { insertNode as _$insertNode13 } from "@opentui/solid";
import { insert as _$insert22 } from "@opentui/solid";
import { setProp as _$setProp23 } from "@opentui/solid";
import { createElement as _$createElement27 } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
import { SelectionBox as SelectionBox8, useIcons as useIcons14 } from "./tui.js";
function SkillConfirmation(props) {
  const icons = useIcons14();
  const theme = () => props.api.theme.current;
  return (() => {
    var _el$ = _$createElement27("box"), _el$2 = _$createElement27("text"), _el$3 = _$createTextNode12(` Confirmation`), _el$4 = _$createElement27("box"), _el$5 = _$createElement27("text"), _el$6 = _$createElement27("text"), _el$8 = _$createElement27("text"), _el$9 = _$createTextNode12(`(`), _el$0 = _$createTextNode12(`)`), _el$1 = _$createElement27("box");
    _$insertNode13(_el$, _el$2);
    _$insertNode13(_el$, _el$4);
    _$insertNode13(_el$, _el$1);
    _$setProp23(_el$, "border", ["top"]);
    _$insertNode13(_el$2, _el$3);
    _$insert22(_el$2, () => icons.icon("done"), _el$3);
    _$insertNode13(_el$4, _el$5);
    _$insertNode13(_el$4, _el$6);
    _$insertNode13(_el$4, _el$8);
    _$setProp23(_el$4, "flexDirection", "row");
    _$setProp23(_el$4, "gap", 1);
    _$insert22(_el$5, () => icons.icon(props.skip ? "checked" : "unchecked"));
    _$insertNode13(_el$6, _$createTextNode12(`Don't show again for this skill`));
    _$insertNode13(_el$8, _el$9);
    _$insertNode13(_el$8, _el$0);
    _$insert22(_el$8, () => icons.key("space"), _el$0);
    _$setProp23(_el$1, "flexDirection", "row");
    _$setProp23(_el$1, "justifyContent", "flex-end");
    _$insert22(_el$1, _$createComponent36(SelectionBox8, {
      paddingLeft: 1,
      paddingRight: 1,
      get backgroundColor() {
        return _$memo20(() => props.active === "cancel")() ? theme().primary : undefined;
      },
      onMouseOver: () => props.onActive("cancel"),
      onMouseDown: (event) => event.stopPropagation(),
      onMouseUp: (event) => {
        event.stopPropagation();
        props.onCancel();
      },
      get children() {
        var _el$10 = _$createElement27("text"), _el$11 = _$createTextNode12(` Cancel`);
        _$insertNode13(_el$10, _el$11);
        _$insert22(_el$10, () => icons.icon("close"), _el$11);
        _$effect22((_$p) => _$setProp23(_el$10, "fg", props.active === "cancel" ? theme().selectedListItemText : theme().textMuted, _$p));
        return _el$10;
      }
    }), null);
    _$insert22(_el$1, _$createComponent36(SelectionBox8, {
      paddingLeft: 1,
      paddingRight: 1,
      get backgroundColor() {
        return _$memo20(() => props.active === "accept")() ? theme().primary : undefined;
      },
      onMouseOver: () => props.onActive("accept"),
      onMouseDown: (event) => event.stopPropagation(),
      onMouseUp: (event) => {
        event.stopPropagation();
        props.onAccept();
      },
      get children() {
        var _el$12 = _$createElement27("text"), _el$13 = _$createTextNode12(` Accept`);
        _$insertNode13(_el$12, _el$13);
        _$insert22(_el$12, () => icons.icon("done"), _el$13);
        _$effect22((_$p) => _$setProp23(_el$12, "fg", props.active === "accept" ? theme().selectedListItemText : theme().textMuted, _$p));
        return _el$12;
      }
    }), null);
    _$effect22((_p$) => {
      var _v$ = theme().borderSubtle, _v$2 = theme().accent, _v$3 = TextAttributes.BOLD, _v$4 = props.onToggleSkip, _v$5 = props.skip ? theme().accent : theme().textMuted, _v$6 = theme().text, _v$7 = theme().textMuted;
      _v$ !== _p$.e && (_p$.e = _$setProp23(_el$, "borderColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp23(_el$2, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp23(_el$2, "attributes", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = _$setProp23(_el$4, "onMouseDown", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = _$setProp23(_el$5, "fg", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = _$setProp23(_el$6, "fg", _v$6, _p$.n));
      _v$7 !== _p$.s && (_p$.s = _$setProp23(_el$8, "fg", _v$7, _p$.s));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined,
      o: undefined,
      i: undefined,
      n: undefined,
      s: undefined
    });
    return _el$;
  })();
}

// src/entities/skill/ui/skill-details.tsx
import { effect as _$effect23 } from "@opentui/solid";
import { memo as _$memo21 } from "@opentui/solid";
import { createTextNode as _$createTextNode13 } from "@opentui/solid";
import { insertNode as _$insertNode14 } from "@opentui/solid";
import { insert as _$insert23 } from "@opentui/solid";
import { setProp as _$setProp24 } from "@opentui/solid";
import { use as _$use3 } from "@opentui/solid";
import { createElement as _$createElement28 } from "@opentui/solid";
import { TextAttributes as TextAttributes2 } from "@opentui/core";
import { useTerminalDimensions as useTerminalDimensions2 } from "@opentui/solid";
import { useIcons as useIcons15 } from "./tui.js";
function SkillDetails(props) {
  const icons = useIcons15();
  const dimensions = useTerminalDimensions2();
  const theme = () => props.api.theme.current;
  return (() => {
    var _el$ = _$createElement28("scrollbox"), _el$2 = _$createElement28("box"), _el$3 = _$createElement28("box"), _el$4 = _$createElement28("text"), _el$5 = _$createTextNode13(` Description`), _el$6 = _$createElement28("text"), _el$7 = _$createElement28("box"), _el$8 = _$createElement28("text"), _el$9 = _$createTextNode13(` Source`), _el$0 = _$createElement28("text");
    _$insertNode14(_el$, _el$2);
    var _ref$ = props.ref;
    typeof _ref$ === "function" ? _$use3(_ref$, _el$) : props.ref = _el$;
    _$setProp24(_el$, "contentOptions", {
      minHeight: 0
    });
    _$setProp24(_el$, "scrollX", false);
    _$insertNode14(_el$2, _el$3);
    _$insertNode14(_el$2, _el$7);
    _$insertNode14(_el$3, _el$4);
    _$insertNode14(_el$3, _el$6);
    _$setProp24(_el$3, "border", ["bottom"]);
    _$insertNode14(_el$4, _el$5);
    _$insert23(_el$4, () => icons.icon("info"), _el$5);
    _$setProp24(_el$6, "wrapMode", "word");
    _$insert23(_el$6, () => props.skill.description?.trim() || "No description available.");
    _$insertNode14(_el$7, _el$8);
    _$insertNode14(_el$7, _el$0);
    _$insertNode14(_el$8, _el$9);
    _$insert23(_el$8, () => icons.icon("scope"), _el$9);
    _$setProp24(_el$0, "wrapMode", "word");
    _$insert23(_el$0, () => props.skill.location || "Unknown");
    _$effect23((_p$) => {
      var _v$ = Math.max(3, Math.floor(dimensions().height * 0.75) - 12), _v$2 = theme().borderSubtle, _v$3 = theme().accent, _v$4 = TextAttributes2.BOLD, _v$5 = theme().textMuted, _v$6 = theme().accent, _v$7 = TextAttributes2.BOLD, _v$8 = theme().textMuted;
      _v$ !== _p$.e && (_p$.e = _$setProp24(_el$, "maxHeight", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp24(_el$3, "borderColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp24(_el$4, "fg", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = _$setProp24(_el$4, "attributes", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = _$setProp24(_el$6, "fg", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = _$setProp24(_el$8, "fg", _v$6, _p$.n));
      _v$7 !== _p$.s && (_p$.s = _$setProp24(_el$8, "attributes", _v$7, _p$.s));
      _v$8 !== _p$.h && (_p$.h = _$setProp24(_el$0, "fg", _v$8, _p$.h));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined,
      o: undefined,
      i: undefined,
      n: undefined,
      s: undefined,
      h: undefined
    });
    return _el$;
  })();
}

// src/entities/skill/ui/skill-dialog-header.tsx
import { effect as _$effect24 } from "@opentui/solid";
import { createComponent as _$createComponent37 } from "@opentui/solid";
import { memo as _$memo22 } from "@opentui/solid";
import { createTextNode as _$createTextNode14 } from "@opentui/solid";
import { insertNode as _$insertNode15 } from "@opentui/solid";
import { insert as _$insert24 } from "@opentui/solid";
import { setProp as _$setProp25 } from "@opentui/solid";
import { createElement as _$createElement29 } from "@opentui/solid";
import { TextAttributes as TextAttributes3 } from "@opentui/core";
import { Show as Show18 } from "solid-js";
import { BookmarkControl as BookmarkControl2, IconControl as IconControl4, terminalIcon as terminalIcon2, useIcons as useIcons16 } from "./tui.js";
function SkillDialogHeader(props) {
  const icons = useIcons16();
  const theme = () => props.api.theme.current;
  return (() => {
    var _el$ = _$createElement29("box"), _el$2 = _$createElement29("text"), _el$3 = _$createTextNode14(` `), _el$4 = _$createElement29("box"), _el$5 = _$createElement29("text");
    _$insertNode15(_el$, _el$2);
    _$insertNode15(_el$, _el$4);
    _$setProp25(_el$, "flexDirection", "row");
    _$setProp25(_el$, "justifyContent", "space-between");
    _$setProp25(_el$, "alignItems", "center");
    _$insertNode15(_el$2, _el$3);
    _$setProp25(_el$2, "truncate", true);
    _$setProp25(_el$2, "wrapMode", "none");
    _$setProp25(_el$2, "flexGrow", 1);
    _$insert24(_el$2, () => icons.icon("skills"), _el$3);
    _$insert24(_el$2, () => props.name, null);
    _$insertNode15(_el$4, _el$5);
    _$setProp25(_el$4, "flexDirection", "row");
    _$setProp25(_el$4, "gap", 1);
    _$setProp25(_el$4, "alignItems", "center");
    _$insert24(_el$4, _$createComponent37(Show18, {
      get when() {
        return props.onConfigure;
      },
      get children() {
        return _$createComponent37(IconControl4, {
          get icon() {
            return terminalIcon2("pin", icons.style());
          },
          get foregroundColor() {
            return _$memo22(() => props.active === "configure")() ? theme().selectedListItemText : theme().textMuted;
          },
          get backgroundColor() {
            return _$memo22(() => props.active === "configure")() ? theme().primary : undefined;
          },
          onMouseOver: () => props.onActive("configure"),
          onMouseUp: () => props.onConfigure?.()
        });
      }
    }), _el$5);
    _$insert24(_el$4, _$createComponent37(BookmarkControl2, {
      get bookmarked() {
        return props.favorite;
      },
      get backgroundColor() {
        return _$memo22(() => props.active === "favorite")() ? theme().primary : undefined;
      },
      get foregroundColor() {
        return _$memo22(() => !!props.favoriteDisabled)() ? theme().textMuted : _$memo22(() => props.active === "favorite")() ? theme().selectedListItemText : theme().warning;
      },
      onMouseOver: () => {
        if (!props.favoriteDisabled)
          props.onActive("favorite");
      },
      onMouseUp: () => {
        if (!props.favoriteDisabled)
          props.onFavorite();
      }
    }), _el$5);
    _$setProp25(_el$5, "onMouseDown", (event) => event.stopPropagation());
    _$setProp25(_el$5, "onMouseUp", (event) => {
      event.stopPropagation();
      props.onCancel();
    });
    _$insert24(_el$5, () => icons.key("esc"));
    _$effect24((_p$) => {
      var _v$ = TextAttributes3.BOLD, _v$2 = theme().text, _v$3 = theme().textMuted;
      _v$ !== _p$.e && (_p$.e = _$setProp25(_el$2, "attributes", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp25(_el$2, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp25(_el$5, "fg", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}

// src/entities/skill/ui/skill-dialog.tsx
function SkillDialog(props) {
  const dialogs = useDialogs5(props.api);
  const [skipConfirmation, setSkipConfirmation] = useDialogState("skill-skip", false);
  const [active, setActive] = useDialogState("skill-action", "accept");
  let body;
  function accept() {
    const isSkip = skipConfirmation();
    dialogs.close();
    props.onAccept(isSkip);
  }
  function cancel() {
    dialogs.back();
  }
  function move(offset) {
    const actions = props.favoriteDisabled ? ["accept", "cancel"] : ["accept", "cancel", "favorite"];
    if (props.onConfigure)
      actions.push("configure");
    const index = actions.indexOf(active());
    setActive(actions[(index + offset + actions.length) % actions.length]);
  }
  function submit() {
    if (active() === "accept")
      accept();
    else if (active() === "cancel")
      cancel();
    else if (active() === "configure")
      props.onConfigure?.(dialogs);
    else if (!props.favoriteDisabled)
      props.onToggleFavorite();
  }
  function confirmationAction() {
    const action = active();
    return action === "favorite" || action === "configure" ? undefined : action;
  }
  const unregister = props.api.keymap.registerLayer({
    mode: "modal",
    priority: 1000,
    commands: [{
      name: `${PLUGIN_ID}.skill-dialog.scroll-up`,
      run: () => body?.scrollBy(-1)
    }, {
      name: `${PLUGIN_ID}.skill-dialog.scroll-down`,
      run: () => body?.scrollBy(1)
    }, {
      name: `${PLUGIN_ID}.skill-dialog.previous`,
      run: () => move(-1)
    }, {
      name: `${PLUGIN_ID}.skill-dialog.next`,
      run: () => move(1)
    }, {
      name: `${PLUGIN_ID}.skill-dialog.toggle-skip`,
      run() {
        setSkipConfirmation((value) => !value);
      }
    }, {
      name: `${PLUGIN_ID}.skill-dialog.submit`,
      run: submit
    }],
    bindings: [{
      key: "up",
      cmd: `${PLUGIN_ID}.skill-dialog.scroll-up`
    }, {
      key: "down",
      cmd: `${PLUGIN_ID}.skill-dialog.scroll-down`
    }, {
      key: "left",
      cmd: `${PLUGIN_ID}.skill-dialog.previous`
    }, {
      key: "right",
      cmd: `${PLUGIN_ID}.skill-dialog.next`
    }, {
      key: "tab",
      cmd: `${PLUGIN_ID}.skill-dialog.next`
    }, {
      key: "space",
      cmd: `${PLUGIN_ID}.skill-dialog.toggle-skip`
    }, {
      key: "return",
      cmd: `${PLUGIN_ID}.skill-dialog.submit`
    }]
  });
  onCleanup9(unregister);
  return _$createComponent38(DialogSurface2, {
    get api() {
      return props.api;
    },
    get children() {
      return [_$createComponent38(SkillDialogHeader, {
        get api() {
          return props.api;
        },
        get name() {
          return props.skill.name;
        },
        get favorite() {
          return props.favorite;
        },
        get favoriteDisabled() {
          return props.favoriteDisabled;
        },
        get active() {
          return active();
        },
        onActive: setActive,
        get onFavorite() {
          return props.onToggleFavorite;
        },
        get onConfigure() {
          return props.onConfigure ? () => props.onConfigure?.(dialogs) : undefined;
        },
        onCancel: cancel
      }), _$createComponent38(SkillDetails, {
        get api() {
          return props.api;
        },
        get skill() {
          return props.skill;
        },
        ref: (node) => body = node
      }), _$createComponent38(SkillConfirmation, {
        get api() {
          return props.api;
        },
        get skip() {
          return skipConfirmation();
        },
        get active() {
          return confirmationAction();
        },
        onToggleSkip: () => setSkipConfirmation((value) => !value),
        onActive: setActive,
        onAccept: accept,
        onCancel: cancel
      })];
    }
  });
}

// src/entities/skill/model/activation-model.ts
function skillUnavailable(controller, skill) {
  const list = controller.list();
  if (list.every((item) => !(item.name === skill.name && item.location === skill.location)))
    return "Skill is unavailable in this workspace";
  if (skill.id) {
    if (list.every((item) => item.id !== skill.id || item.location !== skill.location))
      return "Skill source changed";
  } else if (list.filter((item) => item.name === skill.name).length !== 1)
    return "Multiple sources share this skill name";
  return;
}
function createSkillActivation(input) {
  const skill = { ...input.skill };
  const target = input.controller.target();
  function check() {
    if (!input.current() || target.key !== input.controller.target().key)
      throw new DOMException("Skill target changed; choose it again", "AbortError");
    const reason = skillUnavailable(input.controller, skill);
    if (reason)
      throw new Error(reason);
  }
  return {
    skill,
    check,
    shouldConfirm: () => input.access.shouldConfirmSkill(skill),
    async run(skip = false) {
      check();
      if (skip)
        input.access.skipSkillConfirmation(skill);
      input.beforeInsert?.();
      const inserted = await input.controller.use(target, skill.name, skill);
      if (inserted)
        await input.access.recordSkillUse?.(skill);
      return inserted;
    }
  };
}

// src/entities/skill/model/activation.tsx
function activateSkill(input) {
  input = {
    ...input,
    skill: {
      ...input.skill
    }
  };
  const route = JSON.stringify(input.api.route.current);
  const activation = createSkillActivation({
    ...input,
    current: () => route === JSON.stringify(input.api.route.current)
  });
  const report = (error) => {
    if (!isAbortError(error))
      input.api.ui.toast({
        variant: "error",
        title: "Skills",
        message: String(error),
        duration: 5000
      });
  };
  async function insert(skip = false) {
    try {
      await activation.run(skip);
    } catch (error) {
      report(error);
    }
  }
  try {
    activation.check();
  } catch (error) {
    report(error);
    return;
  }
  if (!activation.shouldConfirm()) {
    insert();
    return;
  }
  input.dialogs.open(() => _$createComponent39(SkillDialog, {
    get api() {
      return input.api;
    },
    get skill() {
      return input.skill;
    },
    get favorite() {
      return input.access.isFavoriteSkill?.(input.skill) ?? false;
    },
    get favoriteDisabled() {
      return input.access.ready?.() === false;
    },
    onToggleFavorite: () => input.access.toggleFavoriteSkill?.(input.skill),
    get onConfigure() {
      return input.onConfigure;
    },
    onAccept: (skip) => {
      insert(skip);
    }
  }));
}
// src/features/pinned-toolbar/model/controller.ts
function createPinnedToolbarModel(ports) {
  function view(pin) {
    const action = pin.kind === "action" ? ports.action(pin.id) : undefined;
    const skill = pin.kind === "skill" ? ports.skill(pin) : undefined;
    return {
      label: action?.label ?? (pin.kind === "skill" ? pin.name : pin.id),
      stateLabel: action?.stateLabel,
      icons: toolbarPinIcons(pin, action?.state),
      text: pin.text,
      reason: action?.reason ?? skill?.reason
    };
  }
  function run(key) {
    const pin = ports.pins().find((item) => toolbarPinKey(item) === key);
    if (!pin)
      return;
    const item = view(pin);
    if (item.reason) {
      ports.unavailable(item.label, item.reason);
      return;
    }
    if (pin.kind === "action") {
      ports.runAction(pin.id);
      return;
    }
    const skill = ports.skill(pin).skill;
    if (skill)
      ports.runSkill(skill);
  }
  return { pins: ports.pins, view, run };
}
// src/pages/session-sidebar/model/toolbar-model.ts
import { createDialogStack as createDialogStack4, useIcons as useIcons17 } from "./tui.js";
function toolbarPinWidth(pin) {
  const states = Object.keys({ ...pin.stateIcons, ...pin.stateIconLists });
  const count = Math.max(toolbarPinIcons(pin).length, ...states.map((state) => toolbarPinIcons(pin, state).length));
  const iconsWidth = Math.max(0, count * 2 - 1);
  return 2 + Math.max(1, iconsWidth + (count && pin.text ? 1 : 0) + Bun.stringWidth(pin.text ?? ""));
}
function createToolbarModel(props) {
  const icons = useIcons17();
  const revision = createQuickActionRevision2(props.api);
  const pins = () => props.preferences.toolbarPins?.() ?? [];
  const needsSkills = createMemo11(() => pins().some((pin) => pin.kind === "skill"));
  const target = createMemo11(() => props.skills.target());
  createEffect4(() => {
    if (!needsSkills())
      return;
    const current = target();
    const release = untrack6(() => props.skills.activate(current));
    onCleanup10(release);
    untrack6(() => {
      props.skills.refresh(current).catch(() => {});
    });
  });
  const model = createPinnedToolbarModel({
    pins,
    action(id) {
      revision();
      const action = QUICK_ACTIONS2.find((item) => item.command === id);
      const state = quickActionState(props.api, id);
      return {
        label: quickActionLabel2(props.api, action),
        state,
        stateLabel: quickActionStates(props.api, id).find((item) => item.id === state)?.label,
        reason: quickActionDisabledReason2(props.api, action)
      };
    },
    skill(pin) {
      const skill = props.skills.list(target()).find((item) => item.location === pin.location && item.name === pin.name);
      const request = props.skills.state(target());
      const unavailable = request.status === "loading" ? "Loading Skills" : "Skill is unavailable in this workspace";
      return { skill, reason: request.error?.message ?? (skill ? skillUnavailable(props.skills, skill) : unavailable) };
    },
    unavailable: (title, message) => props.api.ui.toast({ variant: "warning", title, message }),
    runAction(id) {
      if (id === "session.new" && props.onNewSession?.())
        return;
      const result = props.interaction.dispatchFromReturnTarget(id);
      if (!result.ok)
        props.api.ui.toast({
          variant: "warning",
          title: quickActionLabel2(props.api, QUICK_ACTIONS2.find((item) => item.command === id)),
          message: `Command is ${result.reason}`
        });
    },
    runSkill(skill) {
      const route = JSON.stringify(props.api.route.current);
      const dialogs = createDialogStack4(props.api, icons.style, () => route === JSON.stringify(props.api.route.current), icons.multilineCorners);
      activateSkill({ api: props.api, controller: props.skills, access: props.preferences, skill, dialogs });
    }
  });
  return { ...model, width: toolbarPinWidth };
}

// src/pages/session-sidebar/ui/toolbar-button.tsx
import { effect as _$effect25 } from "@opentui/solid";
import { insert as _$insert25 } from "@opentui/solid";
import { setProp as _$setProp26 } from "@opentui/solid";
import { createElement as _$createElement30 } from "@opentui/solid";
import { createComponent as _$createComponent40 } from "@opentui/solid";
import { memo as _$memo25 } from "@opentui/solid";
import { Show as Show19, createEffect as createEffect5, createSignal as createSignal14, onCleanup as onCleanup11 } from "solid-js";
import { IconControl as IconControl5, SelectionBox as SelectionBox9, terminalIcon as terminalIcon3, useIcons as useIcons18 } from "./tui.js";
function ToolbarButton(props) {
  const icons = useIcons18();
  const foreground = () => props.reason ? props.api.theme.current.textMuted : item.foregroundColor();
  const [hovered, setHovered] = createSignal14(false);
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => ({
      section: 0,
      row: props.row + 1,
      column: props.column
    }),
    activate: props.onRun
  }, () => props.reason ? props.api.theme.current.textMuted : props.api.theme.current.accent, "control");
  const content = () => [props.icons.map((icon) => terminalIcon3(icon, icons.style())).join(" "), props.text].filter(Boolean).join(" ");
  createEffect5(() => props.onDetails(props.id, item.focused() || hovered()));
  onCleanup11(() => props.onDetails(props.id, false));
  return _$createComponent40(Show19, {
    get when() {
      return _$memo25(() => !!(props.width === 3 && props.icons.length === 1))() && !props.text;
    },
    get fallback() {
      return _$createComponent40(SelectionBox9, {
        get id() {
          return props.id;
        },
        ref(r$) {
          var _ref$2 = item.ref;
          typeof _ref$2 === "function" ? _ref$2(r$) : item.ref = r$;
        },
        get width() {
          return props.width;
        },
        height: 1,
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        get backgroundColor() {
          return item.backgroundColor();
        },
        onMouseOver: (event) => {
          event.stopPropagation();
          item.onMouseOver();
          setHovered(true);
        },
        onMouseOut: (event) => {
          event.stopPropagation();
          item.onMouseOut();
          setHovered(false);
        },
        onMouseDown: (event) => event.stopPropagation(),
        onMouseUp: (event) => {
          event.stopPropagation();
          item.activate(event);
        },
        get children() {
          var _el$ = _$createElement30("text");
          _$setProp26(_el$, "height", 1);
          _$setProp26(_el$, "minWidth", 0);
          _$setProp26(_el$, "maxWidth", "100%");
          _$setProp26(_el$, "truncate", true);
          _$setProp26(_el$, "wrapMode", "none");
          _$insert25(_el$, content);
          _$effect25((_$p) => _$setProp26(_el$, "fg", foreground(), _$p));
          return _el$;
        }
      });
    },
    get children() {
      return _$createComponent40(IconControl5, {
        get id() {
          return props.id;
        },
        ref(r$) {
          var _ref$ = item.ref;
          typeof _ref$ === "function" ? _ref$(r$) : item.ref = r$;
        },
        get icon() {
          return terminalIcon3(props.icons[0] ?? "bolt", icons.style());
        },
        get backgroundColor() {
          return item.backgroundColor();
        },
        get foregroundColor() {
          return foreground();
        },
        onMouseOver: () => {
          item.onMouseOver();
          setHovered(true);
        },
        onMouseOut: () => {
          item.onMouseOut();
          setHovered(false);
        },
        onMouseUp: (event) => item.activate(event)
      });
    }
  });
}

// src/pages/session-sidebar/ui/sidebar-toolbar.tsx
function SidebarToolbar(props) {
  const model = createToolbarModel(props);
  const icons = useIcons19();
  const [width, setWidth] = createSignal15(3);
  const [detail, setDetail] = createSignal15();
  const keys = createMemo12(() => model.pins().map((pin) => toolbarPinKey(pin)));
  const widths = createMemo12(() => new Map(model.pins().map((pin) => [toolbarPinKey(pin), model.width(pin)])));
  const layout = createMemo12(() => toolbarLayout(keys(), width(), props.preferences.toolbarOverflow?.() ?? "menu", widths()));
  const rows = createMemo12(() => layout().rows.map((_, index) => index));
  const byKey = createMemo12(() => new Map(model.pins().map((pin) => [toolbarPinKey(pin), pin])));
  const view = (key) => {
    const pin = byKey().get(key);
    return pin && model.view(pin);
  };
  const details = createMemo12(() => {
    if (detail() === "toolbar:more")
      return "More pinned actions and Skills";
    const item = view(detail() ?? "");
    return item ? [item.label, item.stateLabel, item.reason].filter(Boolean).join(" \xB7 ") : undefined;
  });
  function showMore() {
    const route = JSON.stringify(props.api.route.current);
    const dialogs = createDialogStack5(props.api, icons.style, () => route === JSON.stringify(props.api.route.current), icons.multilineCorners);
    dialogs.open(() => _$createComponent41(SelectionMenu9, {
      get api() {
        return props.api;
      },
      title: "More pinned buttons",
      height: 16,
      get options() {
        return layout().overflow.flatMap((key) => {
          const item = view(key);
          return item ? [{
            title: item.label,
            value: key,
            description: item.reason ?? item.stateLabel ?? "Run pinned item"
          }] : [];
        });
      },
      onSelect: (option) => {
        if (view(option.value)?.reason) {
          model.run(option.value);
          return;
        }
        dialogs.close();
        model.run(option.value);
      }
    }));
  }
  return _$createComponent41(Show20, {
    get when() {
      return keys().length > 0;
    },
    get children() {
      var _el$ = _$createElement31("box");
      _$setProp27(_el$, "id", "opencode-mcp-deck.toolbar");
      _$setProp27(_el$, "overflow", "visible");
      _$setProp27(_el$, "onSizeChange", function() {
        setWidth(this.width);
      });
      _$insert26(_el$, _$createComponent41(For7, {
        get each() {
          return rows();
        },
        children: (row) => (() => {
          var _el$2 = _$createElement31("box");
          _$setProp27(_el$2, "flexDirection", "row");
          _$setProp27(_el$2, "gap", 1);
          _$insert26(_el$2, _$createComponent41(For7, {
            get each() {
              return layout().rows[row];
            },
            children: (key, column) => _$createComponent41(ToolbarButton, _$mergeProps7(props, {
              id: `opencode-mcp-deck.toolbar.${key}`,
              row,
              get column() {
                return column();
              },
              get label() {
                return view(key)?.label ?? "More";
              },
              get icons() {
                return key === "toolbar:more" ? ["list"] : view(key)?.icons ?? ["bolt"];
              },
              get text() {
                return view(key)?.text;
              },
              get width() {
                return layout().sizes?.[key] ?? 3;
              },
              get reason() {
                return view(key)?.reason;
              },
              onRun: () => key === "toolbar:more" ? showMore() : model.run(key),
              onDetails: (_id, active) => setDetail((current) => active ? key : current === key ? undefined : current)
            }))
          }));
          return _el$2;
        })()
      }), null);
      _$insert26(_el$, _$createComponent41(Show20, {
        get when() {
          return details();
        },
        children: (text) => (() => {
          var _el$3 = _$createElement31("text");
          _$setProp27(_el$3, "position", "absolute");
          _$setProp27(_el$3, "left", 0);
          _$setProp27(_el$3, "width", "100%");
          _$setProp27(_el$3, "height", 1);
          _$setProp27(_el$3, "truncate", true);
          _$setProp27(_el$3, "wrapMode", "none");
          _$insert26(_el$3, text);
          _$effect26((_p$) => {
            var _v$ = rows().length, _v$2 = props.api.theme.current.textMuted;
            _v$ !== _p$.e && (_p$.e = _$setProp27(_el$3, "top", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = _$setProp27(_el$3, "fg", _v$2, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$3;
        })()
      }), null);
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/skill-section.tsx
import { setProp as _$setProp29 } from "@opentui/solid";
import { effect as _$effect28 } from "@opentui/solid";
import { createTextNode as _$createTextNode15 } from "@opentui/solid";
import { insertNode as _$insertNode16 } from "@opentui/solid";
import { insert as _$insert28 } from "@opentui/solid";
import { memo as _$memo28 } from "@opentui/solid";
import { createComponent as _$createComponent43 } from "@opentui/solid";
import { createElement as _$createElement33 } from "@opentui/solid";
import { For as For8, Show as Show22, createSignal as createSignal16 } from "solid-js";
import { useDialogs as useDialogs6 } from "./tui.js";

// src/pages/session-sidebar/model/skill-section-model.ts
import { createEffect as createEffect6, createMemo as createMemo13, onCleanup as onCleanup12, untrack as untrack7 } from "solid-js";
function createSkillSectionModel(props, query) {
  const target = createMemo13(() => props.controller.target());
  const recent = createMemo13(() => new Map((props.preferences.recentSkills?.() ?? []).map((location, index) => [location, index])));
  const groups = createMemo13(() => props.preferences.skillGroups?.() ?? {});
  const grouped = createMemo13(() => Object.keys(groups()).length > 0);
  const list = createMemo13(() => buildSkillGroupedView(props.controller.list(target()), props.preferences.favoriteSkills?.() ?? new Set, groups(), recent()));
  const filtered = createMemo13(() => list().filter((item) => matchesFilter(query(), item.name, item.description, item.assignedGroup)));
  const visibility = createListVisibility({
    items: filtered,
    limit: () => props.preferences.sectionItemLimit?.("skills") ?? 0,
    resetKey: () => JSON.stringify([target().key, query()])
  });
  const state = createMemo13(() => props.controller.state(target()));
  createEffect6(() => {
    const current = target();
    const deactivate = untrack7(() => props.controller.activate?.(current) ?? (() => {}));
    onCleanup12(deactivate);
    untrack7(() => void props.controller.refresh(current).catch(() => {}));
  });
  async function useSkill(item) {
    try {
      const isInserted = await props.controller.use(target(), item.name);
      if (isInserted)
        await props.preferences.recordSkillUse?.(item);
    } catch (error) {
      if (isAbortError(error))
        return;
      props.api.ui.toast({
        variant: "error",
        title: "Skills",
        message: error instanceof Error ? error.message : `Failed to insert /${item.name}`,
        duration: 5000
      });
    }
  }
  function skillGroup(item) {
    if (grouped())
      return item.bucket;
    if (props.preferences.isFavoriteSkill?.(item))
      return "favorite";
    return recent().has(item.location) ? "recent" : "other";
  }
  return { target, recent, grouped, list, filtered, visibility, state, useSkill, skillGroup };
}

// src/pages/session-sidebar/ui/skill-row.tsx
import { effect as _$effect27 } from "@opentui/solid";
import { insert as _$insert27 } from "@opentui/solid";
import { setProp as _$setProp28 } from "@opentui/solid";
import { createElement as _$createElement32 } from "@opentui/solid";
import { createComponent as _$createComponent42 } from "@opentui/solid";
import { memo as _$memo27 } from "@opentui/solid";
import { Show as Show21 } from "solid-js";
import { ListRow as ListRow3, useIcons as useIcons20 } from "./tui.js";
function SkillRow(props) {
  const {
    api,
    interaction,
    grouped
  } = useSidebarList();
  const icons = useIcons20();
  const toolbar = useToolbar();
  const id = () => `${PLUGIN_ID}.skill.${props.item.location || props.item.name}`;
  const row = useSidebarItem(api, interaction, {
    id: id(),
    position: () => ({
      ...props.position,
      column: 1
    }),
    activate: props.onUse
  });
  const bookmark = createSidebarBookmark({
    api,
    interaction,
    id: id(),
    position: () => props.position,
    row,
    favorite: () => props.favorite,
    disabled: () => props.favoriteDisabled,
    onToggle: props.onToggleFavorite
  });
  return _$createComponent42(ListRow3, {
    ref: (node) => row.ref(node),
    get id() {
      return id();
    },
    get paddingLeft() {
      return grouped() ? 0 : 1;
    },
    paddingRight: 1,
    contentGap: 0,
    get marginTop() {
      return props.separator ? 1 : 0;
    },
    get backgroundColor() {
      return row.backgroundColor();
    },
    get onMouseOver() {
      return bookmark.onRowOver;
    },
    get onMouseOut() {
      return bookmark.onRowOut;
    },
    onMouseUp: (event) => row.activate(event),
    get leading() {
      return bookmark.render();
    },
    get content() {
      return (() => {
        var _el$ = _$createElement32("text");
        _$setProp28(_el$, "flexGrow", 1);
        _$setProp28(_el$, "wrapMode", "word");
        _$insert27(_el$, (() => {
          var _c$ = _$memo27(() => !!props.recent);
          return () => _c$() ? `${icons.icon("recent")} ` : "";
        })(), null);
        _$insert27(_el$, () => props.item.name, null);
        _$effect27((_$p) => _$setProp28(_el$, "fg", row.foregroundColor(), _$p));
        return _el$;
      })();
    },
    get trailing() {
      return _$createComponent42(Show21, {
        when: toolbar,
        get children() {
          return _$createComponent42(SidebarPinControl, {
            get id() {
              return id();
            },
            get position() {
              return props.position;
            },
            get pin() {
              return {
                kind: "skill",
                name: props.item.name,
                location: props.item.location,
                icon: "book"
              };
            }
          });
        }
      });
    }
  });
}

// src/pages/session-sidebar/ui/skill-section.tsx
function SkillsSection(props) {
  const dialogs = useDialogs6(props.api);
  const toolbar = useToolbar();
  const [query, setQuery] = createSignal16("");
  const model = createSkillSectionModel(props, query);
  const navigationSection = () => props.navigationSection ?? 3;
  function selectSkill(item) {
    activateSkill({
      api: props.api,
      controller: props.controller,
      access: props.preferences,
      dialogs,
      skill: item,
      onConfigure: toolbar ? (navigation) => toolbar.configure({
        kind: "skill",
        name: item.name,
        location: item.location,
        icon: "book"
      }, navigation) : undefined
    });
  }
  return _$createComponent43(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.skills`,
    get navigationSection() {
      return navigationSection();
    },
    title: "SKILLS",
    section: "skills",
    get summary() {
      return String(model.list().length);
    },
    get open() {
      return props.preferences.expanded().skills;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("skills"),
    get children() {
      return _$createComponent43(SectionRequestBody, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.retry.skills`,
        get position() {
          return {
            section: navigationSection(),
            row: 1,
            column: 0
          };
        },
        get state() {
          return model.state();
        },
        get hasItems() {
          return model.list().length > 0;
        },
        empty: "No skills",
        loading: "Loading skills\u2026",
        onRetry: () => void props.controller.retry(model.target()),
        get children() {
          var _el$ = _$createElement33("box");
          _$insert28(_el$, _$createComponent43(SectionFilter, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            id: `${PLUGIN_ID}.filter.skills`,
            get position() {
              return {
                section: navigationSection(),
                row: 2,
                column: 0
              };
            },
            get query() {
              return query();
            },
            placeholder: "Filter skills...",
            onInput: setQuery
          }), null);
          _$insert28(_el$, _$createComponent43(Show22, {
            get when() {
              return model.filtered().length > 0;
            },
            get fallback() {
              return (() => {
                var _el$2 = _$createElement33("text");
                _$insertNode16(_el$2, _$createTextNode15(`No matching skills`));
                _$effect28((_$p) => _$setProp29(_el$2, "fg", props.api.theme.current.textMuted, _$p));
                return _el$2;
              })();
            },
            get children() {
              return [_$createComponent43(SidebarRowList, {
                get api() {
                  return props.api;
                },
                get interaction() {
                  return props.interaction;
                },
                get grouped() {
                  return model.grouped;
                },
                get density() {
                  return props.preferences.rowDensity?.() ?? "compact";
                },
                get children() {
                  return _$createComponent43(For8, {
                    get each() {
                      return model.visibility.visible();
                    },
                    children: (item, index) => [_$createComponent43(Show22, {
                      get when() {
                        return _$memo28(() => !!model.grouped())() && (index() === 0 || model.visibility.visible()[index() - 1]?.bucket !== item.bucket);
                      },
                      get children() {
                        var _el$4 = _$createElement33("text");
                        _$setProp29(_el$4, "height", 1);
                        _$setProp29(_el$4, "wrapMode", "none");
                        _$setProp29(_el$4, "truncate", true);
                        _$insert28(_el$4, () => item.bucket);
                        _$effect28((_p$) => {
                          var _v$ = index() > 0 ? 1 : 0, _v$2 = props.api.theme.current.textMuted;
                          _v$ !== _p$.e && (_p$.e = _$setProp29(_el$4, "marginTop", _v$, _p$.e));
                          _v$2 !== _p$.t && (_p$.t = _$setProp29(_el$4, "fg", _v$2, _p$.t));
                          return _p$;
                        }, {
                          e: undefined,
                          t: undefined
                        });
                        return _el$4;
                      }
                    }), _$createComponent43(SkillRow, {
                      item,
                      get position() {
                        return {
                          section: navigationSection(),
                          row: 10 + index() * (model.grouped() ? 2 : 1),
                          column: 0
                        };
                      },
                      onUse: () => selectSkill(item),
                      get recent() {
                        return model.recent().has(item.location);
                      },
                      get favorite() {
                        return props.preferences.isFavoriteSkill?.(item) ?? false;
                      },
                      get favoriteDisabled() {
                        return props.preferences.ready?.() === false;
                      },
                      get separator() {
                        return _$memo28(() => !!(!model.grouped() && index() > 0))() && model.skillGroup(model.visibility.visible()[index() - 1]) !== model.skillGroup(item);
                      },
                      onToggleFavorite: () => props.preferences.toggleFavoriteSkill?.(item)
                    })]
                  });
                }
              }), _$createComponent43(ListVisibilityControl, {
                get api() {
                  return props.api;
                },
                get interaction() {
                  return props.interaction;
                },
                section: "skills",
                get navigationSection() {
                  return navigationSection();
                },
                get row() {
                  return 10 + model.visibility.visible().length * (model.grouped() ? 2 : 1);
                },
                get visibility() {
                  return model.visibility;
                }
              })];
            }
          }), null);
          return _el$;
        }
      });
    }
  });
}

// src/pages/session-sidebar/ui/subagent-section.tsx
import { memo as _$memo30 } from "@opentui/solid";
import { effect as _$effect31 } from "@opentui/solid";
import { createTextNode as _$createTextNode17 } from "@opentui/solid";
import { insertNode as _$insertNode19 } from "@opentui/solid";
import { insert as _$insert31 } from "@opentui/solid";
import { setProp as _$setProp32 } from "@opentui/solid";
import { createElement as _$createElement36 } from "@opentui/solid";
import { createComponent as _$createComponent46 } from "@opentui/solid";
import { For as For10, Show as Show25 } from "solid-js";
import { useIcons as useIcons22 } from "./tui.js";

// src/pages/session-sidebar/model/subagent-section-model.ts
import { createEffect as createEffect8, createMemo as createMemo14, createSignal as createSignal20, onCleanup as onCleanup14, untrack as untrack8 } from "solid-js";

// src/entities/subagent/model/subagent-controller.ts
import { batch, createSignal as createSignal18 } from "solid-js";

// src/entities/subagent/model/history.ts
import { createSignal as createSignal17 } from "solid-js";
// src/entities/subagent/model/view.ts
import { createEffect as createEffect7, createSignal as createSignal19, onCleanup as onCleanup13 } from "solid-js";
function filterSubagentView(rows, mode, query) {
  const needle = query.trim().toLocaleLowerCase();
  return rows.filter((row) => {
    if (mode === "active" && row.group !== "Active")
      return false;
    if (mode === "recent" && row.group !== "Recent")
      return false;
    if (mode === "errors" && row.run?.outcome !== "error" && !row.unavailable)
      return false;
    return !needle || [row.session.title, row.session.id, row.run?.errorMessage].some((value) => value?.toLocaleLowerCase().includes(needle));
  });
}
function countSubagentView(rows, query) {
  return {
    all: filterSubagentView(rows, "all", query).length,
    active: filterSubagentView(rows, "active", query).length,
    recent: filterSubagentView(rows, "recent", query).length,
    errors: filterSubagentView(rows, "errors", query).length
  };
}
function buildSubagentView(active, recent) {
  const priority = (item) => {
    if (item.run?.errorMessage || item.unavailable)
      return 0;
    return item.status.type === "retry" ? 1 : 2;
  };
  return [
    ...[...active].sort((a, b) => priority(a) - priority(b)).map((item) => ({ ...item, group: "Active" })),
    ...[...recent].sort((a, b) => (b.run?.finishedAt ?? b.session.time.updated) - (a.run?.finishedAt ?? a.session.time.updated) || a.session.id.localeCompare(b.session.id)).map((item) => ({ ...item, group: "Recent" }))
  ];
}
function formatSubagentDuration(startedAt, now) {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  let value = `${seconds}s`;
  if (seconds >= 3600)
    value = `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}m`;
  else if (seconds >= 60)
    value = `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  return value;
}
function createSubagentClock(key) {
  const [now, setNow] = createSignal19(Date.now());
  createEffect7(() => {
    if (key() === undefined)
      return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    onCleanup13(() => clearInterval(timer));
  });
  return now;
}
// src/pages/session-sidebar/model/subagent-section-model.ts
function createSubagentSectionModel(props) {
  const list = createMemo14(() => props.controller.list(props.sessionID));
  const recent = createMemo14(() => props.controller.recent?.(props.sessionID) ?? []);
  const rows = createMemo14(() => buildSubagentView(list(), recent()));
  const [query, setQuery] = createSignal20("");
  const [mode, setMode] = createSignal20("all");
  const counts = createMemo14(() => countSubagentView(rows(), query()));
  const tabs = createMemo14(() => [
    "all",
    "active",
    "recent",
    ...counts().errors > 0 ? ["errors"] : []
  ]);
  const filtered = createMemo14(() => filterSubagentView(rows(), mode(), query()));
  const parentID = createMemo14(() => props.api.state?.session?.get(props.sessionID)?.parentID);
  const targetKey = createMemo14(() => props.controller.target?.(props.sessionID).key ?? props.sessionID);
  createEffect8(() => {
    targetKey();
    setQuery("");
    setMode("all");
  });
  createEffect8(() => {
    if (mode() !== "all" && counts()[mode()] === 0)
      setMode("all");
  });
  const visibility = createListVisibility({
    items: filtered,
    limit: () => props.preferences.sectionItemLimit?.("subagents") ?? 0,
    resetKey: () => JSON.stringify([targetKey(), query(), mode()])
  });
  const clockKey = createMemo14(() => props.preferences.expanded().subagents && visibility.visible().some((item) => item.status.type !== "idle") ? targetKey() : undefined);
  const now = createSubagentClock(clockKey);
  const byId = createMemo14(() => new Map(visibility.visible().map((item) => [item.session.id, item])));
  const ids = createMemo14(() => visibility.visible().map((item) => item.session.id));
  const state = createMemo14(() => props.controller.state(props.sessionID));
  createEffect8(() => {
    const sessionID = props.sessionID;
    targetKey();
    const deactivate = untrack8(() => props.controller.activate?.(sessionID) ?? (() => {}));
    onCleanup14(deactivate);
    untrack8(() => void props.controller.refresh(sessionID).catch(() => {}));
  });
  return {
    list,
    recent,
    rows,
    query,
    setQuery,
    mode,
    setMode,
    counts,
    tabs,
    filtered,
    parentID,
    visibility,
    now,
    byId,
    ids,
    state
  };
}

// src/pages/session-sidebar/ui/subagent-list.tsx
import { setProp as _$setProp31 } from "@opentui/solid";
import { effect as _$effect30 } from "@opentui/solid";
import { insertNode as _$insertNode18 } from "@opentui/solid";
import { insert as _$insert30 } from "@opentui/solid";
import { createElement as _$createElement35 } from "@opentui/solid";
import { createComponent as _$createComponent45 } from "@opentui/solid";
import { For as For9, Show as Show24 } from "solid-js";

// src/pages/session-sidebar/ui/subagent-row.tsx
import { createTextNode as _$createTextNode16 } from "@opentui/solid";
import { insertNode as _$insertNode17 } from "@opentui/solid";
import { memo as _$memo29 } from "@opentui/solid";
import { effect as _$effect29 } from "@opentui/solid";
import { insert as _$insert29 } from "@opentui/solid";
import { setProp as _$setProp30 } from "@opentui/solid";
import { createElement as _$createElement34 } from "@opentui/solid";
import { createComponent as _$createComponent44 } from "@opentui/solid";
import { Show as Show23 } from "solid-js";
import { ListRow as ListRow4, useIcons as useIcons21 } from "./tui.js";
function SubagentRow(props) {
  const {
    api,
    interaction
  } = useSidebarList();
  const icons = useIcons21();
  const theme = () => api.theme.current;
  const retrying = () => props.item.status.type === "retry";
  const idle = () => props.item.status.type === "idle";
  const failed = () => props.item.run?.outcome === "error";
  const cancelled = () => props.item.run?.outcome === "cancelled";
  const id = () => `${PLUGIN_ID}.subagent.${props.item.session.id}`;
  const row = useSidebarItem(api, interaction, {
    id: id(),
    position: () => props.position,
    activate: props.onOpen
  });
  const leadingColor = () => row.focused() ? row.foregroundColor() : failed() ? theme().error : retrying() || props.item.unavailable ? theme().warning : idle() ? theme().textMuted : theme().primary;
  return _$createComponent44(ListRow4, {
    ref: (node) => row.ref(node),
    get id() {
      return id();
    },
    paddingLeft: 2,
    paddingRight: 1,
    get backgroundColor() {
      return row.backgroundColor();
    },
    get onMouseOver() {
      return row.onMouseOver;
    },
    get onMouseOut() {
      return row.onMouseOut;
    },
    onMouseDown: (event) => row.activate(event),
    get leading() {
      return (() => {
        var _el$ = _$createElement34("text");
        _$setProp30(_el$, "flexShrink", 0);
        _$insert29(_el$, () => icons.icon(failed() ? "error" : cancelled() ? "close" : retrying() ? "retry" : idle() ? "idle" : "busy"));
        _$effect29((_$p) => _$setProp30(_el$, "fg", leadingColor(), _$p));
        return _el$;
      })();
    },
    get content() {
      return (() => {
        var _el$2 = _$createElement34("text");
        _$setProp30(_el$2, "flexGrow", 1);
        _$setProp30(_el$2, "wrapMode", "word");
        _$insert29(_el$2, () => props.item.session.title);
        _$effect29((_$p) => _$setProp30(_el$2, "fg", row.foregroundColor(), _$p));
        return _el$2;
      })();
    },
    get metadata() {
      return (() => {
        var _el$3 = _$createElement34("text");
        _$setProp30(_el$3, "flexShrink", 0);
        _$insert29(_el$3, (() => {
          var _c$ = _$memo29(() => !!props.item.run);
          return () => _c$() ? `${props.item.run.startedBeforeObservation ? `${icons.icon("recent")} ` : ""}${formatSubagentDuration(props.item.run.startedAt, props.item.run.finishedAt ?? props.now)}` : "";
        })());
        _$effect29((_$p) => _$setProp30(_el$3, "fg", row.focused() ? row.foregroundColor() : theme().textMuted, _$p));
        return _el$3;
      })();
    },
    get details() {
      return [_$createComponent44(Show23, {
        get when() {
          return props.item.run?.errorMessage;
        },
        get children() {
          var _el$4 = _$createElement34("text"), _el$5 = _$createTextNode16(`: `);
          _$insertNode17(_el$4, _el$5);
          _$setProp30(_el$4, "wrapMode", "word");
          _$insert29(_el$4, () => cancelled() ? "Cancelled" : "Error", _el$5);
          _$insert29(_el$4, () => props.item.run?.errorMessage, null);
          _$effect29((_$p) => _$setProp30(_el$4, "fg", row.focused() ? row.foregroundColor() : failed() ? theme().error : theme().textMuted, _$p));
          return _el$4;
        }
      }), _$createComponent44(Show23, {
        get when() {
          return props.item.unavailable;
        },
        get children() {
          var _el$6 = _$createElement34("text");
          _$insertNode17(_el$6, _$createTextNode16(`Worker status unavailable`));
          _$effect29((_$p) => _$setProp30(_el$6, "fg", theme().warning, _$p));
          return _el$6;
        }
      }), _$createComponent44(Show23, {
        get when() {
          return _$memo29(() => props.item.status.type === "retry")() ? props.item.status : undefined;
        },
        children: (status) => (() => {
          var _el$9 = _$createElement34("text"), _el$0 = _$createTextNode16(`Retry #`), _el$1 = _$createTextNode16(` \xB7 `), _el$10 = _$createTextNode16(`s \xB7 `);
          _$insertNode17(_el$9, _el$0);
          _$insertNode17(_el$9, _el$1);
          _$insertNode17(_el$9, _el$10);
          _$setProp30(_el$9, "wrapMode", "word");
          _$insert29(_el$9, () => status().attempt, _el$1);
          _$insert29(_el$9, () => Math.max(0, Math.ceil((status().next - props.now) / 1000)), _el$10);
          _$insert29(_el$9, () => status().message, null);
          _$effect29((_$p) => _$setProp30(_el$9, "fg", row.focused() ? row.foregroundColor() : theme().warning, _$p));
          return _el$9;
        })()
      }), _$createComponent44(Show23, {
        get when() {
          return _$memo29(() => !!idle())() && !props.item.run?.errorMessage;
        },
        get children() {
          var _el$8 = _$createElement34("text");
          _$insert29(_el$8, () => props.item.run ? "Finished" : "Idle \xB7 run history not observed");
          _$effect29((_$p) => _$setProp30(_el$8, "fg", theme().textMuted, _$p));
          return _el$8;
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/subagent-list.tsx
function SubagentList(props) {
  return _$createComponent45(SidebarRowList, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    get density() {
      return props.density;
    },
    get children() {
      return _$createComponent45(For9, {
        get each() {
          return props.ids;
        },
        children: (id, index) => {
          const initial = props.itemById(id);
          const item = () => props.itemById(id) ?? initial;
          const startsGroup = () => index() === 0 || props.visible[index() - 1]?.group !== item().group;
          return (() => {
            var _el$ = _$createElement35("box");
            _$insert30(_el$, _$createComponent45(Show24, {
              get when() {
                return startsGroup();
              },
              get children() {
                var _el$2 = _$createElement35("text"), _el$3 = _$createElement35("b");
                _$insertNode18(_el$2, _el$3);
                _$insert30(_el$3, () => item().group);
                _$effect30((_$p) => _$setProp31(_el$2, "fg", props.api.theme.current.textMuted, _$p));
                return _el$2;
              }
            }), null);
            _$insert30(_el$, _$createComponent45(SubagentRow, {
              get item() {
                return item();
              },
              get now() {
                return props.now;
              },
              get position() {
                return {
                  section: props.navigationSection,
                  row: 10 + index(),
                  column: 0
                };
              },
              onOpen: () => props.controller.open(id)
            }), null);
            _$effect30((_$p) => _$setProp31(_el$, "marginTop", index() > 0 && startsGroup() ? 1 : 0, _$p));
            return _el$;
          })();
        }
      });
    }
  });
}

// src/pages/session-sidebar/ui/subagent-section.tsx
function SubagentSection(props) {
  const icons = useIcons22();
  const model = createSubagentSectionModel(props);
  const navigationSection = () => props.navigationSection ?? 2;
  return _$createComponent46(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.subagents`,
    get navigationSection() {
      return navigationSection();
    },
    title: "SUBAGENTS",
    section: "subagents",
    get summary() {
      return `${model.list().length} active \xB7 ${model.recent().length} recent`;
    },
    get open() {
      return props.preferences.expanded().subagents;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("subagents"),
    get children() {
      return [_$createComponent46(Show25, {
        get when() {
          return model.parentID();
        },
        children: (id) => _$createComponent46(McpBulkAction, {
          get api() {
            return props.api;
          },
          get interaction() {
            return props.interaction;
          },
          id: `${PLUGIN_ID}.subagents.parent`,
          get position() {
            return {
              section: navigationSection(),
              row: 1,
              column: 0
            };
          },
          get label() {
            return `${icons.icon("up")} Parent session`;
          },
          disabled: false,
          onActivate: () => props.controller.open(id())
        })
      }), _$createComponent46(SectionRequestBody, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.retry.subagents`,
        get position() {
          return {
            section: navigationSection(),
            row: 2,
            column: 0
          };
        },
        get state() {
          return model.state();
        },
        get hasItems() {
          return model.rows().length > 0;
        },
        empty: "No subagents",
        loading: "Loading subagents\u2026",
        onRetry: () => void props.controller.retry(props.sessionID),
        get children() {
          var _el$ = _$createElement36("box"), _el$2 = _$createElement36("box");
          _$insertNode19(_el$, _el$2);
          _$setProp32(_el$, "gap", 1);
          _$insert31(_el$, _$createComponent46(SectionFilter, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            id: `${PLUGIN_ID}.filter.subagents`,
            get position() {
              return {
                section: navigationSection(),
                row: 3,
                column: 0
              };
            },
            get query() {
              return model.query();
            },
            placeholder: "Filter subagents...",
            get onInput() {
              return model.setQuery;
            }
          }), _el$2);
          _$setProp32(_el$2, "flexDirection", "row");
          _$setProp32(_el$2, "flexWrap", "wrap");
          _$insert31(_el$2, _$createComponent46(For10, {
            get each() {
              return model.tabs();
            },
            children: (value, index) => _$createComponent46(SectionTab, {
              get api() {
                return props.api;
              },
              get interaction() {
                return props.interaction;
              },
              id: `${PLUGIN_ID}.subagents.filter.${value}`,
              get position() {
                return {
                  section: navigationSection(),
                  row: 4,
                  column: index()
                };
              },
              get label() {
                return value[0].toUpperCase() + value.slice(1);
              },
              get count() {
                return model.counts()[value];
              },
              get disabled() {
                return (value === "active" || value === "recent") && model.counts()[value] === 0;
              },
              get selected() {
                return model.mode() === value;
              },
              onActivate: () => model.setMode(value)
            })
          }));
          _$insert31(_el$, _$createComponent46(Show25, {
            get when() {
              return model.filtered().length === 0;
            },
            get children() {
              var _el$3 = _$createElement36("text");
              _$insertNode19(_el$3, _$createTextNode17(`No matching subagents`));
              _$effect31((_$p) => _$setProp32(_el$3, "fg", props.api.theme.current.textMuted, _$p));
              return _el$3;
            }
          }), null);
          _$insert31(_el$, _$createComponent46(SubagentList, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            get controller() {
              return props.controller;
            },
            get navigationSection() {
              return navigationSection();
            },
            get ids() {
              return model.ids();
            },
            get visible() {
              return model.visibility.visible();
            },
            itemById: (id) => model.byId().get(id),
            get now() {
              return model.now();
            },
            get density() {
              return props.preferences.rowDensity?.() ?? "compact";
            }
          }), null);
          _$insert31(_el$, _$createComponent46(ListVisibilityControl, {
            get api() {
              return props.api;
            },
            get interaction() {
              return props.interaction;
            },
            section: "subagents",
            get navigationSection() {
              return navigationSection();
            },
            get row() {
              return 10 + model.visibility.visible().length;
            },
            get visibility() {
              return model.visibility;
            }
          }), null);
          return _el$;
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/todo-section.tsx
import { effect as _$effect36 } from "@opentui/solid";
import { createTextNode as _$createTextNode20 } from "@opentui/solid";
import { insertNode as _$insertNode23 } from "@opentui/solid";
import { insert as _$insert36 } from "@opentui/solid";
import { setProp as _$setProp37 } from "@opentui/solid";
import { createElement as _$createElement41 } from "@opentui/solid";
import { createComponent as _$createComponent51 } from "@opentui/solid";
import { memo as _$memo34 } from "@opentui/solid";
import { Show as Show30, createEffect as createEffect9, createMemo as createMemo15, createSignal as createSignal23, onCleanup as onCleanup15, untrack as untrack9 } from "solid-js";

// src/entities/todo/model/todo-controller.ts
import { createSignal as createSignal21 } from "solid-js";
// src/entities/todo/model/compat-todo-controller.ts
import { createSignal as createSignal22 } from "solid-js";
// src/entities/todo/model/view.ts
function buildTodoView(todos, mode) {
  const active = [
    ...todos.filter((item) => item.status === "in_progress"),
    ...todos.filter((item) => item.status === "pending")
  ];
  const completed = todos.filter((item) => item.status === "completed");
  const cancelled = todos.filter((item) => item.status === "cancelled");
  const other = todos.filter((item) => !["in_progress", "pending", "completed", "cancelled"].includes(item.status));
  const groups = [
    { title: "Active", items: mode === "finished" ? [] : active },
    { title: "Completed", items: mode === "active" ? [] : completed },
    { title: "Cancelled", items: mode === "active" ? [] : cancelled },
    { title: "Other", items: mode === "all" ? other : [] }
  ].filter((group) => group.items.length);
  return {
    groups,
    rows: groups.flatMap((group) => group.items.map((item) => ({ item, group: group.title }))),
    counts: {
      all: todos.length,
      active: active.length,
      finished: completed.length + cancelled.length,
      completed: completed.length
    }
  };
}
// src/pages/session-sidebar/ui/todo-section.tsx
import { hostCapabilityUnavailable } from "./tui.js";
import { useIcons as useIcons25 } from "./tui.js";

// src/pages/session-sidebar/ui/native-todo-notice.tsx
import { effect as _$effect32 } from "@opentui/solid";
import { createComponent as _$createComponent47 } from "@opentui/solid";
import { memo as _$memo31 } from "@opentui/solid";
import { createTextNode as _$createTextNode18 } from "@opentui/solid";
import { insertNode as _$insertNode20 } from "@opentui/solid";
import { insert as _$insert32 } from "@opentui/solid";
import { setProp as _$setProp33 } from "@opentui/solid";
import { createElement as _$createElement37 } from "@opentui/solid";
import { Show as Show26 } from "solid-js";
import { useIcons as useIcons23 } from "./tui.js";
function NativeTodoNotice(props) {
  const icons = useIcons23();
  const state = () => props.setup?.state(props.sessionID);
  const failed = () => state()?.status === "error";
  const disabled = () => state()?.enabled === false;
  const message = () => {
    if (state()?.configurationUnavailable)
      return state()?.configurationUnavailable;
    if (failed())
      return state()?.error;
    if (state()?.status === "loading" && state()?.enabled === undefined)
      return "Checking native Todo configuration\u2026";
    if (disabled())
      return state()?.enableUnavailable ? `Native OpenCode Todo is disabled. ${state()?.enableUnavailable}` : "Native OpenCode Todo is disabled. Enable it to let the built-in todowrite tool manage tasks.";
    return "Native OpenCode Todo. Edit tasks through chat and todowrite.";
  };
  return (() => {
    var _el$ = _$createElement37("box"), _el$2 = _$createElement37("text"), _el$3 = _$createTextNode18(` `);
    _$insertNode20(_el$, _el$2);
    _$insertNode20(_el$2, _el$3);
    _$setProp33(_el$2, "wrapMode", "word");
    _$insert32(_el$2, () => icons.icon("info"), _el$3);
    _$insert32(_el$2, message, null);
    _$insert32(_el$, _$createComponent47(Show26, {
      get when() {
        return _$memo31(() => !!props.setup)() && (failed() || disabled() && !state()?.enableUnavailable);
      },
      get children() {
        return _$createComponent47(SectionTab, {
          get api() {
            return props.api;
          },
          get interaction() {
            return props.interaction;
          },
          id: "opencode-mcp-deck.todo.setup",
          get position() {
            return {
              section: props.navigationSection,
              row: 2,
              column: 0
            };
          },
          get label() {
            return failed() ? "Retry Todo configuration" : "Enable Todo\u2026";
          },
          selected: false,
          get disabled() {
            return state()?.status === "saving";
          },
          onActivate: () => failed() ? void props.setup?.refresh(props.sessionID) : props.setup?.configure(props.sessionID)
        });
      }
    }), null);
    _$effect32((_$p) => _$setProp33(_el$2, "fg", failed() ? props.api.theme.current.warning : props.api.theme.current.textMuted, _$p));
    return _el$;
  })();
}

// src/pages/session-sidebar/ui/todo-contents.tsx
import { memo as _$memo33 } from "@opentui/solid";
import { effect as _$effect34 } from "@opentui/solid";
import { insertNode as _$insertNode22 } from "@opentui/solid";
import { insert as _$insert34 } from "@opentui/solid";
import { createComponent as _$createComponent49 } from "@opentui/solid";
import { setProp as _$setProp35 } from "@opentui/solid";
import { createElement as _$createElement39 } from "@opentui/solid";
import { For as For11, Show as Show28 } from "solid-js";

// src/pages/session-sidebar/ui/todo-row.tsx
import { createComponent as _$createComponent48 } from "@opentui/solid";
import { effect as _$effect33 } from "@opentui/solid";
import { createTextNode as _$createTextNode19 } from "@opentui/solid";
import { insertNode as _$insertNode21 } from "@opentui/solid";
import { memo as _$memo32 } from "@opentui/solid";
import { insert as _$insert33 } from "@opentui/solid";
import { setProp as _$setProp34 } from "@opentui/solid";
import { createElement as _$createElement38 } from "@opentui/solid";
import { TextAttributes as TextAttributes4 } from "@opentui/core";
import { Show as Show27 } from "solid-js";
import { useIcons as useIcons24 } from "./tui.js";
function TodoRow(props) {
  const {
    api
  } = useSidebarList();
  const icons = useIcons24();
  const theme = () => api.theme.current;
  const done = () => props.item.status === "completed";
  const active = () => props.item.status === "in_progress";
  const cancelled = () => props.item.status === "cancelled";
  const priorityLabel = () => {
    if (props.item.priority === "high")
      return icons.icon("up");
    if (props.item.priority === "medium")
      return icons.icon("priorityMedium");
    if (props.item.priority === "low")
      return icons.icon("down");
    return icons.icon("help");
  };
  const priorityColor = () => {
    if (props.item.priority === "high")
      return theme().error;
    if (props.item.priority === "medium")
      return theme().warning;
    return theme().info;
  };
  return (() => {
    var _el$ = _$createElement38("box"), _el$2 = _$createElement38("text"), _el$3 = _$createElement38("text");
    _$insertNode21(_el$, _el$2);
    _$insertNode21(_el$, _el$3);
    _$setProp34(_el$, "flexDirection", "row");
    _$setProp34(_el$, "gap", 1);
    _$setProp34(_el$, "paddingLeft", 2);
    _$setProp34(_el$2, "flexShrink", 0);
    _$insert33(_el$2, () => icons.icon(done() ? "done" : active() ? "busy" : cancelled() ? "close" : "idle"));
    _$setProp34(_el$3, "flexGrow", 1);
    _$setProp34(_el$3, "wrapMode", "word");
    _$insert33(_el$3, () => props.item.content);
    _$insert33(_el$, _$createComponent48(Show27, {
      get when() {
        return props.item.priority === "high" || props.item.priority === "medium" || props.item.priority === "low";
      },
      get children() {
        var _el$4 = _$createElement38("text"), _el$5 = _$createElement38("b"), _el$6 = _$createTextNode19(` `);
        _$insertNode21(_el$4, _el$5);
        _$setProp34(_el$4, "width", 2);
        _$setProp34(_el$4, "flexShrink", 0);
        _$insertNode21(_el$5, _el$6);
        _$insert33(_el$5, priorityLabel, null);
        _$effect33((_$p) => _$setProp34(_el$4, "fg", priorityColor(), _$p));
        return _el$4;
      }
    }), null);
    _$effect33((_p$) => {
      var _v$ = active() ? theme().warning : done() ? theme().success : cancelled() ? theme().error : theme().textMuted, _v$2 = active() ? theme().primary : theme().textMuted, _v$3 = done() ? TextAttributes4.STRIKETHROUGH : active() ? TextAttributes4.BOLD : undefined;
      _v$ !== _p$.e && (_p$.e = _$setProp34(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp34(_el$3, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp34(_el$3, "attributes", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}

// src/pages/session-sidebar/ui/todo-contents.tsx
function TodoContents(props) {
  const navigationSection = () => props.navigationSection ?? 1;
  const tabsRow = () => (props.managed ? 3 : 2) + (props.navigationOffset ?? 0);
  return (() => {
    var _el$ = _$createElement39("box"), _el$2 = _$createElement39("box");
    _$insertNode22(_el$, _el$2);
    _$setProp35(_el$, "gap", 1);
    _$setProp35(_el$2, "flexDirection", "row");
    _$setProp35(_el$2, "flexWrap", "wrap");
    _$insert34(_el$2, _$createComponent49(For11, {
      each: ["all", "active", "finished"],
      children: (value, index) => _$createComponent49(SectionTab, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.todo.filter.${value}`,
        get position() {
          return {
            section: navigationSection(),
            row: tabsRow(),
            column: index()
          };
        },
        get label() {
          return value[0].toUpperCase() + value.slice(1);
        },
        get count() {
          return props.view.counts[value];
        },
        get selected() {
          return props.mode === value;
        },
        onActivate: () => props.setMode(value)
      })
    }));
    _$insert34(_el$, _$createComponent49(Show28, {
      get when() {
        return props.view.rows.length > 0;
      },
      get fallback() {
        return _$createComponent49(EmptyTodo, {
          get api() {
            return props.api;
          },
          get mode() {
            return props.mode;
          }
        });
      },
      get children() {
        return _$createComponent49(SidebarRowList, {
          get api() {
            return props.api;
          },
          get interaction() {
            return props.interaction;
          },
          get density() {
            return props.density;
          },
          get children() {
            return _$createComponent49(For11, {
              get each() {
                return props.visibility.visible();
              },
              children: (row, index) => {
                const startsGroup = () => index() === 0 || props.visibility.visible()[index() - 1].group !== row.group;
                return (() => {
                  var _el$3 = _$createElement39("box");
                  _$insert34(_el$3, _$createComponent49(Show28, {
                    get when() {
                      return startsGroup();
                    },
                    get children() {
                      var _el$4 = _$createElement39("text"), _el$5 = _$createElement39("b");
                      _$insertNode22(_el$4, _el$5);
                      _$insert34(_el$5, () => row.group);
                      _$effect34((_$p) => _$setProp35(_el$4, "fg", props.api.theme.current.textMuted, _$p));
                      return _el$4;
                    }
                  }), null);
                  _$insert34(_el$3, _$createComponent49(TodoRow, {
                    get item() {
                      return row.item;
                    }
                  }), null);
                  _$effect34((_$p) => _$setProp35(_el$3, "marginTop", index() > 0 && startsGroup() ? 1 : 0, _$p));
                  return _el$3;
                })();
              }
            });
          }
        });
      }
    }), null);
    _$insert34(_el$, _$createComponent49(ListVisibilityControl, {
      get api() {
        return props.api;
      },
      get interaction() {
        return props.interaction;
      },
      section: "todo",
      get navigationSection() {
        return navigationSection();
      },
      get row() {
        return tabsRow() + 1;
      },
      get visibility() {
        return props.visibility;
      }
    }), null);
    return _el$;
  })();
}
function EmptyTodo(props) {
  return (() => {
    var _el$6 = _$createElement39("text");
    _$insert34(_el$6, () => props.mode === "active" ? "No active tasks" : "No finished tasks");
    _$effect34((_$p) => _$setProp35(_el$6, "fg", props.api.theme.current.textMuted, _$p));
    return _el$6;
  })();
}

// src/pages/session-sidebar/ui/todo-guidance-control.tsx
import { effect as _$effect35 } from "@opentui/solid";
import { setProp as _$setProp36 } from "@opentui/solid";
import { insert as _$insert35 } from "@opentui/solid";
import { createComponent as _$createComponent50 } from "@opentui/solid";
import { createElement as _$createElement40 } from "@opentui/solid";
import { Show as Show29 } from "solid-js";
function TodoGuidanceControl(props) {
  const state = () => props.controller.guidance(props.sessionID);
  return _$createComponent50(Show29, {
    get when() {
      return state().available;
    },
    get children() {
      var _el$ = _$createElement40("box");
      _$insert35(_el$, _$createComponent50(SectionTab, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        id: `${PLUGIN_ID}.todo.guidance`,
        get position() {
          return {
            section: props.navigationSection,
            row: 2,
            column: 0
          };
        },
        get label() {
          return `Todo instructions: ${state().enabled ? "On" : "Off"}`;
        },
        get selected() {
          return state().enabled;
        },
        get disabled() {
          return state().saving;
        },
        onActivate: () => void props.controller.setGuidance(props.sessionID, !state().enabled)
      }), null);
      _$insert35(_el$, _$createComponent50(Show29, {
        get when() {
          return state().error;
        },
        children: (message) => (() => {
          var _el$2 = _$createElement40("text");
          _$setProp36(_el$2, "wrapMode", "word");
          _$insert35(_el$2, message);
          _$effect35((_$p) => _$setProp36(_el$2, "fg", props.api.theme.current.error, _$p));
          return _el$2;
        })()
      }), null);
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/todo-section.tsx
function TodoSection(props) {
  const list = createMemo15(() => props.controller.list(props.sessionID));
  const icons = useIcons25();
  const unavailable = () => hostCapabilityUnavailable(props.api, "todo");
  const managed = () => ("guidance" in props.controller) ? props.controller : undefined;
  const native = () => ("source" in props.controller) && props.controller.source === "native";
  const setup = () => ("setup" in props.controller) ? props.controller.setup : undefined;
  const setupState = () => setup()?.state(props.sessionID);
  const [mode, setMode] = createSignal23("all");
  const targetKey = createMemo15(() => props.controller.target?.(props.sessionID).key ?? props.sessionID);
  createEffect9(() => {
    targetKey();
    setMode("all");
  });
  const view = createMemo15(() => buildTodoView(list(), mode()));
  const visibility = createListVisibility({
    items: () => view().rows,
    limit: () => props.preferences.sectionItemLimit?.("todo") ?? 0,
    resetKey: () => JSON.stringify([targetKey(), mode()])
  });
  const state = createMemo15(() => props.controller.state(props.sessionID));
  createEffect9(() => {
    const sessionID = props.sessionID;
    targetKey();
    if (unavailable())
      return;
    const deactivate = untrack9(() => props.controller.activate?.(sessionID) ?? (() => {}));
    onCleanup15(deactivate);
    untrack9(() => void props.controller.refresh(sessionID).catch(() => {}));
    untrack9(() => void setup()?.refresh(sessionID).catch(() => {}));
  });
  const navigationSection = () => props.navigationSection ?? 1;
  return _$createComponent51(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.todo`,
    get navigationSection() {
      return navigationSection();
    },
    title: "TODO",
    section: "todo",
    get summary() {
      return _$memo34(() => !!(unavailable() || managed()?.missing(props.sessionID)))() ? "\u2014" : `${view().counts.completed}/${list().length}`;
    },
    get headerAction() {
      return native() && !unavailable() ? {
        id: `${PLUGIN_ID}.todo.refresh`,
        label: () => `${icons.icon("retry")} Refresh`,
        disabled: () => state().status === "loading" || state().status === "refreshing",
        onActivate: () => {
          props.controller.refresh(props.sessionID).catch(() => {});
          setup()?.refresh(props.sessionID).catch(() => {});
        }
      } : undefined;
    },
    get open() {
      return props.preferences.expanded().todo;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("todo"),
    get children() {
      return _$createComponent51(Show30, {
        get when() {
          return unavailable();
        },
        get fallback() {
          return (() => {
            var _el$ = _$createElement41("box");
            _$setProp37(_el$, "gap", 1);
            _$insert36(_el$, _$createComponent51(Show30, {
              get when() {
                return native();
              },
              get children() {
                return _$createComponent51(NativeTodoNotice, {
                  get api() {
                    return props.api;
                  },
                  get setup() {
                    return setup();
                  },
                  get sessionID() {
                    return props.sessionID;
                  },
                  get interaction() {
                    return props.interaction;
                  },
                  get navigationSection() {
                    return navigationSection();
                  }
                });
              }
            }), null);
            _$insert36(_el$, _$createComponent51(Show30, {
              get when() {
                return managed()?.guidance(props.sessionID).available;
              },
              get children() {
                return _$createComponent51(TodoGuidanceControl, {
                  get api() {
                    return props.api;
                  },
                  get controller() {
                    return managed();
                  },
                  get sessionID() {
                    return props.sessionID;
                  },
                  get interaction() {
                    return props.interaction;
                  },
                  get navigationSection() {
                    return navigationSection();
                  }
                });
              }
            }), null);
            _$insert36(_el$, _$createComponent51(Show30, {
              get when() {
                return managed()?.missing(props.sessionID);
              },
              get fallback() {
                return _$createComponent51(SectionRequestBody, {
                  get api() {
                    return props.api;
                  },
                  get interaction() {
                    return props.interaction;
                  },
                  id: `${PLUGIN_ID}.retry.todo`,
                  get position() {
                    return {
                      section: navigationSection(),
                      row: 1,
                      column: 0
                    };
                  },
                  get state() {
                    return state();
                  },
                  get hasItems() {
                    return list().length > 0;
                  },
                  empty: "No tasks yet",
                  loading: "Loading tasks\u2026",
                  onRetry: () => void props.controller.retry(props.sessionID).catch(() => {}),
                  get children() {
                    return _$createComponent51(TodoContents, {
                      get api() {
                        return props.api;
                      },
                      get interaction() {
                        return props.interaction;
                      },
                      get navigationSection() {
                        return props.navigationSection;
                      },
                      get mode() {
                        return mode();
                      },
                      setMode,
                      get view() {
                        return view();
                      },
                      visibility,
                      get density() {
                        return props.preferences.rowDensity?.() ?? "compact";
                      },
                      get managed() {
                        return Boolean(managed());
                      },
                      get navigationOffset() {
                        return setupState()?.enabled === false || setupState()?.status === "error" ? 1 : 0;
                      }
                    });
                  }
                });
              },
              get children() {
                var _el$2 = _$createElement41("text"), _el$3 = _$createTextNode20(` MCP Deck Todo needs a separate OpenCode 2 server plugin. See the README setup steps and restart OpenCode.`);
                _$insertNode23(_el$2, _el$3);
                _$setProp37(_el$2, "wrapMode", "word");
                _$insert36(_el$2, () => icons.icon("info"), _el$3);
                _$effect36((_$p) => _$setProp37(_el$2, "fg", props.api.theme.current.textMuted, _$p));
                return _el$2;
              }
            }), null);
            return _el$;
          })();
        },
        children: (message) => (() => {
          var _el$4 = _$createElement41("text"), _el$5 = _$createTextNode20(` `);
          _$insertNode23(_el$4, _el$5);
          _$setProp37(_el$4, "wrapMode", "word");
          _$insert36(_el$4, () => icons.icon("info"), _el$5);
          _$insert36(_el$4, message, null);
          _$effect36((_$p) => _$setProp37(_el$4, "fg", props.api.theme.current.textMuted, _$p));
          return _el$4;
        })()
      });
    }
  });
}

// src/pages/session-sidebar/ui/sidebar-content.tsx
function SidebarContent(props) {
  const sections = props.preferences.sections;
  const visibleSections = createMemo16(() => props.preferences.sectionOrder().filter((section) => sections()[section] && supportsSidebarSection2(props.api, section) && (section !== "code_mode" || props.preferences.codeModePlacement() === "section")));
  onCleanup16(() => props.interaction.setContentRoot(undefined));
  return _$createComponent52(ToolbarProvider, {
    get api() {
      return props.api;
    },
    get preferences() {
      return props.preferences;
    },
    get skills() {
      return props.skills;
    },
    get children() {
      var _el$ = _$createElement42("box");
      _$use4((node) => props.interaction.setContentRoot(node), _el$);
      _$setProp38(_el$, "id", `${PLUGIN_ID}.root`);
      _$setProp38(_el$, "focusable", true);
      _$setProp38(_el$, "gap", 1);
      _$setProp38(_el$, "onKeyDown", (event) => {
        if (event.name !== "escape" || event.defaultPrevented)
          return;
        event.preventDefault();
        event.stopPropagation();
        props.interaction.leave();
      });
      _$insert37(_el$, _$createComponent52(SidebarToolbar, props), null);
      _$insert37(_el$, _$createComponent52(For12, {
        get each() {
          return visibleSections();
        },
        children: (section, index) => _$createComponent52(SectionBoundary, {
          get api() {
            return props.api;
          },
          get divided() {
            return index() < visibleSections().length - 1;
          },
          get children() {
            return _$createComponent52(Switch, {
              get children() {
                return [_$createComponent52(Match, {
                  when: section === "limits",
                  get children() {
                    return props.limitsSection(index() + 1);
                  }
                }), _$createComponent52(Match, {
                  when: section === "todo",
                  get children() {
                    return _$createComponent52(TodoSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      },
                      get controller() {
                        return props.todo;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "subagents",
                  get children() {
                    return _$createComponent52(SubagentSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      },
                      get controller() {
                        return props.subagents;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "skills",
                  get children() {
                    return _$createComponent52(SkillsSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      },
                      get controller() {
                        return props.skills;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "quick_actions",
                  get children() {
                    return _$createComponent52(QuickActionsSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "lsp",
                  get children() {
                    return _$createComponent52(LspSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "mcp",
                  get children() {
                    return _$createComponent52(McpSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      },
                      get controller() {
                        return props.mcp;
                      }
                    }));
                  }
                }), _$createComponent52(Match, {
                  when: section === "code_mode",
                  get children() {
                    return _$createComponent52(CodeModeSection, _$mergeProps8(props, {
                      get navigationSection() {
                        return index() + 1;
                      }
                    }));
                  }
                })];
              }
            });
          }
        })
      }), null);
      _$effect37((_p$) => {
        var _v$ = props.interaction.syncFocus, _v$2 = props.interaction.syncFocus;
        _v$ !== _p$.e && (_p$.e = _$setProp38(_el$, "on:focused", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = _$setProp38(_el$, "on:blurred", _v$2, _p$.t));
        return _p$;
      }, {
        e: undefined,
        t: undefined
      });
      return _el$;
    }
  });
}
// src/pages/session-sidebar/ui/sidebar-persistence.tsx
import { createElement as _$createElement43 } from "@opentui/solid";
import { createEffect as createEffect10, createMemo as createMemo17, onCleanup as onCleanup17, untrack as untrack10 } from "solid-js";
// src/pages/session-sidebar/ui/sidebar-title.tsx
import { memo as _$memo35 } from "@opentui/solid";
import { createComponent as _$createComponent53 } from "@opentui/solid";
import { effect as _$effect38 } from "@opentui/solid";
import { insertNode as _$insertNode24 } from "@opentui/solid";
import { insert as _$insert38 } from "@opentui/solid";
import { setProp as _$setProp39 } from "@opentui/solid";
import { use as _$use5 } from "@opentui/solid";
import { createElement as _$createElement44 } from "@opentui/solid";
import { Show as Show31, createMemo as createMemo18, onCleanup as onCleanup18 } from "solid-js";
import { IconControl as IconControl6, useIcons as useIcons26 } from "./tui.js";
// src/pages/session-sidebar/ui/code-mode-run-content.tsx
import { createTextNode as _$createTextNode21 } from "@opentui/solid";
import { insertNode as _$insertNode25 } from "@opentui/solid";
import { insert as _$insert39 } from "@opentui/solid";
import { setProp as _$setProp40 } from "@opentui/solid";
import { createElement as _$createElement45 } from "@opentui/solid";
import { memo as _$memo36 } from "@opentui/solid";
import { mergeProps as _$mergeProps9 } from "@opentui/solid";
import { createComponent as _$createComponent54 } from "@opentui/solid";
import { createMemo as createMemo19 } from "solid-js";
import { useDialogs as useDialogs7, useIcons as useIcons27 } from "./tui.js";
function CodeModeRunContent(props) {
  const model = useCodeModeTui();
  const icons = useIcons27();
  const dialogs = useDialogs7(props.api);
  const run = () => model.runs().find((entry) => entry.id === props.id);
  const references = createMemo19(() => executeCodeReferences(run().input));
  const duration = () => {
    const value = executeDuration(run(), model.now());
    return value === "Duration unavailable" ? "time ?" : value;
  };
  function open() {
    const saved = run();
    dialogs.open(() => _$createComponent54(ExecuteDetails, {
      get api() {
        return props.api;
      },
      run: () => model.runs().find((entry) => entry.id === props.id) ?? saved,
      get now() {
        return model.now;
      }
    }), "large");
  }
  return _$createComponent54(CodeModeAction, _$mergeProps9(props, {
    get id() {
      return `mcpDeck.execute.${props.id}`;
    },
    activate: open,
    render: (foreground, focused) => [_$createComponent54(ExecuteReferences, {
      get api() {
        return props.api;
      },
      get references() {
        return references();
      },
      limit: 2,
      get showOrigin() {
        return references().items.length > 0;
      },
      foreground,
      get muted() {
        return focused ? foreground : props.api.theme.current.textMuted;
      }
    }), (() => {
      var _el$ = _$createElement45("box"), _el$2 = _$createElement45("text"), _el$3 = _$createTextNode21(` `), _el$4 = _$createElement45("text");
      _$insertNode25(_el$, _el$2);
      _$insertNode25(_el$, _el$4);
      _$setProp40(_el$, "flexDirection", "row");
      _$setProp40(_el$, "justifyContent", "space-between");
      _$setProp40(_el$, "gap", 1);
      _$setProp40(_el$, "height", 1);
      _$insertNode25(_el$2, _el$3);
      _$setProp40(_el$2, "height", 1);
      _$setProp40(_el$2, "flexGrow", 1);
      _$setProp40(_el$2, "minWidth", 0);
      _$setProp40(_el$2, "wrapMode", "none");
      _$setProp40(_el$2, "truncate", true);
      _$setProp40(_el$2, "fg", foreground);
      _$insert39(_el$2, () => icons.icon(run().status === "error" ? "error" : run().status === "completed" ? "checked" : "pending"), _el$3);
      _$insert39(_el$2, () => run().status, null);
      _$setProp40(_el$4, "height", 1);
      _$setProp40(_el$4, "flexShrink", 0);
      _$setProp40(_el$4, "wrapMode", "none");
      _$setProp40(_el$4, "fg", foreground);
      _$insert39(_el$4, duration);
      return _el$;
    })()]
  }));
}
// src/code-mode.tsx
function CodeModeActivity2(props) {
  return _$createComponent55(CodeModeRunView.Provider, {
    value: CodeModeRunContent,
    get children() {
      return _$createComponent55(CodeModeActivity, props);
    }
  });
}
var noop = () => {};
var servers = new WeakMap;
var nextServer = {
  value: 0
};
function sessionKey(client, sessionID, directory) {
  if (!servers.has(client))
    servers.set(client, ++nextServer.value);
  return `${servers.get(client)}:${sessionID}:${directory}`;
}
function CodeModeSession(props) {
  const abort = new AbortController;
  const cleanups = [];
  const target = untrack11(() => ({
    key: sessionKey(props.hostContext?.client ?? props.api, props.sessionID, props.api.state.path.directory),
    sessionID: props.sessionID,
    directory: props.api.state.path.directory
  }));
  const host = untrack11(() => props.hostContext);
  const source = host ? createNativeCodeModeSource(target, () => {
    const client = host.client;
    const data = host.data;
    return {
      client,
      data,
      current: () => !abort.signal.aborted && sessionKey(props.hostContext?.client ?? props.api, props.sessionID, props.api.state.path.directory) === target.key && props.hostContext === host && host.client === client && host.data === data && props.sessionID === target.sessionID && props.api.state.path.directory === target.directory
    };
  }) : {
    supported: false,
    reason: "This host does not expose the audited Code Mode API. Connection controls are unchanged.",
    current: () => !abort.signal.aborted,
    runs: () => [],
    refresh: async () => {},
    entries: async () => [],
    read: async () => {
      throw new Error("Routing unavailable");
    },
    write: async () => {
      throw new Error("Routing unavailable");
    },
    subscribe: () => noop
  };
  const model = createCodeModeController(source, target, {
    signal: abort.signal,
    onDispose: (cleanup) => {
      cleanups.push(cleanup);
    }
  });
  onCleanup19(() => {
    abort.abort();
    for (const cleanup of cleanups)
      cleanup();
  });
  return _$createComponent55(TuiCodeModeContext.Provider, {
    value: model,
    get children() {
      return _$createComponent55(CodeModeRunView.Provider, {
        value: CodeModeRunContent,
        get children() {
          return _$createComponent55(SidebarContent, props);
        }
      });
    }
  });
}
function CodeModeSidebar(props) {
  return _$createComponent55(Show32, {
    keyed: true,
    get when() {
      return sessionKey(props.hostContext?.client ?? props.api, props.sessionID, props.api.state.path.directory);
    },
    children: (_key) => _$createComponent55(CodeModeSession, props)
  });
}
export {
  CodeModeActivity2 as CodeModeActivity,
  CodeModeSidebar,
  ExecuteDetails,
  TuiCodeModeContext,
  createCodeModeController
};
