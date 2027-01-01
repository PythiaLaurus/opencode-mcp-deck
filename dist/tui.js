// @bun
// src/app/mcp-only-tui.tsx
import { insert as _$insert24 } from "@opentui/solid";
import { createComponent as _$createComponent36 } from "@opentui/solid";
import { effect as _$effect24 } from "@opentui/solid";
import { createTextNode as _$createTextNode13 } from "@opentui/solid";
import { insertNode as _$insertNode14 } from "@opentui/solid";
import { setProp as _$setProp24 } from "@opentui/solid";
import { use as _$use6 } from "@opentui/solid";
import { createElement as _$createElement27 } from "@opentui/solid";
import { onCleanup as onCleanup10 } from "solid-js";

// src/shared/config/contracts.ts
function normalizeWorktreePath(path) {
  const slashes = path.replaceAll("\\", "/");
  let end = slashes.length;
  while (end > 1 && slashes[end - 1] === "/")
    end--;
  return slashes.slice(0, end);
}
function isDriveRoot(path) {
  return /^[A-Za-z]:\/?$/u.test(path);
}
function isWithinWorktree(directory, worktree) {
  let dir = normalizeWorktreePath(directory);
  let root = normalizeWorktreePath(worktree);
  if (/^[A-Za-z]:/u.test(dir) && /^[A-Za-z]:/u.test(root)) {
    dir = dir.toLowerCase();
    root = root.toLowerCase();
  }
  if (dir === root)
    return true;
  if (!root || root === "/" || isDriveRoot(root))
    return false;
  if (dir.length <= root.length)
    return false;
  return dir.startsWith(root) && dir[root.length] === "/";
}
function preferencesScope(path) {
  if (path.directory && path.worktree)
    return isWithinWorktree(path.directory, path.worktree) ? path.worktree : path.directory;
  return path.directory || path.worktree || "global";
}
var DEFAULT_SECTION_EXPANSION = {
  mcp: false
};
function mcpValue(value) {
  return value && typeof value === "object" && "mcp" in value ? value.mcp : undefined;
}
function parseSectionLayout(value) {
  if (!value || typeof value !== "object" || !("expanded" in value))
    return;
  const mcp = mcpValue(value.expanded);
  return typeof mcp === "boolean" ? { expanded: { mcp } } : undefined;
}
function parseSectionItemLimits(value) {
  const mcp = mcpValue(value);
  return typeof mcp === "number" && Number.isSafeInteger(mcp) && mcp >= 0 ? { mcp } : {};
}
// src/shared/config/plugin-config.ts
function pluginConfig(options) {
  const iconStyle = options?.icon_style === "nerd" || options?.icon_style === "text" ? options.icon_style : options?.lsp_icon_style;
  return {
    focusKey: typeof options?.focus_key === "string" && options.focus_key.trim() ? options.focus_key.trim() : "ctrl+shift+f",
    persistMcp: options?.persist_mcp !== false,
    cornerFont: options?.corner_font !== false,
    iconStyle: iconStyle === "text" ? "text" : "nerd",
    rowDensity: options?.row_density === "comfortable" ? "comfortable" : "compact",
    sectionItemLimits: parseSectionItemLimits(options?.section_item_limits)
  };
}
// src/shared/config/plugin-identity.ts
var PLUGIN_ID = "opencode-mcp-deck";
var SERVER_PLUGIN_ID = "opencode-mcp-deck.todo-server";
var FOCUS_COMMAND = `${PLUGIN_ID}.focus`;

// src/shared/config/index.ts
var PROJECT_SETTINGS_FILE = ".opencode/mcp-deck.json";
var USER_SETTINGS_DIRECTORY = ".opencode-mcp-deck";
var USER_SETTINGS_FILENAME = "settings.json";

// src/shared/lib/location/model.ts
function locationTargetKey(directory, workspace) {
  return JSON.stringify([directory, workspace ?? null]);
}
function currentLocation(api) {
  const route = api.route.current;
  const params = "params" in route ? route.params : undefined;
  const sessionID = typeof params?.sessionID === "string" ? params.sessionID : undefined;
  const session = sessionID ? api.state.session.get(sessionID) : undefined;
  const directory = session?.directory ?? api.state.path.directory;
  const workspace = session?.workspaceID;
  return {
    key: locationTargetKey(directory, workspace),
    routing: { directory, ...workspace && { workspace } }
  };
}
// src/entities/mcp/model/mcp-controller.ts
import { createSignal as createSignal2 } from "solid-js";

// src/shared/lib/preset-preview/model.ts
function mcpToggleAction(status) {
  if (status === "disabled")
    return "connect";
  if (status === "connected" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" || status === "pending")
    return "disconnect";
  return;
}
function mcpPresetPreview(items, states) {
  const byName = new Map(items.map((item) => [item.name, item]));
  const names = [...new Set([...Object.keys(states), ...byName.keys()])].sort((a, b) => a.localeCompare(b));
  const rows = names.map((name) => {
    const item = byName.get(name);
    const desired = Object.hasOwn(states, name) ? states[name] : undefined;
    const action = item && mcpToggleAction(item.status);
    let change = "unchanged";
    if (desired && !item)
      change = "missing";
    else if (desired && !action)
      change = "unavailable";
    else if (desired === "enabled" && action === "connect" || desired === "disabled" && action === "disconnect") {
      change = action;
    }
    return { name, status: item?.status, desired, change };
  });
  const changes = rows.flatMap((row) => row.change === "connect" || row.change === "disconnect" ? [{ name: row.name, action: row.change }] : []);
  return { rows, changes };
}
// src/shared/lib/request-state/model.ts
import { createSignal } from "solid-js";
var idle = { status: "idle" };
function isAbortError(cause) {
  return typeof DOMException !== "undefined" && cause instanceof DOMException && cause.name === "AbortError" || cause instanceof Error && cause.name === "AbortError" || typeof cause === "object" && cause !== null && "name" in cause && cause.name === "AbortError";
}
var NON_RETRYABLE_ERROR_TAGS = new Set([
  "InvalidRequestError",
  "LocationNotFoundError",
  "UnauthorizedError",
  "ForbiddenError",
  "RpcError",
  "SchemaError"
]);
function errorStatus(value) {
  if (typeof value.status === "number")
    return value.status;
  if (typeof value.response?.status === "number")
    return value.response.status;
  const nested = typeof value.cause === "object" && value.cause !== null && "status" in value.cause ? value.cause.status : undefined;
  return typeof nested === "number" ? nested : undefined;
}
function isRetryableError(cause) {
  if (isAbortError(cause))
    return false;
  if (typeof cause !== "object" || cause === null)
    return true;
  const value = cause;
  const status = errorStatus(value);
  if (typeof status === "number")
    return status === 408 || status === 425 || status === 429 || status >= 500;
  if (typeof value._tag === "string" && NON_RETRYABLE_ERROR_TAGS.has(value._tag))
    return false;
  if (typeof value.name === "string" && NON_RETRYABLE_ERROR_TAGS.has(value.name))
    return false;
  return true;
}
function requestError(cause, operation, target) {
  return {
    operation,
    target,
    message: cause instanceof Error ? cause.message : `Failed to ${operation}`,
    retryable: isRetryableError(cause)
  };
}
function createRequestState(lifecycleSignal) {
  const [states, setStates] = createSignal({});
  const active = new Map;
  let sequence = 0;
  let isClosed = Boolean(lifecycleSignal?.aborted);
  function state(target) {
    return states()[target] ?? idle;
  }
  function clearKey(values, target) {
    if (!Object.hasOwn(values, target))
      return values;
    const copy = { ...values };
    delete copy[target];
    return copy;
  }
  function settleAborted(target, lastSuccessfulAt) {
    setStates((values) => lastSuccessfulAt ? { ...values, [target]: { status: "ready", lastSuccessfulAt } } : clearKey(values, target));
  }
  function abort(target) {
    const request = active.get(target);
    if (!request)
      return;
    request.controller.abort();
    active.delete(target);
    if (!isClosed)
      settleAborted(target, state(target).lastSuccessfulAt);
  }
  function abortAll() {
    for (const target of active.keys())
      abort(target);
  }
  function isActive(target) {
    return active.has(target);
  }
  function remove(target) {
    if (active.has(target))
      return false;
    setStates((values) => clearKey(values, target));
    return true;
  }
  function removeMany(targets) {
    const removable = [];
    for (const target of targets)
      if (!active.has(target))
        removable.push(target);
    if (removable.length === 0)
      return;
    setStates((values) => {
      let changed = false;
      for (const target of removable) {
        if (Object.hasOwn(values, target)) {
          changed = true;
          break;
        }
      }
      if (!changed)
        return values;
      const copy = { ...values };
      for (const target of removable)
        delete copy[target];
      return copy;
    });
  }
  function clear() {
    isClosed = true;
    lifecycleSignal?.removeEventListener("abort", clear);
    abortAll();
    setStates({});
  }
  if (!isClosed)
    lifecycleSignal?.addEventListener("abort", clear, { once: true });
  function start(target, operation, hasData, force = false) {
    if (isClosed || lifecycleSignal?.aborted)
      return;
    const previous = active.get(target);
    if (previous && !force)
      return;
    previous?.controller.abort();
    const id = ++sequence;
    const controller = new AbortController;
    const current = state(target);
    active.set(target, { id, controller });
    setStates((values) => ({
      ...values,
      [target]: {
        status: hasData ? "refreshing" : "loading",
        lastSuccessfulAt: current.lastSuccessfulAt
      }
    }));
    function isCurrent() {
      return !isClosed && active.get(target)?.id === id;
    }
    function finish() {
      if (isCurrent())
        active.delete(target);
    }
    return {
      signal: controller.signal,
      isCurrent,
      succeed() {
        if (!isCurrent())
          return;
        setStates((values) => ({
          ...values,
          [target]: { status: "ready", lastSuccessfulAt: Date.now() }
        }));
      },
      fail(cause) {
        if (!isCurrent())
          return;
        if (controller.signal.aborted || isAbortError(cause)) {
          settleAborted(target, current.lastSuccessfulAt);
          return;
        }
        setStates((values) => ({
          ...values,
          [target]: {
            status: "error",
            error: requestError(cause, operation, target),
            lastSuccessfulAt: current.lastSuccessfulAt
          }
        }));
      },
      finish
    };
  }
  return { state, start, abort, abortAll, isActive, remove, removeMany, clear };
}
function wait(delay, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted)
      return reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, delay);
    signal?.addEventListener("abort", abort, { once: true });
  });
}
async function retryBackgroundRefresh(refresh, options = {}) {
  const delays = options.delays ?? [250, 1000];
  for (let attempt = 0;; attempt++) {
    options.signal?.throwIfAborted();
    try {
      return await refresh();
    } catch (error) {
      if (!(options.retryOn ?? isRetryableError)(error) || attempt >= delays.length)
        throw error;
      await (options.wait ?? wait)(delays[attempt], options.signal);
    }
  }
}
// src/entities/mcp/model/status.ts
function mcpToggleAction2(status) {
  if (status === "disabled")
    return "connect";
  if (status === "connected" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" || status === "pending")
    return "disconnect";
  return;
}

// src/entities/mcp/model/grouping.ts
var BUCKET_RANK = { Favorites: 0, Ungrouped: 2 };
function mcpGroupToggleAction(items) {
  if (items.some((item) => mcpToggleAction2(item.status) === "connect"))
    return "connect";
  return items.some((item) => mcpToggleAction2(item.status) === "disconnect") ? "disconnect" : undefined;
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
function unsupportedChange(action) {
  return new Error(`This OpenCode server does not expose MCP ${action}.`);
}
function serverKey(current, name) {
  return JSON.stringify([current.key, name]);
}
var MAX_INACTIVE_TARGETS = 100;
var MAX_INACTIVE_BYTES = 4 * 1024 * 1024;
function omitKeys(values, keys) {
  let changed = false;
  for (const key of keys) {
    if (Object.hasOwn(values, key)) {
      changed = true;
      break;
    }
  }
  if (!changed)
    return values;
  const next = { ...values };
  for (const key of keys)
    delete next[key];
  return next;
}
function estimateSnapshotBytes(items) {
  let bytes = 64;
  for (const item of items) {
    bytes += 96 + (item.name.length + item.status.length + (item.title?.length ?? 0) + (item.error?.length ?? 0)) * 2;
  }
  return bytes;
}
function bulkDescription(operation, action) {
  if (operation.action === "preset")
    return `apply ${operation.preset} MCP preset`;
  if (operation.group)
    return `${action} ${operation.group} MCP group`;
  return `${action} all MCP servers`;
}
function matchingMcpPreset(items, presets) {
  if (items.length === 0)
    return;
  return Object.keys(presets).sort((left, right) => left.localeCompare(right)).find((name) => {
    const states = presets[name];
    return Object.keys(states).length === items.length && items.every((item) => item.status === "connected" && states[item.name] === "enabled" || item.status === "disabled" && states[item.name] === "disabled");
  });
}
function mcpRestoreAction(status, desired) {
  if (desired === "disabled")
    return mcpToggleAction2(status) === "disconnect" ? "disconnect" : undefined;
  if (desired !== "enabled" || status === "connected" || status === "pending")
    return;
  return mcpToggleAction2(status) === "connect" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" ? "connect" : undefined;
}
function createMcpModel(options, persist, preferences) {
  const { source } = options;
  const maxInactiveTargets = options.maxInactiveTargets ?? MAX_INACTIVE_TARGETS;
  const maxInactiveBytes = options.maxInactiveBytes ?? MAX_INACTIVE_BYTES;
  const [snapshots, setSnapshots] = createSignal2({});
  const [mutationCounts, setMutationCounts] = createSignal2({});
  const [bulkStates, setBulkStates] = createSignal2({});
  const [selectedPresets, setSelectedPresets] = createSignal2({});
  const refreshing = new Map;
  const mutations = new Map;
  const mutationRetries = new Map;
  const activeBulk = new Map;
  const bulkRetries = new Map;
  const selectedPresetStates = new Map;
  const targetServerKeys = new Map;
  const recentTargets = new Set;
  const snapshotBytes = new Map;
  const lifecycle = new AbortController;
  let isDisposed = Boolean(options.signal?.aborted);
  if (isDisposed)
    lifecycle.abort(options.signal?.reason);
  const requests = createRequestState(lifecycle.signal);
  const serverRequests = createRequestState(lifecycle.signal);
  let activation = 0;
  let bulkSequence = 0;
  let activeTarget;
  let reconnectController;
  function cancelReconnect(reason) {
    if (!reconnectController)
      return;
    const active = reconnectController;
    reconnectController = undefined;
    active.abort(reason ?? new DOMException("Superseded", "AbortError"));
  }
  function cancelTargetMutations(targetKey) {
    if (!targetKey) {
      for (const pending of mutations.values())
        pending.cancel();
      mutations.clear();
      return;
    }
    const keys = targetServerKeys.get(targetKey);
    if (!keys)
      return;
    for (const key of keys)
      mutations.get(key)?.cancel();
  }
  const canChange = (action, current = target()) => options.supportsChange?.(current, action) !== false;
  const requireChange = (action, current) => {
    if (!canChange(action, current))
      throw unsupportedChange(action);
  };
  function touchTarget(key) {
    if (isDisposed)
      return;
    recentTargets.delete(key);
    recentTargets.add(key);
  }
  function trackServerKey(targetKey, key) {
    if (isDisposed)
      return;
    let keys = targetServerKeys.get(targetKey);
    if (!keys) {
      keys = new Set;
      targetServerKeys.set(targetKey, keys);
    }
    keys.add(key);
  }
  function hasMutationRetry(targetKey) {
    if (mutationRetries.size === 0)
      return false;
    const keys = targetServerKeys.get(targetKey);
    if (!keys)
      return false;
    for (const key of keys)
      if (mutationRetries.has(key))
        return true;
    return false;
  }
  function hasActiveServerRequest(targetKey) {
    const keys = targetServerKeys.get(targetKey);
    if (!keys)
      return false;
    for (const key of keys)
      if (serverRequests.isActive(key))
        return true;
    return false;
  }
  function isProtectedTarget(targetKey) {
    if (targetKey === activeTarget)
      return true;
    if (refreshing.has(targetKey) || requests.isActive(targetKey))
      return true;
    if ((mutationCounts()[targetKey] ?? 0) > 0 || hasActiveServerRequest(targetKey))
      return true;
    if (activeBulk.has(targetKey))
      return true;
    const bulk = bulkStates()[targetKey];
    if (bulk?.status === "running" || bulk?.status === "error")
      return true;
    if ((bulkRetries.get(targetKey)?.length ?? 0) > 0)
      return true;
    return hasMutationRetry(targetKey);
  }
  function dropTargets(keys) {
    if (keys.length === 0)
      return;
    const removeSet = new Set(keys);
    const serverKeys = [];
    for (const key of keys) {
      recentTargets.delete(key);
      snapshotBytes.delete(key);
      selectedPresetStates.delete(key);
      bulkRetries.delete(key);
      const servers = targetServerKeys.get(key);
      if (servers) {
        for (const server of servers) {
          serverKeys.push(server);
          mutationRetries.delete(server);
        }
        targetServerKeys.delete(key);
      }
    }
    requests.removeMany(keys);
    if (serverKeys.length > 0)
      serverRequests.removeMany(serverKeys);
    setSnapshots((values) => omitKeys(values, removeSet));
    setBulkStates((values) => omitKeys(values, removeSet));
    setSelectedPresets((values) => omitKeys(values, removeSet));
  }
  function pruneInactive() {
    if (isDisposed)
      return;
    let inactiveCount = 0;
    let inactiveBytes = 0;
    const candidates = [];
    for (const key of recentTargets) {
      if (isProtectedTarget(key))
        continue;
      inactiveCount += 1;
      inactiveBytes += snapshotBytes.get(key) ?? 0;
      candidates.push(key);
    }
    if (inactiveCount <= maxInactiveTargets && inactiveBytes <= maxInactiveBytes)
      return;
    const evict = [];
    for (const key of candidates) {
      if (inactiveCount <= maxInactiveTargets && inactiveBytes <= maxInactiveBytes)
        break;
      evict.push(key);
      inactiveCount -= 1;
      inactiveBytes -= snapshotBytes.get(key) ?? 0;
    }
    dropTargets(evict);
  }
  function releaseTarget(targetKey) {
    if (isDisposed || isProtectedTarget(targetKey))
      return false;
    dropTargets([targetKey]);
    return true;
  }
  function dispose() {
    if (isDisposed)
      return;
    isDisposed = true;
    options.signal?.removeEventListener("abort", dispose);
    activeTarget = undefined;
    activation += 1;
    cancelReconnect(options.signal?.aborted ? options.signal.reason : new DOMException("Disposed", "AbortError"));
    activeBulk.clear();
    refreshing.clear();
    cancelTargetMutations();
    mutationRetries.clear();
    bulkRetries.clear();
    selectedPresetStates.clear();
    targetServerKeys.clear();
    recentTargets.clear();
    snapshotBytes.clear();
    if (!lifecycle.signal.aborted)
      lifecycle.abort(options.signal?.aborted ? options.signal.reason : new DOMException("Disposed", "AbortError"));
    requests.clear();
    serverRequests.clear();
    setSnapshots({});
    setMutationCounts({});
    setBulkStates({});
    setSelectedPresets({});
  }
  if (!isDisposed)
    options.signal?.addEventListener("abort", dispose, { once: true });
  function changeMutationCount(current, offset) {
    if (isDisposed)
      return;
    setMutationCounts((values) => {
      const next = Math.max(0, (values[current.key] ?? 0) + offset);
      if (next === 0) {
        const copy = { ...values };
        delete copy[current.key];
        return copy;
      }
      return { ...values, [current.key]: next };
    });
  }
  function setActive(current, preserveReconnect) {
    if (isDisposed || activeTarget === current.key)
      return;
    const previous = activeTarget;
    if (previous) {
      activeBulk.delete(previous);
      setBulkStates((values) => {
        const state = values[previous];
        if (!state || state.status !== "running")
          return values;
        return { ...values, [previous]: { ...state, status: "idle" } };
      });
    }
    activation += 1;
    if (!preserveReconnect || reconnectController !== preserveReconnect)
      cancelReconnect();
    if (previous)
      cancelTargetMutations(previous);
    requests.abortAll();
    serverRequests.abortAll();
    refreshing.clear();
    activeTarget = current.key;
    if (previous)
      touchTarget(previous);
    touchTarget(current.key);
    pruneInactive();
  }
  function target() {
    return options.target();
  }
  function mutating(current) {
    if (isDisposed)
      return false;
    const resolved = current ?? target();
    return (mutationCounts()[resolved.key] ?? 0) > 0;
  }
  function resetSelectedPreset(current) {
    if (isDisposed)
      return;
    selectedPresetStates.delete(current.key);
    setSelectedPresets((values) => {
      const next = { ...values };
      delete next[current.key];
      return next;
    });
  }
  function invalidatePresetOperation(current, name) {
    if (isDisposed)
      return;
    const state = bulkStates()[current.key];
    if (state?.action !== "preset" || state.preset !== name)
      return;
    activeBulk.delete(current.key);
    bulkRetries.delete(current.key);
    setBulkStates((values) => ({
      ...values,
      [current.key]: { ...state, status: "idle", completed: 0, total: 0, failed: [] }
    }));
    pruneInactive();
  }
  function reconcileSelectedPreset(current, items) {
    if (isDisposed)
      return;
    const states = selectedPresetStates.get(current.key);
    const bulk = bulkStates()[current.key];
    if (!states || bulk?.action === "preset" && (bulk.status === "running" || bulk.status === "error"))
      return;
    const isChanged = items.some((item) => {
      const desired = states[item.name];
      if (!desired)
        return false;
      return (item.status === "connected" ? "enabled" : "disabled") !== desired;
    });
    if (isChanged)
      resetSelectedPreset(current);
  }
  function clearBulkFailure(current, name) {
    if (isDisposed)
      return;
    setBulkStates((values) => {
      const state = values[current.key];
      if (!state || state.status !== "error" || !state.failed.includes(name))
        return values;
      const failed = state.failed.filter((candidate) => candidate !== name);
      const remaining = (bulkRetries.get(current.key) ?? []).filter((candidate) => candidate.name !== name);
      if (remaining.length > 0)
        bulkRetries.set(current.key, remaining);
      else
        bulkRetries.delete(current.key);
      return {
        ...values,
        [current.key]: { ...state, status: failed.length > 0 ? "error" : "ready", failed }
      };
    });
  }
  function list(current) {
    if (isDisposed)
      return [];
    const resolved = current ?? target();
    return options.cache === "source" ? source.list(resolved) : snapshots()[resolved.key] ?? source.list(resolved);
  }
  async function refresh(current, force = false) {
    if (isDisposed)
      return [];
    const resolved = current ?? target();
    const pending = refreshing.get(resolved.key);
    if (pending && !force)
      return pending;
    const hasData = options.cache === "source" ? Boolean(requests.state(resolved.key).lastSuccessfulAt) || source.list(resolved).length > 0 : Object.hasOwn(snapshots(), resolved.key);
    const requestState = requests.start(resolved.key, "refresh MCP servers", hasData, force);
    if (!requestState)
      return pending ?? [];
    touchTarget(resolved.key);
    const request = source.refresh(resolved, force, requestState.signal).then((items) => {
      if (isDisposed || !requestState.isCurrent())
        return items;
      if (options.cache === "model") {
        snapshotBytes.set(resolved.key, estimateSnapshotBytes(items));
        setSnapshots((value) => ({ ...value, [resolved.key]: items }));
      }
      reconcileSelectedPreset(resolved, items);
      touchTarget(resolved.key);
      requestState.succeed();
      return items;
    }).catch((error) => {
      if (!isDisposed)
        requestState.fail(error);
      throw error;
    }).finally(() => {
      requestState.finish();
      if (refreshing.get(resolved.key) === request)
        refreshing.delete(resolved.key);
      pruneInactive();
    });
    refreshing.set(resolved.key, request);
    return request;
  }
  async function changeServer(current, name, action, operation = `${action} MCP server`, refreshAfter = true) {
    if (isDisposed)
      return;
    requireChange(action, current);
    const key = serverKey(current, name);
    const pending = mutations.get(key);
    if (pending) {
      if (action !== "disconnect" || pending.action !== "connect")
        return pending.promise;
      pending.cancel();
    }
    const requestState = serverRequests.start(key, operation, false);
    if (!requestState)
      return mutations.get(key)?.promise;
    touchTarget(current.key);
    trackServerKey(current.key, key);
    changeMutationCount(current, 1);
    let released = false;
    const releaseMutation = () => {
      if (released)
        return;
      released = true;
      changeMutationCount(current, -1);
    };
    const request = options.change(current, name, action, requestState.signal).then(() => {
      if (isDisposed || mutations.get(key)?.promise !== request)
        return;
      requestState.succeed();
      mutationRetries.delete(key);
      clearBulkFailure(current, name);
    }).catch((error) => {
      if (!isDisposed && mutations.get(key)?.promise === request) {
        requestState.fail(error);
        if (!requestState.signal.aborted && !isAbortError(error)) {
          mutationRetries.set(key, () => changeServer(current, name, action, operation));
        }
      }
      throw error;
    }).finally(() => {
      requestState.finish();
      releaseMutation();
      if (mutations.get(key)?.promise === request)
        mutations.delete(key);
      pruneInactive();
    });
    const cancel = () => {
      const active = mutations.get(key);
      if (!active || active.promise !== request)
        return;
      mutations.delete(key);
      serverRequests.abort(key);
      releaseMutation();
    };
    mutations.set(key, { action, promise: request, cancel });
    await request;
    if (refreshAfter && !isDisposed && !requestState.signal.aborted && (activeTarget === undefined || activeTarget === current.key))
      await refresh(current, true);
  }
  function save(current, name, disabled) {
    if (isDisposed || !persist())
      return;
    preferences.setDesiredMcpState(current.scope, name, disabled ? "disabled" : "enabled");
  }
  async function toggle(name) {
    if (isDisposed)
      return;
    const current = target();
    const item = list(current).find((candidate) => candidate.name === name);
    const action = item && mcpToggleAction2(item.status);
    const pending = mutations.get(serverKey(current, name));
    if (!action || pending && !(action === "disconnect" && pending.action === "connect"))
      return;
    requireChange(action, current);
    activation += 1;
    resetSelectedPreset(current);
    save(current, name, action === "disconnect");
    await changeServer(current, name, action);
  }
  async function activateTarget(resolved, preserveReconnect) {
    if (isDisposed || target().key !== resolved.key)
      return;
    if (!preserveReconnect || reconnectController !== preserveReconnect)
      cancelReconnect();
    setActive(resolved, preserveReconnect);
    const generation = ++activation;
    const hydration = preferences.load();
    if (!hydration)
      return;
    await hydration;
    if (isDisposed || generation !== activation || target().key !== resolved.key)
      return;
    const items = await refresh(resolved, true);
    if (isDisposed || !persist() || generation !== activation || target().key !== resolved.key)
      return;
    const desiredByName = preferences.desiredMcpStates?.(resolved.scope);
    const results = await Promise.allSettled(items.map(async (item) => {
      if (isDisposed || !persist() || generation !== activation || target().key !== resolved.key)
        return;
      let desired;
      if (desiredByName)
        desired = Object.hasOwn(desiredByName, item.name) ? desiredByName[item.name] : undefined;
      else
        desired = preferences.desiredMcpState(resolved.scope, item.name);
      const action = mcpRestoreAction(item.status, desired);
      if (!action || !canChange(action, resolved))
        return;
      await changeServer(resolved, item.name, action, "restore MCP preference", false);
    }));
    const failed = isDisposed || lifecycle.signal.aborted ? [] : results.flatMap((result, index) => result.status === "rejected" && !isAbortError(result.reason) ? [items[index].name] : []);
    if (!isDisposed && failed.length > 0 && generation === activation && target().key === resolved.key) {
      options.notifications.show({
        variant: "warning",
        title: "MCP preferences",
        message: `Could not restore: ${failed.join(", ")}`
      });
    }
    if (!isDisposed && generation === activation && target().key === resolved.key)
      await refresh(resolved, true);
  }
  function activate(current) {
    if (isDisposed)
      return Promise.resolve();
    return activateTarget(current ?? target());
  }
  function reconnect(current) {
    if (isDisposed)
      return Promise.resolve();
    const resolved = current ?? target();
    if (target().key !== resolved.key)
      return Promise.resolve();
    cancelReconnect();
    const attempt = new AbortController;
    reconnectController = attempt;
    const onDisposeAbort = () => attempt.abort(lifecycle.signal.reason);
    lifecycle.signal.addEventListener("abort", onDisposeAbort, { once: true });
    return retryBackgroundRefresh(() => activateTarget(resolved, attempt), { signal: attempt.signal }).finally(() => {
      lifecycle.signal.removeEventListener("abort", onDisposeAbort);
      if (reconnectController === attempt)
        reconnectController = undefined;
    });
  }
  function bulkState(current) {
    if (isDisposed) {
      return {
        action: "connect",
        status: "idle",
        completed: 0,
        total: 0,
        failed: []
      };
    }
    const resolved = current ?? target();
    return bulkStates()[resolved.key] ?? {
      action: "connect",
      status: "idle",
      completed: 0,
      total: 0,
      failed: []
    };
  }
  async function changeMany(operation, changes, current) {
    if (isDisposed)
      return;
    const resolved = current ?? target();
    if (mutating(resolved))
      return;
    setActive(resolved);
    const generation = ++bulkSequence;
    activeBulk.set(resolved.key, generation);
    touchTarget(resolved.key);
    setBulkStates((values) => ({
      ...values,
      [resolved.key]: { ...operation, status: "running", completed: 0, total: changes.length, failed: [] }
    }));
    if (changes.length === 0) {
      activeBulk.delete(resolved.key);
      bulkRetries.delete(resolved.key);
      setBulkStates((values) => ({
        ...values,
        [resolved.key]: { ...operation, status: "ready", completed: 0, total: 0, failed: [] }
      }));
      return;
    }
    const failed = [];
    const retry = [];
    try {
      await Promise.all(changes.map(async ({ name, action }) => {
        try {
          if (isDisposed || activeBulk.get(resolved.key) !== generation)
            return;
          requireChange(action, resolved);
          if (operation.action !== "preset")
            save(resolved, name, action === "disconnect");
          await changeServer(resolved, name, action, bulkDescription(operation, action), false);
        } catch (error) {
          if (!isDisposed && !isAbortError(error)) {
            failed.push(name);
            retry.push({ name, action });
          }
        } finally {
          setBulkStates((values) => {
            if (isDisposed || activeBulk.get(resolved.key) !== generation)
              return values;
            const state = values[resolved.key];
            if (!state || state.action !== operation.action)
              return values;
            return { ...values, [resolved.key]: { ...state, completed: state.completed + 1 } };
          });
        }
      }));
      if (isDisposed || activeBulk.get(resolved.key) !== generation)
        return;
      if (retry.length > 0)
        bulkRetries.set(resolved.key, retry);
      else
        bulkRetries.delete(resolved.key);
      if (activeTarget === resolved.key)
        await refresh(resolved, true).catch(() => {});
      if (isDisposed || activeBulk.get(resolved.key) !== generation)
        return;
      failed.sort((left, right) => left.localeCompare(right));
      setBulkStates((values) => ({
        ...values,
        [resolved.key]: {
          ...operation,
          status: failed.length > 0 ? "error" : "ready",
          completed: changes.length,
          total: changes.length,
          failed
        }
      }));
      if (!isDisposed && failed.length > 0 && activeTarget === resolved.key) {
        let action = operation.action === "preset" ? `apply ${operation.preset}` : operation.action;
        if (operation.group)
          action += ` ${operation.group}`;
        options.notifications.show({
          variant: "warning",
          title: "MCP servers",
          message: `Could not ${action}: ${failed.join(", ")}`
        });
      }
    } finally {
      if (activeBulk.get(resolved.key) === generation)
        activeBulk.delete(resolved.key);
      pruneInactive();
    }
  }
  return {
    list,
    refresh,
    reconnect,
    activate,
    deactivate(current) {
      if (isDisposed || activeTarget !== current.key)
        return;
      activeTarget = undefined;
      activation += 1;
      cancelReconnect();
      cancelTargetMutations(current.key);
      activeBulk.delete(current.key);
      setBulkStates((values) => {
        const state = values[current.key];
        if (!state || state.status !== "running")
          return values;
        return { ...values, [current.key]: { ...state, status: "idle" } };
      });
      requests.abortAll();
      serverRequests.abortAll();
      refreshing.clear();
      touchTarget(current.key);
      pruneInactive();
    },
    reconcilePreset(current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      reconcileSelectedPreset(resolved, list(resolved));
    },
    releaseTarget,
    dispose,
    target,
    toggle,
    canChange,
    persist,
    state(current) {
      if (isDisposed)
        return requests.state("");
      return requests.state((current ?? target()).key);
    },
    retry(current) {
      if (isDisposed)
        return Promise.resolve([]);
      return refresh(current ?? target(), true);
    },
    serverState(name, current) {
      if (isDisposed)
        return serverRequests.state("");
      return serverRequests.state(serverKey(current ?? target(), name));
    },
    retryServer(name, current) {
      if (isDisposed)
        return;
      return mutationRetries.get(serverKey(current ?? target(), name))?.();
    },
    mutating,
    bulkState,
    selectedPreset(current) {
      if (isDisposed)
        return;
      return selectedPresets()[(current ?? target()).key];
    },
    capturePreset(current) {
      if (isDisposed)
        return {};
      return Object.fromEntries(list(current ?? target()).map((item) => [item.name, item.status === "connected" ? "enabled" : "disabled"]));
    },
    applyPreset(name, states, current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      if (mutating(resolved))
        return;
      if (source.internal)
        states = Object.fromEntries(Object.entries(states).filter(([key]) => !source.internal?.(resolved, key)));
      const { changes } = mcpPresetPreview(list(resolved), states);
      const unsupported = changes.find(({ action }) => !canChange(action, resolved));
      if (unsupported)
        return Promise.reject(unsupportedChange(unsupported.action));
      if (persist()) {
        if (preferences.setDesiredMcpStates)
          preferences.setDesiredMcpStates(resolved.scope, states);
        else {
          for (const [server, state] of Object.entries(states)) {
            preferences.setDesiredMcpState(resolved.scope, server, state);
          }
        }
      }
      setSelectedPresets((values) => ({ ...values, [resolved.key]: name }));
      selectedPresetStates.set(resolved.key, { ...states });
      return changeMany({ action: "preset", preset: name }, changes, resolved);
    },
    updateSelectedPreset(name, current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      invalidatePresetOperation(resolved, name);
      if (selectedPresets()[resolved.key] === name)
        resetSelectedPreset(resolved);
    },
    renameSelectedPreset(previous, current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      invalidatePresetOperation(resolved, previous);
      if (selectedPresets()[resolved.key] === previous)
        resetSelectedPreset(resolved);
    },
    clearSelectedPreset(name, current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      invalidatePresetOperation(resolved, name);
      if (selectedPresets()[resolved.key] === name)
        resetSelectedPreset(resolved);
    },
    connectAll(current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      if (mutating(resolved) || !canChange("connect", resolved))
        return;
      resetSelectedPreset(resolved);
      return changeMany({ action: "connect" }, list(resolved).filter((item) => mcpToggleAction2(item.status) === "connect").map((item) => ({ name: item.name, action: "connect" })), resolved);
    },
    disconnectAll(current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      if (mutating(resolved) || !canChange("disconnect", resolved))
        return;
      resetSelectedPreset(resolved);
      return changeMany({ action: "disconnect" }, list(resolved).filter((item) => mcpToggleAction2(item.status) === "disconnect").map((item) => ({ name: item.name, action: "disconnect" })), resolved);
    },
    toggleGroup(group, names, current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      if (target().key !== resolved.key || mutating(resolved) || bulkState(resolved).status === "running")
        return;
      const selected = new Set(names);
      const items = list(resolved).filter((item) => selected.has(item.name));
      const action = mcpGroupToggleAction(items);
      if (!action || !canChange(action, resolved))
        return;
      resetSelectedPreset(resolved);
      if (action === "connect") {
        for (const item of items)
          if (mcpToggleAction2(item.status) === "disconnect")
            save(resolved, item.name, false);
      }
      return changeMany({ action, group }, items.filter((item) => mcpToggleAction2(item.status) === action).map((item) => ({ name: item.name, action })), resolved);
    },
    retryBulk(current) {
      if (isDisposed)
        return;
      const resolved = current ?? target();
      const state = bulkState(resolved);
      if (state.status !== "error" || state.failed.length === 0)
        return;
      const changes = bulkRetries.get(resolved.key) ?? [];
      return changeMany({
        action: state.action,
        ...state.preset && { preset: state.preset },
        ...state.group && { group: state.group }
      }, changes, resolved);
    }
  };
}

// src/entities/mcp/tui.ts
function createMcpController(api, persist, preferences, source, supportsChange) {
  return createMcpModel({
    target() {
      const location = currentLocation(api);
      return {
        ...location,
        scope: preferencesScope({ directory: location.routing.directory, worktree: api.state.path.worktree })
      };
    },
    signal: api.lifecycle?.signal,
    notifications: { show: (input) => api.ui.toast({ ...input, duration: 4000 }) },
    cache: source ? "source" : "model",
    supportsChange: (_target, action) => supportsChange?.(action) ?? typeof api.client.mcp?.[action] === "function",
    source: source ?? {
      list: () => api.state.mcp(),
      async refresh(target, _force, signal) {
        const result = await api.client.mcp.status(target.routing, { throwOnError: true, signal });
        return Object.entries(result.data ?? {}).map(([name, status]) => ({
          name,
          status: status.status,
          error: "error" in status ? status.error : undefined
        })).sort((left, right) => left.name.localeCompare(right.name));
      }
    },
    async change(target, name, action, signal) {
      await api.client.mcp[action]({ name, ...target.routing }, { throwOnError: true, signal });
    }
  }, persist, preferences);
}
// src/entities/mcp/ui/mcp-error-dialog.tsx
import { createComponent as _$createComponent9 } from "@opentui/solid";

// src/shared/ui/dialog/dialog-stack.tsx
import { mergeProps as _$mergeProps } from "@opentui/solid";
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { createEffect, onCleanup } from "solid-js";

// src/shared/ui/icons/context.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { createContext, useContext } from "solid-js";

// src/shared/ui/icons/icons.ts
var ICONS = {
  mcp: ["\uEB2D", "[M]"],
  scope: ["\uEB01", "@"],
  presets: ["\uEBD2", "#"],
  settings: ["\uEAF8", "[=]"],
  save: ["\uEB4B", "S"],
  edit: ["\uEA73", "[R]"],
  compact: ["\uEAF5", "[-]"],
  expanded: ["\uEAB4", "v"],
  collapsed: ["\uEAB6", ">"],
  done: ["\uEAB2", "v"],
  busy: ["\uEA71", "*"],
  idle: ["\uEABC", "-"],
  close: ["\uEA76", "x"],
  error: ["\uEA87", "!"],
  retry: ["\uEA77", "~"],
  pending: ["\uDB86\uDD78", "..."],
  connected: ["\uDB81\uDC3E", "(*)"],
  disconnected: ["\uDB81\uDC3D", "( )"],
  favorite: ["\uEB59", "*"],
  bookmark: ["\uDB80\uDCC0", "*"],
  bookmarkEmpty: ["\uDB80\uDCC3", "+"],
  info: ["\uEA74", "i"],
  search: ["\uEA6D", "/"],
  update: ["\uDB80\uDC5F", "^"],
  up: ["\uEAA1", "^"],
  down: ["\uEA9A", "v"],
  left: ["\uEA9B", "<"],
  right: ["\uEA9C", ">"],
  keyEnter: ["\uEBEA", "enter"],
  keyTab: ["\uDB80\uDF12", "tab"],
  keyEscape: ["\uDB84\uDEB7", "esc"],
  keySpace: ["\uDB84\uDC50", "space"],
  delete: ["\uEA81", "del"],
  help: ["\uEB32", "?"],
  selectionLeft: ["\uE0B6", " "],
  selectionRight: ["\uE0B4", " "],
  selectionTopLeft: ["\uDBFC\uDC04", " "],
  selectionTopRight: ["\uDBFC\uDC05", " "],
  selectionBottomLeft: ["\uDBFC\uDC06", " "],
  selectionBottomRight: ["\uDBFC\uDC07", " "]
};
function uiIcon(name, style = "nerd") {
  return ICONS[name][style === "text" ? 1 : 0];
}
var KEY_ICONS = {
  up: "up",
  down: "down",
  left: "left",
  right: "right",
  enter: "keyEnter",
  tab: "keyTab",
  esc: "keyEscape",
  space: "keySpace",
  "?": "help"
};
function keyHint(keys, style = "nerd") {
  if (style === "text")
    return keys;
  return keys.split(/([+/])/).map((key) => {
    const icon = KEY_ICONS[key];
    return icon ? uiIcon(icon, style) : key;
  }).join("");
}
function sectionIcon(section, style = "nerd") {
  return uiIcon(section, style);
}

// src/shared/ui/icons/context.tsx
function createIcons(style, multilineCorners = () => true) {
  return {
    style,
    multilineCorners,
    icon: (name) => uiIcon(name, style()),
    key: (keys) => keyHint(keys, style()),
    section: (section) => sectionIcon(section, style())
  };
}
var defaultStyle = () => "nerd";
var IconContext = createContext(createIcons(defaultStyle));
function IconProvider(props) {
  return _$createComponent(IconContext.Provider, {
    get value() {
      return createIcons(() => props.style(), () => props.multilineCorners?.() !== false);
    },
    get children() {
      return props.children;
    }
  });
}
function useIcons() {
  return useContext(IconContext);
}
// src/shared/ui/dialog/dialog-scope.ts
import { createContext as createContext2 } from "solid-js";
var DialogContext = createContext2();

// src/shared/ui/dialog/dialog-stack.tsx
function createDialogStack(api, style = () => "nerd", valid = () => true, corners = () => true) {
  let frames = [];
  let isReplacing = false;
  function close() {
    if (frames.length === 0)
      return;
    frames = [];
    api.ui.dialog.clear();
  }
  function show() {
    const frame = frames.at(-1);
    if (!frame)
      return;
    isReplacing = true;
    try {
      api.ui.dialog.replace(() => _$createComponent2(DialogBoundary, {
        scope: {
          api,
          navigation,
          frame
        },
        style,
        valid,
        corners
      }), () => {
        if (isReplacing || frames.at(-1) !== frame)
          return;
        queueMicrotask(() => {
          if (frames.at(-1) !== frame)
            return;
          if (api.ui.dialog.open || !valid()) {
            frames = [];
            return;
          }
          frames.pop();
          show();
          const restored = frames.at(-1);
          const focus = api.renderer?.currentFocusedRenderable;
          if (restored && focus)
            setTimeout(() => {
              if (frames.at(-1) === restored && !focus.isDestroyed)
                focus.focus();
            }, 1);
        });
      });
      api.ui.dialog.setSize(frame.size);
    } finally {
      isReplacing = false;
    }
  }
  const navigation = {
    open(render, size = "medium") {
      if (!valid())
        return close();
      frames.push({
        render,
        size,
        state: new Map
      });
      show();
    },
    replace(render, size = frames.at(-1)?.size ?? "medium") {
      if (!valid())
        return close();
      const frame = {
        render,
        size,
        state: new Map
      };
      if (frames.length > 0)
        frames[frames.length - 1] = frame;
      else
        frames.push(frame);
      show();
    },
    back() {
      if (!valid() || frames.length <= 1)
        return close();
      frames.pop();
      show();
    },
    prompt(props) {
      function showPrompt(value = props.value, retry = false) {
        const render = () => _$createComponent2(api.ui.DialogPrompt, _$mergeProps(props, {
          value,
          get onCancel() {
            return navigation.back;
          },
          onConfirm: (input) => {
            try {
              props.onConfirm?.(input);
            } catch (error) {
              api.ui.toast({
                variant: "error",
                title: props.title,
                message: error instanceof Error ? error.message : "Invalid value",
                duration: 4000
              });
              showPrompt(input, true);
            }
          }
        }));
        if (retry)
          navigation.replace(render);
        else
          navigation.open(render);
      }
      showPrompt();
    },
    close
  };
  return navigation;
}
function DialogBoundary(props) {
  const unregister = props.scope.api.keymap.registerLayer({
    mode: "modal",
    priority: 2000,
    commands: [{
      name: `${PLUGIN_ID}.dialog.back`,
      run: props.scope.navigation.back
    }],
    bindings: [{
      key: "escape",
      cmd: `${PLUGIN_ID}.dialog.back`
    }]
  });
  onCleanup(unregister);
  createEffect(() => {
    if (!props.valid())
      props.scope.navigation.close();
  });
  return _$createComponent2(DialogContext.Provider, {
    get value() {
      return props.scope;
    },
    get children() {
      return _$createComponent2(IconProvider, {
        get style() {
          return props.style;
        },
        get multilineCorners() {
          return props.corners;
        },
        get children() {
          return props.scope.frame.render();
        }
      });
    }
  });
}
// src/shared/ui/dialog/dialog-state.ts
import { useRenderer } from "@opentui/solid";
import { createSignal as createSignal3, onCleanup as onCleanup2, useContext as useContext2 } from "solid-js";
function useDialogs(api) {
  const scope = useContext2(DialogContext);
  const icons = useIcons();
  if (scope?.api === api)
    return scope.navigation;
  return {
    ...createDialogStack(api, icons.style, () => true, icons.multilineCorners),
    back: () => api.ui.dialog.clear(),
    close: () => api.ui.dialog.clear()
  };
}
function useDialogState(key, initial) {
  const scope = useContext2(DialogContext);
  if (!scope)
    return createSignal3(initial);
  const saved = scope.frame.state.get(key);
  if (saved)
    return saved;
  const state = createSignal3(initial);
  scope.frame.state.set(key, state);
  return state;
}
function useDialogScroll(key = "scroll", initialPosition = 0) {
  const renderer = useRenderer();
  const [position, setPosition] = useDialogState(key, initialPosition);
  let body;
  let isPending = true;
  function restore() {
    if (!isPending || !body || body.isDestroyed)
      return;
    if (position() > 0 && body.scrollHeight === 0)
      return;
    isPending = false;
    body.scrollTo(position());
  }
  function save() {
    if (!isPending && body && !body.isDestroyed)
      setPosition(body.scrollTop);
  }
  const frame = () => {
    restore();
    save();
  };
  renderer.on("frame", frame);
  onCleanup2(() => {
    save();
    renderer.off("frame", frame);
  });
  return {
    ref(node) {
      body = node;
      renderer.requestRender();
    },
    restore,
    save
  };
}
// src/shared/ui/dialog/dialog-action.tsx
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { memo as _$memo2 } from "@opentui/solid";

// src/shared/ui/selection-box.tsx
import { use as _$use } from "@opentui/solid";
import { spread as _$spread } from "@opentui/solid";
import { mergeProps as _$mergeProps2 } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { RGBA } from "@opentui/core";
import { createEffect as createEffect2, splitProps, untrack } from "solid-js";
var transparent = RGBA.fromInts(0, 0, 0, 0);
function selectionBackdrop(node) {
  for (let parent = node.parent;parent; parent = parent.parent) {
    if ("backgroundColor" in parent && parent.backgroundColor instanceof RGBA && parent.backgroundColor.a > 0 && (!("shouldFill" in parent) || parent.shouldFill !== false))
      return parent.backgroundColor;
  }
  return transparent;
}
function paintCorners(node, buffer, icons) {
  const backdrop = selectionBackdrop(node);
  if (node.backgroundColor.equals(backdrop))
    return;
  const left = node.screenX;
  const right = left + node.width - 1;
  const top = node.screenY;
  const bottom = top + node.height - 1;
  const multiline = node.height > 1;
  const positions = multiline ? [[left, top, "selectionTopLeft"], [right, top, "selectionTopRight"], [left, bottom, "selectionBottomLeft"], [right, bottom, "selectionBottomRight"]] : [[left, top, "selectionLeft"], [right, top, "selectionRight"]];
  for (const [x, y, icon] of positions) {
    if (x < 0 || y < 0 || x >= buffer.width || y >= buffer.height)
      continue;
    buffer.setCell(x, y, icons.icon(icon), multiline ? backdrop : node.backgroundColor, multiline ? node.backgroundColor : backdrop);
  }
}
function SelectionBox(props) {
  const icons = useIcons();
  const [local, boxProps] = splitProps(props, ["ref", "iconOnly"]);
  let node;
  createEffect2(() => {
    icons.style();
    icons.multilineCorners();
    node?.requestRender();
  });
  function after(buffer, delta) {
    if (!this.buffered && this.width >= 3 && this.height >= 1 && this.backgroundColor.a > 0 && (this.height === 1 || icons.multilineCorners()))
      paintCorners(this, buffer, icons);
    props.renderAfter?.call(this, buffer, delta);
  }
  return (() => {
    var _el$ = _$createElement("box");
    _$use((value) => {
      node = value;
      untrack(() => {
        if (typeof local.ref === "function")
          local.ref(value);
      });
    }, _el$);
    _$spread(_el$, _$mergeProps2(boxProps, {
      get paddingLeft() {
        return props.paddingLeft ?? props.padding ?? (local.iconOnly && icons.style() === "text" ? 0 : 1);
      },
      get paddingRight() {
        return props.paddingRight ?? props.padding ?? (local.iconOnly && icons.style() === "text" ? 0 : 1);
      },
      get renderAfter() {
        return _$memo(() => icons.style() === "nerd")() ? after : props.renderAfter;
      }
    }), false);
    return _el$;
  })();
}

// src/shared/ui/dialog/dialog-action.tsx
function DialogAction(props) {
  const icons = useIcons();
  const selected = () => props.selected && !props.disabled;
  const theme = () => props.api.theme.current;
  return _$createComponent3(SelectionBox, {
    get id() {
      return props.id;
    },
    get backgroundColor() {
      return _$memo2(() => !!selected())() ? theme().primary : undefined;
    },
    onMouseOver: () => props.onSelect(),
    onMouseOut: () => props.onMouseOut?.(),
    onMouseDown: (event) => event.stopPropagation(),
    onMouseUp: (event) => {
      event.stopPropagation();
      if (!props.disabled)
        props.onActivate();
    },
    get children() {
      var _el$ = _$createElement2("text"), _el$2 = _$createTextNode(` `);
      _$insertNode(_el$, _el$2);
      _$insert(_el$, () => icons.icon(props.icon), _el$2);
      _$insert(_el$, () => props.label, null);
      _$effect((_$p) => _$setProp(_el$, "fg", selected() ? theme().selectedListItemText : theme().textMuted, _$p));
      return _el$;
    }
  });
}
// src/shared/ui/dialog/dialog-header.tsx
import { effect as _$effect2 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
function DialogHeader(props) {
  const icons = useIcons();
  return (() => {
    var _el$ = _$createElement3("box"), _el$2 = _$createElement3("text"), _el$3 = _$createTextNode2(` `), _el$4 = _$createElement3("text");
    _$insertNode2(_el$, _el$2);
    _$insertNode2(_el$, _el$4);
    _$setProp2(_el$, "flexDirection", "row");
    _$setProp2(_el$, "gap", 1);
    _$setProp2(_el$, "justifyContent", "space-between");
    _$insertNode2(_el$2, _el$3);
    _$setProp2(_el$2, "wrapMode", "none");
    _$setProp2(_el$2, "truncate", true);
    _$setProp2(_el$2, "height", 1);
    _$setProp2(_el$2, "flexGrow", 1);
    _$insert2(_el$2, () => icons.icon(props.icon ?? "presets"), _el$3);
    _$insert2(_el$2, () => props.title, null);
    _$setProp2(_el$4, "flexShrink", 0);
    _$setProp2(_el$4, "onMouseUp", (event) => {
      event.stopPropagation();
      props.onBack();
    });
    _$insert2(_el$4, () => icons.key("esc"));
    _$effect2((_p$) => {
      var _v$ = props.api.theme.current.text, _v$2 = TextAttributes.BOLD, _v$3 = props.api.theme.current.textMuted;
      _v$ !== _p$.e && (_p$.e = _$setProp2(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp2(_el$2, "attributes", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp2(_el$4, "fg", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}
// src/shared/ui/dialog/dialog-surface.tsx
import { effect as _$effect3 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";
import { useTerminalDimensions } from "@opentui/solid";
function DialogSurface(props) {
  const dimensions = useTerminalDimensions();
  return (() => {
    var _el$ = _$createElement4("box");
    _$setProp3(_el$, "paddingLeft", 2);
    _$setProp3(_el$, "paddingRight", 2);
    _$setProp3(_el$, "paddingTop", 1);
    _$setProp3(_el$, "paddingBottom", 1);
    _$setProp3(_el$, "gap", 1);
    _$insert3(_el$, () => props.children);
    _$effect3((_p$) => {
      var _v$ = props.id, _v$2 = props.lift ? -Math.min(6, Math.max(3, Math.floor(dimensions().height / 10))) : undefined, _v$3 = props.api.theme.current.backgroundPanel;
      _v$ !== _p$.e && (_p$.e = _$setProp3(_el$, "id", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp3(_el$, "marginTop", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp3(_el$, "backgroundColor", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}
// src/shared/ui/bookmark-control.tsx
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { memo as _$memo3 } from "@opentui/solid";

// src/shared/ui/icon-control.tsx
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { effect as _$effect4 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement5 } from "@opentui/solid";
function IconControl(props) {
  function mouseOver(event) {
    props.onMouseOver?.();
    event.stopPropagation();
  }
  function mouseOut(event) {
    props.onMouseOut?.();
    event.stopPropagation();
  }
  return _$createComponent4(SelectionBox, {
    iconOnly: true,
    width: 3,
    height: 1,
    flexShrink: 0,
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    ref(r$) {
      var _ref$ = props.ref;
      typeof _ref$ === "function" ? _ref$(r$) : props.ref = r$;
    },
    get id() {
      return props.id;
    },
    get backgroundColor() {
      return props.backgroundColor;
    },
    onMouseOver: mouseOver,
    onMouseOut: mouseOut,
    onMouseDown: (event) => {
      event.stopPropagation();
      props.onMouseDown?.(event);
    },
    onMouseUp: (event) => {
      event.stopPropagation();
      props.onMouseUp?.(event);
    },
    get children() {
      var _el$ = _$createElement5("text");
      _$setProp4(_el$, "height", 1);
      _$setProp4(_el$, "onMouseOver", mouseOver);
      _$setProp4(_el$, "onMouseOut", mouseOut);
      _$insert4(_el$, () => props.icon);
      _$effect4((_$p) => _$setProp4(_el$, "fg", props.foregroundColor, _$p));
      return _el$;
    }
  });
}

// src/shared/ui/bookmark-control.tsx
function BookmarkControl(props) {
  const icons = useIcons();
  return _$createComponent5(IconControl, {
    ref(r$) {
      var _ref$ = props.ref;
      typeof _ref$ === "function" ? _ref$(r$) : props.ref = r$;
    },
    get id() {
      return props.id;
    },
    get icon() {
      return _$memo3(() => props.visible?.() === false)() ? " " : icons.icon(props.bookmarked ? "bookmark" : "bookmarkEmpty");
    },
    get backgroundColor() {
      return props.backgroundColor;
    },
    get foregroundColor() {
      return props.foregroundColor;
    },
    get onMouseOver() {
      return props.onMouseOver;
    },
    get onMouseOut() {
      return props.onMouseOut;
    },
    get onMouseDown() {
      return props.onMouseDown;
    },
    get onMouseUp() {
      return props.onMouseUp;
    }
  });
}
// src/shared/ui/list-row.tsx
import { createComponent as _$createComponent6 } from "@opentui/solid";
import { mergeProps as _$mergeProps3 } from "@opentui/solid";
import { memo as _$memo4 } from "@opentui/solid";
import { effect as _$effect5 } from "@opentui/solid";
import { insert as _$insert5 } from "@opentui/solid";
import { setProp as _$setProp5 } from "@opentui/solid";
import { createElement as _$createElement6 } from "@opentui/solid";
import { splitProps as splitProps2 } from "solid-js";
function ListRow(props) {
  const [slots, presentation] = splitProps2(props, ["leading", "content", "details", "metadata", "trailing", "contentGap"]);
  return _$createComponent6(SelectionBox, _$mergeProps3(presentation, {
    get children() {
      return [(() => {
        var _el$ = _$createElement6("box");
        _$setProp5(_el$, "flexDirection", "row");
        _$setProp5(_el$, "minWidth", 0);
        _$insert5(_el$, () => slots.leading, null);
        _$insert5(_el$, () => slots.content, null);
        _$insert5(_el$, () => slots.metadata, null);
        _$insert5(_el$, () => slots.trailing, null);
        _$effect5((_$p) => _$setProp5(_el$, "gap", slots.contentGap ?? 1, _$p));
        return _el$;
      })(), _$memo4(() => slots.details)];
    }
  }));
}
// src/shared/ui/selection-menu.tsx
import { createComponent as _$createComponent7 } from "@opentui/solid";
import { use as _$use2 } from "@opentui/solid";
import { memo as _$memo5 } from "@opentui/solid";
import { effect as _$effect6 } from "@opentui/solid";
import { createTextNode as _$createTextNode3 } from "@opentui/solid";
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { insert as _$insert6 } from "@opentui/solid";
import { setProp as _$setProp6 } from "@opentui/solid";
import { createElement as _$createElement7 } from "@opentui/solid";
import { TextAttributes as TextAttributes2 } from "@opentui/core";
import { useTerminalDimensions as useTerminalDimensions2 } from "@opentui/solid";
import { For, Show, createEffect as createEffect3, onCleanup as onCleanup3 } from "solid-js";
function SelectionMenu(props) {
  const icons = useIcons();
  const dialogs = useDialogs(props.api);
  const scroll = useDialogScroll();
  const dimensions = useTerminalDimensions2();
  const [active, setActive] = useDialogState("selection", 0);
  const theme = () => props.api.theme.current;
  let body;
  const prefix = `${PLUGIN_ID}.selection-menu`;
  createEffect3(() => {
    if (active() >= props.options.length)
      setActive(Math.max(0, props.options.length - 1));
  });
  function move(offset) {
    if (props.options.length === 0)
      return;
    if (props.options.length === 1) {
      body?.scrollBy(offset);
      return;
    }
    const next = (active() + offset + props.options.length) % props.options.length;
    setActive(next);
    body?.scrollChildIntoView(`${prefix}.${next}`);
  }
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
      name: `${prefix}.select`,
      run: () => props.options[active()] && props.onSelect(props.options[active()])
    }],
    bindings: [{
      key: "up",
      cmd: `${prefix}.previous`
    }, {
      key: "down",
      cmd: `${prefix}.next`
    }, {
      key: "return",
      cmd: `${prefix}.select`
    }, {
      key: "space",
      cmd: `${prefix}.select`
    }]
  });
  onCleanup3(unregister);
  return _$createComponent7(DialogSurface, {
    get api() {
      return props.api;
    },
    get lift() {
      return props.lift;
    },
    get children() {
      return [(() => {
        var _el$ = _$createElement7("box"), _el$2 = _$createElement7("text"), _el$3 = _$createTextNode3(` `), _el$4 = _$createElement7("text");
        _$insertNode3(_el$, _el$2);
        _$insertNode3(_el$, _el$4);
        _$setProp6(_el$, "flexDirection", "row");
        _$setProp6(_el$, "justifyContent", "space-between");
        _$insertNode3(_el$2, _el$3);
        _$insert6(_el$2, () => icons.icon("presets"), _el$3);
        _$insert6(_el$2, () => props.title, null);
        _$insert6(_el$4, () => icons.key("esc"));
        _$effect6((_p$) => {
          var _v$ = TextAttributes2.BOLD, _v$2 = theme().text, _v$3 = theme().textMuted, _v$4 = dialogs.back;
          _v$ !== _p$.e && (_p$.e = _$setProp6(_el$2, "attributes", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp6(_el$2, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp6(_el$4, "fg", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp6(_el$4, "onMouseUp", _v$4, _p$.o));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined
        });
        return _el$;
      })(), _$memo5(() => _$memo5(() => !!props.description)() && (() => {
        var _el$1 = _$createElement7("text");
        _$setProp6(_el$1, "wrapMode", "word");
        _$insert6(_el$1, () => props.description);
        _$effect6((_$p) => _$setProp6(_el$1, "fg", theme().textMuted, _$p));
        return _el$1;
      })()), (() => {
        var _el$5 = _$createElement7("scrollbox"), _el$6 = _$createElement7("box");
        _$insertNode3(_el$5, _el$6);
        _$use2((node) => {
          body = node;
          scroll.ref(node);
        }, _el$5);
        _$setProp6(_el$5, "scrollX", false);
        _$setProp6(_el$6, "gap", 1);
        _$insert6(_el$6, _$createComponent7(Show, {
          get when() {
            return props.options.length > 0;
          },
          get fallback() {
            return (() => {
              var _el$10 = _$createElement7("text");
              _$insertNode3(_el$10, _$createTextNode3(`No items available`));
              _$effect6((_$p) => _$setProp6(_el$10, "fg", theme().textMuted, _$p));
              return _el$10;
            })();
          },
          get children() {
            return _$createComponent7(For, {
              get each() {
                return props.options;
              },
              children: (option, index) => _$createComponent7(SelectionBox, {
                get id() {
                  return `${prefix}.${index()}`;
                },
                paddingLeft: 1,
                paddingRight: 1,
                get backgroundColor() {
                  return _$memo5(() => active() === index())() ? theme().backgroundElement : undefined;
                },
                onMouseOver: () => setActive(index()),
                onMouseUp: (event) => {
                  event.stopPropagation();
                  setActive(index());
                  props.onSelect(option);
                },
                get children() {
                  return props.renderOption?.(option) ?? [(() => {
                    var _el$12 = _$createElement7("text");
                    _$setProp6(_el$12, "wrapMode", "word");
                    _$insert6(_el$12, (() => {
                      var _c$ = _$memo5(() => !!option.icon);
                      return () => _c$() ? `${icons.icon(option.icon)} ` : "";
                    })(), null);
                    _$insert6(_el$12, () => option.title, null);
                    _$effect6((_p$) => {
                      var _v$5 = active() === index() ? TextAttributes2.BOLD : undefined, _v$6 = theme().text;
                      _v$5 !== _p$.e && (_p$.e = _$setProp6(_el$12, "attributes", _v$5, _p$.e));
                      _v$6 !== _p$.t && (_p$.t = _$setProp6(_el$12, "fg", _v$6, _p$.t));
                      return _p$;
                    }, {
                      e: undefined,
                      t: undefined
                    });
                    return _el$12;
                  })(), (() => {
                    var _el$13 = _$createElement7("text");
                    _$setProp6(_el$13, "wrapMode", "word");
                    _$insert6(_el$13, () => option.description);
                    _$effect6((_$p) => _$setProp6(_el$13, "fg", theme().textMuted, _$p));
                    return _el$13;
                  })(), _$memo5(() => props.renderDetails?.(option))];
                }
              })
            });
          }
        }));
        _$effect6((_$p) => _$setProp6(_el$5, "height", props.adaptive === false ? props.height ?? Math.min(Math.max(props.options.length, 1) * 3, 15) : Math.min(props.height ?? Math.min(Math.max(props.options.length, 1) * 3, 15), Math.max(4, dimensions().height - 6)), _$p));
        return _el$5;
      })(), (() => {
        var _el$7 = _$createElement7("text"), _el$8 = _$createTextNode3(` navigate \xB7 `), _el$9 = _$createTextNode3(` select \xB7 `), _el$0 = _$createTextNode3(` close`);
        _$insertNode3(_el$7, _el$8);
        _$insertNode3(_el$7, _el$9);
        _$insertNode3(_el$7, _el$0);
        _$insert6(_el$7, () => icons.key("up/down"), _el$8);
        _$insert6(_el$7, () => icons.key("enter"), _el$9);
        _$insert6(_el$7, () => icons.key("esc"), _el$0);
        _$effect6((_$p) => _$setProp6(_el$7, "fg", theme().textMuted, _$p));
        return _el$7;
      })()];
    }
  });
}
// src/shared/ui/single-line-prompt.tsx
import { insert as _$insert7 } from "@opentui/solid";
import { effect as _$effect7 } from "@opentui/solid";
import { setProp as _$setProp7 } from "@opentui/solid";
import { use as _$use3 } from "@opentui/solid";
import { createElement as _$createElement8 } from "@opentui/solid";
import { memo as _$memo6 } from "@opentui/solid";
import { createComponent as _$createComponent8 } from "@opentui/solid";
import { createEffect as createEffect4, createSignal as createSignal4, onCleanup as onCleanup4, onMount } from "solid-js";
function SingleLinePrompt(props) {
  const theme = () => props.api.theme.current;
  const [value, setValue] = useDialogState("prompt-value", props.value ?? "");
  const [active, setActive] = useDialogState("prompt-control", 0);
  const [hovered, setHovered] = createSignal4();
  let input;
  let actions;
  const confirm = () => props.onConfirm?.(value());
  const cancel = () => props.onCancel?.();
  const focus = (index) => {
    setActive(index);
    setHovered(undefined);
    if (index === 0)
      input?.focus();
    else
      actions?.focus();
  };
  const prefix = "opencode-mcp-deck.prompt";
  createEffect4(() => {
    const actionsFocused = active() > 0;
    const unregister = props.api.keymap.registerLayer({
      mode: "modal",
      priority: 1100,
      commands: [{
        name: `${prefix}.next`,
        run: () => focus((active() + 1) % 3)
      }, {
        name: `${prefix}.previous`,
        run: () => focus((active() + 2) % 3)
      }, {
        name: `${prefix}.activate`,
        run: () => active() === 2 ? cancel() : confirm()
      }, {
        name: `${prefix}.horizontal`,
        enabled: () => active() > 0,
        run: () => focus(active() === 1 ? 2 : 1)
      }],
      bindings: [{
        key: "tab",
        cmd: `${prefix}.next`
      }, {
        key: "shift+tab",
        cmd: `${prefix}.previous`
      }, {
        key: "return",
        cmd: `${prefix}.activate`
      }, ...actionsFocused ? [{
        key: "left",
        cmd: `${prefix}.horizontal`
      }, {
        key: "right",
        cmd: `${prefix}.horizontal`
      }] : []]
    });
    onCleanup4(unregister);
  });
  onMount(() => queueMicrotask(() => input?.focus()));
  return _$createComponent8(DialogSurface, {
    get api() {
      return props.api;
    },
    get children() {
      return [_$createComponent8(DialogHeader, {
        get api() {
          return props.api;
        },
        get title() {
          return props.title;
        },
        onBack: cancel
      }), _$memo6(() => props.description?.()), (() => {
        var _el$ = _$createElement8("input");
        _$use3((node) => {
          input = node;
        }, _el$);
        _$setProp7(_el$, "onInput", setValue);
        _$setProp7(_el$, "on:focused", () => {
          setActive(0);
          setHovered(undefined);
        });
        _$effect7((_p$) => {
          var _v$ = value(), _v$2 = props.placeholder, _v$3 = theme().text, _v$4 = theme().text, _v$5 = theme().backgroundPanel, _v$6 = theme().backgroundElement, _v$7 = theme().primary, _v$8 = theme().textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp7(_el$, "value", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp7(_el$, "placeholder", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp7(_el$, "textColor", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp7(_el$, "focusedTextColor", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp7(_el$, "backgroundColor", _v$5, _p$.i));
          _v$6 !== _p$.n && (_p$.n = _$setProp7(_el$, "focusedBackgroundColor", _v$6, _p$.n));
          _v$7 !== _p$.s && (_p$.s = _$setProp7(_el$, "cursorColor", _v$7, _p$.s));
          _v$8 !== _p$.h && (_p$.h = _$setProp7(_el$, "placeholderColor", _v$8, _p$.h));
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
      })(), (() => {
        var _el$2 = _$createElement8("box");
        _$use3((node) => {
          actions = node;
        }, _el$2);
        _$setProp7(_el$2, "flexDirection", "row");
        _$setProp7(_el$2, "gap", 1);
        _$setProp7(_el$2, "focusable", true);
        _$insert7(_el$2, _$createComponent8(DialogAction, {
          get api() {
            return props.api;
          },
          id: `${prefix}.save`,
          label: "Save",
          icon: "save",
          get selected() {
            return (hovered() ?? active()) === 1;
          },
          onSelect: () => setHovered(1),
          onMouseOut: () => setHovered((current) => current === 1 ? undefined : current),
          onActivate: confirm
        }), null);
        _$insert7(_el$2, _$createComponent8(DialogAction, {
          get api() {
            return props.api;
          },
          id: `${prefix}.cancel`,
          label: "Cancel",
          icon: "close",
          get selected() {
            return (hovered() ?? active()) === 2;
          },
          onSelect: () => setHovered(2),
          onMouseOut: () => setHovered((current) => current === 2 ? undefined : current),
          onActivate: cancel
        }), null);
        return _el$2;
      })()];
    }
  });
}
// src/entities/mcp/ui/mcp-error-dialog.tsx
function McpErrorDialog(props) {
  return _$createComponent9(SelectionMenu, {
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
// src/entities/preferences/model/preferences-controller.ts
import { createSignal as createSignal5 } from "solid-js";

// src/entities/preferences/model/built-ins.ts
function builtInPreferences(defaults) {
  return {
    behavior: defaults,
    layout: { expanded: DEFAULT_SECTION_EXPANSION },
    desiredMcpStates: {}
  };
}

// src/entities/preferences/model/group-assignments.ts
function normalizeMcpGroupPath(value) {
  return String(value ?? "").split("/").map((segment) => segment.trim()).filter(Boolean).join("/");
}
var GROUP_START = "@start";
var SERVER_GROUP_PREFIX = "@server/";
function serverGroupScopeKey(serverKey) {
  return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey ?? ""));
}
function parseServerGroupIdentity(value) {
  const normalized = normalizeMcpGroupPath(value);
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length < 2 || segments[0].toLocaleLowerCase() !== "@server" || !segments[1])
    return;
  let serverKey;
  try {
    serverKey = decodeURIComponent(segments[1]);
  } catch {
    return;
  }
  if (!serverKey)
    return;
  return {
    serverKey,
    relative: segments.slice(2).join("/"),
    root: serverGroupScopeKey(serverKey),
    segments: segments.slice(2)
  };
}
function canonicalGroupSegments(normalized) {
  const parsed = parseServerGroupIdentity(normalized);
  if (!parsed)
    return normalized.split("/").filter(Boolean);
  return [parsed.root, ...parsed.segments];
}
function groupPathKey(value) {
  return canonicalGroupStoragePath(value);
}
function normalizeGroupStorageValue(value, allowScopeRoot = false) {
  const normalized = normalizeMcpGroupPath(value);
  if (!normalized)
    return "";
  const parsed = parseServerGroupIdentity(normalized);
  if (parsed) {
    if (parsed.segments.length === 0)
      return allowScopeRoot ? parsed.root : "";
    return [parsed.root, ...parsed.segments].join("/");
  }
  const lower = normalized.toLocaleLowerCase();
  if (lower === "@server" || lower.startsWith(SERVER_GROUP_PREFIX))
    return "";
  return normalized;
}
function scopedMcpIdentity(key) {
  if (!key.startsWith("["))
    return;
  try {
    const parts = JSON.parse(key);
    if (Array.isArray(parts) && parts.length === 2 && parts.every((item) => typeof item === "string" && item) && JSON.stringify(parts) === key)
      return [parts[0], parts[1]];
  } catch {}
  return;
}
function validGroupOrderName(name, parent) {
  if (!name.includes("/"))
    return name.length > 0;
  return !parent && parseServerGroupIdentity(name)?.root === name;
}
function assignMcpGroup(groups, key, value) {
  const next = { ...groups };
  if (!key)
    return next;
  const group = normalizeGroupStorageValue(value);
  if (!group) {
    delete next[key];
    return next;
  }
  const wanted = groupPathKey(group);
  const canonical = Object.values(next).find((item) => groupPathKey(item) === wanted);
  next[key] = canonical ?? group;
  return next;
}
function canonicalGroupStoragePath(value) {
  const normalized = normalizeMcpGroupPath(value);
  if (!normalized)
    return "";
  return canonicalGroupSegments(normalized).join("/");
}

// src/entities/preferences/model/preset-name.ts
function normalizePresetName(value) {
  const name = value.trim();
  if (!name)
    throw new Error("Enter a preset name");
  return name;
}

// src/entities/preferences/model/preset-actions.ts
function createPreferencePresetActions(input) {
  return {
    saveMcpPreset(value, states) {
      input.requireHydration();
      if (Object.keys(states).length === 0)
        throw new Error("There are no MCP servers to save");
      const name = normalizePresetName(value);
      if (Object.keys(input.mcpPresets()).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase()))
        throw new Error("A preset with this name already exists");
      const preset = { ...states };
      input.persistMcpPresets({ ...input.mcpPresets(), [name]: preset }, { operation: "save", name, states: preset });
      return name;
    },
    updateMcpPreset(name, states) {
      input.requireHydration();
      const presets = input.mcpPresets();
      if (!Object.hasOwn(presets, name))
        return false;
      if (input.isConfiguredOnlyPreset?.(name))
        throw new Error("Configured default presets cannot be updated here; edit the configuration file");
      if (Object.keys(states).length === 0)
        throw new Error("There are no MCP servers to save");
      const preset = { ...states };
      input.persistMcpPresets({ ...presets, [name]: preset }, { operation: "update", name, states: preset });
      return true;
    },
    renameMcpPreset(current, value) {
      input.requireHydration();
      const name = normalizePresetName(value);
      const presets = input.mcpPresets();
      const preset = Object.hasOwn(presets, current) ? presets[current] : undefined;
      if (!preset)
        throw new Error("MCP preset no longer exists");
      if (input.isConfiguredOnlyPreset?.(current))
        throw new Error("Configured default presets cannot be renamed here; edit the configuration file");
      if (name.toLocaleLowerCase() !== current.toLocaleLowerCase() && Object.keys(presets).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase()))
        throw new Error("A preset with this name already exists");
      const next = { ...presets };
      delete next[current];
      next[name] = preset;
      input.persistMcpPresets(next, { operation: "rename", name, previousName: current });
      return name;
    },
    deleteMcpPreset(name) {
      input.requireHydration();
      const presets = input.mcpPresets();
      if (!Object.hasOwn(presets, name))
        return false;
      if (input.isConfiguredOnlyPreset?.(name))
        throw new Error("Configured default presets cannot be deleted here; edit the configuration file");
      const next = { ...presets };
      delete next[name];
      input.persistMcpPresets(next, { operation: "delete", name });
      return true;
    }
  };
}

// src/entities/preferences/model/group-edit.ts
var fields = [
  "mcpServerGroups",
  "mcpServerGroupPaths",
  "mcpServerGroupOrder",
  "mcpRowOrder",
  "mcpGroupAfterRow"
];
function groupFields(user) {
  return Object.fromEntries(fields.flatMap((key) => {
    const value = user[key];
    return value && Object.keys(value).length > 0 ? [[key, value]] : [];
  }));
}
var entries = (map) => Object.entries(map).sort(([a], [b]) => Number(a > b) - Number(a < b));
function layoutKey({ user }) {
  return JSON.stringify([
    entries(user.mcpServerGroups ?? {}),
    [...user.mcpServerGroupPaths ?? []].sort(),
    entries(user.mcpServerGroupOrder ?? {}),
    user.mcpRowOrder ?? [],
    entries(user.mcpGroupAfterRow ?? {})
  ]);
}
function restoreGroups(document, before) {
  const user = { ...document.user };
  for (const key of fields)
    delete user[key];
  return { ...document, user: { ...user, ...groupFields(before) } };
}
function parentOf(path) {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}
function segment(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}
function knownPaths(user) {
  const paths = new Set;
  const input = [...user.mcpServerGroupPaths ?? []];
  const assignments = Object.entries(user.mcpServerGroups ?? {});
  for (const [key, value] of assignments) {
    if (scopedMcpIdentity(key))
      input.push(value);
  }
  for (const value of input) {
    let path = value;
    const root = parseServerGroupIdentity(value)?.root;
    while (path && path !== root) {
      paths.add(path);
      path = parentOf(path);
    }
  }
  return paths;
}
function valid(path) {
  return path && normalizeGroupStorageValue(path) === path;
}
function moveAnchors(user, source, destination, replace, placement, afterRow) {
  const scope = parseServerGroupIdentity(destination);
  const to = parentOf(destination);
  const anchors = new Map(Object.entries(user.mcpGroupAfterRow ?? {}).map(([path, row]) => [replace(path), row]));
  if (parentOf(source) !== to || placement || afterRow !== undefined)
    anchors.delete(destination);
  const row = placement ? anchors.get(placement.anchor) : afterRow;
  if (row === GROUP_START && to)
    anchors.set(destination, row);
  else if (row) {
    const identity = scopedMcpIdentity(row);
    if (!identity || !to || scope && identity[0] !== scope.serverKey)
      throw new Error("MCP order is invalid");
    const assigned = user.mcpServerGroups && Object.hasOwn(user.mcpServerGroups, row) ? user.mcpServerGroups[row] : "";
    if (assigned && assigned !== to)
      throw new Error("Group no longer exists. Refresh and try again.");
    anchors.set(destination, row);
  }
  return Object.fromEntries(anchors);
}
function moveGroup(document, source, destination, placement, afterRow) {
  const { user } = document;
  const paths = knownPaths(user);
  const from = parentOf(source);
  const to = parentOf(destination);
  const scope = parseServerGroupIdentity(destination);
  if (parseServerGroupIdentity(source)?.root !== scope?.root)
    throw new Error("Move the group within the same server or shared groups.");
  const inside = (path) => path === source || path.startsWith(`${source}/`);
  const replace = (path) => inside(path) ? destination + path.slice(source.length) : path;
  if (!valid(source) || !paths.has(source))
    throw new Error("Group no longer exists. Refresh and try again.");
  if (!valid(destination))
    throw new Error("Invalid group path.");
  const reposition = source === destination && (placement !== undefined || afterRow !== undefined);
  if (inside(destination) && !reposition)
    throw new Error("A group cannot be moved into itself or its children.");
  if (paths.has(destination) && !reposition)
    throw new Error("A group with this name already exists.");
  if (to && to !== scope?.root && !paths.has(to))
    throw new Error("Parent group no longer exists. Refresh and try again.");
  const rootAnchor = placement && parseServerGroupIdentity(placement.anchor)?.root === placement.anchor;
  if (placement && (rootAnchor ? to !== "" : parentOf(placement.anchor) !== to || !paths.has(placement.anchor) || inside(placement.anchor)))
    throw new Error("Group no longer exists. Refresh and try again.");
  const groups = Object.entries(user.mcpServerGroups ?? {}).map(([key, value]) => {
    const identity = scopedMcpIdentity(key);
    if (!identity)
      return [key, value];
    if (scope && inside(value) && identity[0] !== scope.serverKey)
      throw new Error("This group contains MCPs from another server or unscoped assignments.");
    return [key, replace(value)];
  });
  const nextPaths = [...paths].map((path) => replace(path));
  if (nextPaths.some((path) => !valid(path)))
    throw new Error("Invalid group path.");
  const order = new Map(Object.entries(user.mcpServerGroupOrder ?? {}).map(([path, names]) => [replace(path), [...names]]));
  const old = order.get(from) ?? [];
  const index = old.indexOf(segment(source));
  if (index !== -1)
    old.splice(index, 1);
  if (old.length === 0)
    order.delete(from);
  const siblings = order.get(to) ?? [];
  const name = segment(destination);
  const existing = siblings.indexOf(name);
  if (existing !== -1)
    siblings.splice(existing, 1);
  if (placement) {
    const missing = [...paths].filter((path) => parentOf(path) === to && !inside(path)).map((path) => segment(path)).filter((n) => !siblings.includes(n)).sort((a, b) => a.localeCompare(b));
    siblings.push(...missing);
    const anchor = rootAnchor ? placement.anchor : segment(placement.anchor);
    if (!siblings.includes(anchor))
      siblings.push(anchor);
    siblings.splice(siblings.indexOf(anchor) + Number(placement.after), 0, name);
  } else if (afterRow)
    siblings.unshift(name);
  else if (from === to && index !== -1)
    siblings.splice(index, 0, name);
  else if (from !== to)
    siblings.push(name);
  if (siblings.length > 0)
    order.set(to, siblings);
  return {
    ...document,
    user: {
      ...user,
      mcpServerGroupPaths: nextPaths,
      mcpGroupAfterRow: moveAnchors(user, source, destination, replace, placement, afterRow),
      mcpServerGroups: Object.fromEntries(groups),
      mcpServerGroupOrder: Object.fromEntries(order)
    }
  };
}
function sharedPath(name) {
  return typeof name === "string" && valid(name) && !parseServerGroupIdentity(name);
}
var MAX_GROUP_TRANSITIONS = 256;
function transitions(raw, limit = MAX_GROUP_TRANSITIONS) {
  if (!Array.isArray(raw))
    return [];
  const unique = new Map;
  for (const item of raw) {
    if (!item || typeof item.id !== "string" || !/^\d{13}-[a-f0-9-]{36}$/u.test(item.id))
      continue;
    if (!sharedPath(item.from) || item.to !== undefined && !sharedPath(item.to))
      continue;
    if (item.undo !== undefined && (typeof item.undo !== "string" || !/^\d{13}-[a-f0-9-]{36}$/u.test(item.undo)))
      continue;
    unique.set(item.id, {
      id: item.id,
      from: item.from,
      ...item.to && { to: item.to },
      ...item.undo && { undo: item.undo }
    });
  }
  const ordered = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id));
  if (limit === null)
    return ordered;
  return limit <= 0 ? [] : ordered.slice(-limit);
}
function recordTransition(document, entry) {
  const edits = transitions([...document.user.mcpGroupEdits ?? [], entry]);
  return { ...document, user: { ...document.user, ...edits.length > 0 && { mcpGroupEdits: edits } } };
}

// src/entities/preferences/model/schema.ts
function record(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return;
  return value;
}
function parsePluginSettings(value) {
  const input = record(value);
  if (!input)
    return {};
  const iconStyle = input.iconStyle ?? input.lspIconStyle;
  return {
    ...typeof input.focusKey === "string" && input.focusKey.trim() && { focusKey: input.focusKey.trim() },
    ...typeof input.persistMcp === "boolean" && { persistMcp: input.persistMcp },
    ...typeof input.cornerFont === "boolean" && { cornerFont: input.cornerFont },
    ...(iconStyle === "nerd" || iconStyle === "text") && { iconStyle },
    ...(input.rowDensity === "compact" || input.rowDensity === "comfortable") && {
      rowDensity: input.rowDensity
    },
    ...Object.keys(parseSectionItemLimits(input.sectionItemLimits)).length > 0 && {
      sectionItemLimits: parseSectionItemLimits(input.sectionItemLimits)
    }
  };
}
function parseDesiredMcpStates(value) {
  const input = record(value);
  if (!input)
    return {};
  return Object.fromEntries(Object.entries(input).filter((entry) => Boolean(entry[0]) && (entry[1] === "enabled" || entry[1] === "disabled")).sort(([left], [right]) => left.localeCompare(right)));
}
function parseMcpPresets(value) {
  const input = record(value);
  if (!input)
    return {};
  const presets = new Map;
  const names = new Set;
  const entries = Object.entries(input).sort(([left], [right]) => left.localeCompare(right));
  for (const [candidate, preset] of entries) {
    const name = candidate.trim();
    const states = parseDesiredMcpStates(preset);
    const key = name.toLocaleLowerCase();
    if (name && !names.has(key) && Object.keys(states).length > 0) {
      names.add(key);
      presets.set(name, states);
    }
  }
  return Object.fromEntries(presets);
}
function parseStringList(value) {
  if (!Array.isArray(value))
    return;
  return [...new Set(value.filter((item) => typeof item === "string" && item.length > 0))].sort();
}
function parseMcpServerGroups(value) {
  const input = record(value);
  if (!input)
    return {};
  return Object.fromEntries(Object.entries(input).flatMap(([server, rawGroup]) => {
    const scoped = scopedMcpIdentity(server);
    const group = typeof rawGroup === "string" ? normalizeGroupStorageValue(rawGroup, Boolean(scoped && rawGroup === serverGroupScopeKey(scoped[0]))) : "";
    return server.trim() && group ? [[server, group]] : [];
  }));
}
function parseMcpGroupPaths(value) {
  if (!Array.isArray(value))
    return [];
  const seen = new Set;
  const paths = [];
  for (const raw of value) {
    if (typeof raw !== "string")
      continue;
    const path = normalizeGroupStorageValue(raw);
    const key = groupPathKey(path);
    if (!path || seen.has(key))
      continue;
    seen.add(key);
    paths.push(path);
  }
  return paths;
}
function parseGroupAfterRow(value) {
  const entries = Object.entries(record(value) ?? {}).filter(([path, row]) => {
    if (typeof row !== "string" || !path.includes("/") || normalizeGroupStorageValue(path) !== path)
      return false;
    if (row === GROUP_START)
      return true;
    const identity = scopedMcpIdentity(row);
    const scope = parseServerGroupIdentity(path);
    return identity && (!scope || scope.serverKey === identity[0]);
  });
  return Object.fromEntries(entries);
}
function parseMcpRowOrder(value) {
  if (!Array.isArray(value))
    return [];
  return [...new Set(value.filter((key) => typeof key === "string" && Boolean(scopedMcpIdentity(key))))];
}
function parseGroupOrderNames(value, parent) {
  if (!Array.isArray(value))
    return [];
  const seen = new Set;
  const order = [];
  for (const raw of value) {
    if (typeof raw !== "string")
      continue;
    const name = raw.trim();
    if (!validGroupOrderName(name, parent) || seen.has(name))
      continue;
    seen.add(name);
    order.push(name);
  }
  return order;
}
function parseMcpGroupOrder(value) {
  const input = record(value);
  if (!input)
    return {};
  const result = new Map;
  for (const [rawParent, rawOrder] of Object.entries(input)) {
    if (!Array.isArray(rawOrder))
      continue;
    const parent = normalizeGroupStorageValue(rawParent, true);
    if (rawParent.trim() && !parent)
      continue;
    const order = parseGroupOrderNames(rawOrder, parent);
    if (order.length > 0)
      result.set(parent, order);
  }
  return Object.fromEntries(result);
}
function emptyPreferencesDocument() {
  return {
    global: {},
    worktrees: {},
    user: {}
  };
}
function parseWorktrees(value) {
  const worktreesInput = record(value);
  const worktrees = new Map;
  const entries = Object.entries(worktreesInput ?? {}).sort(([left], [right]) => left.localeCompare(right));
  for (const [scope, candidate] of entries) {
    if (!scope)
      continue;
    const candidateInput = record(candidate);
    const scopedBehavior = parsePluginSettings(candidateInput?.behavior);
    const scopedLayout = parseSectionLayout(candidateInput?.layout);
    const mcp = parseDesiredMcpStates(candidateInput?.mcp);
    if (Object.keys(scopedBehavior).length > 0 || scopedLayout || Object.keys(mcp).length > 0) {
      worktrees.set(scope, {
        ...Object.keys(scopedBehavior).length > 0 && { behavior: scopedBehavior },
        ...scopedLayout && { layout: scopedLayout },
        ...Object.keys(mcp).length > 0 && { mcp }
      });
    }
  }
  return Object.fromEntries(worktrees);
}
function parseServerId(value) {
  if (typeof value !== "string")
    return;
  return /^srv:[a-zA-Z0-9._-]+$/u.test(value) ? value : undefined;
}
function parsePreferencesDocument(value) {
  const input = record(value);
  if (!input)
    throw new Error("Invalid preferences document");
  const globalInput = record(input.global);
  const behavior = parsePluginSettings(globalInput?.behavior);
  const layout = parseSectionLayout(globalInput?.layout);
  const globalMcp = parseDesiredMcpStates(globalInput?.mcp);
  const worktrees = parseWorktrees(input.worktrees);
  const userInput = record(input.user);
  const serverId = parseServerId(userInput?.serverId);
  const mcpPresets = parseMcpPresets(userInput?.mcpPresets);
  const favoriteMcpServers = parseStringList(userInput?.favoriteMcpServers);
  const mcpServerGroups = parseMcpServerGroups(userInput?.mcpServerGroups);
  const mcpRowOrder = parseMcpRowOrder(userInput?.mcpRowOrder);
  const mcpGroupAfterRow = parseGroupAfterRow(userInput?.mcpGroupAfterRow);
  const mcpGroupEdits = transitions(userInput?.mcpGroupEdits);
  const mcpServerGroupPaths = parseMcpGroupPaths(userInput?.mcpServerGroupPaths);
  const mcpServerGroupOrder = parseMcpGroupOrder(userInput?.mcpServerGroupOrder);
  return {
    global: {
      ...Object.keys(behavior).length > 0 && { behavior },
      ...layout && { layout },
      ...Object.keys(globalMcp).length > 0 && { mcp: globalMcp }
    },
    worktrees,
    user: {
      ...serverId && { serverId },
      ...Object.keys(mcpPresets).length > 0 && { mcpPresets },
      ...favoriteMcpServers?.length && { favoriteMcpServers },
      ...Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups },
      ...mcpRowOrder.length > 0 && { mcpRowOrder },
      ...Object.keys(mcpGroupAfterRow).length > 0 && { mcpGroupAfterRow },
      ...mcpGroupEdits.length > 0 && { mcpGroupEdits },
      ...mcpServerGroupPaths.length > 0 && { mcpServerGroupPaths },
      ...Object.keys(mcpServerGroupOrder).length > 0 && { mcpServerGroupOrder }
    }
  };
}
function parseValues(value) {
  if (!value)
    return {};
  return {
    behavior: parsePluginSettings(value.behavior),
    layout: parseSectionLayout(value.layout),
    desiredMcpStates: parseDesiredMcpStates(value.desiredMcpStates)
  };
}
function resolvePreferences(input) {
  const layers = [
    parseValues(input.pluginOptions),
    parseValues(input.global),
    parseValues(input.worktree),
    parseValues(input.session)
  ];
  const behavior = { ...input.builtIns.behavior };
  const expanded = { ...input.builtIns.layout.expanded };
  const desiredMcpStates = new Map(Object.entries(input.builtIns.desiredMcpStates));
  for (const layer of layers) {
    const sectionItemLimits = { ...behavior.sectionItemLimits, ...layer.behavior?.sectionItemLimits };
    Object.assign(behavior, layer.behavior);
    behavior.sectionItemLimits = sectionItemLimits;
    Object.assign(expanded, layer.layout?.expanded);
    const desiredEntries = Object.entries(layer.desiredMcpStates ?? {});
    for (const [name, state] of desiredEntries)
      desiredMcpStates.set(name, state);
  }
  return { behavior, layout: { expanded }, desiredMcpStates: Object.fromEntries(desiredMcpStates) };
}

// src/entities/preferences/model/reducer.ts
function targetPreferences(document, target) {
  if (target.kind === "global")
    return document.global;
  return Object.hasOwn(document.worktrees, target.key) ? document.worktrees[target.key] : {};
}
function isEmptyScope(value) {
  return !value.behavior && !value.layout && !value.mcp;
}
function canonicalGroupPath(path) {
  return canonicalGroupStoragePath(path);
}
function groupSegments(path) {
  const canonical = canonicalGroupPath(path);
  const parsed = parseServerGroupIdentity(canonical);
  if (parsed)
    return { scoped: true, root: parsed.root, relative: parsed.segments };
  return { scoped: false, root: "", relative: canonical.split("/").filter(Boolean) };
}
function sameRelativePrefix(candidate, target) {
  return candidate.length >= target.length && target.every((segment, index) => candidate[index] === segment);
}
function addMcpGroupPath(paths, path) {
  const canonical = canonicalGroupPath(path);
  if (!canonical)
    return;
  const segments = groupSegments(canonical);
  if (segments.scoped) {
    for (let index = 1;index <= segments.relative.length; index += 1) {
      paths.add([segments.root, ...segments.relative.slice(0, index)].join("/"));
    }
    return;
  }
  for (let index = 1;index <= segments.relative.length; index += 1) {
    paths.add(segments.relative.slice(0, index).join("/"));
  }
}
function deletedGroupReplacement(value, target, parentPath, directReplacement) {
  const candidate = groupSegments(value);
  const removed = groupSegments(target);
  if (candidate.scoped !== removed.scoped)
    return;
  if (candidate.scoped && candidate.root !== removed.root)
    return;
  if (!sameRelativePrefix(candidate.relative, removed.relative))
    return;
  if (candidate.relative.length === removed.relative.length)
    return directReplacement;
  const suffix = candidate.relative.slice(removed.relative.length);
  if (removed.scoped) {
    const parent = groupSegments(parentPath);
    if (!parent.scoped)
      return "";
    return [parent.root, ...parent.relative, ...suffix].join("/");
  }
  return parentPath ? [canonicalGroupPath(parentPath), ...suffix].join("/") : "";
}
function uniqueOrderNames(names) {
  const seen = new Set;
  const result = [];
  for (const name of names) {
    if (seen.has(name))
      continue;
    seen.add(name);
    result.push(name);
  }
  return result;
}
function rewriteDeletedGroupOrder(order, target, parentPath, segment) {
  const removed = groupSegments(target);
  const parent = groupSegments(parentPath);
  const targetKey = groupPathKey(target);
  const parentKey = groupPathKey(parentPath);
  const grouped = new Map;
  const addEntry = (rawKey, list) => {
    const key = canonicalGroupPath(rawKey);
    const identity = groupPathKey(key);
    const existing = grouped.get(identity);
    if (existing)
      existing.list = uniqueOrderNames([...existing.list, ...list]);
    else
      grouped.set(identity, { key, list: [...list] });
  };
  let deletedChildren = [];
  for (const [rawKey, list] of Object.entries(order)) {
    const key = canonicalGroupPath(rawKey);
    const keySegments = groupSegments(key);
    if (groupPathKey(key) === targetKey) {
      deletedChildren = list;
      continue;
    }
    if (keySegments.scoped === removed.scoped && (!keySegments.scoped || keySegments.root === removed.root) && keySegments.relative.length > removed.relative.length && sameRelativePrefix(keySegments.relative, removed.relative)) {
      if (!parentPath)
        continue;
      const suffix = keySegments.relative.slice(removed.relative.length);
      const promoted = parent.scoped ? [parent.root, ...parent.relative, ...suffix].join("/") : [parent.relative.join("/"), ...suffix].join("/");
      addEntry(promoted, list);
      continue;
    }
    addEntry(key, list);
  }
  const parentEntry = grouped.get(parentKey) ?? { key: canonicalGroupPath(parentPath), list: [] };
  const parentList = [...parentEntry.list];
  const children = parentPath ? uniqueOrderNames(deletedChildren.filter((name) => name !== segment)) : [];
  const index = parentList.indexOf(segment);
  if (index === -1)
    parentList.push(...children);
  else
    parentList.splice(index, 1, ...children);
  const cleaned = uniqueOrderNames(parentList);
  if (cleaned.length > 0)
    grouped.set(parentKey, { ...parentEntry, list: cleaned });
  else
    grouped.delete(parentKey);
  for (const key of Object.keys(order))
    delete order[key];
  for (const entry of grouped.values())
    Object.defineProperty(order, entry.key, { value: entry.list, enumerable: true, configurable: true, writable: true });
}
function removeDeletedGroup(groupPaths, assignments, order, path) {
  const target = canonicalGroupPath(path);
  if (!target)
    return;
  const targetSegments = groupSegments(target);
  if (targetSegments.scoped && targetSegments.relative.length === 0)
    return;
  const slash = target.lastIndexOf("/");
  const parentPath = slash === -1 ? "" : target.slice(0, slash);
  const segment = slash === -1 ? target : target.slice(slash + 1);
  const parentSegments = groupSegments(parentPath);
  const parentIsScopeRoot = parentSegments.scoped && parentSegments.relative.length === 0;
  const directReplacement = parentIsScopeRoot ? "" : parentPath;
  for (const key of Object.keys(assignments)) {
    if (!scopedMcpIdentity(key))
      continue;
    const replacement = deletedGroupReplacement(assignments[key], target, parentPath, directReplacement);
    if (replacement === undefined)
      continue;
    if (replacement)
      assignments[key] = replacement;
    else
      delete assignments[key];
  }
  const nextPaths = new Set;
  for (const pathValue of groupPaths) {
    const replacement = deletedGroupReplacement(pathValue, target, parentPath, directReplacement);
    if (replacement === undefined) {
      nextPaths.add(pathValue);
      continue;
    }
    if (replacement)
      addMcpGroupPath(nextPaths, replacement);
  }
  if (parentPath && !parentIsScopeRoot)
    addMcpGroupPath(nextPaths, parentPath);
  for (const pathValue of groupPaths)
    groupPaths.delete(pathValue);
  for (const pathValue of nextPaths)
    groupPaths.add(pathValue);
  rewriteDeletedGroupOrder(order, target, parentPath, segment);
}
function updateScopes(current, update) {
  const target = update.target ?? (update.mcp?.scope ? targetForLegacyScope(update.mcp.scope) : { kind: "global" });
  const existing = targetPreferences(current, target);
  const behavior = { ...existing.behavior, ...parsePluginSettings(update.behavior) };
  const mcpUpdate = {
    ...update.mcp?.states,
    ...update.mcp?.name && update.mcp.state && { [update.mcp.name]: update.mcp.state }
  };
  const mcp = parseDesiredMcpStates({
    ...!update.clearMcp && existing.mcp,
    ...mcpUpdate
  });
  const scope = {
    ...Object.keys(behavior).length > 0 && { behavior },
    ...existing.layout && { layout: existing.layout },
    ...Object.keys(mcp).length > 0 && { mcp }
  };
  const worktrees = new Map(Object.entries(current.worktrees));
  if (target.kind === "worktree") {
    if (isEmptyScope(scope))
      worktrees.delete(target.key);
    else
      worktrees.set(target.key, scope);
  }
  if (update.clearAllMcp) {
    for (const [key, value] of worktrees) {
      if (!value.mcp)
        continue;
      const rest = { ...value };
      delete rest.mcp;
      if (isEmptyScope(rest))
        worktrees.delete(key);
      else
        worktrees.set(key, rest);
    }
  }
  let globalScope = target.kind === "global" ? scope : current.global;
  if (update.clearAllMcp && globalScope.mcp) {
    const rest = { ...globalScope };
    delete rest.mcp;
    globalScope = rest;
  }
  return { global: globalScope, worktrees: Object.fromEntries(worktrees) };
}
function findKey(map, match) {
  for (const key of map.keys()) {
    if (match(key))
      return key;
  }
  return;
}
function updatePresets(current, update) {
  const mcpPresets = new Map(Object.entries(update.user?.mcpPresets ?? current.user.mcpPresets ?? {}));
  const mcpPresetUpdate = update.user?.mcpPreset;
  if (mcpPresetUpdate) {
    const requested = mcpPresetUpdate.name.trim();
    const existingName = findKey(mcpPresets, (name) => name.toLocaleLowerCase() === requested.toLocaleLowerCase());
    if (mcpPresetUpdate.operation === "save" && requested && !existingName) {
      const states = parseDesiredMcpStates(mcpPresetUpdate.states);
      if (Object.keys(states).length > 0)
        mcpPresets.set(requested, states);
    }
    if (mcpPresetUpdate.operation === "update" && existingName) {
      const states = parseDesiredMcpStates(mcpPresetUpdate.states);
      if (Object.keys(states).length > 0)
        mcpPresets.set(existingName, states);
    }
    if (mcpPresetUpdate.operation === "rename" && requested) {
      const previous = findKey(mcpPresets, (name) => name.toLocaleLowerCase() === mcpPresetUpdate.previousName.toLocaleLowerCase());
      if (previous && (!existingName || existingName === previous)) {
        const states = mcpPresets.get(previous);
        mcpPresets.delete(previous);
        mcpPresets.set(requested, states);
      }
    }
    if (mcpPresetUpdate.operation === "delete" && existingName)
      mcpPresets.delete(existingName);
  }
  return parseMcpPresets(Object.fromEntries(mcpPresets));
}
function updateFavorites(current, update) {
  const favoriteMcpServers = new Set(current.user.favoriteMcpServers);
  const mcpFavorite = update.user?.favoriteMcpServer;
  if (mcpFavorite?.name) {
    if (mcpFavorite.favorite)
      favoriteMcpServers.add(mcpFavorite.name);
    else
      favoriteMcpServers.delete(mcpFavorite.name);
  }
  return favoriteMcpServers;
}
function updateGroups(current, update) {
  const mcpServerGroups = assignMcpGroup(current.user.mcpServerGroups, update.user?.mcpServerGroup?.name, update.user?.mcpServerGroup?.group);
  const groupPaths = new Set(parseMcpGroupPaths(current.user.mcpServerGroupPaths));
  const move = update.user?.mcpServerGroup;
  const mcpRowOrder = parseMcpRowOrder(move?.order ?? current.user.mcpRowOrder);
  const anchors = parseGroupAfterRow(current.user.mcpGroupAfterRow);
  if (move) {
    const identity = scopedMcpIdentity(move.name);
    const destination = move.group || identity && serverGroupScopeKey(identity[0]);
    for (const [path, row] of Object.entries(anchors)) {
      const parent = path.slice(0, path.lastIndexOf("/"));
      if (row === move.name && parent !== destination)
        delete anchors[path];
      if (row === move.afterRow && parent === destination)
        anchors[path] = move.name;
    }
    const from = current.user.mcpServerGroups && Object.hasOwn(current.user.mcpServerGroups, move.name) ? current.user.mcpServerGroups[move.name] : undefined;
    if (identity && from)
      addMcpGroupPath(groupPaths, from);
  }
  createGroup(groupPaths, update);
  const mcpServerGroupOrder = updateOrder(current, update);
  const groupDelete = update.user?.mcpServerGroupDelete;
  if (groupDelete?.path) {
    removeDeletedGroup(groupPaths, mcpServerGroups, mcpServerGroupOrder, groupDelete.path);
    const deleted = canonicalGroupPath(groupDelete.path);
    const parent = deleted.slice(0, Math.max(0, deleted.lastIndexOf("/")));
    for (const [path, row] of Object.entries(anchors)) {
      if (path !== deleted && !path.startsWith(`${deleted}/`))
        continue;
      delete anchors[path];
      if (path !== deleted && parent)
        anchors[parent + path.slice(deleted.length)] = row;
    }
  }
  return { mcpServerGroups, mcpRowOrder, anchors, groupPaths, mcpServerGroupOrder };
}
function createGroup(groupPaths, update) {
  const groupCreate = update.user?.mcpServerGroupCreate;
  if (groupCreate?.name) {
    const rawParent = typeof groupCreate.parent === "string" ? groupCreate.parent : "";
    const parent = normalizeGroupStorageValue(rawParent, true);
    const name = groupCreate.name.trim();
    if (name && !name.includes("/") && (!rawParent.trim() || parent)) {
      const fullPath = parent ? [parent, name].join("/") : name;
      const stored = normalizeGroupStorageValue(fullPath);
      if (stored)
        addMcpGroupPath(groupPaths, stored);
    }
  }
}
function updateOrder(current, update) {
  const mcpServerGroupOrder = new Map(Object.entries(parseMcpGroupOrder(current.user.mcpServerGroupOrder)));
  const groupOrderUpdate = update.user?.mcpServerGroupOrder;
  if (groupOrderUpdate) {
    const rawParent = typeof groupOrderUpdate.parent === "string" ? groupOrderUpdate.parent : "";
    const parent = normalizeGroupStorageValue(rawParent, true);
    const order = parseGroupOrderNames(groupOrderUpdate.order, parent);
    if (!rawParent.trim() || parent) {
      const existingKey = findKey(mcpServerGroupOrder, (key) => groupPathKey(key) === groupPathKey(parent));
      const key = existingKey ?? parent;
      if (order.length > 0)
        mcpServerGroupOrder.set(key, order);
      else
        mcpServerGroupOrder.delete(key);
    }
  }
  return Object.fromEntries(mcpServerGroupOrder);
}
function applyPreferencesUpdate(current, update) {
  const parsedMcpPresets = updatePresets(current, update);
  const favoriteMcpServers = updateFavorites(current, update);
  const { mcpServerGroups, mcpRowOrder, anchors, groupPaths, mcpServerGroupOrder } = updateGroups(current, update);
  return {
    ...updateScopes(current, update),
    user: {
      ...current.user.serverId && { serverId: current.user.serverId },
      ...Object.keys(parsedMcpPresets).length > 0 && { mcpPresets: parsedMcpPresets },
      ...favoriteMcpServers.size > 0 && { favoriteMcpServers: [...favoriteMcpServers].sort() },
      ...Object.keys(mcpServerGroups).length > 0 && { mcpServerGroups: parseMcpServerGroups(mcpServerGroups) },
      ...mcpRowOrder.length > 0 && { mcpRowOrder },
      ...Object.keys(anchors).length > 0 && { mcpGroupAfterRow: anchors },
      ...current.user.mcpGroupEdits && { mcpGroupEdits: current.user.mcpGroupEdits },
      ...groupPaths.size > 0 && { mcpServerGroupPaths: parseMcpGroupPaths([...groupPaths]) },
      ...Object.keys(mcpServerGroupOrder).length > 0 && {
        mcpServerGroupOrder: parseMcpGroupOrder(mcpServerGroupOrder)
      }
    }
  };
}
function targetForLegacyScope(scope) {
  return scope === "global" ? { kind: "global" } : { kind: "worktree", key: scope };
}

// src/entities/preferences/model/preferences-controller.ts
function targetKey(target) {
  return target.kind === "global" ? "global" : `worktree:${target.key}`;
}
function targetForScope(scope) {
  return scope === "global" ? { kind: "global" } : { kind: "worktree", key: scope };
}
function values(scope) {
  if (!scope)
    return;
  return {
    behavior: scope.behavior,
    layout: scope.layout,
    desiredMcpStates: scope.mcp
  };
}
function mergeSessionLayout(base, session) {
  return {
    expanded: { ...base?.expanded, ...session.expanded }
  };
}
function createPreferencesModel(ports, defaults, store, configured = {}) {
  const builtIns = builtInPreferences(defaults);
  const [resolved, setResolved] = createSignal5(resolvePreferences({ builtIns, pluginOptions: configured }));
  const [activeTarget, setActiveTarget] = createSignal5({ kind: "global" });
  const [preferenceScope, setPreferenceScope] = createSignal5("global");
  const [mcpPresets, setMcpPresets] = createSignal5(configured.mcpPresets ?? {});
  const [favoriteMcpServers, setFavoriteMcpServers] = createSignal5(new Set);
  const tuiGroups = (groups) => Object.fromEntries(Object.entries(groups).filter(([key, value]) => !scopedMcpIdentity(key) && !parseServerGroupIdentity(value)));
  const [mcpServerGroups, setMcpServerGroups] = createSignal5(tuiGroups(configured.mcpServerGroups ?? {}));
  const [ready, setReady] = createSignal5(false);
  const [revision, setRevision] = createSignal5(0);
  const sessionLayouts = new Map;
  const pendingUpdates = [];
  const pendingFavoriteToggles = [];
  let document = emptyPreferencesDocument();
  let isHydrated = false;
  let hydration;
  let mcpPresetRevision = 0;
  let mcpPresetReconciliation = Promise.resolve();
  let updateRevision = 0;
  let reloading;
  let isPersistenceWarningShown = false;
  function showPersistenceWarning(cause) {
    if (isPersistenceWarningShown)
      return;
    isPersistenceWarningShown = true;
    ports.notifications.show({
      variant: "warning",
      title: "MCP Deck settings",
      message: cause instanceof Error ? cause.message : "MCP Deck settings could not be saved"
    });
  }
  function persist(request) {
    request.then(() => {
      isPersistenceWarningShown = false;
    }).catch(showPersistenceWarning);
  }
  function validKey(value) {
    try {
      return ports.validKey(value);
    } catch {
      return false;
    }
  }
  function resolveTarget(target, session = true) {
    const worktree = target.kind === "worktree" ? document.worktrees[target.key] : undefined;
    const globalSession = session ? sessionLayouts.get("global") : undefined;
    const global = values(document.global);
    const result = resolvePreferences({
      builtIns,
      pluginOptions: configured,
      global: {
        ...global,
        ...globalSession && { layout: mergeSessionLayout(document.global.layout, globalSession) }
      },
      worktree: values(worktree),
      session: session && target.kind === "worktree" ? { layout: sessionLayouts.get(targetKey(target)) } : undefined
    });
    return {
      ...result,
      behavior: {
        ...result.behavior,
        focusKey: validKey(result.behavior.focusKey) ? result.behavior.focusKey : defaults.focusKey
      }
    };
  }
  function refreshResolved() {
    setResolved(resolveTarget(activeTarget()));
    setRevision((value) => value + 1);
  }
  function selectedTarget() {
    const active = activeTarget();
    return preferenceScope() === "worktree" && active.kind === "worktree" ? active : { kind: "global" };
  }
  function selectedResolved() {
    revision();
    return resolveTarget(selectedTarget(), false);
  }
  function update(change) {
    updateRevision++;
    document = applyPreferencesUpdate(document, change);
    if (isHydrated)
      persist(store.update(change));
    else
      pendingUpdates.push(change);
    refreshResolved();
  }
  function applyDocument(value) {
    document = value;
    setMcpPresets({ ...configured.mcpPresets, ...value.user.mcpPresets });
    setFavoriteMcpServers(new Set(value.user.favoriteMcpServers));
    setMcpServerGroups(tuiGroups({ ...configured.mcpServerGroups, ...value.user.mcpServerGroups }));
    setReady(true);
    refreshResolved();
  }
  async function loadWithRetry() {
    let lastError;
    for (let attempt = 0;attempt < 3; attempt++) {
      try {
        const loaded = await store.load();
        isPersistenceWarningShown = false;
        return loaded;
      } catch (error) {
        lastError = error;
        if (attempt < 2)
          await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
      }
    }
    showPersistenceWarning(lastError);
    return emptyPreferencesDocument();
  }
  function load() {
    if (isHydrated)
      return Promise.resolve();
    if (hydration)
      return hydration;
    hydration = loadWithRetry().then((loaded) => {
      document = loaded;
      for (const change of pendingUpdates)
        document = applyPreferencesUpdate(document, change);
      if (pendingFavoriteToggles.length > 0) {
        const favorites = new Set(document.user.favoriteMcpServers);
        const queuedFavorites = [...pendingFavoriteToggles];
        pendingFavoriteToggles.length = 0;
        for (const name of queuedFavorites) {
          const favorite = !favorites.has(name);
          if (favorite)
            favorites.add(name);
          else
            favorites.delete(name);
          const change = { user: { favoriteMcpServer: { name, favorite } } };
          document = applyPreferencesUpdate(document, change);
          pendingUpdates.push(change);
        }
      }
      isHydrated = true;
      const queued = [...pendingUpdates];
      pendingUpdates.length = 0;
      for (const change of queued)
        persist(store.update(change));
      applyDocument(document);
    });
    return hydration;
  }
  async function reloadFromFile() {
    if (reloading)
      return reloading;
    const request = (async () => {
      await load();
      while (true) {
        const observedRevision = updateRevision;
        await store.flush();
        await mcpPresetReconciliation;
        const latest = await store.load();
        if (observedRevision !== updateRevision)
          continue;
        isPersistenceWarningShown = false;
        sessionLayouts.clear();
        applyDocument(latest);
        return;
      }
    })();
    reloading = request;
    try {
      await request;
    } finally {
      if (reloading === request)
        reloading = undefined;
    }
  }
  function setSessionLayout(layout) {
    sessionLayouts.set(targetKey(activeTarget()), layout);
    refreshResolved();
  }
  function persistMcpPresets(next, mcpPreset) {
    const generation = ++mcpPresetRevision;
    setMcpPresets(next);
    update({ user: { mcpPreset } });
    if (!isHydrated)
      return;
    mcpPresetReconciliation = store.flush().then(() => store.load()).then((latest) => {
      if (generation !== mcpPresetRevision)
        return;
      const actual = latest.user.mcpPresets ?? {};
      document = {
        ...document,
        user: { ...document.user, mcpPresets: Object.keys(actual).length > 0 ? actual : undefined }
      };
      setMcpPresets({ ...configured.mcpPresets, ...actual });
      const name = Object.keys(actual).find((candidate) => candidate.toLocaleLowerCase() === mcpPreset.name.toLocaleLowerCase());
      let isApplied;
      if (mcpPreset.operation === "delete")
        isApplied = !name;
      else if (mcpPreset.operation === "rename") {
        isApplied = name === mcpPreset.name && (mcpPreset.previousName === mcpPreset.name || !Object.hasOwn(actual, mcpPreset.previousName));
      } else {
        isApplied = Boolean(name) && Object.keys(actual[name]).length === Object.keys(mcpPreset.states).length && Object.entries(mcpPreset.states).every(([server, state]) => actual[name][server] === state);
      }
      if (!isApplied) {
        ports.notifications.show({
          variant: "warning",
          title: "MCP presets",
          message: "Preset changed in another OpenCode instance; reloaded saved presets"
        });
      }
    }).catch(showPersistenceWarning);
  }
  function requireHydration() {
    load();
    if (!isHydrated)
      throw new Error("MCP Deck preferences are still loading");
  }
  function toggleFavoriteMcpServer(name) {
    if (!name)
      return;
    if (!isHydrated) {
      pendingFavoriteToggles.push(name);
      load();
      return;
    }
    const next = new Set(favoriteMcpServers());
    if (next.has(name))
      next.delete(name);
    else
      next.add(name);
    setFavoriteMcpServers(next);
    update({ user: { favoriteMcpServer: { name, favorite: next.has(name) } } });
  }
  return {
    expanded: () => resolved().layout.expanded,
    focusKey: () => resolved().behavior.focusKey,
    persistMcp: () => resolved().behavior.persistMcp,
    cornerFont: () => resolved().behavior.cornerFont,
    iconStyle: () => resolved().behavior.iconStyle,
    rowDensity: () => resolved().behavior.rowDensity,
    selectedPersistMcp: () => selectedResolved().behavior.persistMcp,
    mcpPresets,
    favoriteMcpServers,
    toggleFavoriteMcpServer,
    mcpServerGroups,
    setMcpServerGroup(name, value) {
      load();
      const next = assignMcpGroup(mcpServerGroups(), name, value);
      if (!value && Object.hasOwn(configured.mcpServerGroups ?? {}, name)) {
        next[name] = configured.mcpServerGroups[name];
        ports.notifications.show({
          variant: "info",
          title: "MCP groups",
          message: `${name} uses a configured default group (${configured.mcpServerGroups[name]}).`
        });
      }
      setMcpServerGroups(tuiGroups(next));
      update({ user: { mcpServerGroup: { name, group: value } } });
    },
    ready,
    preferenceScope,
    selectedScopeKey: () => targetKey(selectedTarget()),
    canUseWorktreeScope: () => activeTarget().kind === "worktree",
    activeWorktreeLabel: () => {
      const target = activeTarget();
      return target.kind === "worktree" ? target.key : "";
    },
    preferenceScopeLabel: () => {
      const target = activeTarget();
      return preferenceScope() === "worktree" && target.kind === "worktree" ? target.key : "Global";
    },
    load,
    setActiveScope(scope) {
      const next = targetForScope(scope);
      if (targetKey(next) === targetKey(activeTarget()))
        return;
      setActiveTarget(next);
      if (next.kind === "global" && preferenceScope() === "worktree")
        setPreferenceScope("global");
      refreshResolved();
    },
    setPreferenceScope(scope) {
      setPreferenceScope(scope === "worktree" && activeTarget().kind === "global" ? "global" : scope);
      setRevision((value) => value + 1);
    },
    async flush() {
      await hydration;
      await store.flush();
      await mcpPresetReconciliation;
    },
    reloadFromFile,
    toggleSectionExpanded(name) {
      load();
      setSessionLayout({
        expanded: { [name]: !resolved().layout.expanded[name] }
      });
    },
    ...createPreferencePresetActions({
      requireHydration,
      mcpPresets,
      isConfiguredOnlyPreset: (name) => Object.hasOwn(configured.mcpPresets ?? {}, name) && !Object.hasOwn(document.user.mcpPresets ?? {}, name),
      persistMcpPresets
    }),
    toggleMcpPersistence() {
      load();
      update({ target: selectedTarget(), behavior: { persistMcp: !selectedResolved().behavior.persistMcp } });
    },
    resetMcpStates() {
      load();
      update({ target: selectedTarget(), clearMcp: true });
    },
    desiredMcpStates(scope) {
      revision();
      return resolveTarget(targetForScope(scope), false).desiredMcpStates;
    },
    desiredMcpState(scope, name) {
      revision();
      const states = resolveTarget(targetForScope(scope), false).desiredMcpStates;
      return Object.hasOwn(states, name) ? states[name] : undefined;
    },
    setDesiredMcpState(scope, name, state) {
      load();
      update({ target: targetForScope(scope), mcp: { name, state } });
    },
    setDesiredMcpStates(scope, states) {
      load();
      update({ target: targetForScope(scope), mcp: { states } });
    }
  };
}

// src/entities/preferences/tui.ts
function createPreferencesController(api, defaults, store, configured = {}) {
  return createPreferencesModel({
    notifications: { show: (input) => api.ui.toast({ ...input, duration: 4000 }) },
    validKey: (value) => api.keymap?.parseKeySequence ? api.keymap.parseKeySequence(value).length > 0 : Boolean(value.trim())
  }, defaults, store, configured);
}
// src/entities/preferences/model/configured-defaults.ts
function record2(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return;
  return value;
}
function present(value) {
  return value && Object.keys(value).length > 0;
}
function parseConfiguredDefaults(value) {
  const input = record2(value);
  if (!input)
    throw new Error("Expected a JSON object");
  const behavior = parsePluginSettings(input.behavior);
  const layout = parseSectionLayout(input.layout);
  const desiredMcpStates = parseDesiredMcpStates(input.mcp ?? input.desiredMcpStates);
  const mcpPresets = parseMcpPresets(input.mcpPresets);
  const mcpServerGroups = parseMcpServerGroups(input.mcpServerGroups);
  return {
    ...present(behavior) && { behavior },
    ...layout && { layout },
    ...present(desiredMcpStates) && { desiredMcpStates },
    ...present(mcpPresets) && { mcpPresets },
    ...present(mcpServerGroups) && { mcpServerGroups }
  };
}
function mergeRecords(left, right) {
  const result = { ...left };
  for (const [key, value] of Object.entries(right)) {
    const previous = record2(result[key]);
    const next = record2(value);
    result[key] = previous && next ? mergeRecords(previous, next) : value;
  }
  return result;
}
function mergeConfiguredDefaults(...layers) {
  let merged = {};
  for (const layer of layers) {
    if (layer)
      merged = mergeRecords(merged, layer);
  }
  return parseConfiguredDefaults(merged);
}
function configuredDefaultsFromPluginOptions(options) {
  return mergeConfiguredDefaults({ behavior: pluginConfig(options) }, parseConfiguredDefaults(options ?? {}));
}
// src/entities/preferences/model/store.ts
import { randomUUID } from "crypto";
import { link, lstat, mkdir, readFile, readdir, rename, rm, unlink, writeFile } from "fs/promises";
import { join, resolve } from "path";
var LOCK_TIMEOUT_MS = 3000;
var CORRUPT_LOCK_GRACE_MS = 250;
var ORPHAN_CLEANUP_AGE_MS = 1e4;
var BACKOFF_MS = [10, 15, 25, 40, 50];
var WINDOWS_TRANSIENT_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
var WINDOWS_RETRY_DELAYS_MS = [5, 10, 20, 40];
var sharedStores = new Map;
function errno(error, code) {
  return error instanceof Error && "code" in error && error.code === code;
}
function isWindowsTransientError(error) {
  return process.platform === "win32" && error instanceof Error && "code" in error && typeof error.code === "string" && WINDOWS_TRANSIENT_CODES.has(error.code);
}
function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}
async function retryWindowsTransient(operation) {
  for (let attempt = 0;; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isWindowsTransientError(error) || attempt >= WINDOWS_RETRY_DELAYS_MS.length)
        throw error;
      await delay(WINDOWS_RETRY_DELAYS_MS[attempt]);
    }
  }
}
async function unlinkIfPresent(path, ignoreWindowsContention = false) {
  try {
    await retryWindowsTransient(() => unlink(path));
  } catch (error) {
    if (errno(error, "ENOENT"))
      return;
    if (ignoreWindowsContention && isWindowsTransientError(error))
      return;
    throw error;
  }
}
function isValidPid(pid) {
  return typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0;
}
function createPreferencesStore(stateDirectory) {
  const directory = join(stateDirectory, PLUGIN_ID);
  const file = join(directory, "preferences.json");
  const lock = join(directory, "preferences.lock");
  let writes = Promise.resolve();
  let pendingWrites = 0;
  async function inspectLock() {
    const info = await retryWindowsTransient(() => lstat(lock)).catch((error) => {
      if (errno(error, "ENOENT"))
        return;
      throw error;
    });
    if (!info)
      return { kind: "missing" };
    if (!info.isFile())
      return { kind: "corrupt", mtimeMs: info.mtimeMs };
    const source = await retryWindowsTransient(() => readFile(lock, "utf8")).catch((error) => {
      if (errno(error, "ENOENT"))
        return;
      if (errno(error, "EISDIR"))
        return null;
      throw error;
    });
    if (source === undefined)
      return { kind: "missing" };
    if (source === null)
      return { kind: "corrupt", mtimeMs: info.mtimeMs };
    try {
      const value = JSON.parse(source);
      if (typeof value?.token !== "string" || !value.token || !isValidPid(value.pid))
        return { kind: "corrupt", mtimeMs: info.mtimeMs };
      return { kind: "valid", owner: { token: value.token, pid: value.pid } };
    } catch {
      return { kind: "corrupt", mtimeMs: info.mtimeMs };
    }
  }
  async function readLockOwner() {
    const inspected = await inspectLock();
    return inspected.kind === "valid" ? inspected.owner : undefined;
  }
  function processIsAlive(pid) {
    if (!isValidPid(pid))
      return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return !errno(error, "ESRCH");
    }
  }
  async function moveLockToTombstone(suffix) {
    const tombstone = `${lock}.${suffix}.${randomUUID()}`;
    try {
      await retryWindowsTransient(() => rename(lock, tombstone));
    } catch (error) {
      if (errno(error, "ENOENT"))
        return false;
      throw error;
    }
    await retryWindowsTransient(() => rm(tombstone, { recursive: true, force: true })).catch((error) => {
      if (!isWindowsTransientError(error))
        throw error;
    });
    return true;
  }
  async function liveRecoveryMarkers(prefix = "preferences.lock.recover.") {
    const entries = await readdir(directory);
    const markers = [];
    const now = Date.now();
    for (const entry of entries) {
      if (entry.startsWith("preferences.lock.") && (entry.endsWith(".candidate") || entry.startsWith("preferences.lock.stale.") || entry.startsWith("preferences.lock.released.") || entry.startsWith("preferences.lock.corrupt."))) {
        const path = join(directory, entry);
        const info = await lstat(path).catch(() => {});
        if (info && now - info.mtimeMs > ORPHAN_CLEANUP_AGE_MS)
          await rm(path, { recursive: true, force: true }).catch(() => {});
        continue;
      }
      if (!entry.startsWith(prefix) || entry.endsWith(".candidate"))
        continue;
      const path = join(directory, entry);
      const markerOwner = await readFile(path, "utf8").then((source) => JSON.parse(source)).catch(() => {});
      if (isValidPid(markerOwner?.pid) && processIsAlive(markerOwner.pid))
        markers.push(path);
      else
        await unlinkIfPresent(path, true);
    }
    return markers.sort();
  }
  async function reapStaleLock(owner) {
    const token = Buffer.from(owner.token).toString("base64url");
    const prefix = `preferences.lock.recover.${token}.`;
    const recovery = join(directory, `${prefix}${Date.now().toString().padStart(13, "0")}.${process.pid}.${randomUUID()}`);
    const markers = await liveRecoveryMarkers(prefix);
    if (markers.length > 0)
      return false;
    const candidate = `${recovery}.candidate`;
    await writeFile(candidate, JSON.stringify({ token: owner.token, pid: process.pid }), { flag: "wx", mode: 384 });
    try {
      await retryWindowsTransient(() => rename(candidate, recovery));
      await delay(10);
      const liveMarkers = await liveRecoveryMarkers(prefix);
      if (liveMarkers[0] !== recovery)
        return false;
      const current = await readLockOwner();
      if (current?.token !== owner.token || processIsAlive(current.pid))
        return false;
      return moveLockToTombstone("stale");
    } finally {
      await unlinkIfPresent(candidate, true);
      await unlinkIfPresent(recovery, true);
    }
  }
  async function reapCorruptLock(mtimeMs) {
    if (Date.now() - mtimeMs < CORRUPT_LOCK_GRACE_MS)
      return false;
    const prefix = "preferences.lock.recover.corrupt.";
    const recovery = join(directory, `${prefix}${Date.now().toString().padStart(13, "0")}.${process.pid}.${randomUUID()}`);
    const markers = await liveRecoveryMarkers(prefix);
    if (markers.length > 0)
      return false;
    const candidate = `${recovery}.candidate`;
    await writeFile(candidate, JSON.stringify({ token: "corrupt", pid: process.pid }), { flag: "wx", mode: 384 });
    try {
      await retryWindowsTransient(() => rename(candidate, recovery));
      await delay(10);
      const liveMarkers = await liveRecoveryMarkers(prefix);
      if (liveMarkers[0] !== recovery)
        return false;
      const current = await inspectLock();
      if (current.kind !== "corrupt" || Date.now() - current.mtimeMs < CORRUPT_LOCK_GRACE_MS)
        return false;
      return moveLockToTombstone("corrupt");
    } finally {
      await unlinkIfPresent(candidate, true);
      await unlinkIfPresent(recovery, true);
    }
  }
  async function tryAcquireLock(token, candidate, deadline) {
    let acquired = false;
    let handedOff = false;
    try {
      try {
        await link(candidate, lock);
        acquired = true;
      } catch (error) {
        if (!errno(error, "EEXIST"))
          throw error;
        const inspected = await inspectLock();
        if (inspected.kind === "missing")
          return;
        if (inspected.kind === "corrupt") {
          await reapCorruptLock(inspected.mtimeMs);
          return;
        }
        if (processIsAlive(inspected.owner.pid))
          return;
        await reapStaleLock(inspected.owner);
        return;
      }
      while (true) {
        const markers = await liveRecoveryMarkers();
        if (markers.length === 0)
          break;
        if (Date.now() >= deadline)
          return;
        await delay(10);
      }
      const currentOwner = await readLockOwner();
      if (currentOwner?.token !== token)
        return;
      handedOff = true;
      return async () => {
        const current = await readLockOwner();
        if (current?.token !== token)
          throw new Error("Refusing to release a preferences lock owned by another process");
        await moveLockToTombstone("released");
      };
    } finally {
      if (acquired && !handedOff) {
        const current = await readLockOwner();
        if (current?.token === token)
          await moveLockToTombstone("released");
      }
    }
  }
  async function acquireLock() {
    await mkdir(directory, { recursive: true, mode: 448 });
    const token = randomUUID();
    const candidate = `${lock}.${token}.candidate`;
    const deadline = Date.now() + LOCK_TIMEOUT_MS;
    await writeFile(candidate, JSON.stringify({ token, pid: process.pid }), { flag: "wx", mode: 384 });
    try {
      let attempt = 0;
      while (true) {
        const release = await tryAcquireLock(token, candidate, deadline);
        if (release)
          return release;
        if (Date.now() >= deadline)
          throw new Error(`Timed out waiting for preferences lock: ${lock}`);
        const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
        const jitter = Math.floor(Math.random() * 10);
        const remaining = Math.max(1, deadline - Date.now());
        attempt += 1;
        await delay(Math.min(base + jitter, remaining));
      }
    } finally {
      await unlinkIfPresent(candidate, true);
    }
  }
  async function withLock(operation) {
    const release = await acquireLock();
    try {
      return await operation();
    } finally {
      await release();
    }
  }
  async function readSource(path) {
    return retryWindowsTransient(() => readFile(path, "utf8")).catch((error) => {
      if (errno(error, "ENOENT"))
        return;
      throw error;
    });
  }
  function parseSource(source, path) {
    try {
      return parsePreferencesDocument(JSON.parse(source));
    } catch (error) {
      if (error instanceof SyntaxError)
        throw new Error(`Malformed preferences JSON: ${path}`, { cause: error });
      throw error;
    }
  }
  async function read() {
    const source = await readSource(file);
    if (source === undefined)
      return;
    return parseSource(source, file);
  }
  async function readSnapshot() {
    const source = await readSource(file);
    if (source === undefined)
      return;
    try {
      return parseSource(source, file);
    } catch {
      return;
    }
  }
  async function write(value) {
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(value)}
`, { mode: 384 });
      await retryWindowsTransient(() => rename(temporary, file));
    } finally {
      await unlinkIfPresent(temporary, true);
    }
  }
  function enqueue(operation) {
    pendingWrites += 1;
    const result = writes.then(operation).finally(() => {
      pendingWrites -= 1;
    });
    writes = result.then(() => {}).catch(() => {});
    return result;
  }
  async function drainWrites() {
    while (pendingWrites > 0)
      await writes;
  }
  function lockedLoad() {
    return withLock(async () => await read() ?? emptyPreferencesDocument());
  }
  async function snapshot() {
    await drainWrites();
    return await readSnapshot() ?? lockedLoad();
  }
  async function readOnlySnapshot() {
    await drainWrites();
    const source = await readSource(file);
    if (source === undefined)
      return emptyPreferencesDocument();
    try {
      return parseSource(source, file);
    } catch {
      return lockedLoad();
    }
  }
  return {
    snapshot,
    readOnlySnapshot,
    transform(change) {
      return enqueue(() => withLock(async () => {
        const current = await read() ?? emptyPreferencesDocument();
        const next = change(current);
        if (next !== current)
          await write(next);
        return next;
      }));
    },
    load: snapshot,
    update(update) {
      return enqueue(() => withLock(async () => {
        const current = await read() ?? emptyPreferencesDocument();
        await write(applyPreferencesUpdate(current, update));
      }));
    },
    async flush() {
      await drainWrites();
    }
  };
}
function sharedPreferencesStore(stateDirectory) {
  const key = resolve(stateDirectory);
  let store = sharedStores.get(key);
  if (!store) {
    store = createPreferencesStore(key);
    sharedStores.set(key, store);
  }
  return store;
}
// src/features/sidebar-settings/ui/mcp-preset-preview.tsx
import { mergeProps as _$mergeProps4 } from "@opentui/solid";
import { createComponent as _$createComponent14 } from "@opentui/solid";
import { memo as _$memo9 } from "@opentui/solid";
import { For as For3, createMemo as createMemo2, onMount as onMount2 } from "solid-js";

// src/features/sidebar-settings/model/preset-preview.ts
import { createMemo } from "solid-js";
var alwaysCurrent = () => true;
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

// src/features/sidebar-settings/ui/preset-preview-frame.tsx
import { memo as _$memo7 } from "@opentui/solid";
import { use as _$use4 } from "@opentui/solid";
import { effect as _$effect10 } from "@opentui/solid";
import { createTextNode as _$createTextNode6 } from "@opentui/solid";
import { insertNode as _$insertNode6 } from "@opentui/solid";
import { insert as _$insert10 } from "@opentui/solid";
import { setProp as _$setProp10 } from "@opentui/solid";
import { createElement as _$createElement11 } from "@opentui/solid";
import { createComponent as _$createComponent12 } from "@opentui/solid";
import { useTerminalDimensions as useTerminalDimensions3 } from "@opentui/solid";
import { Show as Show3, createEffect as createEffect5, createSignal as createSignal6, onCleanup as onCleanup5 } from "solid-js";

// src/features/sidebar-settings/ui/preset-preview-actions.tsx
import { createComponent as _$createComponent10 } from "@opentui/solid";
import { effect as _$effect8 } from "@opentui/solid";
import { createTextNode as _$createTextNode4 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { insert as _$insert8 } from "@opentui/solid";
import { setProp as _$setProp8 } from "@opentui/solid";
import { createElement as _$createElement9 } from "@opentui/solid";
import { Show as Show2 } from "solid-js";
function PresetPreviewActions(props) {
  const icons = useIcons();
  return (() => {
    var _el$ = _$createElement9("box"), _el$2 = _$createElement9("box"), _el$6 = _$createElement9("box");
    _$insertNode4(_el$, _el$2);
    _$insertNode4(_el$, _el$6);
    _$setProp8(_el$, "flexDirection", "row");
    _$setProp8(_el$, "justifyContent", "space-between");
    _$setProp8(_el$2, "flexGrow", 1);
    _$insert8(_el$2, _$createComponent10(Show2, {
      get when() {
        return props.onRefresh;
      },
      get children() {
        var _el$3 = _$createElement9("text"), _el$4 = _$createTextNode4(` Refresh (`), _el$5 = _$createTextNode4(`)`);
        _$insertNode4(_el$3, _el$4);
        _$insertNode4(_el$3, _el$5);
        _$setProp8(_el$3, "onMouseUp", (event) => {
          event.stopPropagation();
          props.onRefresh?.();
        });
        _$insert8(_el$3, () => icons.icon("retry"), _el$4);
        _$insert8(_el$3, () => icons.key("ctrl+r"), _el$5);
        _$effect8((_$p) => _$setProp8(_el$3, "fg", props.api.theme.current.accent, _$p));
        return _el$3;
      }
    }));
    _$setProp8(_el$6, "flexDirection", "row");
    _$setProp8(_el$6, "gap", 1);
    _$insert8(_el$6, _$createComponent10(DialogAction, {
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
    _$insert8(_el$6, _$createComponent10(DialogAction, {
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
import { effect as _$effect9 } from "@opentui/solid";
import { createTextNode as _$createTextNode5 } from "@opentui/solid";
import { insertNode as _$insertNode5 } from "@opentui/solid";
import { insert as _$insert9 } from "@opentui/solid";
import { createComponent as _$createComponent11 } from "@opentui/solid";
import { setProp as _$setProp9 } from "@opentui/solid";
import { createElement as _$createElement10 } from "@opentui/solid";
import { For as For2 } from "solid-js";
function PresetPreviewSummary(props) {
  const icons = useIcons();
  const theme = () => props.api.theme.current;
  const color = (tone) => tone === "accent" ? theme().accent : tone === "warning" ? theme().warning : theme().textMuted;
  return (() => {
    var _el$ = _$createElement10("box");
    _$setProp9(_el$, "flexDirection", "row");
    _$setProp9(_el$, "flexWrap", "wrap");
    _$setProp9(_el$, "gap", 1);
    _$insert9(_el$, _$createComponent11(For2, {
      get each() {
        return props.stats;
      },
      children: (stat) => _$createComponent11(SelectionBox, {
        height: 1,
        get backgroundColor() {
          return theme().backgroundElement;
        },
        paddingLeft: 1,
        paddingRight: 1,
        get children() {
          var _el$2 = _$createElement10("text"), _el$3 = _$createTextNode5(` `);
          _$insertNode5(_el$2, _el$3);
          _$setProp9(_el$2, "wrapMode", "none");
          _$setProp9(_el$2, "height", 1);
          _$insert9(_el$2, () => icons.icon(stat.icon), _el$3);
          _$insert9(_el$2, () => stat.label, null);
          _$effect9((_$p) => _$setProp9(_el$2, "fg", color(stat.tone), _$p));
          return _el$2;
        }
      })
    }));
    return _el$;
  })();
}

// src/features/sidebar-settings/ui/preset-preview-frame.tsx
function PresetPreviewFrame(props) {
  const icons = useIcons();
  const dialogs = useDialogs(props.api);
  const theme = () => props.api.theme.current;
  const dimensions = useTerminalDimensions3();
  const scroll = useDialogScroll();
  const [active, setActive] = createSignal6("apply");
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
  onCleanup5(unregister);
  createEffect5(() => {
    if (!props.valid())
      dialogs.close();
  });
  return _$createComponent12(DialogSurface, {
    get api() {
      return props.api;
    },
    lift: true,
    get children() {
      return [_$createComponent12(DialogHeader, {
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
        var _el$ = _$createElement11("box"), _el$2 = _$createElement11("text"), _el$3 = _$createTextNode6(` Scope`), _el$4 = _$createElement11("text");
        _$insertNode6(_el$, _el$2);
        _$insertNode6(_el$, _el$4);
        _$setProp10(_el$, "flexDirection", "row");
        _$setProp10(_el$, "gap", 1);
        _$insertNode6(_el$2, _el$3);
        _$setProp10(_el$2, "flexShrink", 0);
        _$insert10(_el$2, () => icons.icon("scope"), _el$3);
        _$setProp10(_el$4, "flexGrow", 1);
        _$setProp10(_el$4, "wrapMode", "none");
        _$setProp10(_el$4, "truncate", true);
        _$setProp10(_el$4, "height", 1);
        _$insert10(_el$4, () => props.scope);
        _$effect10((_p$) => {
          var _v$ = theme().accent, _v$2 = theme().textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp10(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp10(_el$4, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$;
      })(), _$createComponent12(PresetPreviewSummary, {
        get api() {
          return props.api;
        },
        get stats() {
          return props.stats;
        }
      }), (() => {
        var _el$5 = _$createElement11("scrollbox"), _el$6 = _$createElement11("box");
        _$insertNode6(_el$5, _el$6);
        _$use4((node) => {
          body = node;
          scroll.ref(node);
        }, _el$5);
        _$setProp10(_el$5, "scrollX", false);
        _$setProp10(_el$5, "contentOptions", {
          minHeight: 0
        });
        _$setProp10(_el$6, "gap", 1);
        _$insert10(_el$6, () => props.children);
        _$effect10((_$p) => _$setProp10(_el$5, "height", Math.min(Math.max(2, Math.floor(dimensions().height * 0.75) - 14), Math.max(1, props.rowCount * 3 - 1)), _$p));
        return _el$5;
      })(), _$createComponent12(Show3, {
        get when() {
          return props.blocked || props.notice;
        },
        get children() {
          var _el$7 = _$createElement11("box"), _el$8 = _$createElement11("text"), _el$9 = _$createElement11("text");
          _$insertNode6(_el$7, _el$8);
          _$insertNode6(_el$7, _el$9);
          _$setProp10(_el$7, "flexDirection", "row");
          _$setProp10(_el$7, "gap", 1);
          _$setProp10(_el$8, "flexShrink", 0);
          _$insert10(_el$8, () => icons.icon(props.blocked ? "error" : "info"));
          _$setProp10(_el$9, "flexGrow", 1);
          _$setProp10(_el$9, "wrapMode", "word");
          _$insert10(_el$9, () => props.blocked || props.notice);
          _$effect10((_p$) => {
            var _v$3 = props.blocked ? theme().warning : theme().accent, _v$4 = props.blocked ? theme().warning : theme().textMuted;
            _v$3 !== _p$.e && (_p$.e = _$setProp10(_el$8, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = _$setProp10(_el$9, "fg", _v$4, _p$.t));
            return _p$;
          }, {
            e: undefined,
            t: undefined
          });
          return _el$7;
        }
      }), _$createComponent12(PresetPreviewActions, {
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
        var _el$0 = _$createElement11("text"), _el$1 = _$createTextNode6(` scroll \xB7 `), _el$10 = _$createTextNode6(` select \xB7 `), _el$11 = _$createTextNode6(` confirm`);
        _$insertNode6(_el$0, _el$1);
        _$insertNode6(_el$0, _el$10);
        _$insertNode6(_el$0, _el$11);
        _$insert10(_el$0, () => icons.key("up/down"), _el$1);
        _$insert10(_el$0, () => icons.key("tab"), _el$10);
        _$insert10(_el$0, () => icons.key("enter"), _el$11);
        _$effect10((_$p) => _$setProp10(_el$0, "fg", theme().textMuted, _$p));
        return _el$0;
      })()];
    }
  });
}

// src/features/sidebar-settings/ui/preset-preview-row.tsx
import { createComponent as _$createComponent13 } from "@opentui/solid";
import { effect as _$effect11 } from "@opentui/solid";
import { createTextNode as _$createTextNode7 } from "@opentui/solid";
import { insertNode as _$insertNode7 } from "@opentui/solid";
import { insert as _$insert11 } from "@opentui/solid";
import { setProp as _$setProp11 } from "@opentui/solid";
import { createElement as _$createElement12 } from "@opentui/solid";
import { memo as _$memo8 } from "@opentui/solid";
import { TextAttributes as TextAttributes3 } from "@opentui/core";
function PresetPreviewRow(props) {
  const icons = useIcons();
  const theme = () => props.api.theme.current;
  const emphasized = () => props.status !== "unchanged";
  const statusColor = () => props.status === "changed" ? theme().accent : props.status === "skipped" ? theme().warning : theme().textMuted;
  return _$createComponent13(SelectionBox, {
    get backgroundColor() {
      return _$memo8(() => !!emphasized())() ? theme().backgroundElement : theme().backgroundPanel;
    },
    paddingLeft: 1,
    paddingRight: 1,
    get children() {
      return [(() => {
        var _el$ = _$createElement12("box"), _el$2 = _$createElement12("text"), _el$3 = _$createElement12("text"), _el$4 = _$createElement12("text"), _el$5 = _$createTextNode7(` `);
        _$insertNode7(_el$, _el$2);
        _$insertNode7(_el$, _el$3);
        _$insertNode7(_el$, _el$4);
        _$setProp11(_el$, "flexDirection", "row");
        _$setProp11(_el$, "gap", 1);
        _$setProp11(_el$2, "flexShrink", 0);
        _$insert11(_el$2, () => props.icon);
        _$setProp11(_el$3, "flexGrow", 1);
        _$setProp11(_el$3, "wrapMode", "none");
        _$setProp11(_el$3, "truncate", true);
        _$setProp11(_el$3, "height", 1);
        _$insert11(_el$3, () => props.title);
        _$insertNode7(_el$4, _el$5);
        _$setProp11(_el$4, "flexShrink", 0);
        _$insert11(_el$4, () => icons.icon(props.statusIcon), _el$5);
        _$insert11(_el$4, () => props.statusLabel, null);
        _$effect11((_p$) => {
          var _v$ = statusColor(), _v$2 = emphasized() ? theme().text : theme().textMuted, _v$3 = emphasized() ? TextAttributes3.BOLD : undefined, _v$4 = statusColor(), _v$5 = emphasized() ? TextAttributes3.BOLD : undefined;
          _v$ !== _p$.e && (_p$.e = _$setProp11(_el$2, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp11(_el$3, "fg", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp11(_el$3, "attributes", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp11(_el$4, "fg", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp11(_el$4, "attributes", _v$5, _p$.i));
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
        var _el$6 = _$createElement12("text"), _el$7 = _$createTextNode7(` `);
        _$insertNode7(_el$6, _el$7);
        _$setProp11(_el$6, "wrapMode", "none");
        _$setProp11(_el$6, "truncate", true);
        _$setProp11(_el$6, "height", 1);
        _$insert11(_el$6, () => icons.icon("right"), _el$7);
        _$insert11(_el$6, () => props.description, null);
        _$effect11((_$p) => _$setProp11(_el$6, "fg", theme().textMuted, _$p));
        return _el$6;
      })()];
    }
  });
}

// src/features/sidebar-settings/ui/mcp-preset-preview.tsx
function McpPresetPreview(props) {
  const dialogs = useDialogs(props.api);
  const icons = useIcons();
  const model = createMcpPresetPreview(props.controller, props.preferences, props.name);
  onMount2(model.refresh);
  const rows = createMemo2(() => mcpPreviewRows(model, icons));
  const count = (change) => model.preview().rows.filter((row) => row.change === change).length;
  return _$createComponent14(PresetPreviewFrame, {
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
      return props.controller.persist() ? "Connection choices will be remembered for later, including unavailable servers." : "MCP state persistence is off; changes apply now but will not be saved for later.";
    },
    onApply: () => {
      const request = model.apply();
      if (!request)
        return;
      dialogs.close();
      reportMcpApplyError(props.api, request);
    },
    get children() {
      return _$createComponent14(For3, {
        get each() {
          return rows();
        },
        children: (row) => _$createComponent14(PresetPreviewRow, _$mergeProps4({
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
    const description = row.desired ? {
      missing: "Not configured on this server \xB7 skipped",
      unavailable: "This server does not support this action \xB7 skipped",
      connect: "Will connect",
      disconnect: "Will disconnect",
      unchanged: "Stays unchanged"
    }[row.change] : "Not in preset \xB7 stays unchanged";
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
// src/features/sidebar-settings/ui/mcp-groups-dialog.tsx
import { createComponent as _$createComponent17 } from "@opentui/solid";

// src/features/sidebar-settings/ui/mcp-group-assignment-dialog.tsx
import { createComponent as _$createComponent16 } from "@opentui/solid";

// src/features/sidebar-settings/ui/group-assignment-dialog.tsx
import { createComponent as _$createComponent15 } from "@opentui/solid";
var RESERVED_TUI_GROUPS = new Set(["favorites", "ungrouped"]);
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
  return _$createComponent15(SelectionMenu, {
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
          const trimmed = value.trim();
          if (!trimmed)
            throw new Error("Group name is required");
          const normalized = normalizeGroupStorageValue(trimmed);
          if (!normalized || parseServerGroupIdentity(normalized))
            throw new Error("This group name is reserved");
          if (RESERVED_TUI_GROUPS.has(normalized.toLocaleLowerCase()))
            throw new Error("This group name is reserved");
          props.onAssign(normalized);
          dialogs.back();
          dialogs.back();
        }
      });
    }
  });
}

// src/features/sidebar-settings/ui/mcp-group-assignment-dialog.tsx
function McpGroupAssignmentDialog(props) {
  return _$createComponent16(GroupAssignmentDialog, {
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
function McpGroupsDialog(props) {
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
  return _$createComponent17(SelectionMenu, {
    get api() {
      return props.api;
    },
    title: "MCP groups",
    get options() {
      return options();
    },
    onSelect: (option) => dialogs.open(() => _$createComponent17(McpGroupAssignmentDialog, {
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
// src/features/sidebar-settings/ui/mcp-presets-dialog.tsx
import { createComponent as _$createComponent20 } from "@opentui/solid";

// src/features/sidebar-settings/ui/mcp-preset-actions-menu.tsx
import { createComponent as _$createComponent18 } from "@opentui/solid";
function McpPresetActionsMenu(props) {
  return _$createComponent18(SelectionMenu, {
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
import { setProp as _$setProp12 } from "@opentui/solid";
import { effect as _$effect12 } from "@opentui/solid";
import { insert as _$insert12 } from "@opentui/solid";
import { createElement as _$createElement13 } from "@opentui/solid";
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
      var _el$ = _$createElement13("text");
      _$insert12(_el$, renameFrom ? "Rename this shared preset." : "Save the current enabled and disabled servers.");
      _$effect12((_$p) => _$setProp12(_el$, "fg", api.theme.current.textMuted, _$p));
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
import { createComponent as _$createComponent19 } from "@opentui/solid";
function PresetConfirmMenu(props) {
  return _$createComponent19(SelectionMenu, {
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
function openMcpPresets(api, controller, preferences) {
  const target = controller.target();
  const dialogs = createDialogStack(api, preferences.iconStyle, () => {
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
    dialogs.open(() => _$createComponent20(PresetConfirmMenu, {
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
    dialogs.open(() => _$createComponent20(PresetConfirmMenu, {
      api,
      title: `Delete ${name}?`,
      description: "Delete this shared preset? This cannot be undone. Current connections will not change.",
      confirmLabel: "Delete preset",
      confirmDescription: "Remove this preset permanently",
      confirmIcon: "delete",
      onCancel: () => dialogs.back(),
      onConfirm: () => {
        try {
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
        } catch (error) {
          api.ui.toast({
            variant: "error",
            title: "MCP presets",
            message: error instanceof Error ? error.message : "Could not delete the preset",
            duration: 4000
          });
        }
        dialogs.back();
        dialogs.back();
      }
    }));
  }
  function actions(name) {
    dialogs.open(() => _$createComponent20(McpPresetActionsMenu, {
      api,
      name,
      onApply: () => dialogs.open(() => _$createComponent20(McpPresetPreview, {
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
  dialogs.open(() => _$createComponent20(SelectionMenu, {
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
// src/features/sidebar-settings/ui/mcp-only-settings.tsx
import { createComponent as _$createComponent21 } from "@opentui/solid";
function openMcpSettings(api, preferences, mcp) {
  const dialogs = createDialogStack(api, preferences.iconStyle, () => true, preferences.cornerFont);
  dialogs.open(() => _$createComponent21(SelectionMenu, {
    api,
    title: "MCP Deck \xB7 MCP settings",
    get options() {
      return [{
        title: "MCP groups",
        value: "groups",
        description: "Choose a group for each MCP server"
      }, {
        title: "MCP presets",
        value: "presets",
        description: "Save, manage and apply connection presets"
      }, {
        title: "Preference scope",
        value: "scope",
        description: preferences.preferenceScopeLabel()
      }, {
        title: "Remember MCP states",
        value: "persist",
        description: preferences.selectedPersistMcp() ? "On" : "Off"
      }, {
        title: "Reload preferences",
        value: "reload",
        description: "Read saved changes from other clients"
      }, {
        title: "Clear remembered MCP states",
        value: "clear",
        description: "Current connections stay unchanged"
      }, {
        title: "About MCP Deck",
        value: "version",
        description: "2.4.0"
      }];
    },
    onSelect: ({
      value
    }) => {
      switch (value) {
        case "groups": {
          dialogs.open(() => _$createComponent21(McpGroupsDialog, {
            api,
            preferences,
            mcp
          }));
          break;
        }
        case "presets": {
          dialogs.close();
          openMcpPresets(api, mcp, preferences);
          break;
        }
        case "scope": {
          dialogs.open(() => _$createComponent21(SelectionMenu, {
            api,
            title: "Preferences scope",
            get options() {
              return [{
                title: `${preferences.preferenceScope() === "global" ? "\u2713" : " "} Global`,
                value: "global",
                description: "All folders"
              }, ...preferences.canUseWorktreeScope() ? [{
                title: `${preferences.preferenceScope() === "worktree" ? "\u2713" : " "} This folder`,
                value: "worktree",
                description: preferences.activeWorktreeLabel?.() || preferences.preferenceScopeLabel()
              }] : []];
            },
            onSelect: (option) => {
              preferences.setPreferenceScope(option.value === "worktree" ? "worktree" : "global");
              dialogs.back();
            }
          }));
          break;
        }
        case "persist": {
          preferences.toggleMcpPersistence();
          break;
        }
        case "reload": {
          preferences.reloadFromFile().then(() => api.ui.toast({
            variant: "success",
            title: "MCP preferences",
            message: "Reloaded preferences from disk",
            duration: 2500
          })).catch((error) => api.ui.toast({
            variant: "error",
            title: "MCP preferences",
            message: String(error)
          }));
          break;
        }
        case "clear": {
          const scope = preferences.selectedScopeKey();
          dialogs.open(() => _$createComponent21(SelectionMenu, {
            api,
            title: "Forget remembered MCP states?",
            options: [{
              title: "Cancel",
              value: "cancel",
              description: "Keep remembered states"
            }, {
              title: "Clear",
              value: "clear",
              description: "Connections stay unchanged"
            }],
            onSelect: (option) => {
              if (option.value === "clear" && scope === preferences.selectedScopeKey())
                preferences.resetMcpStates();
              dialogs.back();
            }
          }));
          break;
        }
      }
    }
  }), "large");
}
// src/shared/lib/text-filter/index.ts
function matchesFilter(query, ...values) {
  const needle = query.trim().toLocaleLowerCase();
  return !needle || values.some((value) => value?.toLocaleLowerCase().includes(needle));
}
// src/pages/session-sidebar/model/sidebar-interaction.ts
import { ScrollBoxRenderable } from "@opentui/core";
import { createSignal as createSignal7, getOwner, runWithOwner } from "solid-js";
function position(descriptor) {
  return typeof descriptor.position === "function" ? descriptor.position() : descriptor.position;
}
var SECTION_COMMANDS = [{ section: "mcp", title: "Focus MCP" }];
function belongsTo(renderable, ancestor) {
  if (!renderable || !ancestor)
    return false;
  for (let current = renderable;current; current = current.parent) {
    if (current === ancestor)
      return true;
  }
  return false;
}
function isEffectivelyVisible(renderable) {
  if (!renderable || renderable.isDestroyed)
    return false;
  for (let current = renderable;current; current = current.parent) {
    if (current.isDestroyed || !current.visible)
      return false;
  }
  return true;
}
function createSidebarInteraction(api, showHelp = () => {}, sections) {
  const descriptors = new Map;
  const [selectedId, setSelectedId] = createSignal7();
  const [focusWithin, setFocusWithin] = createSignal7(false);
  const [revision, setRevision] = createSignal7(0);
  let contentRoot;
  let targetedRoot;
  let unregisterTargeted;
  const filterLayers = new Set;
  const focusTimers = new Set;
  let pendingFocusTimer;
  let savedReturnTarget;
  let isPendingFocus = false;
  let pendingSelectionId;
  let preferredColumn;
  let isDisposed = false;
  function clearPendingFocusTimer() {
    if (pendingFocusTimer === undefined)
      return;
    clearTimeout(pendingFocusTimer);
    focusTimers.delete(pendingFocusTimer);
    pendingFocusTimer = undefined;
  }
  function available() {
    revision();
    return [...descriptors.values()].filter((descriptor) => isEffectivelyVisible(descriptor.renderable)).sort((left, right) => {
      const leftPosition = position(left);
      const rightPosition = position(right);
      return leftPosition.section - rightPosition.section || leftPosition.row - rightPosition.row || leftPosition.column - rightPosition.column || left.id.localeCompare(right.id);
    });
  }
  function scrollIntoView(descriptor) {
    for (let parent = descriptor.renderable.parent;parent; parent = parent.parent) {
      if (!(parent instanceof ScrollBoxRenderable))
        continue;
      parent.scrollChildIntoView(descriptor.renderable.id);
      return;
    }
  }
  function selectDescriptor(id, updatePreferredColumn) {
    const descriptor = descriptors.get(id);
    if (!descriptor || !isEffectivelyVisible(descriptor.renderable))
      return false;
    setSelectedId(id);
    if (updatePreferredColumn)
      preferredColumn = position(descriptor).column;
    scrollIntoView(descriptor);
    return true;
  }
  function select(id) {
    return selectDescriptor(id, true);
  }
  function ensureSelection() {
    const current = selectedId();
    if (current && select(current))
      return current;
    const first = available()[0];
    setSelectedId(first?.id);
    if (first)
      scrollIntoView(first);
    return first?.id;
  }
  function ownsFocus() {
    return focusWithin();
  }
  function syncFocus() {
    const focused = api.renderer.currentFocusedRenderable;
    const isNext = belongsTo(focused, contentRoot);
    setFocusWithin(isNext);
    return isNext;
  }
  const onFocusedRenderable = () => syncFocus();
  api.renderer.on("focused_renderable", onFocusedRenderable);
  function rememberReturnTarget(candidate) {
    if (!candidate?.parent || !isEffectivelyVisible(candidate) || belongsTo(candidate, contentRoot))
      return;
    savedReturnTarget = candidate;
  }
  function fulfillPendingFocus() {
    if (isDisposed || !isPendingFocus || !isEffectivelyVisible(contentRoot))
      return false;
    clearPendingFocusTimer();
    isPendingFocus = false;
    contentRoot?.focus();
    syncFocus();
    if (!pendingSelectionId || !select(pendingSelectionId))
      ensureSelection();
    pendingSelectionId = undefined;
    return true;
  }
  function focus(candidate, selection) {
    if (isDisposed)
      return false;
    rememberReturnTarget(candidate ?? api.renderer.currentFocusedRenderable);
    pendingSelectionId = selection;
    if (isEffectivelyVisible(contentRoot)) {
      clearPendingFocusTimer();
      contentRoot?.focus();
      syncFocus();
      if (!selection || !select(selection))
        ensureSelection();
      pendingSelectionId = undefined;
      isPendingFocus = false;
      return true;
    }
    const shouldToggle = !isPendingFocus;
    isPendingFocus = true;
    clearPendingFocusTimer();
    pendingFocusTimer = setTimeout(() => {
      if (pendingFocusTimer)
        focusTimers.delete(pendingFocusTimer);
      pendingFocusTimer = undefined;
      isPendingFocus = false;
      pendingSelectionId = undefined;
    }, 1500);
    focusTimers.add(pendingFocusTimer);
    if (shouldToggle)
      api.keymap.dispatchCommand("session.sidebar.toggle");
    queueMicrotask(fulfillPendingFocus);
    return false;
  }
  function move(offset) {
    const items = available();
    if (items.length === 0)
      return;
    const current = items.find((descriptor) => descriptor.id === selectedId());
    if (!current) {
      select(items[offset > 0 ? 0 : items.length - 1].id);
      return;
    }
    const rows = items.filter((descriptor, index) => {
      if (index === 0)
        return true;
      const currentPosition = position(descriptor);
      const previousPosition = position(items[index - 1]);
      return currentPosition.section !== previousPosition.section || currentPosition.row !== previousPosition.row;
    });
    const currentPosition = position(current);
    const rowIndex = rows.findIndex((descriptor) => {
      const candidate = position(descriptor);
      return candidate.section === currentPosition.section && candidate.row === currentPosition.row;
    });
    const targetRow = position(rows[(rowIndex + offset + rows.length) % rows.length]);
    const column = preferredColumn ?? currentPosition.column;
    const next = items.filter((descriptor) => {
      const candidate = position(descriptor);
      return candidate.section === targetRow.section && candidate.row === targetRow.row;
    }).sort((left, right) => {
      const leftColumn = position(left).column;
      const rightColumn = position(right).column;
      return Math.abs(leftColumn - column) - Math.abs(rightColumn - column) || leftColumn - rightColumn;
    })[0];
    selectDescriptor(next.id, false);
  }
  function moveHorizontal(offset) {
    const items = available();
    if (items.length === 0)
      return;
    const current = items.find((descriptor) => descriptor.id === selectedId());
    if (!current) {
      select(items[offset > 0 ? 0 : items.length - 1].id);
      return;
    }
    const currentPosition = position(current);
    const row = items.filter((descriptor) => {
      const candidate = position(descriptor);
      return candidate.section === currentPosition.section && candidate.row === currentPosition.row;
    });
    const index = row.findIndex((descriptor) => descriptor.id === current.id);
    const next = (index + offset + row.length) % row.length;
    select(row[next].id);
  }
  function activate() {
    const id = ensureSelection();
    if (!id)
      return false;
    const descriptor = descriptors.get(id);
    if (!descriptor || descriptor.disabled?.())
      return false;
    descriptor.activate();
    return true;
  }
  function leave() {
    clearPendingFocusTimer();
    isPendingFocus = false;
    pendingSelectionId = undefined;
    if (savedReturnTarget?.parent && isEffectivelyVisible(savedReturnTarget)) {
      savedReturnTarget.focus();
      syncFocus();
      return true;
    }
    const focused = api.renderer.currentFocusedRenderable;
    if (belongsTo(focused, contentRoot))
      focused?.blur();
    else
      contentRoot?.blur();
    syncFocus();
    return false;
  }
  function focusFilter(input) {
    input.focus();
    syncFocus();
  }
  function leaveFilter(input) {
    input.blur();
    if (isEffectivelyVisible(contentRoot))
      contentRoot?.focus();
    syncFocus();
  }
  function registerFilter(input, id, onLeave) {
    let unregister;
    let isActive = true;
    const owner = getOwner();
    queueMicrotask(() => {
      if (!isActive || isDisposed || input.isDestroyed)
        return;
      const command = `${id}.leave-filter`;
      const install = () => api.keymap.registerLayer({
        target: input,
        targetMode: "focus",
        priority: 200,
        commands: [{ name: command, run: onLeave }],
        bindings: [{ key: "escape", cmd: command }]
      });
      unregister = owner ? runWithOwner(owner, install) : install();
      if (unregister)
        filterLayers.add(unregister);
    });
    return () => {
      isActive = false;
      queueMicrotask(() => {
        if (!unregister)
          return;
        unregister();
        filterLayers.delete(unregister);
      });
    };
  }
  function focusSection(section, candidate) {
    return focus(candidate, `${PLUGIN_ID}.section.${section}`);
  }
  function deferFocus(section) {
    const timer = setTimeout(() => {
      focusTimers.delete(timer);
      if (isDisposed)
        return;
      if (section)
        focusSection(section);
      else
        focus();
    }, 50);
    focusTimers.add(timer);
  }
  function register(descriptor) {
    descriptors.set(descriptor.id, descriptor);
    setRevision((value) => value + 1);
    if (pendingSelectionId === descriptor.id && ownsFocus())
      select(descriptor.id);
    return () => {
      if (descriptors.get(descriptor.id) !== descriptor)
        return;
      const wasSelected = selectedId() === descriptor.id;
      const index = wasSelected ? available().findIndex((item) => item.id === descriptor.id) : -1;
      descriptors.delete(descriptor.id);
      setRevision((value) => value + 1);
      if (!wasSelected)
        return;
      const after = available();
      const fallback = after[Math.min(Math.max(index, 0), after.length - 1)];
      setSelectedId(fallback?.id);
      if (fallback && ownsFocus())
        scrollIntoView(fallback);
    };
  }
  function installTargetedLayer(root) {
    if (isDisposed || contentRoot !== root || root.isDestroyed || targetedRoot === root)
      return;
    unregisterTargeted?.();
    targetedRoot = root;
    unregisterTargeted = api.keymap.registerLayer({
      target: root,
      targetMode: "focus",
      priority: 100,
      commands: [
        { name: `${PLUGIN_ID}.navigation.previous`, run: () => move(-1) },
        { name: `${PLUGIN_ID}.navigation.next`, run: () => move(1) },
        { name: `${PLUGIN_ID}.navigation.left`, run: () => moveHorizontal(-1) },
        { name: `${PLUGIN_ID}.navigation.right`, run: () => moveHorizontal(1) },
        { name: `${PLUGIN_ID}.navigation.activate`, run: activate },
        { name: `${PLUGIN_ID}.navigation.leave`, run: leave },
        { name: `${PLUGIN_ID}.navigation.help`, run: showHelp }
      ],
      bindings: [
        { key: "up", cmd: `${PLUGIN_ID}.navigation.previous` },
        { key: "k", cmd: `${PLUGIN_ID}.navigation.previous` },
        { key: "down", cmd: `${PLUGIN_ID}.navigation.next` },
        { key: "j", cmd: `${PLUGIN_ID}.navigation.next` },
        { key: "left", cmd: `${PLUGIN_ID}.navigation.left` },
        { key: "right", cmd: `${PLUGIN_ID}.navigation.right` },
        { key: "return", cmd: `${PLUGIN_ID}.navigation.activate` },
        { key: "escape", cmd: `${PLUGIN_ID}.navigation.leave` },
        { key: "?", cmd: `${PLUGIN_ID}.navigation.help` }
      ]
    });
  }
  function setContentRoot(root) {
    contentRoot = root;
    const owner = root ? getOwner() : null;
    queueMicrotask(() => {
      if (root) {
        if (owner)
          runWithOwner(owner, () => installTargetedLayer(root));
        else
          installTargetedLayer(root);
      } else if (targetedRoot && targetedRoot !== contentRoot) {
        unregisterTargeted?.();
        unregisterTargeted = undefined;
        targetedRoot = undefined;
      }
      fulfillPendingFocus();
    });
  }
  return {
    selectedId,
    pendingFocus: () => isPendingFocus,
    available,
    ownsFocus,
    syncFocus,
    isSelected: (id) => selectedId() === id,
    setContentRoot,
    register,
    select,
    focus,
    move,
    moveHorizontal,
    activate,
    leave,
    focusFilter,
    leaveFilter,
    registerFilter,
    focusSection,
    fulfillPendingFocus,
    mouseSelect(id, event) {
      event?.preventDefault();
      select(id);
    },
    mouseActivate(id, event) {
      event?.preventDefault();
      if (!select(id))
        return false;
      return activate();
    },
    baseCommands() {
      return [
        {
          name: FOCUS_COMMAND,
          title: "Focus sidebar",
          category: "MCP Deck",
          namespace: "palette",
          enabled: () => api.route.current.name === "session" && !api.ui?.dialog?.open,
          run: () => deferFocus()
        },
        ...SECTION_COMMANDS.filter(({ section }) => !sections || sections.includes(section)).map(({ section, title }) => ({
          name: `${PLUGIN_ID}.focus.${section}`,
          title,
          category: "MCP Deck",
          namespace: "palette",
          enabled: () => api.route.current.name === "session" && !api.ui?.dialog?.open,
          run: () => deferFocus(section)
        }))
      ];
    },
    dispose() {
      isDisposed = true;
      unregisterTargeted?.();
      for (const unregister of filterLayers)
        unregister();
      for (const timer of focusTimers)
        clearTimeout(timer);
      filterLayers.clear();
      focusTimers.clear();
      unregisterTargeted = undefined;
      targetedRoot = undefined;
      descriptors.clear();
      api.renderer.off("focused_renderable", onFocusedRenderable);
      setFocusWithin(false);
    }
  };
}
// src/pages/session-sidebar/ui/list-visibility.tsx
import { createComponent as _$createComponent22 } from "@opentui/solid";
import { setProp as _$setProp13 } from "@opentui/solid";
import { effect as _$effect13 } from "@opentui/solid";
import { createTextNode as _$createTextNode8 } from "@opentui/solid";
import { insertNode as _$insertNode8 } from "@opentui/solid";
import { insert as _$insert13 } from "@opentui/solid";
import { memo as _$memo10 } from "@opentui/solid";
import { createElement as _$createElement14 } from "@opentui/solid";
import { Show as Show4, createComputed, untrack as untrack2 } from "solid-js";

// src/pages/session-sidebar/ui/sidebar-item.ts
import { createSignal as createSignal8, onCleanup as onCleanup6 } from "solid-js";
function sidebarInteractiveColors(theme, state, normalColor = theme.text, mode = "row") {
  const highlighted = !state.disabled && (state.focused || mode === "control" && state.hovered);
  let backgroundColor = theme.backgroundPanel;
  let foregroundColor = normalColor;
  if (highlighted)
    backgroundColor = theme.primary;
  else if (mode === "control")
    backgroundColor = "transparent";
  else if (state.focused || state.hovered)
    backgroundColor = theme.backgroundElement;
  if (state.disabled)
    foregroundColor = theme.textMuted;
  else if (highlighted)
    foregroundColor = theme.selectedListItemText;
  return { backgroundColor, foregroundColor };
}
function useSidebarItem(api, interaction, descriptor, normalColor = () => api.theme.current.text, mode = "row") {
  let unregister;
  const [hovered, setHovered] = createSignal8(false);
  const disabled = () => descriptor.disabled?.() === true;
  const focused = () => Boolean(interaction?.ownsFocus() && interaction.isSelected(descriptor.id));
  const colors = () => sidebarInteractiveColors(api.theme.current, { focused: focused(), hovered: hovered(), disabled: disabled() }, normalColor(), mode);
  const ref = (renderable) => {
    unregister?.();
    unregister = interaction?.register({ ...descriptor, renderable });
  };
  onCleanup6(() => unregister?.());
  return {
    ref,
    disabled,
    focused,
    backgroundColor: () => colors().backgroundColor,
    foregroundColor: () => colors().foregroundColor,
    onMouseOver: () => setHovered(true),
    onMouseOut: () => setHovered(false),
    select(event) {
      interaction?.mouseSelect(descriptor.id, event);
    },
    activate(event) {
      if (interaction)
        return interaction.mouseActivate(descriptor.id, event);
      if (disabled())
        return false;
      descriptor.activate();
      return true;
    }
  };
}
// src/pages/session-sidebar/ui/mcp-section.tsx
import { createComponent as _$createComponent34 } from "@opentui/solid";
import { createEffect as createEffect7, createMemo as createMemo4, createSignal as createSignal13, on as on2 } from "solid-js";

// src/pages/session-sidebar/model/mcp-section-model.ts
import { createMemo as createMemo3 } from "solid-js";
function createMcpSectionModel(props, query) {
  const target = createMemo3(() => props.controller.target());
  const favorites = createMemo3(() => props.preferences.favoriteMcpServers?.() ?? new Set);
  const groups = createMemo3(() => props.preferences.mcpServerGroups?.() ?? {});
  const grouped = createMemo3(() => Object.keys(groups()).length > 0);
  const list = createMemo3(() => buildMcpGroupedView(props.controller.list(target()), favorites(), groups()));
  const groupedBuckets = createMemo3(() => {
    const map = new Map;
    for (const item of list()) {
      const existing = map.get(item.bucket);
      if (existing)
        existing.push(item);
      else
        map.set(item.bucket, [item]);
    }
    return map;
  });
  const groupItems = (bucket) => groupedBuckets().get(bucket) ?? [];
  const filtered = createMemo3(() => list().filter((item) => matchesFilter(query(), `${item.name} ${item.assignedGroup ?? ""}`)));
  const itemsByName = createMemo3(() => new Map(filtered().map((item) => [item.name, item])));
  const filteredNames = createMemo3(() => filtered().map((item) => item.name));
  const active = createMemo3(() => list().filter((item) => item.status === "connected").length);
  const state = createMemo3(() => props.controller.state(target()));
  const bulk = createMemo3(() => props.controller.bulkState?.(target()) ?? {
    action: "connect",
    status: "idle",
    completed: 0,
    total: 0,
    failed: []
  });
  const bulkRunning = createMemo3(() => bulk().status === "running");
  const mutationRunning = createMemo3(() => props.controller.mutating?.(target()));
  const canChange = (action) => !action || props.controller.canChange?.(action, target()) !== false;
  const connectable = createMemo3(() => canChange("connect") ? list().filter((item) => mcpToggleAction2(item.status) === "connect").length : 0);
  const disconnectable = createMemo3(() => canChange("disconnect") ? list().filter((item) => mcpToggleAction2(item.status) === "disconnect").length : 0);
  const errors = createMemo3(() => list().filter((item) => item.status === "failed" || item.status === "needs_auth" || item.status === "needs_client_registration").length);
  const presetName = createMemo3(() => {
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
    filteredNames,
    itemByName: (name) => itemsByName().get(name),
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

// src/pages/session-sidebar/ui/mcp-section-content.tsx
import { insert as _$insert21 } from "@opentui/solid";
import { createComponent as _$createComponent31 } from "@opentui/solid";
import { effect as _$effect21 } from "@opentui/solid";
import { createTextNode as _$createTextNode11 } from "@opentui/solid";
import { insertNode as _$insertNode12 } from "@opentui/solid";
import { setProp as _$setProp21 } from "@opentui/solid";
import { memo as _$memo16 } from "@opentui/solid";
import { createElement as _$createElement22 } from "@opentui/solid";
import { For as For4, Show as Show9 } from "solid-js";

// src/pages/session-sidebar/ui/mcp-bulk-controls.tsx
import { effect as _$effect15 } from "@opentui/solid";
import { insert as _$insert15 } from "@opentui/solid";
import { createComponent as _$createComponent24 } from "@opentui/solid";
import { memo as _$memo11 } from "@opentui/solid";
import { setProp as _$setProp15 } from "@opentui/solid";
import { createElement as _$createElement16 } from "@opentui/solid";
import { Show as Show5 } from "solid-js";

// src/pages/session-sidebar/ui/mcp-bulk-action.tsx
import { createComponent as _$createComponent23 } from "@opentui/solid";
import { effect as _$effect14 } from "@opentui/solid";
import { insert as _$insert14 } from "@opentui/solid";
import { setProp as _$setProp14 } from "@opentui/solid";
import { createElement as _$createElement15 } from "@opentui/solid";
function McpBulkAction(props) {
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => props.disabled,
    activate: props.onActivate
  });
  return _$createComponent23(SelectionBox, {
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
      var _el$ = _$createElement15("text");
      _$setProp14(_el$, "wrapMode", "none");
      _$setProp14(_el$, "truncate", true);
      _$setProp14(_el$, "height", 1);
      _$insert14(_el$, () => props.label);
      _$effect14((_$p) => _$setProp14(_el$, "fg", item.foregroundColor(), _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/mcp-bulk-controls.tsx
function McpBulkControls(props) {
  const icons = useIcons();
  const model = props.model;
  return [(() => {
    var _el$ = _$createElement16("box");
    _$setProp15(_el$, "flexDirection", "row");
    _$setProp15(_el$, "gap", 1);
    _$insert15(_el$, _$createComponent24(McpBulkAction, {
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
    _$insert15(_el$, _$createComponent24(McpBulkAction, {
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
    _$effect15((_$p) => _$setProp15(_el$, "paddingBottom", model.bulk().status === "error" ? 1 : 0, _$p));
    return _el$;
  })(), _$createComponent24(Show5, {
    get when() {
      return model.bulk().status === "error";
    },
    get children() {
      return _$createComponent24(McpBulkAction, {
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
import { createComponent as _$createComponent25 } from "@opentui/solid";
import { effect as _$effect16 } from "@opentui/solid";
import { createTextNode as _$createTextNode9 } from "@opentui/solid";
import { insertNode as _$insertNode9 } from "@opentui/solid";
import { insert as _$insert16 } from "@opentui/solid";
import { setProp as _$setProp16 } from "@opentui/solid";
import { createElement as _$createElement17 } from "@opentui/solid";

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
  const icons = useIcons();
  const id = () => `${PLUGIN_ID}.mcp.group.${props.bucket}`;
  const item = useSidebarItem(props.api, props.interaction, {
    id: id(),
    position: () => props.position,
    disabled: () => props.disabled,
    activate: props.onToggle
  });
  return _$createComponent25(SelectionBox, {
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
        var _el$ = _$createElement17("text"), _el$2 = _$createTextNode9(` (`), _el$3 = _$createTextNode9(`)`);
        _$insertNode9(_el$, _el$2);
        _$insertNode9(_el$, _el$3);
        _$setProp16(_el$, "flexGrow", 1);
        _$setProp16(_el$, "minWidth", 0);
        _$setProp16(_el$, "wrapMode", "none");
        _$setProp16(_el$, "truncate", true);
        _$insert16(_el$, () => props.bucket, _el$2);
        _$insert16(_el$, () => props.count, _el$3);
        _$effect16((_$p) => _$setProp16(_el$, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.textMuted, _$p));
        return _el$;
      })(), (() => {
        var _el$4 = _$createElement17("text"), _el$5 = _$createElement17("b");
        _$insertNode9(_el$4, _el$5);
        _$setProp16(_el$4, "flexShrink", 0);
        _$setProp16(_el$4, "wrapMode", "none");
        _$insert16(_el$5, () => icons.icon(mcpToggle(props.status, false)));
        _$effect16((_$p) => _$setProp16(_el$4, "fg", item.focused() ? item.foregroundColor() : mcpColor(props.api, props.status), _$p));
        return _el$4;
      })()];
    }
  });
}

// src/pages/session-sidebar/ui/mcp-row.tsx
import { insertNode as _$insertNode11 } from "@opentui/solid";
import { effect as _$effect19 } from "@opentui/solid";
import { insert as _$insert19 } from "@opentui/solid";
import { setProp as _$setProp19 } from "@opentui/solid";
import { createElement as _$createElement20 } from "@opentui/solid";
import { memo as _$memo14 } from "@opentui/solid";
import { createComponent as _$createComponent29 } from "@opentui/solid";
import { Show as Show7 } from "solid-js";

// src/pages/session-sidebar/ui/request-body.tsx
import { memo as _$memo12 } from "@opentui/solid";
import { mergeProps as _$mergeProps5 } from "@opentui/solid";
import { createComponent as _$createComponent26 } from "@opentui/solid";
import { effect as _$effect17 } from "@opentui/solid";
import { createTextNode as _$createTextNode10 } from "@opentui/solid";
import { insertNode as _$insertNode10 } from "@opentui/solid";
import { insert as _$insert17 } from "@opentui/solid";
import { setProp as _$setProp17 } from "@opentui/solid";
import { createElement as _$createElement18 } from "@opentui/solid";
import { Show as Show6 } from "solid-js";
function RequestErrorRowContent(props) {
  const icons = useIcons();
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => !props.error.retryable || props.state.status === "loading" || props.state.status === "refreshing",
    activate: props.onRetry
  });
  return _$createComponent26(SelectionBox, {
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
        var _el$ = _$createElement18("text"), _el$2 = _$createTextNode10(` `);
        _$insertNode10(_el$, _el$2);
        _$setProp17(_el$, "flexGrow", 1);
        _$setProp17(_el$, "wrapMode", "word");
        _$insert17(_el$, () => icons.icon("error"), _el$2);
        _$insert17(_el$, () => props.error.message, null);
        _$effect17((_$p) => _$setProp17(_el$, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.error, _$p));
        return _el$;
      })(), _$createComponent26(Show6, {
        get when() {
          return props.error.retryable;
        },
        get children() {
          var _el$3 = _$createElement18("text"), _el$4 = _$createTextNode10(` Retry`);
          _$insertNode10(_el$3, _el$4);
          _$setProp17(_el$3, "flexShrink", 0);
          _$insert17(_el$3, () => icons.icon("retry"), _el$4);
          _$effect17((_$p) => _$setProp17(_el$3, "fg", item.focused() ? item.foregroundColor() : props.api.theme.current.accent, _$p));
          return _el$3;
        }
      })];
    }
  });
}
function RequestErrorRow(props) {
  return _$createComponent26(Show6, {
    get when() {
      return props.state.error;
    },
    children: (error) => _$createComponent26(RequestErrorRowContent, _$mergeProps5(props, {
      get error() {
        return error();
      }
    }))
  });
}
function SectionRequestBody(props) {
  const icons = useIcons();
  const pending = () => props.state.status === "loading";
  return (() => {
    var _el$5 = _$createElement18("box");
    _$insert17(_el$5, _$createComponent26(RequestErrorRow, props), null);
    _$insert17(_el$5, _$createComponent26(Show6, {
      get when() {
        return _$memo12(() => !!pending())() && !props.hasItems;
      },
      get children() {
        var _el$6 = _$createElement18("text"), _el$7 = _$createTextNode10(` `);
        _$insertNode10(_el$6, _el$7);
        _$insert17(_el$6, () => icons.icon("pending"), _el$7);
        _$insert17(_el$6, () => props.loading, null);
        _$effect17((_$p) => _$setProp17(_el$6, "fg", props.api.theme.current.textMuted, _$p));
        return _el$6;
      }
    }), null);
    _$insert17(_el$5, _$createComponent26(Show6, {
      get when() {
        return props.hasItems;
      },
      get children() {
        return props.children;
      }
    }), null);
    _$insert17(_el$5, _$createComponent26(Show6, {
      get when() {
        return _$memo12(() => !!((props.state.status === "ready" || props.state.status === "refreshing") && !props.hasItems))() && !props.state.error;
      },
      get children() {
        var _el$8 = _$createElement18("text"), _el$9 = _$createTextNode10(` `);
        _$insertNode10(_el$8, _el$9);
        _$insert17(_el$8, () => icons.icon("info"), _el$9);
        _$insert17(_el$8, () => props.empty, null);
        _$effect17((_$p) => _$setProp17(_el$8, "fg", props.api.theme.current.textMuted, _$p));
        return _el$8;
      }
    }), null);
    return _el$5;
  })();
}

// src/pages/session-sidebar/ui/sidebar-bookmark.tsx
import { createComponent as _$createComponent27 } from "@opentui/solid";
import { memo as _$memo13 } from "@opentui/solid";
import { createSignal as createSignal9 } from "solid-js";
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
    render: () => _$createComponent27(BookmarkControl, {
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
import { createComponent as _$createComponent28 } from "@opentui/solid";
import { setProp as _$setProp18 } from "@opentui/solid";
import { effect as _$effect18 } from "@opentui/solid";
import { insert as _$insert18 } from "@opentui/solid";
import { createElement as _$createElement19 } from "@opentui/solid";
import { createContext as createContext3, useContext as useContext3 } from "solid-js";
var Context = createContext3();
function useSidebarList() {
  const value = useContext3(Context);
  if (!value)
    throw new Error("No sidebar list");
  return value;
}
function SidebarRowList(props) {
  return _$createComponent28(Context.Provider, {
    get value() {
      return {
        api: props.api,
        interaction: props.interaction,
        grouped: props.grouped ?? (() => false)
      };
    },
    get children() {
      var _el$ = _$createElement19("box");
      _$insert18(_el$, () => props.children);
      _$effect18((_$p) => _$setProp18(_el$, "gap", props.density === "comfortable" ? 1 : 0, _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/mcp-row.tsx
function McpInfoControl(props) {
  const icons = useIcons();
  const dialogs = useDialogs(props.api);
  const info = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => ({
      ...props.position,
      column: 3
    }),
    activate: () => {
      dialogs.open(() => _$createComponent29(McpErrorDialog, {
        get api() {
          return props.api;
        },
        get name() {
          return props.name;
        },
        get status() {
          return props.status;
        },
        get error() {
          return props.error;
        }
      }), "medium");
    }
  }, () => props.api.theme.current.error, "control");
  const nestedBackground = (background) => background === "transparent" ? props.rowBackground() : background;
  return _$createComponent29(IconControl, {
    ref: (node) => info.ref(node),
    get id() {
      return props.id;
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
  });
}
function McpRow(props) {
  const {
    api,
    interaction,
    grouped
  } = useSidebarList();
  const icons = useIcons();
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
  return _$createComponent29(ListRow, {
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
        var _el$ = _$createElement20("text");
        _$setProp19(_el$, "flexGrow", 1);
        _$setProp19(_el$, "minWidth", 0);
        _$setProp19(_el$, "truncate", true);
        _$setProp19(_el$, "height", 1);
        _$setProp19(_el$, "wrapMode", "none");
        _$insert19(_el$, () => props.item.name);
        _$effect19((_$p) => _$setProp19(_el$, "fg", row.focused() || disabled() ? row.foregroundColor() : props.item.status === "connected" ? theme().text : theme().textMuted, _$p));
        return _el$;
      })();
    },
    get trailing() {
      return (() => {
        var _el$2 = _$createElement20("box"), _el$3 = _$createElement20("box"), _el$4 = _$createElement20("text"), _el$5 = _$createElement20("b");
        _$insertNode11(_el$2, _el$3);
        _$insertNode11(_el$2, _el$4);
        _$setProp19(_el$2, "flexDirection", "row");
        _$setProp19(_el$2, "flexShrink", 0);
        _$setProp19(_el$2, "gap", 1);
        _$setProp19(_el$3, "width", 3);
        _$setProp19(_el$3, "flexShrink", 0);
        _$insert19(_el$3, _$createComponent29(Show7, {
          get when() {
            return props.item.error;
          },
          children: (itemError) => _$createComponent29(McpInfoControl, {
            api,
            interaction,
            get id() {
              return `${id()}.info`;
            },
            get position() {
              return props.position;
            },
            get name() {
              return props.item.name;
            },
            get status() {
              return props.item.status;
            },
            get error() {
              return itemError();
            },
            get rowBackground() {
              return row.backgroundColor;
            }
          })
        }));
        _$insertNode11(_el$4, _el$5);
        _$insert19(_el$5, () => icons.icon(mcpToggle(props.item.status, busy())));
        _$effect19((_$p) => _$setProp19(_el$4, "fg", row.focused() ? row.foregroundColor() : mcpColor(api, busy() ? "pending" : props.item.status), _$p));
        return _el$2;
      })();
    },
    get details() {
      return _$createComponent29(RequestErrorRow, {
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
import { createComponent as _$createComponent30 } from "@opentui/solid";
import { use as _$use5 } from "@opentui/solid";
import { effect as _$effect20 } from "@opentui/solid";
import { insert as _$insert20 } from "@opentui/solid";
import { setProp as _$setProp20 } from "@opentui/solid";
import { createElement as _$createElement21 } from "@opentui/solid";
import { memo as _$memo15 } from "@opentui/solid";
import { Show as Show8, createSignal as createSignal10, onCleanup as onCleanup7 } from "solid-js";
function SectionFilter(props) {
  const icons = useIcons();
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
  return _$createComponent30(SelectionBox, {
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
        var _el$ = _$createElement21("text");
        _$setProp20(_el$, "flexShrink", 0);
        _$insert20(_el$, () => icons.icon("search"));
        _$effect20((_$p) => _$setProp20(_el$, "fg", mutedColor(), _$p));
        return _el$;
      })(), (() => {
        var _el$2 = _$createElement21("input");
        _$use5((node) => {
          input = node;
          unregisterInput?.();
          unregisterInput = props.interaction?.registerFilter(node, props.id ?? `filter.${props.placeholder}`, () => leaveInput());
        }, _el$2);
        _$setProp20(_el$2, "flexGrow", 1);
        _$setProp20(_el$2, "backgroundColor", "transparent");
        _$setProp20(_el$2, "focusedBackgroundColor", "transparent");
        _$setProp20(_el$2, "on:focused", () => setInputFocused(true));
        _$setProp20(_el$2, "on:blurred", () => setInputFocused(false));
        _$setProp20(_el$2, "onSubmit", () => leaveInput());
        _$setProp20(_el$2, "onKeyDown", (event) => {
          if (event.name !== "escape")
            return;
          leaveInput(event);
        });
        _$effect20((_p$) => {
          var { query: _v$, placeholder: _v$2 } = props, _v$3 = mutedColor(), _v$4 = textColor(), _v$5 = textColor(), _v$6 = highlighted() ? theme().selectedListItemText : theme().accent, _v$7 = inputFocused(), _v$8 = props.onInput;
          _v$ !== _p$.e && (_p$.e = _$setProp20(_el$2, "value", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp20(_el$2, "placeholder", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp20(_el$2, "placeholderColor", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp20(_el$2, "textColor", _v$4, _p$.o));
          _v$5 !== _p$.i && (_p$.i = _$setProp20(_el$2, "focusedTextColor", _v$5, _p$.i));
          _v$6 !== _p$.n && (_p$.n = _$setProp20(_el$2, "cursorColor", _v$6, _p$.n));
          _v$7 !== _p$.s && (_p$.s = _$setProp20(_el$2, "focused", _v$7, _p$.s));
          _v$8 !== _p$.h && (_p$.h = _$setProp20(_el$2, "onInput", _v$8, _p$.h));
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
      })(), _$createComponent30(Show8, {
        get when() {
          return props.query;
        },
        get children() {
          var _el$3 = _$createElement21("text");
          _$setProp20(_el$3, "flexShrink", 0);
          _$setProp20(_el$3, "onMouseDown", (event) => {
            event.stopPropagation();
            props.onInput("");
          });
          _$insert20(_el$3, () => icons.icon("close"));
          _$effect20((_$p) => _$setProp20(_el$3, "fg", mutedColor(), _$p));
          return _el$3;
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/mcp-section-content.tsx
function McpSectionContent(props) {
  const model = props.model;
  return _$createComponent31(SectionRequestBody, {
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
    onRetry: () => void props.controller.retry(model.target()).catch(() => {}),
    get children() {
      var _el$ = _$createElement22("box");
      _$insert21(_el$, _$createComponent31(Show9, {
        get when() {
          return !model.canChange("connect") || !model.canChange("disconnect");
        },
        get children() {
          var _el$2 = _$createElement22("text");
          _$insertNode12(_el$2, _$createTextNode11(`Some MCP connection actions are not supported here.`));
          _$setProp21(_el$2, "wrapMode", "word");
          _$effect21((_$p) => _$setProp21(_el$2, "fg", props.api.theme.current.textMuted, _$p));
          return _el$2;
        }
      }), null);
      _$insert21(_el$, _$createComponent31(McpBulkControls, {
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
      _$insert21(_el$, _$createComponent31(SectionFilter, {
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
      _$insert21(_el$, _$createComponent31(Show9, {
        get when() {
          return model.filtered().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$4 = _$createElement22("text");
            _$insertNode12(_el$4, _$createTextNode11(`No matching MCP servers`));
            _$effect21((_$p) => _$setProp21(_el$4, "fg", props.api.theme.current.textMuted, _$p));
            return _el$4;
          })();
        },
        get children() {
          return _$createComponent31(SidebarRowList, {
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
              return _$createComponent31(For4, {
                get each() {
                  return model.filteredNames();
                },
                children: (name, index) => {
                  const current = () => model.itemByName(name);
                  return _$createComponent31(Show9, {
                    get when() {
                      return current();
                    },
                    children: (item) => (() => {
                      var _el$6 = _$createElement22("box");
                      _$insert21(_el$6, _$createComponent31(Show9, {
                        get when() {
                          return _$memo16(() => !!(model.grouped() && (index() === 0 || model.filtered()[index() - 1]?.bucket !== item().bucket)))() ? item().bucket : undefined;
                        },
                        keyed: true,
                        children: (bucket) => _$createComponent31(McpGroupHeader, {
                          get api() {
                            return props.api;
                          },
                          get interaction() {
                            return props.interaction;
                          },
                          bucket,
                          get count() {
                            return model.groupNames(bucket).length;
                          },
                          get status() {
                            return model.groupStatus(bucket);
                          },
                          get disabled() {
                            return model.bulkRunning() || model.mutationRunning() || !model.canChangeGroup(bucket);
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
                          onToggle: () => void props.controller.toggleGroup(bucket, model.groupNames(bucket), model.target())
                        })
                      }), null);
                      _$insert21(_el$6, _$createComponent31(McpRow, {
                        get item() {
                          return item();
                        },
                        get position() {
                          return {
                            section: props.navigationSection,
                            row: 10 + index() * 3,
                            column: 0
                          };
                        },
                        get state() {
                          return props.controller.serverState(name, model.target());
                        },
                        get disabled() {
                          return model.bulkRunning() || !model.canChange(mcpToggleAction2(item().status));
                        },
                        onToggle: () => void props.controller.toggle(name).catch(() => {}),
                        onRetry: () => void props.controller.retryServer(name, model.target())?.catch(() => {}),
                        get favorite() {
                          return model.favorites().has(name);
                        },
                        get favoriteDisabled() {
                          return props.preferences.ready?.() === false;
                        },
                        get separator() {
                          return _$memo16(() => !!(!model.grouped() && index() > 0 && model.favorites().has(model.filtered()[index() - 1].name)))() && !model.favorites().has(name);
                        },
                        onToggleFavorite: () => props.preferences.toggleFavoriteMcpServer?.(name)
                      }), null);
                      _$effect21((_$p) => _$setProp21(_el$6, "gap", props.preferences.rowDensity?.() === "comfortable" ? 1 : 0, _$p));
                      return _el$6;
                    })()
                  });
                }
              });
            }
          });
        }
      }), null);
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/section.tsx
import { createComponent as _$createComponent33 } from "@opentui/solid";
import { effect as _$effect23 } from "@opentui/solid";
import { createTextNode as _$createTextNode12 } from "@opentui/solid";
import { insertNode as _$insertNode13 } from "@opentui/solid";
import { memo as _$memo18 } from "@opentui/solid";
import { insert as _$insert23 } from "@opentui/solid";
import { setProp as _$setProp23 } from "@opentui/solid";
import { createElement as _$createElement24 } from "@opentui/solid";
import { Show as Show10, createSignal as createSignal12 } from "solid-js";

// src/pages/session-sidebar/ui/section-header-control.tsx
import { createComponent as _$createComponent32 } from "@opentui/solid";
import { effect as _$effect22 } from "@opentui/solid";
import { insert as _$insert22 } from "@opentui/solid";
import { setProp as _$setProp22 } from "@opentui/solid";
import { createElement as _$createElement23 } from "@opentui/solid";
import { memo as _$memo17 } from "@opentui/solid";
import { createEffect as createEffect6, createSignal as createSignal11, on } from "solid-js";
var graphemes = new Intl.Segmenter(undefined, {
  granularity: "grapheme"
});
function truncateEnd(value, width) {
  if (Bun.stringWidth(value) <= width)
    return value;
  if (width <= 0)
    return "";
  const ellipsis = width >= 3 ? "..." : ".".repeat(width);
  let result = "";
  for (const {
    segment
  } of graphemes.segment(value)) {
    if (Bun.stringWidth(result + segment) > width - ellipsis.length)
      break;
    result += segment;
  }
  return result + ellipsis;
}
function SectionHeaderControl(props) {
  const [width, setWidth] = createSignal11();
  const control = useSidebarItem(props.api, props.interaction, {
    id: props.action.id,
    position: () => props.position,
    disabled: props.action.disabled,
    activate: props.action.onActivate
  }, () => props.api.theme.current.accent, "control");
  createEffect6(on(() => [props.action.label(), props.resetWidth, props.resetSummary], () => setWidth(undefined)));
  const label = () => width() === undefined || props.iconOnly ? props.action.label() : truncateEnd(props.action.label(), width() - 2);
  return _$createComponent32(SelectionBox, {
    ref: (node) => control.ref(node),
    get id() {
      return props.action.id;
    },
    get iconOnly() {
      return props.iconOnly;
    },
    get width() {
      return props.iconOnly ? 3 : undefined;
    },
    get flexShrink() {
      return props.iconOnly ? 0 : 1;
    },
    minWidth: 3,
    overflow: "hidden",
    get alignItems() {
      return props.iconOnly ? "center" : undefined;
    },
    get backgroundColor() {
      return control.backgroundColor();
    },
    onSizeChange: function() {
      setWidth(this.width);
    },
    get onMouseOver() {
      return control.onMouseOver;
    },
    get onMouseOut() {
      return control.onMouseOut;
    },
    onMouseDown: (event) => event.stopPropagation(),
    onMouseUp: (event) => {
      event.stopPropagation();
      control.activate(event);
    },
    get children() {
      var _el$ = _$createElement23("text");
      _$setProp22(_el$, "wrapMode", "none");
      _$setProp22(_el$, "height", 1);
      _$insert22(_el$, label);
      _$effect22((_$p) => _$setProp22(_el$, "fg", control.foregroundColor(), _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/section.tsx
function Section(props) {
  const icons = useIcons();
  const [headerWidth, setHeaderWidth] = createSignal12(0);
  const icon = () => props.section ? icons.section(props.section) : props.icon;
  const theme = () => props.api.theme.current;
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.sectionId ?? `section.${props.title}`,
    position: () => ({
      section: props.navigationSection ?? 0,
      row: 0,
      column: 0
    }),
    activate: props.onToggle
  });
  return (() => {
    var _el$ = _$createElement24("box");
    _$setProp23(_el$, "gap", 1);
    _$insert23(_el$, _$createComponent33(SelectionBox, {
      ref: (node) => item.ref(node),
      get id() {
        return props.sectionId;
      },
      flexDirection: "row",
      height: 1,
      justifyContent: "space-between",
      gap: 1,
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
      onSizeChange: function() {
        setHeaderWidth(this.width);
      },
      get children() {
        return [(() => {
          var _el$2 = _$createElement24("text"), _el$3 = _$createElement24("span"), _el$4 = _$createTextNode12(` `), _el$5 = _$createElement24("span"), _el$6 = _$createElement24("b");
          _$insertNode13(_el$2, _el$3);
          _$insertNode13(_el$2, _el$4);
          _$insertNode13(_el$2, _el$5);
          _$insertNode13(_el$2, _el$6);
          _$setProp23(_el$2, "flexShrink", 0);
          _$setProp23(_el$2, "wrapMode", "none");
          _$insert23(_el$3, () => icons.icon(props.open ? "expanded" : "collapsed"));
          _$insert23(_el$5, (() => {
            var _c$ = _$memo18(() => !!icon());
            return () => _c$() ? `${icon()} ` : "";
          })());
          _$insert23(_el$6, () => props.title);
          _$effect23((_p$) => {
            var _v$ = item.foregroundColor(), _v$2 = {
              fg: item.focused() ? item.foregroundColor() : theme().accent
            }, _v$3 = {
              fg: item.focused() ? item.foregroundColor() : theme().accent
            };
            _v$ !== _p$.e && (_p$.e = _$setProp23(_el$2, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = _$setProp23(_el$3, "style", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = _$setProp23(_el$5, "style", _v$3, _p$.a));
            return _p$;
          }, {
            e: undefined,
            t: undefined,
            a: undefined
          });
          return _el$2;
        })(), (() => {
          var _el$7 = _$createElement24("box");
          _$setProp23(_el$7, "flexDirection", "row");
          _$setProp23(_el$7, "gap", 1);
          _$setProp23(_el$7, "flexGrow", 1);
          _$setProp23(_el$7, "minWidth", 0);
          _$setProp23(_el$7, "justifyContent", "flex-end");
          _$insert23(_el$7, () => props.headerControls, null);
          _$insert23(_el$7, _$createComponent33(Show10, {
            get when() {
              return props.headerAction;
            },
            children: (action) => _$createComponent33(SectionHeaderControl, {
              get api() {
                return props.api;
              },
              get interaction() {
                return props.interaction;
              },
              get action() {
                return action();
              },
              get resetWidth() {
                return headerWidth();
              },
              get resetSummary() {
                return props.summary;
              },
              get position() {
                return {
                  section: props.navigationSection ?? 0,
                  row: 0,
                  column: 1
                };
              }
            })
          }), null);
          _$insert23(_el$7, _$createComponent33(Show10, {
            get when() {
              return props.summary;
            },
            get children() {
              var _el$8 = _$createElement24("text");
              _$setProp23(_el$8, "wrapMode", "none");
              _$setProp23(_el$8, "truncate", true);
              _$setProp23(_el$8, "height", 1);
              _$insert23(_el$8, () => props.summary);
              _$effect23((_p$) => {
                var _v$4 = item.focused() ? item.foregroundColor() : theme().textMuted, _v$5 = props.headerAction ? 0 : 1;
                _v$4 !== _p$.e && (_p$.e = _$setProp23(_el$8, "fg", _v$4, _p$.e));
                _v$5 !== _p$.t && (_p$.t = _$setProp23(_el$8, "flexShrink", _v$5, _p$.t));
                return _p$;
              }, {
                e: undefined,
                t: undefined
              });
              return _el$8;
            }
          }), null);
          return _el$7;
        })()];
      }
    }), null);
    _$insert23(_el$, _$createComponent33(Show10, {
      get when() {
        return props.open;
      },
      get children() {
        return props.children;
      }
    }), null);
    return _el$;
  })();
}
var SectionWithHeaderAction = Section;

// src/pages/session-sidebar/ui/mcp-section.tsx
function McpSection(props) {
  const icons = useIcons();
  const [query, setQuery] = createSignal13("");
  const model = createMcpSectionModel(props, query);
  createEffect7(on2(() => model.target().key, () => setQuery(""), {
    defer: true
  }));
  const navigationSection = () => props.navigationSection ?? 1;
  const summary = createMemo4(() => `${model.active()}/${model.list().length}${model.errors() ? ` \xB7 ${model.errors()} ${icons.icon("error")}` : ""}`);
  return _$createComponent34(SectionWithHeaderAction, {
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
      return _$createComponent34(McpSectionContent, {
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
      });
    }
  });
}
// src/pages/session-sidebar/ui/sidebar-bindings.tsx
import { createElement as _$createElement25 } from "@opentui/solid";
import { createEffect as createEffect8, onCleanup as onCleanup8 } from "solid-js";
function SidebarFocusBinding(props) {
  const unregisterCommands = props.api.keymap.registerLayer({
    commands: props.interaction.baseCommands()
  });
  onCleanup8(unregisterCommands);
  createEffect8(() => {
    const unregister = props.api.keymap.registerLayer({
      bindings: [{
        key: props.preferences.focusKey(),
        cmd: FOCUS_COMMAND
      }]
    });
    onCleanup8(unregister);
  });
  return _$createElement25("box");
}
// src/pages/session-sidebar/ui/sidebar-persistence.tsx
import { createElement as _$createElement26 } from "@opentui/solid";
import { createEffect as createEffect9, createMemo as createMemo5, onCleanup as onCleanup9, untrack as untrack3 } from "solid-js";
function McpPersistence(props) {
  const persist = createMemo5(() => props.controller.persist());
  createEffect9(() => {
    if (!props.api.state.ready)
      return;
    persist();
    const route = props.api.route.current;
    const params = "params" in route ? route.params : undefined;
    if (typeof params?.sessionID !== "string")
      return;
    const current = props.controller.target();
    const start = props.controller.reconnect ?? props.controller.activate;
    onCleanup9(() => props.controller.deactivate(current));
    untrack3(() => void start(current).catch(() => {}));
  });
  return _$createElement26("box");
}
function PreferencesPersistence(props) {
  createEffect9(() => {
    const location = currentLocation(props.api);
    untrack3(() => props.controller.setActiveScope(preferencesScope({
      directory: location.routing.directory,
      worktree: props.api.state.path.worktree
    })));
    props.controller.load();
  });
  return _$createElement26("box");
}
// src/app/configured-defaults.ts
import { readFile as readFile2 } from "fs/promises";
import { dirname, isAbsolute as isAbsolute2, join as join3, resolve as resolve2 } from "path";

// src/shared/lib/xdg.ts
import { homedir } from "os";
import { isAbsolute, join as join2 } from "path";
function absoluteEnv(name) {
  const value = process.env[name];
  return typeof value === "string" && value.length > 0 && isAbsolute(value) ? value : undefined;
}
function xdgConfigHome() {
  return absoluteEnv("XDG_CONFIG_HOME") ?? join2(homedir(), ".config");
}
function xdgStateHome() {
  return absoluteEnv("XDG_STATE_HOME") ?? join2(homedir(), ".local", "state");
}
function opencodeConfigRoot() {
  return absoluteEnv("OPENCODE_CONFIG_DIR") ?? join2(xdgConfigHome(), "opencode");
}
function opencodeStateRoot() {
  return join2(xdgStateHome(), "opencode");
}

// src/app/configured-defaults.ts
var PROJECT_READ_RETRIES = 2;
var PROJECT_READ_RETRY_BASE_MS = 100;
function readProjectSettings(read) {
  return read(PROJECT_SETTINGS_FILE);
}
function isMissing(error) {
  const value = error;
  return value?.code === "ENOENT" || value?.status === 404 || value?.statusCode === 404 || /not found|enoent/i.test(value?.message ?? "");
}
async function readSource(source, read, retries = 0) {
  for (let attempt = 0;attempt <= retries; attempt++) {
    try {
      const content = await read();
      if (!content?.trim())
        return;
      return parseConfiguredDefaults(JSON.parse(content));
    } catch (error) {
      if (isMissing(error))
        return;
      const retryable = !(error instanceof SyntaxError) && attempt < retries;
      if (retryable) {
        await new Promise((done) => setTimeout(done, PROJECT_READ_RETRY_BASE_MS * 2 ** attempt));
        continue;
      }
      throw new Error(`${source}: ${error instanceof Error ? error.message : "could not be read"}`, { cause: error });
    }
  }
  return;
}
function normalizePathForCompare(path) {
  const resolved = resolve2(path);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
async function loadConfiguredDefaults(api, options, readProject) {
  const rawConfigDir = process.env.OPENCODE_CONFIG_DIR;
  const envConfigDir = typeof rawConfigDir === "string" ? rawConfigDir.trim() : "";
  let configRoot;
  if (api.state.path.config) {
    configRoot = envConfigDir && isAbsolute2(envConfigDir) && normalizePathForCompare(api.state.path.config) === normalizePathForCompare(envConfigDir) ? xdgConfigHome() : dirname(api.state.path.config);
  }
  const safe = async (request) => {
    try {
      return await request;
    } catch (error) {
      api.ui.toast({
        variant: "warning",
        title: "MCP Deck configuration",
        message: error instanceof Error ? error.message : "MCP Deck configuration could not be loaded",
        duration: 5000
      });
      return;
    }
  };
  const [user, project] = await Promise.all([
    safe(configRoot ? (async () => {
      const userPath = join3(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME);
      return readSource(userPath, () => readFile2(userPath, "utf8"));
    })() : undefined),
    safe(readProject ? readSource(".opencode/mcp-deck.json", readProject, PROJECT_READ_RETRIES) : undefined)
  ]);
  return mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(options), user, project);
}

// src/app/opencode-v2/client-adapter.ts
function location(input) {
  return input.directory ? { location: { directory: input.directory } } : {};
}
function mcpItem(server) {
  return {
    name: server.name,
    status: server.status.status,
    ...server.status.error && { error: server.status.error }
  };
}
function createV2ClientAdapter(context) {
  return {
    state: {
      mcp: () => (context.data.location.mcp.server.list(context.location) ?? []).map((server) => mcpItem(server))
    },
    client: {
      mcp: {
        async status(input, options = {}) {
          const response = await context.client.mcp.list(location(input), { signal: options.signal });
          const data = Object.fromEntries(response.data.map((server) => [server.name, server.status]));
          return { data };
        },
        async connect(input, options = {}) {
          await context.client.experimental.mcp.connect({ server: input.name, ...location(input) }, { signal: options.signal });
          return { data: undefined };
        },
        async disconnect(input, options = {}) {
          await context.client.experimental.mcp.disconnect({ server: input.name, ...location(input) }, { signal: options.signal });
          return { data: undefined };
        }
      }
    }
  };
}

// src/app/opencode-v2/event-adapter.ts
function createV2EventAdapter(context) {
  return {
    on(name, handler) {
      if (name === "server.connected")
        return context.data.on("server.connected", handler);
      if (name !== "mcp.tools.changed")
        return () => {};
      const events = ["mcp.status.changed", "mcp.resources.changed"];
      const cleanup = events.map((event) => context.data.on(event, handler));
      return () => {
        for (const dispose of cleanup)
          dispose();
      };
    }
  };
}

// src/app/opencode-v2/keymap-adapter.tsx
import { createRoot, createSignal as createSignal14, getOwner as getOwner2 } from "solid-js";

// src/app/opencode-v2/keymap-commands.ts
function enabled(value) {
  return typeof value === "function" ? value() : value !== false;
}
function v2LayerCommands(id, layer, available, run, dispatch) {
  const named = (layer.commands ?? []).map((command) => ({
    id: command.name,
    title: command.title,
    description: command.desc,
    group: command.category,
    palette: command.namespace === "palette" ? true : undefined,
    suggested: command.suggested,
    enabled: () => available() && enabled(command.enabled),
    run: (input, event) => run(command, input, event)
  }));
  const bindings = (layer.bindings ?? []).flatMap((binding, index) => typeof binding.key === "string" ? [
    {
      id: `${PLUGIN_ID}.v2-binding.${id}.${index}`,
      bind: binding.key,
      enabled: available,
      run: () => dispatch(String(binding.cmd))
    }
  ] : []);
  return [...named, ...bindings];
}

// src/app/opencode-v2/keymap-adapter.tsx
function createV2Keymap(context) {
  const cleanups = new Set;
  let sequence = 0;
  async function run(command, input = "", event) {
    await command.run({
      keymap,
      event,
      focused: context.renderer.currentFocusedRenderable,
      target: context.renderer.currentFocusedRenderable,
      data: {},
      command,
      input,
      payload: undefined
    });
  }
  const onKeypress = (event) => {
    if (event.name !== "," || !event.ctrl || event.shift || event.meta || event.super || event.hyper)
      return;
    const command = context.keymap.commands().find((item) => item.id === `${PLUGIN_ID}.settings`);
    if (!command || !enabled(command.enabled))
      return;
    event.preventDefault();
    event.stopPropagation();
    context.keymap.dispatch(command.id);
  };
  context.renderer.keyInput.on("keypress", onKeypress);
  const keymap = {
    registerLayer(layer) {
      const id = ++sequence;
      const owner = getOwner2();
      const [active, setActive] = createSignal14(true);
      let isActive = true;
      const install = () => {
        context.keymap.layer(() => ({
          mode: typeof layer.mode === "string" ? layer.mode : "base",
          priority: layer.priority,
          enabled: () => active() && enabled(layer.enabled),
          target: layer.target ? () => layer.target : undefined,
          commands: v2LayerCommands(id, layer, () => isActive && enabled(layer.enabled), run, context.keymap.dispatch)
        }));
      };
      let release;
      if (owner)
        release = createRoot((cleanup) => {
          install();
          return cleanup;
        }, owner);
      else
        install();
      const dispose = () => {
        isActive = false;
        setActive(false);
        release?.();
      };
      cleanups.add(dispose);
      return () => {
        cleanups.delete(dispose);
        dispose();
      };
    },
    dispatchCommand(name) {
      const command = context.keymap.commands().find((item) => item.id === name);
      if (command && enabled(command.enabled))
        context.keymap.dispatch(name);
    }
  };
  return {
    keymap,
    dispose() {
      for (const cleanup of cleanups)
        cleanup();
      cleanups.clear();
      context.renderer.keyInput.off("keypress", onKeypress);
    }
  };
}

// src/app/opencode-v2/slots-adapter.tsx
import { memo as _$memo19 } from "@opentui/solid";
function createV2Slots(context, onDispose) {
  return {
    register(plugin) {
      const slots = plugin.slots;
      const cleanups = [context.ui.slot({
        append: "app",
        render: () => _$memo19(() => slots.app?.(undefined, {}))
      }), context.ui.slot({
        replace: "sidebar.content",
        render: (input) => {
          const sessionID = input.sessionID;
          return slots.sidebar_content?.(undefined, {
            session_id: sessionID
          });
        }
      })];
      for (const cleanup of cleanups)
        onDispose(cleanup);
      return "opencode-mcp-deck";
    }
  };
}

// src/app/opencode-v2/theme-adapter.ts
function legacyTheme(theme) {
  return {
    primary: theme.hue.interactive[200],
    secondary: theme.categorical[0]?.[200] ?? theme.hue.accent[200],
    accent: theme.hue.accent[200],
    error: theme.text.feedback.error.base,
    warning: theme.text.feedback.warning.base,
    success: theme.text.feedback.success.base,
    info: theme.text.feedback.info.base,
    text: theme.text.base,
    textMuted: theme.text.muted,
    selectedListItemText: theme.text.action.primary.focused,
    background: theme.background.base,
    backgroundPanel: theme.background.raised.base,
    backgroundElement: theme.background.raised.high,
    backgroundMenu: theme.background.raised.max,
    border: theme.border.base,
    borderActive: theme.scrollbar.base,
    borderSubtle: theme.hue.neutral[500]
  };
}

// src/app/opencode-v2/ui-adapter.tsx
import { createComponent as _$createComponent35 } from "@opentui/solid";
import { mergeProps as _$mergeProps6 } from "@opentui/solid";
import { createSignal as createSignal15 } from "solid-js";
function createV2UI(context, api) {
  const [dialogOpen, setDialogOpen] = createSignal15(false);
  let dialogGeneration = 0;
  function DialogPrompt(props) {
    return _$createComponent35(SingleLinePrompt, _$mergeProps6({
      get api() {
        return api();
      }
    }, props));
  }
  return {
    DialogPrompt,
    toast: (input) => context.ui.toast.show(input),
    dialog: {
      replace(render, onClose) {
        const generation = ++dialogGeneration;
        setDialogOpen(true);
        context.ui.dialog.show(render, () => {
          if (generation !== dialogGeneration)
            return;
          dialogGeneration++;
          setDialogOpen(false);
          onClose?.();
        });
      },
      setSize(size) {
        context.ui.dialog.set({
          size
        });
      },
      clear() {
        const wasOpen = dialogOpen();
        dialogGeneration++;
        setDialogOpen(false);
        if (wasOpen)
          context.ui.dialog.clear();
      },
      get open() {
        return dialogOpen();
      }
    }
  };
}

// src/app/opencode-v2/adapter.ts
function route(context) {
  const current = context.ui.router.current();
  if (current.type === "session")
    return { name: "session", params: { sessionID: current.sessionID } };
  if (current.type === "plugin")
    return { name: current.name, params: current.data };
  return { name: "home" };
}
function createOpenCodeV2Api(context) {
  const controller = new AbortController;
  const disposers = [];
  const keymap = createV2Keymap(context);
  disposers.push(keymap.dispose);
  const remote = createV2ClientAdapter(context);
  const ui = createV2UI(context, () => api);
  let cachedThemeSource;
  let cachedThemeValue;
  const activeDirectory = () => {
    const current = context.ui.router.current();
    if (current.type === "session") {
      const routed = context.data.session.get(current.sessionID)?.location?.directory;
      if (routed)
        return routed;
    }
    return (context.location ?? context.data.location.default()).directory;
  };
  const onDispose = (dispose) => {
    disposers.push(dispose);
    return () => {
      const index = disposers.indexOf(dispose);
      if (index !== -1)
        disposers.splice(index, 1);
    };
  };
  const api = {
    renderer: context.renderer,
    keymap: keymap.keymap,
    route: {
      get current() {
        return route(context);
      }
    },
    ui,
    kv: { ready: true },
    state: {
      ready: true,
      path: {
        state: opencodeStateRoot(),
        config: opencodeConfigRoot(),
        get worktree() {
          return activeDirectory();
        },
        get directory() {
          return activeDirectory();
        }
      },
      session: {
        get(id) {
          const session = context.data.session.get(id);
          if (!session)
            return;
          const location = session.location;
          const directory = location.directory;
          const workspaceID = location.workspaceID ?? (context.location?.directory === directory ? context.location.workspaceID : undefined);
          return { directory, workspaceID };
        }
      },
      mcp: remote.state.mcp
    },
    client: remote.client,
    event: createV2EventAdapter(context),
    theme: {
      get current() {
        if (cachedThemeSource !== context.theme || !cachedThemeValue) {
          cachedThemeSource = context.theme;
          cachedThemeValue = legacyTheme(context.theme);
        }
        return cachedThemeValue;
      },
      ready: true
    },
    lifecycle: { signal: controller.signal, onDispose },
    slots: createV2Slots(context, (dispose) => {
      onDispose(dispose);
    })
  };
  return {
    api,
    async dispose() {
      controller.abort();
      const pending = [...disposers];
      disposers.length = 0;
      for (let index = pending.length - 1;index >= 0; index--) {
        try {
          await pending[index]();
        } catch {}
      }
    }
  };
}

// src/app/opencode-v2/mcp-source.ts
import { createSignal as createSignal16 } from "solid-js";

// src/features/sidebar-settings/rpc.ts
var text = { type: "string", minLength: 1, maxLength: 1e6 };
var McpDeckDefaultsRpc = {
  id: "opencode-mcp-deck.defaults",
  methods: {
    defaults: {
      input: { type: "object", properties: { sessionID: text }, additionalProperties: false },
      output: { type: "string", maxLength: 1e6 }
    }
  },
  events: {}
};
var preferenceScope = { type: "string", enum: ["global", "worktree"] };
var preferenceContext = {
  sessionID: text,
  scopeKey: { type: "string", minLength: 1, maxLength: 4096 },
  preferenceScope
};
var preferencesInput = (properties = {}) => ({
  type: "object",
  properties: { ...preferenceContext, ...properties },
  additionalProperties: false
});
var preferencesOutput = { type: "string", maxLength: 1e6 };
var basePreferencesMethods = {
  desktopPresentation: {
    input: {
      type: "object",
      properties: {
        server: { type: "string", minLength: 1, maxLength: 1e6 },
        name: { type: "string", minLength: 1, maxLength: 1e6 },
        language: { type: "string", enum: ["en", "zh"] }
      },
      required: ["server", "name", "language"],
      additionalProperties: false
    },
    output: preferencesOutput
  },
  state: { input: preferencesInput(), output: preferencesOutput },
  groupLayout: {
    input: preferencesInput({ server: text, legacyServer: text, expected: text, layout: text }),
    output: preferencesOutput
  },
  mergeGroups: {
    input: preferencesInput({ server: text, legacyServer: text, base: text, layout: text }),
    output: preferencesOutput
  },
  moveGroup: {
    input: preferencesInput({
      bindings: text,
      group: text,
      destination: text,
      anchor: text,
      afterRow: text,
      after: { type: "boolean" }
    }),
    output: preferencesOutput
  },
  undoGroup: { input: preferencesInput({ token: text }), output: preferencesOutput },
  setGroup: {
    input: preferencesInput({
      bindings: text,
      server: text,
      legacyServer: text,
      order: text,
      afterRow: text,
      group: { type: "string", minLength: 1, maxLength: 1e6 }
    }),
    output: preferencesOutput
  },
  createGroup: {
    input: preferencesInput({ bindings: text, parent: { type: "string", maxLength: 1e6 }, name: text }),
    output: preferencesOutput
  },
  deleteGroup: {
    input: preferencesInput({ bindings: text, group: text }),
    output: preferencesOutput
  },
  setGroupOrder: {
    input: preferencesInput({ bindings: text, parent: { type: "string", maxLength: 1e6 }, order: text }),
    output: preferencesOutput
  },
  setPersistMcp: { input: preferencesInput({ value: { type: "boolean" } }), output: preferencesOutput },
  savePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
  updatePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
  renamePreset: { input: preferencesInput({ name: text, next: text }), output: preferencesOutput },
  deletePreset: { input: preferencesInput({ name: text }), output: preferencesOutput },
  clearMcpStates: { input: preferencesInput(), output: preferencesOutput },
  setDesiredMcpState: {
    input: preferencesInput({
      scope: text,
      server: text,
      state: { type: "string", enum: ["enabled", "disabled"] }
    }),
    output: preferencesOutput
  },
  setDesiredMcpStates: {
    input: preferencesInput({ scope: text, states: text }),
    output: preferencesOutput
  }
};
var preferencesEvents = {
  organizationChanged: { schema: { type: "object", properties: {}, additionalProperties: false } },
  groupsChanged: { schema: { type: "object", properties: {}, additionalProperties: false } }
};
var McpDeckBasePreferencesRpc = {
  id: "opencode-mcp-deck.preferences",
  methods: basePreferencesMethods,
  events: preferencesEvents
};
var McpDeckPreferencesRpc = {
  id: "opencode-mcp-deck.preferences",
  methods: {
    ...basePreferencesMethods,
    organization: {
      input: {
        type: "object",
        properties: {
          directory: { type: "string", minLength: 1, maxLength: 4096 },
          scope: { type: "string", enum: ["session"] },
          version: { type: "integer", enum: [1, 2] },
          names: { type: "array", items: { type: "string" } }
        },
        required: ["names"],
        additionalProperties: false
      },
      output: preferencesOutput
    }
  },
  events: preferencesEvents
};

// src/app/native/host-collection.ts
function collectionLocation(target) {
  return {
    directory: target.routing.directory ?? "",
    ...target.routing.workspace && { workspaceID: target.routing.workspace }
  };
}
async function syncCollection(collection, target, force, signal) {
  signal.throwIfAborted();
  const ref = collectionLocation(target);
  if (force)
    collection.invalidate(ref);
  await collection.sync(ref);
  signal.throwIfAborted();
}

// src/app/native/mcp-source.ts
function createNativeMcpSource(data) {
  const collection = () => data().location.mcp.server;
  const projections = new WeakMap;
  const list = (target) => {
    const ref = collectionLocation(target);
    const rows = collection().list(ref) ?? (ref.workspaceID ? collection().list({ directory: ref.directory }) : undefined) ?? [];
    return rows.map((server) => {
      let item = projections.get(server);
      if (!item) {
        item = {
          get name() {
            return server.name;
          },
          get title() {
            return server.title;
          },
          get status() {
            return server.status.status;
          },
          get error() {
            return "error" in server.status ? server.status.error : undefined;
          }
        };
        projections.set(server, item);
      }
      return item;
    });
  };
  return {
    list,
    async refresh(target, force, signal) {
      const current = collection();
      await syncCollection(current, target, force, signal);
      if (collection() !== current)
        throw new DOMException("OpenCode connection changed", "AbortError");
      return list(target);
    }
  };
}

// src/app/opencode-v2/mcp-source.ts
function raceWithSignal(promise, signal) {
  if (signal.aborted)
    return Promise.reject(signal.reason);
  const { promise: result, resolve, reject } = Promise.withResolvers();
  const onAbort = () => reject(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });
  promise.then((value) => {
    signal.removeEventListener("abort", onAbort);
    resolve(value);
  }).catch((error) => {
    signal.removeEventListener("abort", onAbort);
    reject(error);
  });
  return result;
}
function createV2McpSource(context) {
  const source = createNativeMcpSource(() => context.data);
  const knownOwned = new Map;
  function locationKey(target) {
    return JSON.stringify(collectionLocation(target));
  }
  async function owned(target) {
    try {
      const state = await context.client.rpc(McpDeckPreferencesRpc).state({}, { location: collectionLocation(target) });
      return { owned: typeof state === "string" && JSON.parse(state).ownsDeck === true };
    } catch (error) {
      if (isRetryableError(error))
        return { owned: true, retryable: true };
      return { owned: false };
    }
  }
  const RETRYABLE_BACKOFF_MS = 2000;
  const registrations = new WeakMap;
  function probe(target, record) {
    const locKey = locationKey(target);
    record.retryAfter = undefined;
    const ready = owned(target).then((result) => {
      if (record.ready !== ready)
        return;
      if (result.retryable) {
        record.retryAfter = Date.now() + RETRYABLE_BACKOFF_MS;
        return;
      }
      knownOwned.set(locKey, result.owned);
      record.setHidden(result.owned);
    });
    record.ready = ready;
    return record;
  }
  function registration(target, items, allowRetry = false) {
    const deck = items.find((item) => item.name === "deck");
    if (!deck)
      return;
    let check = registrations.get(deck);
    if (!check) {
      const [hidden, setHidden] = createSignal16(knownOwned.get(locationKey(target)) ?? true);
      check = { hidden, setHidden, ready: Promise.resolve(), retryAfter: undefined };
      registrations.set(deck, check);
      return probe(target, check);
    }
    if (check.retryAfter !== undefined && (allowRetry || Date.now() >= check.retryAfter))
      return probe(target, check);
    return check;
  }
  function list(target) {
    const items = source.list(target);
    return registration(target, items)?.hidden() ? items.filter((item) => item.name !== "deck") : items;
  }
  return {
    list,
    internal: (target, name) => name === "deck" && !!registration(target, source.list(target))?.hidden(),
    async refresh(target, force, signal) {
      const items = await source.refresh(target, force, signal);
      const check = registration(target, items, true);
      if (check)
        await raceWithSignal(check.ready, signal);
      signal.throwIfAborted();
      return list(target);
    }
  };
}

// src/app/mcp-only-tui.tsx
async function setupMcp(api, options, readProject, host) {
  const configured = await loadConfiguredDefaults(api, options, readProject);
  configured.layout = {
    ...configured.layout,
    expanded: {
      mcp: true,
      ...configured.layout?.expanded
    }
  };
  const preferences = createPreferencesController(api, pluginConfig(undefined), createPreferencesStore(api.state.path.state), configured);
  const mcp = createMcpController(api, preferences.persistMcp, preferences, host && createV2McpSource(host), host ? (action) => typeof host.client.experimental?.mcp?.[action] === "function" : undefined);
  const settings = () => openMcpSettings(api, preferences, mcp);
  const interaction = createSidebarInteraction(api, () => api.ui.toast({
    title: "MCP navigation",
    message: "Arrow keys to navigate, Enter to activate, Esc to return.",
    variant: "info"
  }), ["mcp"]);
  api.lifecycle.onDispose(() => preferences.flush());
  api.lifecycle.onDispose(() => mcp.dispose());
  api.lifecycle.onDispose(() => interaction.dispose());
  if (host) {
    api.lifecycle.onDispose(host.data.on("session.deleted", (event) => {
      const directory = event.location?.directory;
      if (!directory)
        return;
      const workspace = event.location?.workspaceID ?? (host.location?.directory === directory ? host.location.workspaceID : undefined);
      const key = locationTargetKey(directory, workspace);
      if (host.data.session.list().some((session) => {
        if (session.id === event.durable.aggregateID)
          return false;
        const location = session.location;
        const sessionWorkspace = location.workspaceID ?? (host.location?.directory === location.directory ? host.location.workspaceID : undefined);
        return locationTargetKey(location.directory, sessionWorkspace) === key;
      }))
        return;
      mcp.releaseTarget(key);
    }));
    api.lifecycle.onDispose(host.data.on("mcp.status.changed", () => {
      mcp.reconcilePreset();
    }));
  } else {
    api.lifecycle.onDispose(api.event.on("mcp.tools.changed", () => {
      mcp.refresh().catch(() => {});
    }));
  }
  api.lifecycle.onDispose(api.event.on("server.connected", () => {
    if (api.state.ready && api.kv.ready && api.route.current.name === "session")
      mcp.reconnect().catch(() => {});
  }));
  api.lifecycle.onDispose(api.keymap.registerLayer({
    mode: "base",
    commands: [{
      name: `${PLUGIN_ID}.settings`,
      title: "MCP Deck settings",
      category: "MCP Deck",
      namespace: "palette",
      run: settings
    }],
    bindings: [{
      key: {
        name: ",",
        ctrl: true
      },
      cmd: `${PLUGIN_ID}.settings`
    }]
  }));
  function Content() {
    onCleanup10(() => interaction.setContentRoot(undefined));
    const settingsButton = useSidebarItem(api, interaction, {
      id: `${PLUGIN_ID}.sidebar.settings`,
      position: {
        section: 0,
        row: 0,
        column: 0
      },
      activate: settings
    }, () => api.theme.current.accent, "control");
    return _$createComponent36(IconProvider, {
      get style() {
        return preferences.iconStyle;
      },
      get multilineCorners() {
        return preferences.cornerFont;
      },
      get children() {
        var _el$ = _$createElement27("box"), _el$2 = _$createElement27("box"), _el$3 = _$createElement27("text");
        _$insertNode14(_el$, _el$2);
        _$use6((node) => interaction.setContentRoot(node), _el$);
        _$setProp24(_el$, "id", `${PLUGIN_ID}.root`);
        _$setProp24(_el$, "focusable", true);
        _$setProp24(_el$, "gap", 1);
        _$insertNode14(_el$2, _el$3);
        _$setProp24(_el$2, "flexDirection", "row");
        _$setProp24(_el$2, "justifyContent", "space-between");
        _$insertNode14(_el$3, _$createTextNode13(`MCP Deck`));
        _$insert24(_el$2, _$createComponent36(SelectionBox, {
          ref: (node) => settingsButton.ref(node),
          id: `${PLUGIN_ID}.sidebar.settings`,
          get backgroundColor() {
            return settingsButton.backgroundColor();
          },
          get onMouseOver() {
            return settingsButton.onMouseOver;
          },
          get onMouseOut() {
            return settingsButton.onMouseOut;
          },
          onMouseUp: (event) => {
            event.stopPropagation();
            settingsButton.activate(event);
          },
          get children() {
            var _el$5 = _$createElement27("text");
            _$insertNode14(_el$5, _$createTextNode13(`Settings`));
            _$effect24((_$p) => _$setProp24(_el$5, "fg", settingsButton.foregroundColor(), _$p));
            return _el$5;
          }
        }), null);
        _$insert24(_el$, _$createComponent36(McpSection, {
          api,
          controller: mcp,
          preferences,
          interaction,
          navigationSection: 1
        }), null);
        _$effect24((_p$) => {
          var { syncFocus: _v$, syncFocus: _v$2 } = interaction, _v$3 = api.theme.current.textMuted;
          _v$ !== _p$.e && (_p$.e = _$setProp24(_el$, "on:focused", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp24(_el$, "on:blurred", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp24(_el$3, "fg", _v$3, _p$.a));
          return _p$;
        }, {
          e: undefined,
          t: undefined,
          a: undefined
        });
        return _el$;
      }
    });
  }
  api.slots.register({
    order: 100,
    slots: {
      app: () => _$createComponent36(IconProvider, {
        get style() {
          return preferences.iconStyle;
        },
        get multilineCorners() {
          return preferences.cornerFont;
        },
        get children() {
          return [_$createComponent36(PreferencesPersistence, {
            api,
            controller: preferences
          }), _$createComponent36(McpPersistence, {
            api,
            controller: mcp
          }), _$createComponent36(SidebarFocusBinding, {
            api,
            preferences,
            interaction
          })];
        }
      }),
      sidebar_content: () => _$createComponent36(Content, {})
    }
  });
}
var setupOpenCodeV1 = async (api, options) => {
  await setupMcp(api, options, () => {
    const directory = api.state.path.worktree;
    if (!api.client?.file?.read || !directory)
      return Promise.resolve(undefined);
    return readProjectSettings(async (path) => {
      const result = await api.client.file.read({
        directory,
        path
      });
      if (result.error) {
        if (result.response.status === 404)
          return;
        throw result.error;
      }
      return result.data?.type === "text" ? result.data.content : undefined;
    });
  });
};
var setupOpenCodeV2 = async (context) => {
  const adapter = createOpenCodeV2Api(context);
  try {
    await setupMcp(adapter.api, context.options, () => readProjectSettings(async (path) => {
      if (!context.client.file?.read)
        return;
      return new TextDecoder().decode(await context.client.file.read({
        location: context.location,
        path
      }));
    }), context);
  } catch (error) {
    await adapter.dispose();
    throw error;
  }
  return () => adapter.dispose();
};
var plugin = {
  id: PLUGIN_ID,
  tui: setupOpenCodeV1,
  setup: setupOpenCodeV2
};
var mcp_only_tui_default = plugin;
export {
  mcp_only_tui_default as default
};
