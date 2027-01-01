// @bun
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);

// gui/i18n.js
var require_i18n = __commonJS(function(exports, module) {
  function formatMessage(template, args) {
    return String(template).replaceAll(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_, key) => {
      const value = args?.[key];
      return value === undefined || value === null ? "" : String(value);
    });
  }
  function translate(key, args) {
    return formatMessage(key, args);
  }
  function createTranslator(service) {
    return (key, args) => {
      if (!service || typeof service.T !== "function")
        return translate(key, args);
      if (typeof service.Has === "function" && !service.Has(key))
        return translate(key, args);
      return service.T(key, args);
    };
  }
  module.exports = { createTranslator, formatMessage, translate };
});

// gui/mcp-logic.js
var require_mcp_logic = __commonJS(function(exports, module) {
  var { translate } = require_i18n();
  function mcpGroupPreferenceKey(serverKey, name) {
    return JSON.stringify([String(serverKey || ""), String(name || "")]);
  }
  function isMcpGroupKey(key) {
    if (!key.startsWith("["))
      return false;
    try {
      const pair = JSON.parse(key);
      return Array.isArray(pair) && pair.length === 2 && pair.every((part) => typeof part === "string" && part) && mcpGroupPreferenceKey(pair[0], pair[1]) === key;
    } catch {
      return false;
    }
  }
  function normalizeMcpGroupPath(value) {
    const raw = String(value ?? "");
    if (!raw)
      return "";
    if (!raw.includes("/"))
      return raw.trim();
    let result = "";
    for (const segment of raw.split("/")) {
      const trimmed = segment.trim();
      if (trimmed)
        result = result ? `${result}/${trimmed}` : trimmed;
    }
    return result;
  }
  var SERVER_GROUP_PREFIX = "@server/";
  function serverGroupScopeKey(serverKey) {
    return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey ?? ""));
  }
  function parseServerGroupIdentity(value) {
    const normalized = normalizeMcpGroupPath(value);
    if (!normalized || normalized[0] !== "@")
      return;
    const segments = normalized.split("/");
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
  function canonicalGroupStoragePath(value) {
    const normalized = normalizeMcpGroupPath(value);
    if (!normalized)
      return "";
    const parsed = parseServerGroupIdentity(normalized);
    if (!parsed)
      return normalized;
    return [parsed.root, ...parsed.segments].join("/");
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
  function resolveMcpGroup(assignments, serverKey, name) {
    if (!serverKey || !name)
      return "";
    const group = normalizeGroupStorageValue(assignments?.[mcpGroupPreferenceKey(serverKey, name)]);
    if (!group)
      return "";
    const parsed = parseServerGroupIdentity(group);
    if (parsed && parsed.serverKey !== String(serverKey))
      return "";
    return group;
  }
  function mcpGroupParent(path) {
    const normalized = normalizeMcpGroupPath(path);
    if (parseServerGroupIdentity(normalized)?.root === normalized)
      return "";
    const index = normalized.lastIndexOf("/");
    return index === -1 ? "" : normalized.slice(0, index);
  }
  function mcpGroupSegment(path) {
    const normalized = normalizeMcpGroupPath(path);
    if (parseServerGroupIdentity(normalized)?.root === normalized)
      return normalized;
    const index = normalized.lastIndexOf("/");
    return index === -1 ? normalized : normalized.slice(index + 1);
  }
  function collectMcpGroupPaths(assignments, explicitPaths = []) {
    const paths = new Set;
    const add = (raw) => {
      if (typeof raw !== "string")
        return;
      const stored = normalizeGroupStorageValue(raw);
      const parsed = parseServerGroupIdentity(stored);
      if (!stored)
        return;
      if (parsed) {
        for (let index = 1;index <= parsed.segments.length; index += 1) {
          paths.add([parsed.root, ...parsed.segments.slice(0, index)].join("/"));
        }
        return;
      }
      const segments = normalizeMcpGroupPath(stored).split("/").filter(Boolean);
      for (let index = 1;index <= segments.length; index += 1)
        paths.add(segments.slice(0, index).join("/"));
    };
    const entries = Object.entries(assignments ?? {});
    const savedPaths = explicitPaths ?? [];
    for (const [key, path] of entries) {
      if (isMcpGroupKey(key))
        add(path);
    }
    for (const path of savedPaths)
      add(path);
    return paths;
  }
  function groupChildComparator(parentPath, orderMap = {}) {
    const order = Array.isArray(orderMap?.[parentPath]) ? orderMap[parentPath] : [];
    const ranks = order.length > 0 ? new Map : undefined;
    if (ranks) {
      for (const [index, name] of order.entries()) {
        if (!ranks.has(name))
          ranks.set(name, index);
      }
    }
    return (left, right) => {
      if (ranks) {
        const leftIndex = ranks.get(left);
        const rightIndex = ranks.get(right);
        if (leftIndex !== undefined || rightIndex !== undefined) {
          if (leftIndex === undefined)
            return 1;
          if (rightIndex === undefined)
            return -1;
          return leftIndex - rightIndex;
        }
      }
      if (!parentPath) {
        const rank = Number(left.startsWith(SERVER_GROUP_PREFIX)) - Number(right.startsWith(SERVER_GROUP_PREFIX));
        if (rank)
          return rank;
      }
      return left.localeCompare(right);
    };
  }
  function compareGroupChildren(left, right, parentPath, orderMap = {}) {
    const order = Array.isArray(orderMap?.[parentPath]) ? orderMap[parentPath] : [];
    const leftIndex = order.indexOf(left);
    const rightIndex = order.indexOf(right);
    if (leftIndex !== -1 || rightIndex !== -1) {
      if (leftIndex === -1)
        return 1;
      if (rightIndex === -1)
        return -1;
      return leftIndex - rightIndex;
    }
    if (!parentPath) {
      const rank = Number(left.startsWith(SERVER_GROUP_PREFIX)) - Number(right.startsWith(SERVER_GROUP_PREFIX));
      if (rank)
        return rank;
    }
    return left.localeCompare(right);
  }
  function rowComparator(order = [], serverKey = "") {
    if (!order || order.length === 0) {
      return (a, b) => String(a.serverTitle || "").localeCompare(b.serverTitle || "") || a.name.localeCompare(b.name);
    }
    const ranks = new Map(order.map((key, index) => [key, index]));
    const rank = (row) => ranks.get(mcpGroupPreferenceKey(row.serverKey || serverKey, row.name)) ?? ranks.size;
    return (a, b) => rank(a) - rank(b) || String(a.serverTitle || "").localeCompare(b.serverTitle || "") || a.name.localeCompare(b.name);
  }
  function moveRelative(keys, source, anchor, placement) {
    if (anchor === source || !keys.includes(anchor))
      return;
    const next = keys.filter((key) => key !== source);
    const index = next.indexOf(anchor);
    const before = placement === "before" || placement === "inside" && keys.indexOf(source) > keys.indexOf(anchor);
    next.splice(before ? index : index + 1, 0, source);
    return next;
  }
  function sortedChildSegments(paths, parentPath, orderMap = {}) {
    const children = new Set;
    for (const path of paths) {
      if (mcpGroupParent(path) === parentPath)
        children.add(mcpGroupSegment(path));
    }
    return [...children].sort(groupChildComparator(parentPath, orderMap));
  }
  var STATUS_LABELS = {
    connected: "Connected",
    disabled: "Disabled",
    failed: "Failed",
    needs_auth: "Needs authentication",
    needs_client_registration: "Needs setup",
    pending: "Connecting",
    disconnect_failed: "Disconnect failed"
  };
  var STATUS_HINTS = {
    connected: "This MCP server is connected.",
    disabled: "This MCP server is turned off.",
    failed: "The last connection attempt failed. Check the server configuration and retry.",
    disconnect_failed: "The last disconnection attempt failed. Check the server state and retry.",
    needs_auth: "Authenticate this MCP server in OpenCode before connecting.",
    needs_client_registration: "Finish OAuth setup for this MCP server before connecting.",
    pending: "A connection change is in progress."
  };
  function mcpStatusLabel(status, t = translate) {
    return STATUS_LABELS[status] ? t(STATUS_LABELS[status]) : status || t("Unknown");
  }
  function mcpStatusHint(status, t = translate) {
    return STATUS_HINTS[status] ? t(STATUS_HINTS[status]) : "";
  }
  function mcpBucketLabel(bucket, t = translate) {
    return bucket === "Ungrouped" ? t(bucket) : bucket;
  }
  function statusOf(item) {
    return typeof item?.status === "string" ? item.status : item?.status?.status;
  }
  function mcpToggleAction(status) {
    if (status === "disabled")
      return "connect";
    if (status === "connected" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" || status === "pending")
      return "disconnect";
  }
  function mcpSwitchState(status, desired, busy = false) {
    const available = mcpToggleAction(status);
    const checked = desired === "enabled" || desired !== "disabled" && available === "disconnect";
    const action = available && (checked ? "disconnect" : "connect");
    let result;
    if (checked && busy || status === "pending")
      result = "pending";
    else if (!busy && !checked && available === "disconnect")
      result = "disconnect_failed";
    else if (checked && status === "disabled")
      result = "failed";
    else if (!busy && status !== "connected" && status !== "disabled")
      result = status;
    return { checked, action, result };
  }
  function panelSwitch(state, item) {
    const { mcp, prefs } = state;
    const desired = prefs?.persistMcp ? prefs.desiredMcpStates?.[item.name] : mcp.transient?.get(item.name);
    return mcpSwitchState(item.status, desired, mcp.pending.has(item.name));
  }
  function panelGroupAction(state, items) {
    const actions = new Set(items.map((item) => panelSwitch(state, item).action));
    if (actions.has("connect"))
      return "connect";
    if (actions.has("disconnect"))
      return "disconnect";
  }
  function mcpRestoreAction(status, desired) {
    if (desired === "disabled")
      return mcpToggleAction(status) === "disconnect" ? "disconnect" : undefined;
    if (desired !== "enabled" || status === "connected" || status === "pending")
      return;
    return mcpToggleAction(status) === "connect" || status === "failed" || status === "needs_auth" || status === "needs_client_registration" ? "connect" : undefined;
  }
  function mcpGroupToggleAction(items) {
    if (items.some((item) => mcpToggleAction(statusOf(item)) === "connect"))
      return "connect";
    return items.some((item) => mcpToggleAction(statusOf(item)) === "disconnect") ? "disconnect" : undefined;
  }
  function mcpGroupStatus(items, busy = false) {
    if (busy || items.some((item) => statusOf(item) === "pending"))
      return "pending";
    if (items.length > 0 && items.every((item) => statusOf(item) === "connected"))
      return "connected";
    return items.find((item) => statusOf(item) !== "connected" && statusOf(item) !== "disabled")?.status ?? "disabled";
  }
  function normalizeMcpItems(items) {
    if (!Array.isArray(items))
      return [];
    return items.filter((item) => item && typeof item.name === "string").map((item) => {
      const status = statusOf(item);
      const error = typeof item.error === "string" ? item.error : item.status?.error;
      return {
        name: item.name,
        status: typeof status === "string" ? status : "disabled",
        ...typeof item.title === "string" && { title: item.title },
        ...typeof error === "string" && error && { error }
      };
    });
  }
  function matchesNeedle(needle, value) {
    return value != null && String(value).toLocaleLowerCase().includes(needle);
  }
  function matchesFilter(query, ...values) {
    const needle = String(query ?? "").trim().toLocaleLowerCase();
    return !needle || values.some((value) => matchesNeedle(needle, value));
  }
  function mcpBucketRank(bucketPath, defaultPath) {
    return bucketPath === defaultPath ? 2 : 1;
  }
  function panelBucketLabel(path, defaultPath, defaultGroup) {
    if (path === defaultPath)
      return defaultGroup;
    const parsed = parseServerGroupIdentity(path);
    if (parsed && parsed.segments.length > 0)
      return parsed.segments.join("/");
    return normalizeMcpGroupPath(path);
  }
  function panelBucketKind(path, defaultPath) {
    if (path === defaultPath)
      return defaultPath.startsWith(SERVER_GROUP_PREFIX) ? "server" : "default";
    return "custom";
  }
  function buildMcpGroupedView(items, assignments, options = {}) {
    const defaultGroup = options.defaultGroup || "Ungrouped";
    const serverKey = options.serverKey || "";
    const defaultPath = options.defaultPath || (serverKey ? serverGroupScopeKey(serverKey) : defaultGroup);
    const order = Array.isArray(options.rowOrder) ? options.rowOrder : [];
    const rowRanks = order.length > 0 ? new Map(order.map((key, index) => [key, index])) : undefined;
    const itemRanks = rowRanks ? new Map : undefined;
    const labelCache = new Map;
    const view = items.map((item) => {
      const assigned = options.itemGroups ? normalizeMcpGroupPath(item.group) || undefined : resolveMcpGroup(assignments, serverKey, item.name) || undefined;
      const bucketPath = assigned ?? defaultPath;
      let bucket = labelCache.get(bucketPath);
      if (bucket === undefined) {
        bucket = panelBucketLabel(bucketPath, defaultPath, defaultGroup);
        labelCache.set(bucketPath, bucket);
      }
      const entry = {
        ...item,
        assignedGroup: assigned,
        bucket,
        bucketPath
      };
      if (itemRanks && rowRanks) {
        itemRanks.set(entry, rowRanks.get(mcpGroupPreferenceKey(entry.serverKey || serverKey, entry.name)) ?? rowRanks.size);
      }
      return entry;
    });
    return view.sort((left, right) => {
      const leftRank = mcpBucketRank(left.bucketPath, defaultPath);
      const rightRank = mcpBucketRank(right.bucketPath, defaultPath);
      return leftRank - rightRank || left.bucket.localeCompare(right.bucket) || left.bucketPath.localeCompare(right.bucketPath) || (itemRanks ? itemRanks.get(left) - itemRanks.get(right) : 0) || String(left.serverTitle || "").localeCompare(right.serverTitle || "") || left.name.localeCompare(right.name);
    });
  }
  function panelTreeNodes(node, parentPath, orderMap) {
    const compare = groupChildComparator(parentPath, orderMap);
    const children = [...node.children.values()].sort((left, right) => compare(left.kind === "server" ? left.path : left.name, right.kind === "server" ? right.path : right.name));
    return children.map((child) => {
      const nested = panelTreeNodes(child, child.path, orderMap);
      const count = (child.bucket?.allItems?.length ?? 0) + nested.reduce((sum, item) => sum + item.count, 0);
      return {
        name: child.name,
        path: child.path,
        bucket: child.bucket,
        children: nested,
        count,
        custom: child.custom,
        parentPath: child.parentPath,
        kind: child.kind,
        special: child.special
      };
    });
  }
  function buildPanelGroupTree(buckets, defaultGroup, orderMap = {}, defaultPath = defaultGroup) {
    const root = { children: new Map, path: "", name: "" };
    const ensurePath = (start, basePath, segments, custom = true) => {
      let node = start;
      let currentPath = basePath;
      for (const segment of segments) {
        const key = segment;
        let child = node.children.get(key);
        if (child) {
          currentPath = child.path;
        } else {
          currentPath = currentPath ? [currentPath, segment].join("/") : segment;
          child = {
            name: segment,
            path: currentPath,
            bucket: null,
            children: new Map,
            custom,
            parentPath: node.path ?? "",
            kind: "custom"
          };
          node.children.set(key, child);
        }
        node = child;
      }
      return node;
    };
    const serverNode = () => {
      const key = ["@internal/server", defaultPath].join("/");
      let node = root.children.get(key);
      if (!node) {
        node = {
          name: defaultGroup,
          path: defaultPath,
          bucket: null,
          children: new Map,
          custom: false,
          parentPath: "",
          kind: "server",
          special: "default"
        };
        root.children.set(key, node);
      }
      return node;
    };
    for (const bucket of buckets) {
      const bucketPath = bucket.path || bucket.name;
      const kind = bucket.kind;
      if (bucketPath === defaultPath || kind === "server" || kind === "default") {
        const node = serverNode();
        node.bucket = bucket;
        continue;
      }
      const parsed = parseServerGroupIdentity(bucketPath);
      if (parsed && parsed.segments.length > 0 && parsed.root === defaultPath) {
        const leaf = ensurePath(serverNode(), serverNode().path, parsed.segments, true);
        leaf.bucket = bucket;
        continue;
      }
      const normalized = normalizeMcpGroupPath(bucketPath);
      let segments = [];
      if (normalized)
        segments = normalized.includes("/") ? normalized.split("/") : [normalized];
      const leaf = ensurePath(root, "", segments, true);
      leaf.bucket = bucket;
    }
    return panelTreeNodes(root, "", orderMap);
  }
  function buildPanelView(options) {
    const {
      items = [],
      groups = {},
      query = "",
      serverKey = "",
      defaultGroup = "Ungrouped",
      groupOrder = {},
      rowOrder = []
    } = options;
    const defaultPath = serverKey ? serverGroupScopeKey(serverKey) : defaultGroup;
    const all = buildMcpGroupedView(items, groups, {
      serverKey,
      defaultGroup,
      defaultPath,
      rowOrder,
      itemGroups: options.itemGroups
    });
    const needle = String(query ?? "").trim().toLocaleLowerCase();
    const displayPathOf = (path) => {
      const parsed = parseServerGroupIdentity(path);
      if (!parsed)
        return path;
      return parsed.relative ? `${defaultGroup}/${parsed.relative}` : defaultGroup;
    };
    const filtered = needle ? all.filter((item) => matchesNeedle(needle, item.name) || matchesNeedle(needle, item.title) || matchesNeedle(needle, displayPathOf(item.assignedGroup)) || matchesNeedle(needle, item.bucket) || matchesNeedle(needle, displayPathOf(item.bucketPath))) : [...all];
    const allByPath = new Map;
    const members = new Map;
    const parentCache = new Map;
    for (const item of all) {
      const bucketPath = item.bucketPath;
      let bucketItems = allByPath.get(bucketPath);
      if (!bucketItems) {
        bucketItems = [];
        allByPath.set(bucketPath, bucketItems);
      }
      bucketItems.push(item);
      let path = bucketPath;
      while (path) {
        let groupMembers = members.get(path);
        if (!groupMembers) {
          groupMembers = [];
          members.set(path, groupMembers);
        }
        groupMembers.push(item);
        let parent = parentCache.get(path);
        if (parent === undefined) {
          parent = mcpGroupParent(path);
          parentCache.set(path, parent);
        }
        path = parent;
      }
    }
    const visibleByPath = new Map;
    for (const item of filtered) {
      const bucketPath = item.bucketPath;
      let bucketItems = visibleByPath.get(bucketPath);
      if (!bucketItems) {
        bucketItems = [];
        visibleByPath.set(bucketPath, bucketItems);
      }
      bucketItems.push(item);
    }
    const buckets = [];
    for (const [path, visibleItems] of visibleByPath) {
      buckets.push({
        name: visibleItems[0].bucket,
        path,
        kind: panelBucketKind(path, defaultPath),
        allItems: allByPath.get(path) ?? [],
        visibleItems
      });
    }
    const hidden = options.hiddenGroup;
    const showHidden = hidden && hidden.query === query && !members.has(hidden.path);
    const treeBuckets = showHidden ? [...buckets, { path: hidden.path, name: hidden.name, allItems: [], visibleItems: [] }] : buckets;
    function attachMembers(nodes) {
      for (const node of nodes) {
        node.members = members.get(node.path) ?? [];
        node.count = node.members.length;
        if (showHidden && !node.count)
          node.notice = hidden.name;
        attachMembers(node.children);
      }
      return nodes;
    }
    return {
      all,
      filtered,
      visible: filtered,
      buckets,
      groupTree: attachMembers(buildPanelGroupTree(treeBuckets, defaultGroup, groupOrder, defaultPath))
    };
  }
  function matchingMcpPreset(items, presets) {
    if (!items || items.length === 0)
      return;
    return Object.keys(presets ?? {}).sort((left, right) => left.localeCompare(right)).find((name) => {
      const states = presets[name];
      return Object.keys(states).length === items.length && items.every((item) => statusOf(item) === "connected" && states[item.name] === "enabled" || statusOf(item) === "disabled" && states[item.name] === "disabled");
    });
  }
  function mcpPresetPreview(items, states) {
    const byName = new Map((items ?? []).map((item) => [item.name, item]));
    const names = [...new Set([...Object.keys(states ?? {}), ...byName.keys()])].sort((a, b) => a.localeCompare(b));
    const rows = names.map((name) => {
      const item = byName.get(name);
      const desired = Object.hasOwn(states ?? {}, name) ? states[name] : undefined;
      const action = item && mcpToggleAction(statusOf(item));
      let change = "unchanged";
      if (desired && !item)
        change = "missing";
      else if (desired && !action)
        change = "unavailable";
      else if (desired === "enabled" && action === "connect" || desired === "disabled" && action === "disconnect") {
        change = action;
      }
      return { name, status: statusOf(item), desired, change };
    });
    const changes = rows.filter((row) => row.change === "connect" || row.change === "disconnect").map((row) => ({ name: row.name, action: row.change }));
    return { rows, changes };
  }
  function captureMcpPreset(items) {
    return Object.fromEntries((items ?? []).map((item) => [item.name, statusOf(item) === "connected" ? "enabled" : "disabled"]));
  }
  module.exports = {
    SERVER_GROUP_PREFIX,
    buildPanelView,
    canonicalGroupStoragePath,
    captureMcpPreset,
    collectMcpGroupPaths,
    compareGroupChildren,
    groupChildComparator,
    groupPathKey,
    matchesFilter,
    matchingMcpPreset,
    mcpBucketLabel,
    moveRelative,
    rowComparator,
    mcpGroupParent,
    mcpGroupPreferenceKey,
    mcpGroupSegment,
    mcpGroupStatus,
    mcpGroupToggleAction,
    mcpPresetPreview,
    mcpRestoreAction,
    mcpStatusHint,
    mcpStatusLabel,
    mcpToggleAction,
    mcpSwitchState,
    panelSwitch,
    panelGroupAction,
    normalizeGroupStorageValue,
    normalizeMcpGroupPath,
    normalizeMcpItems,
    parseServerGroupIdentity,
    resolveMcpGroup,
    isMcpGroupKey,
    serverGroupScopeKey,
    sortedChildSegments
  };
});

// src/app/opencode-v2/server-plugin.ts
import { Plugin } from "@opencode/plugin";

// src/features/mobile/command.ts
import { Model } from "@opencode/plugin";
import { randomUUID as randomUUID6 } from "crypto";

// src/features/sidebar-settings/server/desktop.ts
import { hostname } from "os";
var panelOwners = new WeakSet;
var key = "desktop.presentation";
function parse(value) {
  if (!value || typeof value !== "object")
    return;
  const { server, name, language } = value;
  if (typeof server !== "string" || !server.trim() || server.startsWith("srv:") || typeof name !== "string" || !name.trim() || typeof language !== "string" || !/^(?:en|zh)$/u.test(language) || /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(server + name) || /[?#@]/u.test(server) || /:\/\/[^/]*@/u.test(name))
    return;
  return { server, name, language };
}
async function saveDesktop(host, input) {
  const value = parse(input);
  if (!value)
    throw new Error("Invalid Desktop presentation");
  const previous = await readDesktopServer(host);
  if (previous && previous !== value.server && previous !== "local" && value.server !== "local")
    await host.storage.set("desktop.previousServer", previous);
  await host.storage.set(key, value);
  return "true";
}
function initialServer(registered, assignments) {
  if (!registered || !assignments)
    return "local";
  const keys = Object.keys(assignments);
  if (keys.some((id) => id.startsWith('["local",')))
    return "local";
  const prefix = `[${JSON.stringify(registered)},`;
  return keys.some((id) => id.startsWith(prefix)) ? registered : "local";
}
async function readDesktopServer(host) {
  const desktop = parse(await host.storage?.get(key).catch(() => {}));
  return desktop?.server;
}
async function desktopPresentation(host, registered, assignments) {
  const desktop = parse(await host.storage?.get(key).catch(() => {}));
  const server = desktop?.server || initialServer(registered, assignments);
  const name = desktop?.name || hostname();
  return { server, name, language: desktop?.language };
}

// src/features/mobile/endpoint.ts
import { randomUUID as randomUUID5, timingSafeEqual } from "crypto";
import { createServer } from "http";
import { setTimeout as delay4 } from "timers/promises";

// scripts/mobile/panel.html
var panel_default = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
    />
    <title>MCP Deck</title>
    <style>
      :root {
        color-scheme: light dark;
        --fallback-bg: #fff;
        --text: #373737;
        --weak: #707070;
        --strong: #171717;
        --line: #dedede;
        --selection: #3b5cf6;
        --highlight: #00000008;
        --danger: #b33522;
        --accent: #284bd7;
        --track: #d8d8d7;
        --thumb: #f8f8f8;
      }
      @media (prefers-color-scheme: dark) {
        :root:not([data-theme='light']) {
          --fallback-bg: #161616;
          --text: #dedede;
          --weak: #aaa;
          --strong: #f5f5f5;
          --line: #494949;
          --highlight: #ffffff0d;
          --danger: #ff9987;
          --accent: #93adff;
          --track: #313030;
          --thumb: #a0a0a0;
        }
      }
      @supports (color: light-dark(#000, #fff)) {
        :root {
          --text: light-dark(#373737, #dedede);
          --weak: light-dark(#707070, #aaa);
          --strong: light-dark(#171717, #f5f5f5);
          --line: light-dark(#dedede, #494949);
          --highlight: light-dark(#00000008, #ffffff0d);
          --danger: light-dark(#b33522, #ff9987);
          --accent: light-dark(#284bd7, #93adff);
          --track: light-dark(#d8d8d7, #313030);
          --thumb: light-dark(#f8f8f8, #a0a0a0);
        }
      }
      :root[data-theme='dark'] {
        color-scheme: dark;
        --fallback-bg: #161616;
        --text: #dedede;
        --weak: #aaa;
        --strong: #f5f5f5;
        --line: #494949;
        --highlight: #ffffff0d;
        --danger: #ff9987;
        --accent: #93adff;
        --track: #313030;
        --thumb: #a0a0a0;
      }
      :root[data-theme='light'] {
        color-scheme: light;
        --text: #373737;
        --weak: #707070;
        --strong: #171717;
        --line: #dedede;
        --highlight: #00000008;
        --danger: #b33522;
        --accent: #284bd7;
        --track: #d8d8d7;
        --thumb: #f8f8f8;
      }
      * {
        box-sizing: border-box;
      }
      [hidden] {
        display: none !important;
      }
      html,
      body {
        background-color: var(--color-background-primary, var(--fallback-bg));
      }
      body {
        margin: 0;
        font:
          15px/1.4 system-ui,
          sans-serif;
        color: var(--text);
        overflow-wrap: anywhere;
      }
      main {
        display: flex;
        flex-direction: column;
        max-height: var(--panel-height, 480px);
        padding: 2px 8px 8px;
      }
      #list {
        display: flex;
        flex-direction: column;
        min-height: 0;
      }
      header,
      .banner,
      .search,
      p {
        flex: none;
      }
      .banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .banner[data-active='true'] {
        margin-bottom: 8px;
      }
      .banner p {
        margin: 4px 0;
      }
      #action {
        flex: none;
        min-height: 36px;
        padding: 6px 10px;
        border: 1px solid var(--line);
        border-radius: 7px;
        font-size: 13px;
        font-weight: 500;
        color: var(--accent);
      }
      .search {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 4px;
      }
      h1 {
        max-height: 4.2em;
        overflow: auto;
      }
      button,
      input {
        color: inherit;
        font: inherit;
        background: none;
        border: 0;
        padding: 0;
        border-radius: 5px;
      }
      button {
        cursor: pointer;
        touch-action: manipulation;
      }
      button:disabled {
        opacity: 0.5;
        cursor: default;
      }
      button:enabled:active,
      li:active {
        background: var(--highlight);
      }
      :focus-visible {
        outline: 2px solid #548ae6;
        outline-offset: -2px;
      }
      header,
      li,
      .group {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      header {
        justify-content: space-between;
        margin-bottom: 4px;
      }
      h1 {
        font-size: 17px;
        font-weight: 600;
        margin: 0;
        color: var(--strong);
      }
      #load {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        flex: none;
      }
      svg {
        height: 20px;
        width: 20px;
      }
      input {
        border: 1px solid var(--line);
        min-width: 0;
        width: 100%;
        min-height: 48px;
        padding: 9px 12px;
        border-radius: 8px;
        font-size: 16px;
        background: var(--highlight);
      }
      input::placeholder {
        color: var(--weak);
      }
      #rows {
        overflow: auto;
        overscroll-behavior-y: contain;
        scrollbar-width: thin;
        padding: 0;
        margin: 0;
      }
      /* OpenCode Android checks whether the WebView itself can scroll
         before letting it keep a drag. Report the full document height. */
      :root[data-mobile]:not([data-editing]) main {
        max-height: none;
      }
      :root[data-mobile]:not([data-editing]) #rows {
        overflow: visible;
        overscroll-behavior-y: auto;
      }
      /* The transcript can move up with the IME. Keep the editing surface
         short and stable as the number of matching rows changes. */
      :root[data-editing] main {
        height: 206px;
      }
      :root[data-editing] header,
      :root[data-editing] .banner {
        display: none;
      }
      li {
        min-height: 48px;
        padding-inline-start: min(calc(var(--depth) * 22px), 45%);
        justify-content: space-between;
      }
      .group,
      .copy {
        min-width: 0;
        flex: 1;
        text-align: start;
      }
      .group {
        font-weight: 600;
        color: var(--strong);
        min-height: 48px;
        gap: 6px;
      }
      .group:before {
        content: '';
        border-right: 1.4px solid;
        border-bottom: 1.4px solid;
        transform: rotate(-45deg);
        width: 7px;
        height: 7px;
        margin: 0 4px;
        flex: none;
      }
      .group[aria-expanded='true']:before {
        transform: translateY(-1px) rotate(45deg);
      }
      .group small,
      .group .count {
        border: 1px solid var(--line);
        border-radius: 5px;
        padding: 1px 5px;
        color: var(--weak);
        font-size: 13px;
        font-weight: 400;
        flex: none;
      }
      .group .count {
        font-variant-numeric: tabular-nums;
      }
      small,
      p {
        color: var(--weak);
        font-size: 13px;
        font-weight: 400;
        display: block;
      }
      p {
        margin: 6px 0;
        flex: 1;
        min-width: 0;
      }
      p:empty {
        display: none;
      }
      [data-error='true'] {
        color: var(--danger);
      }
      /* Android OpenCodeSwitch: a 40 \xD7 24 track inside a 48px touch target. */
      [role='switch'] {
        width: 48px;
        height: 48px;
        display: grid;
        place-items: center;
        flex: none;
      }
      [role='switch'] span {
        display: block;
        box-sizing: border-box;
        width: 40px;
        height: 24px;
        border-radius: 7px;
        padding: 3px;
        background: var(--track);
      }
      [aria-checked='true'] span {
        background: var(--selection);
      }
      [role='switch'] span:after {
        content: '';
        display: block;
        width: 18px;
        height: 18px;
        background: var(--thumb);
        border-radius: 4px;
      }
      [aria-checked='true'] span:after {
        transform: translateX(16px);
        background: white;
      }
      @media (prefers-reduced-motion: no-preference) {
        [role='switch'] span:after {
          transition:
            width 150ms,
            transform 150ms;
        }
      }
      [role='switch']:enabled:active span:after {
        width: 21px;
      }
      [aria-checked='true']:enabled:active span:after {
        transform: translateX(13px);
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1 dir="auto">MCP Deck</h1>
        <button id="load" disabled>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" />
          </svg>
        </button>
      </header>
      <div class="banner" id="banner">
        <p id="message" role="status" aria-live="polite"></p>
        <button id="action" hidden></button>
      </div>
      <section id="list" hidden>
        <div class="search">
          <input type="search" id="search" enterkeyhint="search" autocomplete="off" />
        </div>
        <ul id="rows"></ul>
        <p id="empty"></p>
      </section>
    </main>
    <script>
      ;(function () {
        'use strict'
        const el = (id) => document.getElementById(id)
        const strings = {
          refresh: ['Refresh', '\u5237\u65B0'],
          retry: ['Retry', '\u91CD\u8BD5'],
          retryFailed: ['Retry failed', '\u91CD\u8BD5\u5931\u8D25\u9879'],
          server: ['Server', '\u670D\u52A1\u5668'],
          group: ['group', '\u5206\u7EC4'],
          search: ['Search MCP servers or groups', '\u641C\u7D22 MCP \u6216\u5206\u7EC4'],
          searchIn: ['Search in {{folder}}', '\u5728 {{folder}} \u4E2D\u641C\u7D22'],
          loading: ['Waiting for OpenCode\u2026', '\u6B63\u5728\u7B49\u5F85 OpenCode\u2026'],
          retrying: ['Retrying\u2026', '\u6B63\u5728\u81EA\u52A8\u91CD\u8BD5\u2026'],
          staleRefreshed: [
            'List updated and refreshed automatically. Tap again to apply.',
            '\u72B6\u6001\u5DF2\u53D8\u5316\uFF0C\u5DF2\u81EA\u52A8\u5237\u65B0\uFF0C\u8BF7\u91CD\u65B0\u64CD\u4F5C\u3002',
          ],
          unavailable: [
            'The host did not complete this request. Check access and refresh before trying again.',
            '\u5BBF\u4E3B\u672A\u5B8C\u6210\u8BF7\u6C42\u3002\u8BF7\u68C0\u67E5\u6743\u9650\uFF0C\u5237\u65B0\u540E\u518D\u8BD5\u3002',
          ],
          disconnected: [
            'Open this panel in a client that supports MCP Apps.',
            '\u8BF7\u5728\u652F\u6301 MCP Apps \u7684\u5BA2\u6237\u7AEF\u6253\u5F00\u6B64\u9762\u677F\u3002',
          ],
          uncertain: ['Some changes failed. Retry failed servers or refresh.', '\u90E8\u5206\u53D8\u66F4\u5931\u8D25\u3002\u53EF\u91CD\u8BD5\u5931\u8D25\u9879\u6216\u5237\u65B0\u3002'],
          readonly: ['Read only', '\u53EA\u8BFB'],
          readonlyWorkspace: [
            'Read only in remote workspaces. Switch MCPs from Desktop or the workspace host.',
            '\u8FDC\u7A0B\u5DE5\u4F5C\u533A\u4E2D\u4E3A\u53EA\u8BFB\u6A21\u5F0F\uFF0C\u8BF7\u5728\u684C\u9762\u7AEF\u6216\u5DE5\u4F5C\u533A\u5BBF\u4E3B\u5207\u6362 MCP\u3002',
          ],
          readonlyUnregistered: [
            'Read only: this OpenCode process is not running as a registered background service.',
            '\u53EA\u8BFB\uFF1A\u5F53\u524D OpenCode \u8FDB\u7A0B\u4E0D\u662F\u5DF2\u6CE8\u518C\u7684\u540E\u53F0\u670D\u52A1\u3002',
          ],
          readonlyConfig: [
            'Read only: OpenCode configuration is currently unavailable.',
            '\u53EA\u8BFB\uFF1A\u5F53\u524D\u65E0\u6CD5\u8BFB\u53D6 OpenCode \u914D\u7F6E\u3002',
          ],
          connected: ['Connected', '\u5DF2\u8FDE\u63A5'],
          disabled: ['Off', '\u5DF2\u5173\u95ED'],
          failed: ['Failed', '\u8FDE\u63A5\u5931\u8D25'],
          pending: ['Connecting', '\u6B63\u5728\u8FDE\u63A5'],
          disconnect_failed: ['Disconnect failed', '\u65AD\u5F00\u5931\u8D25'],
          needs_client_registration: ['Client registration required', '\u9700\u8981\u6CE8\u518C\u5BA2\u6237\u7AEF'],
          needs_auth: ['Sign-in required', '\u9700\u8981\u767B\u5F55'],
          unknown: ['Unknown', '\u672A\u77E5'],
          connect: ['Connect', '\u8FDE\u63A5'],
          disconnect: ['Disconnect', '\u65AD\u5F00'],
          empty: ['No matching servers', '\u6CA1\u6709\u5339\u914D\u7684\u670D\u52A1'],
          emptyNone: ['No MCP servers configured.', '\u672A\u914D\u7F6E MCP \u670D\u52A1\u3002'],
        }
        const ERROR_RESULTS = new Set(['failed', 'disconnect_failed', 'needs_auth', 'needs_client_registration'])
        let lang = 0,
          hostLocale = '',
          targetOrigin = '*',
          seq = 0,
          pending = null,
          retryTimer = null,
          inventoryRetries = 0,
          staleRefreshed = false,
          data = null,
          changing = null,
          ready = false,
          composing = false,
          pointerInList = false,
          pendingFocusKey = ''
        const hasResizeObserver = typeof ResizeObserver === 'function'
        const t = (key) => (strings[key] || strings.unknown)[lang]
        function clearRetryTimer() {
          if (retryTimer) {
            clearTimeout(retryTimer)
            retryTimer = null
          }
        }
        function context(c) {
          const root = document.documentElement
          const variable = '--color-background-primary'
          const background = c.styles?.variables?.[variable]
          if (c.styles || (c.theme && root.dataset.theme !== c.theme)) {
            if (typeof background === 'string' && !/url\\(|var\\(/i.test(background) && CSS.supports('color', background))
              root.style.setProperty(variable, background)
            else root.style.removeProperty(variable)
          }
          if (c.theme) root.dataset.theme = c.theme
          if (typeof c.locale === 'string' && c.locale) hostLocale = c.locale
          const locale = data?.language || hostLocale || 'en'
          lang = /^zh/i.test(locale) ? 1 : 0
          document.documentElement.lang = lang ? 'zh-CN' : 'en'
          const path = data?.directory || ''
          const folder = path.split(/[\\\\/]/).filter(Boolean).at(-1) || path
          const placeholder = folder ? t('searchIn').replace('{{folder}}', () => folder) : t('search')
          el('search').placeholder = placeholder
          el('search').setAttribute('aria-label', placeholder)
          // Desktop captures the wheel only at its own inline height limit.
          const height = c.containerDimensions?.maxHeight
          if (typeof height === 'number' && Number.isFinite(height) && height > 0)
            document.documentElement.style.setProperty('--panel-height', height + 'px')
          if (c.platform) {
            const isMobile = c.platform === 'mobile'
            document.documentElement.toggleAttribute('data-mobile', isMobile)
            if (!isMobile) finishSearch()
          }
          el('load').setAttribute('aria-label', t(ready ? 'refresh' : 'retry'))
        }
        function syncBanner() {
          el('banner').dataset.active = el('message').textContent || !el('action').hidden ? 'true' : ''
        }
        function setAction(labelKey, onClick) {
          const button = el('action')
          if (!labelKey || !onClick) {
            button.hidden = true
            button.textContent = ''
            button.onclick = null
            syncBanner()
            return
          }
          button.hidden = false
          button.disabled = !!pending
          button.textContent = t(labelKey)
          button.onclick = onClick
          syncBanner()
        }
        const MAX_INVENTORY_RETRIES = 2
        const RETRY_BASE_MS = [400, 1000]
        const RETRY_JITTER_MS = [400, 600]
        function isPermissionError(err) {
          if (!err || typeof err !== 'object') return false
          if (err.code === 403) return true
          return (
            typeof err.message === 'string' && /permission|denied|forbidden|reject|unauthorized|403/i.test(err.message)
          )
        }
        function isStaleResult(result) {
          return Boolean(
            result?.isError &&
            Array.isArray(result.content) &&
            result.content.some((part) => part?.type === 'text' && part.text === 'Refresh required.'),
          )
        }
        function status(key, error = false) {
          const message = el('message')
          message.dataset.key = key
          message.setAttribute('role', error ? 'alert' : 'status')
          message.textContent = key ? t(key) : ''
          if (key === 'retrying' && inventoryRetries > 0)
            message.textContent += \` (\${inventoryRetries}/\${MAX_INVENTORY_RETRIES})\`
          if (key === 'uncertain' && data && typeof data.total === 'number')
            message.textContent += \` (\${data.completed ?? 0}/\${data.total})\`
          message.dataset.error = String(error)
          if (!error) {
            setAction('', null)
            return
          }
          if (!ready && window.parent !== window) {
            setAction('retry', () => init())
          } else if (
            key === 'uncertain' &&
            data?.token &&
            Array.isArray(data.failed) &&
            data.failed.length > 0 &&
            (data.failedAction === 'connect' || data.failedAction === 'disconnect')
          ) {
            const failedNames = data.failed.slice()
            const failedAction = data.failedAction
            setAction('retryFailed', () => {
              if (!data?.token || pending) return
              changing = { action: failedAction, changes: failedNames }
              call('change', { names: failedNames, action: failedAction, token: data.token }, failedNames.length)
              show()
            })
          } else {
            setAction('', null)
          }
        }
        function readonlyKey(reason) {
          if (reason === 'workspace') return 'readonlyWorkspace'
          if (reason === 'unregistered') return 'readonlyUnregistered'
          if (reason === 'config') return 'readonlyConfig'
          return 'readonly'
        }
        function send(packet) {
          if (window.parent !== window) window.parent.postMessage({ jsonrpc: '2.0', ...packet }, targetOrigin)
        }
        function fail(tool = pending?.tool, reason = {}) {
          const wasInit = !ready
          const isInventory = ready && tool === 'inventory'
          if (pending) clearTimeout(pending.timer)
          pending = null
          changing = null
          pendingFocusKey = ''
          if (ready && tool === 'change' && reason.stale) {
            if (data) data.token = null
            inventoryRetries = 0
            staleRefreshed = true
            call('inventory', {})
            return
          }
          if (isInventory && !reason.permissionDenied && inventoryRetries < MAX_INVENTORY_RETRIES) {
            const attempt = inventoryRetries
            inventoryRetries += 1
            const base = RETRY_BASE_MS[Math.min(attempt, RETRY_BASE_MS.length - 1)]
            const jitter = RETRY_JITTER_MS[Math.min(attempt, RETRY_JITTER_MS.length - 1)]
            const delayMs = base + Math.floor(Math.random() * jitter)
            status('retrying')
            clearRetryTimer()
            retryTimer = setTimeout(() => {
              retryTimer = null
              if (ready && !pending) call('inventory', {})
            }, delayMs)
            return
          }
          staleRefreshed = false
          if (data) {
            data.token = null
            show()
          }
          el('load').disabled = wasInit && window.parent === window
          status(wasInit ? 'disconnected' : 'unavailable', true)
        }
        function request(method, params, timeoutMs, tool) {
          if (pending) return
          clearRetryTimer()
          const id = ++seq
          const ms = timeoutMs || (method === 'ui/initialize' ? 10000 : 90000)
          pending = { id, tool, timer: setTimeout(() => fail(tool), ms) }
          send({ method, id, params })
        }
        function call(name, args, changeCount = 1) {
          if (!ready || pending) return
          el('load').disabled = true
          setAction('', null)
          if (data) {
            for (const toggle of el('rows').querySelectorAll('[role=switch]')) toggle.disabled = true
          }
          status('loading')
          const timeoutMs = name === 'change' ? Math.min(600000, Math.max(90000, changeCount * 65000)) : 90000
          request('tools/call', { name, arguments: args }, timeoutMs, name)
        }
        function init() {
          if (ready || pending) return
          if (window.parent === window) {
            el('load').disabled = true
            status('disconnected', true)
            return
          }
          el('load').disabled = true
          status('loading')
          request('ui/initialize', {
            appInfo: { name: 'MCP Deck', version: '2.4.0' },
            appCapabilities: {},
            protocolVersion: '2026-01-26',
          })
        }
        const collapsed = new Set(),
          filteredClosed = new Set()
        function node(tag, text = '', cls = '') {
          const element = document.createElement(tag)
          element.textContent = text
          element.className = cls
          return element
        }
        function change(item) {
          if (!data?.token || pending || !item.action) return
          pendingFocusKey = document.activeElement?.dataset?.focusKey || ''
          finishSearch()
          const { name, group, action } = item
          changing = item
          const count = Array.isArray(item.changes) && item.changes.length > 0 ? item.changes.length : 1
          call('change', { ...(group ? { group } : { name }), action, token: data.token }, count)
          show()
        }
        function show() {
          const rows = el('rows')
          const isInSearch = document.activeElement === el('search')
          const activeFocusKey =
            document.activeElement?.dataset?.focusKey || (!pending && !isInSearch ? pendingFocusKey : '')
          if (!pending) pendingFocusKey = ''
          const q = el('search').value.trim().toLowerCase()
          const folded = q ? filteredClosed : collapsed
          const scroll = rows.scrollTop
          const parents = [],
            visible = new Set()
          const entries = data.entries
          // Keep each matching row's ancestors. A matching group includes
          // its subtree. Searching never changes the group membership.
          if (q)
            for (const item of entries) {
              parents.length = item.depth
              if ([item, ...parents].some((row) => [row.name, row.title].some((v) => v?.toLowerCase().includes(q)))) {
                visible.add(item)
                for (const parent of parents) visible.add(parent)
              }
              if (item.group) parents.push(item)
            }
          rows.replaceChildren()
          parents.length = 0
          const changingNames = changing?.changes ? new Set(changing.changes) : null
          let restoredFocus = null
          for (const item of entries) {
            parents.length = item.depth
            if ((q && !visible.has(item)) || parents.some((key) => folded.has(key))) {
              if (item.group) parents.push('')
              continue
            }
            const updating = Boolean(
              changing &&
              (changing === item ||
                (!item.group && changingNames?.has(item.name)) ||
                (item.group &&
                  changingNames &&
                  Array.isArray(item.changes) &&
                  item.changes.length > 0 &&
                  item.changes.every((member) => changingNames.has(member)))),
            )
            const checked = updating ? changing.action === 'connect' : item.checked
            const li = node('li')
            li.style.setProperty('--depth', item.depth)
            const label = node('span', item.name)
            label.dir = 'auto'
            let itemKey = ''
            if (item.group) {
              const key = (parents.at(-1) || '') + '/' + JSON.stringify([item.automatic, item.name])
              itemKey = 'g:' + key
              parents.push(key)
              const button = node('button', '', 'group')
              const expanded = !folded.has(key)
              button.setAttribute('aria-expanded', expanded)
              button.dataset.focusKey = 'fold:' + itemKey
              if (activeFocusKey && button.dataset.focusKey === activeFocusKey) restoredFocus = button
              button.append(label)
              button.append(node('span', String(item.count), 'count'))
              if (item.automatic) button.append(node('small', t('server')))
              button.onclick = () => {
                finishSearch()
                if (expanded) folded.add(key)
                else folded.delete(key)
                show()
              }
              li.append(button)
            } else {
              itemKey = 'm:' + item.name
              const copy = node('div', '', 'copy')
              copy.append(label)
              if (item.title) copy.append(node('small', item.title))
              let result = item.result
              if (updating) result = checked ? 'pending' : null
              if (result) {
                const statusEl = node('small', t(result))
                if (ERROR_RESULTS.has(result)) statusEl.dataset.error = 'true'
                copy.append(statusEl)
              }
              li.append(copy)
            }
            const toggle = node('button')
            const nextAction = item.action ? (checked ? 'disconnect' : 'connect') : 'readonly'
            const switchLabel = item.group
              ? \`\${item.name} (\${t('group')}) \xB7 \${t(nextAction)}\`
              : \`\${item.name} \xB7 \${t(nextAction)}\`
            toggle.setAttribute('role', 'switch')
            toggle.setAttribute('aria-checked', checked)
            toggle.setAttribute('aria-label', switchLabel)
            toggle.dataset.focusKey = 'sw:' + itemKey
            if (activeFocusKey && toggle.dataset.focusKey === activeFocusKey) restoredFocus = toggle
            toggle.disabled = !!pending || !data.token || !item.action
            toggle.append(node('span'))
            toggle.onclick = () => change(item)
            li.append(toggle)
            rows.append(li)
          }
          el('empty').textContent = rows.children.length ? '' : t(entries.length === 0 && !q ? 'emptyNone' : 'empty')
          rows.scrollTop = scroll
          if (restoredFocus && !restoredFocus.disabled && typeof restoredFocus.focus === 'function')
            restoredFocus.focus()
          if (!hasResizeObserver) resize()
        }
        const search = el('search')
        let pointerClearTimer = null
        function clearPointerTimer() {
          if (pointerClearTimer !== null) {
            clearTimeout(pointerClearTimer)
            pointerClearTimer = null
          }
        }
        function finishSearch() {
          clearPointerTimer()
          pointerInList = false
          delete document.documentElement.dataset.editing
          if (document.activeElement === search && typeof search.blur === 'function') search.blur()
          if (!hasResizeObserver) resize()
        }
        function isInteractiveRowTarget(target) {
          if (!target) return false
          if (typeof target.closest === 'function')
            return Boolean(target.closest('button.group:not(:disabled), [role="switch"]:not(:disabled)'))
          const role = target.role ?? target.getAttribute?.('role')
          return Boolean(!target.disabled && (target.className === 'group' || role === 'switch'))
        }
        el('rows').onpointerdown = (event) => {
          clearPointerTimer()
          pointerInList = document.activeElement === search && isInteractiveRowTarget(event?.target)
        }
        const schedulePointerClear = () => {
          clearPointerTimer()
          if (pointerInList) {
            pointerClearTimer = setTimeout(() => {
              pointerClearTimer = null
              pointerInList = false
              if (document.activeElement !== search && document.documentElement.dataset.editing !== undefined)
                finishSearch()
            }, 150)
          }
        }
        const cancelPointerClear = () => {
          clearPointerTimer()
          const hadPointer = pointerInList
          pointerInList = false
          if (hadPointer && document.activeElement !== search && document.documentElement.dataset.editing !== undefined)
            finishSearch()
        }
        window.addEventListener?.('pointerup', schedulePointerClear)
        window.addEventListener?.('pointercancel', cancelPointerClear)
        search.onfocus = () => {
          clearPointerTimer()
          pointerInList = false
          const root = document.documentElement
          if (root.hasAttribute('data-mobile')) root.dataset.editing = ''
          if (!hasResizeObserver) resize()
        }
        search.oncompositionstart = () => {
          composing = true
        }
        search.oncompositionend = () => {
          composing = false
          filteredClosed.clear()
          el('rows').scrollTop = 0
          if (data) show()
        }
        search.onkeydown = (event) => {
          if (event.key === 'Enter' && !composing && !event.isComposing && event.keyCode !== 229) finishSearch()
        }
        // Keep the tapped row in place between blur and click (including iOS/WebKit where button taps leave relatedTarget null).
        search.onblur = (event) => {
          if (pointerInList) return
          if (!el('list').contains?.(event.relatedTarget)) finishSearch()
        }
        search.oninput = () => {
          filteredClosed.clear()
          el('rows').scrollTop = 0
          if (data) show()
        }
        el('load').onclick = () => {
          inventoryRetries = 0
          staleRefreshed = false
          if (!ready) init()
          else call('inventory', {})
        }
        function resize() {
          if (ready)
            send({
              method: 'ui/notifications/size-changed',
              params: { height: Math.ceil(document.querySelector('main').getBoundingClientRect().height) },
            })
        }
        window.addEventListener('message', (e) => {
          const m = e.data
          if (e.source !== window.parent || window.parent === window || m?.jsonrpc !== '2.0') return
          if (ready && m.method === 'ui/notifications/host-context-changed') {
            context(m.params || {})
            const message = el('message').dataset
            status(message.key, message.error === 'true')
            if (data && !pending) show()
            return
          }
          if (!pending || m.id !== pending.id || m.method) return
          const tool = pending.tool
          clearTimeout(pending.timer)
          pending = null
          if (m.error || !m.result || m.result.isError)
            return fail(tool, {
              permissionDenied: isPermissionError(m.error),
              stale: isStaleResult(m.result),
            })
          if (!ready) {
            if (typeof e.origin === 'string' && e.origin && e.origin !== 'null') targetOrigin = e.origin
            context(m.result.hostContext || {})
            if (!m.result.hostCapabilities?.serverTools) return fail(tool)
            ready = true
            inventoryRetries = 0
            send({ method: 'ui/notifications/initialized', params: {} })
            call('inventory', {})
            resize()
            return
          }
          const next = m.result.structuredContent
          if (
            !next ||
            typeof next.token !== 'string' ||
            typeof next.directory !== 'string' ||
            !Array.isArray(next.entries) ||
            typeof next.name !== 'string'
          )
            return fail(tool)
          inventoryRetries = 0
          const showStaleNotice = staleRefreshed && tool === 'inventory'
          staleRefreshed = false
          data = next
          changing = null
          context({})
          document.querySelector('h1').textContent = data.name
          el('load').disabled = el('list').hidden = false
          const writable = data.entries.some((s) => s.action) || !data.entries.length
          status(writable ? (showStaleNotice ? 'staleRefreshed' : '') : readonlyKey(data.readonlyReason))
          if (data.verified === false && (data.total > 1 || (Array.isArray(data.failed) && data.failed.length > 0)))
            status('uncertain', true)
          show()
        })
        if (hasResizeObserver) new ResizeObserver(resize).observe(document.querySelector('main'))
        context({})
        init()
      })()
    </script>
  </body>
</html>
`;

// scripts/mobile/protocol.ts
var uri = "ui://deck/panel.html";
var mimeType = "text/html;profile=mcp-app";
var uiExtension = "io.modelcontextprotocol/ui";
var empty = { type: "object", properties: {}, additionalProperties: false };
var serverVersion = "2.4.0";
var edit = {
  type: "object",
  properties: {
    token: { type: "string" },
    name: { type: "string" },
    group: { type: "string" },
    names: { type: "array", items: { type: "string", minLength: 1 }, minItems: 1 },
    action: { enum: ["connect", "disconnect"], type: "string" }
  },
  required: ["token", "action"],
  additionalProperties: false
};
var open = {
  name: "open",
  description: "Display MCP Deck for the user. No connection changes or inventory are returned.",
  inputSchema: empty,
  annotations: { readOnlyHint: true },
  _meta: { ui: { resourceUri: uri, visibility: ["model"] } }
};
var appTools = [
  {
    name: "inventory",
    description: "Read MCP connection names and states for this folder.",
    inputSchema: empty,
    annotations: { readOnlyHint: true }
  },
  {
    name: "change",
    description: "Switch one service or group for all sessions in this folder. Respect Deck connection preferences.",
    inputSchema: edit,
    annotations: { readOnlyHint: false, destructiveHint: true }
  }
].map((tool) => ({ ...tool, _meta: { ui: { visibility: ["app"] } } }));
var resource = { uri, name: "MCP Deck", mimeType };
function text(message) {
  return [{ type: "text", text: message }];
}
function obj(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function exact(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).sort().join(",") === keys.join(",") && keys.every((k) => Object.hasOwn(value, k));
}
function protocol(html, backend, negotiation) {
  let initialized = false;
  let ui = false;
  async function call(params) {
    const { name, arguments: input = {} } = params;
    if (ui && name === "open" && exact(input, []))
      return {
        content: text("MCP Deck")
      };
    const session = obj(params._meta)["ai.opencode/sessionID"];
    if (!ui || !backend || typeof session !== "string" || !/^ses_[A-Za-z0-9_-]{1,180}$/u.test(session))
      throw new Error("Unavailable");
    if (name === "inventory" && exact(input, []))
      return { content: [], structuredContent: await backend.list(session) };
    if (name === "change" && (exact(input, ["action", "name", "token"]) || exact(input, ["action", "group", "token"]) || exact(input, ["action", "names", "token"])))
      return { content: [], structuredContent: await backend.change(session, obj(input)) };
    throw new Error("Refused");
  }
  return async (message) => {
    const { jsonrpc, id, method, params: raw } = obj(message);
    if (id === undefined)
      return;
    const params = obj(raw);
    const ok = (result) => ({ jsonrpc: "2.0", id, result });
    const fail = (code) => ({ jsonrpc: "2.0", id, error: { code, message: "Request unavailable" } });
    if (jsonrpc !== "2.0" || typeof id !== "string" && typeof id !== "number")
      return fail(-32600);
    if (method === "ping")
      return ok({});
    if (method === "initialize" && !initialized) {
      initialized = true;
      const ext = obj(obj(obj(params.capabilities).extensions)[uiExtension]);
      ui = Array.isArray(ext.mimeTypes) && ext.mimeTypes.includes(mimeType);
      negotiation?.(ui);
      const version = params.protocolVersion;
      const protocolVersion = version === "2025-06-18" || version === "2025-03-26" || version === "2024-11-05" ? version : "2025-11-25";
      return ok({
        protocolVersion,
        capabilities: { tools: {}, ...ui && { resources: {} } },
        serverInfo: { name: "MCP Deck", version: serverVersion }
      });
    }
    if (!initialized)
      return fail(-32600);
    if (method === "tools/list")
      return ok({ tools: ui ? [open, ...appTools] : [] });
    if (method === "resources/list" && ui)
      return ok({ resources: [resource] });
    if (method === "resources/templates/list" && ui)
      return ok({ resourceTemplates: [] });
    if (method === "resources/read" && ui && params.uri === uri)
      return ok({
        contents: [
          {
            uri,
            mimeType,
            text: html,
            _meta: { ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [] } } }
          }
        ]
      });
    if (method !== "tools/call")
      return fail(-32601);
    try {
      return ok(await call(params));
    } catch (error) {
      const stale = error instanceof Error && (error.message === "Refresh required" || error.message === "Stale inventory");
      return ok({
        isError: true,
        content: text(stale ? "Refresh required." : "Unavailable. Refresh before retrying.")
      });
    }
  };
}

// src/features/mobile/inventory.ts
import { createHash as createHash2 } from "crypto";
import { isAbsolute as isAbsolute3 } from "path";
import { setTimeout as delay3 } from "timers/promises";

// src/features/sidebar-settings/server/mcp-deck-preferences.ts
import { randomUUID as randomUUID3 } from "crypto";
import { resolve as resolve2 } from "path";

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
// src/entities/preferences/model/panel-order.ts
function visitPanelRows(group, server, anchors, addGroup, addItem) {
  const byAnchor = new Map;
  for (const child of group.children) {
    const anchor = Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined;
    if (!anchor)
      continue;
    const list = byAnchor.get(anchor);
    if (list)
      list.push(child);
    else
      byAnchor.set(anchor, [child]);
  }
  const placed = new Set;
  function place(key) {
    const children = byAnchor.get(key) ?? [];
    for (const child of children) {
      placed.add(child);
      addGroup(child);
    }
    byAnchor.delete(key);
  }
  place(GROUP_START);
  const items = group.bucket?.visibleItems ?? [];
  for (const item of items) {
    addItem(item);
    if (byAnchor.size > 0)
      place(JSON.stringify([server, item.name]));
  }
  for (const child of group.children)
    if (!placed.has(child))
      addGroup(child);
}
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
// src/entities/preferences/model/built-ins.ts
function builtInPreferences(defaults) {
  return {
    behavior: defaults,
    layout: { expanded: DEFAULT_SECTION_EXPANSION },
    desiredMcpStates: {}
  };
}
// src/entities/preferences/model/group-sync.ts
function own(record, key) {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}
function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
function sorted(entries) {
  return Object.fromEntries(entries.sort(([a], [b]) => Number(a > b) - Number(a < b)));
}
function visible(path, server) {
  const scope = parseServerGroupIdentity(path);
  return !scope || scope.serverKey === server;
}
function includesAnchor(row, server) {
  return row === GROUP_START || scopedMcpIdentity(row)?.[0] === server;
}
function ancestors(paths) {
  const result = new Set;
  for (const path of paths) {
    const scope = parseServerGroupIdentity(path);
    let parent = scope?.root ?? "";
    const parts = scope?.segments ?? path.split("/");
    for (const part of parts) {
      parent = parent ? `${parent}/${part}` : part;
      result.add(parent);
    }
  }
  return [...result].sort();
}
function groupLayout({ user }, server) {
  const groups = new Map;
  const assignments = Object.entries(user.mcpServerGroups ?? {});
  for (const [key, value] of assignments) {
    if (scopedMcpIdentity(key)?.[0] === server && visible(value, server))
      groups.set(key, value);
  }
  const order = Object.entries(user.mcpServerGroupOrder ?? {}).flatMap(([parent, list]) => {
    if (!visible(parent, server))
      return [];
    const names = list.filter((name) => visible(name, server));
    return names.length > 0 ? [[parent, names]] : [];
  });
  const projectedPaths = [...knownPaths(user)].filter((path) => visible(path, server)).sort();
  const projectedPathSet = new Set(projectedPaths);
  const anchors = Object.entries(user.mcpGroupAfterRow ?? {}).filter(([path, row]) => projectedPathSet.has(path) && includesAnchor(row, server));
  return {
    scoped: true,
    groups: sorted([...groups]),
    paths: projectedPaths,
    order: sorted(order),
    ...user.mcpGroupEdits?.length && { edits: transitions(user.mcpGroupEdits) },
    rows: (user.mcpRowOrder ?? []).filter((key) => scopedMcpIdentity(key)?.[0] === server),
    ...anchors.length > 0 && { afterRow: sorted(anchors) }
  };
}
function parseGroupLayout(source, server) {
  let value;
  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error("Invalid or foreign MCP group layout", { cause: error });
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid or foreign MCP group layout");
  const raw = value;
  const layout = {
    scoped: true,
    groups: parseMcpServerGroups(raw.groups),
    paths: parseMcpGroupPaths(raw.paths),
    order: parseMcpGroupOrder(raw.order),
    ...raw.edits !== undefined && { edits: transitions(raw.edits, null) },
    rows: parseMcpRowOrder(raw.rows),
    ...raw.afterRow !== undefined && { afterRow: parseGroupAfterRow(raw.afterRow) }
  };
  const layoutPathSet = new Set(layout.paths);
  if (!same(layout, value) || !same(ancestors([...layout.paths, ...Object.values(layout.groups)]), layout.paths) || Object.keys(layout.groups).some((key) => scopedMcpIdentity(key)?.[0] !== server) || layout.rows.some((key) => scopedMcpIdentity(key)?.[0] !== server) || Object.entries(layout.afterRow ?? {}).some(([path, row]) => !layoutPathSet.has(path) || !includesAnchor(row, server)) || [
    ...layout.paths,
    ...Object.values(layout.groups),
    ...Object.keys(layout.order),
    ...Object.values(layout.order).flat()
  ].some((path) => !visible(path, server)))
    throw new Error("Invalid or foreign MCP group layout");
  return layout;
}
function union(left, right) {
  return [...new Set([...left, ...right])];
}
function mergeOrder(local, remote, base) {
  if (base && same(local, base))
    return remote;
  if (base && same(remote, base))
    return local;
  return union(local, remote);
}
function isEmptyLayout(layout) {
  return layout.paths.length === 0 && Object.keys(layout.groups).length === 0 && Object.keys(layout.order).length === 0 && layout.rows.length === 0 && (!layout.afterRow || Object.keys(layout.afterRow).length === 0) && (!layout.edits || layout.edits.length === 0);
}
function isEmptyGroupUser(user) {
  const hasScopedAssignments = Object.keys(user.mcpServerGroups ?? {}).some((key) => scopedMcpIdentity(key));
  return !hasScopedAssignments && (user.mcpServerGroupPaths?.length ?? 0) === 0 && Object.keys(user.mcpServerGroupOrder ?? {}).length === 0 && (user.mcpRowOrder?.length ?? 0) === 0 && Object.keys(user.mcpGroupAfterRow ?? {}).length === 0 && (user.mcpGroupEdits?.length ?? 0) === 0;
}
function hasScopedStateForServer(user, server) {
  const root = serverGroupScopeKey(server);
  if (Object.keys(user.mcpServerGroups ?? {}).some((key) => scopedMcpIdentity(key)?.[0] === server))
    return true;
  if ((user.mcpRowOrder ?? []).some((key) => scopedMcpIdentity(key)?.[0] === server))
    return true;
  if ((user.mcpServerGroupPaths ?? []).some((path) => parseServerGroupIdentity(path)?.serverKey === server))
    return true;
  if (Object.entries(user.mcpServerGroupOrder ?? {}).some(([parent, list]) => parseServerGroupIdentity(parent)?.serverKey === server || list.some((name) => name === root || parseServerGroupIdentity(name)?.serverKey === server)))
    return true;
  return Object.entries(user.mcpGroupAfterRow ?? {}).some(([path, row]) => parseServerGroupIdentity(path)?.serverKey === server || scopedMcpIdentity(row)?.[0] === server);
}
function scopedServerKeys(user, worktrees = {}) {
  const keys = new Set;
  const add = (key) => {
    if (key)
      keys.add(key);
  };
  const groupEntries = Object.entries(user.mcpServerGroups ?? {});
  const groupPaths = user.mcpServerGroupPaths ?? [];
  const orderEntries = Object.entries(user.mcpServerGroupOrder ?? {});
  const rowOrder = user.mcpRowOrder ?? [];
  const anchorEntries = Object.entries(user.mcpGroupAfterRow ?? {});
  for (const key of Object.keys(worktrees))
    add(scopedMcpIdentity(key)?.[0]);
  for (const [key, value] of groupEntries) {
    add(scopedMcpIdentity(key)?.[0]);
    add(parseServerGroupIdentity(value)?.serverKey);
  }
  for (const path of groupPaths)
    add(parseServerGroupIdentity(path)?.serverKey);
  for (const [parent, list] of orderEntries) {
    add(parseServerGroupIdentity(parent)?.serverKey);
    for (const name of list)
      add(parseServerGroupIdentity(name)?.serverKey);
  }
  for (const key of rowOrder)
    add(scopedMcpIdentity(key)?.[0]);
  for (const [path, row] of anchorEntries) {
    add(parseServerGroupIdentity(path)?.serverKey);
    add(scopedMcpIdentity(row)?.[0]);
  }
  return keys;
}
function rewriteServerPath(value, fromKey, toRoot) {
  const parsed = parseServerGroupIdentity(value);
  if (!parsed || parsed.serverKey !== fromKey)
    return value;
  return parsed.segments.length > 0 ? [toRoot, ...parsed.segments].join("/") : toRoot;
}
function rewriteScopedKey(key, fromKey, toKey) {
  const identity = scopedMcpIdentity(key);
  if (!identity || identity[0] !== fromKey)
    return key;
  return JSON.stringify([toKey, identity[1]]);
}
function migrateServerOrder(order, fromKey, fromRoot, toRoot) {
  if (!order)
    return;
  const next = new Map;
  for (const [parent, list] of Object.entries(order)) {
    const mappedParent = rewriteServerPath(parent, fromKey, toRoot);
    const mappedList = list.map((name) => name === fromRoot ? toRoot : rewriteServerPath(name, fromKey, toRoot));
    const existing = next.get(mappedParent);
    next.set(mappedParent, existing ? union(existing, mappedList) : union(mappedList, []));
  }
  return Object.fromEntries(next);
}
function mergeWorktree(legacy, current) {
  if (!legacy || !current)
    return current ?? legacy;
  const limits = legacy.behavior?.sectionItemLimits ?? current.behavior?.sectionItemLimits;
  return {
    ...(legacy.behavior ?? current.behavior) && {
      behavior: {
        ...legacy.behavior,
        ...current.behavior,
        ...limits && {
          sectionItemLimits: { ...legacy.behavior?.sectionItemLimits, ...current.behavior?.sectionItemLimits }
        }
      }
    },
    ...(legacy.layout ?? current.layout) && {
      layout: { expanded: { ...legacy.layout?.expanded, ...current.layout?.expanded } }
    },
    ...(legacy.mcp ?? current.mcp) && { mcp: { ...legacy.mcp, ...current.mcp } }
  };
}
function migrateServerWorktrees(worktrees, fromKey, toKey) {
  if (fromKey === "local")
    return worktrees;
  const entries = Object.entries(worktrees);
  let changed = false;
  const next = new Map(entries);
  for (const [key, value] of entries) {
    const identity = scopedMcpIdentity(key);
    if (!identity || identity[0] !== fromKey)
      continue;
    const mapped = JSON.stringify([toKey, identity[1]]);
    changed = true;
    next.delete(key);
    next.set(mapped, mergeWorktree(value, next.get(mapped)) ?? value);
  }
  return changed ? Object.fromEntries(next) : worktrees;
}
function migrateServerAssignments(rawGroups, fromKey, toKey, toRoot) {
  const groups = new Map;
  for (const [key, value] of rawGroups) {
    if (scopedMcpIdentity(key)?.[0] !== fromKey)
      groups.set(key, value);
  }
  for (const [key, value] of rawGroups) {
    if (scopedMcpIdentity(key)?.[0] !== fromKey)
      continue;
    const mappedKey = rewriteScopedKey(key, fromKey, toKey);
    if (!groups.has(mappedKey))
      groups.set(mappedKey, rewriteServerPath(value, fromKey, toRoot));
  }
  return groups;
}
function migrateServerAnchors(rawAnchors, fromKey, toKey, toRoot) {
  const anchors = new Map;
  const matchesFrom = (path, row) => parseServerGroupIdentity(path)?.serverKey === fromKey || scopedMcpIdentity(row)?.[0] === fromKey;
  for (const [path, row] of rawAnchors) {
    if (!matchesFrom(path, row))
      anchors.set(path, row);
  }
  for (const [path, row] of rawAnchors) {
    if (!matchesFrom(path, row))
      continue;
    const mappedPath = rewriteServerPath(path, fromKey, toRoot);
    const mappedRow = row === GROUP_START ? GROUP_START : rewriteScopedKey(row, fromKey, toKey);
    if (!anchors.has(mappedPath))
      anchors.set(mappedPath, mappedRow);
  }
  return anchors;
}
function migrateServerKey(document, fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey)
    return document;
  const worktrees = migrateServerWorktrees(document.worktrees, fromKey, toKey);
  if (!hasScopedStateForServer(document.user, fromKey)) {
    return worktrees === document.worktrees ? document : { ...document, worktrees };
  }
  const fromRoot = serverGroupScopeKey(fromKey);
  const toRoot = serverGroupScopeKey(toKey);
  const { user } = document;
  const groups = migrateServerAssignments(Object.entries(user.mcpServerGroups ?? {}), fromKey, toKey, toRoot);
  const paths = user.mcpServerGroupPaths ? parseMcpGroupPaths(user.mcpServerGroupPaths.map((path) => rewriteServerPath(path, fromKey, toRoot))) : undefined;
  const order = migrateServerOrder(user.mcpServerGroupOrder, fromKey, fromRoot, toRoot);
  const rows = user.mcpRowOrder ? parseMcpRowOrder(user.mcpRowOrder.map((key) => rewriteScopedKey(key, fromKey, toKey))) : undefined;
  const anchors = migrateServerAnchors(Object.entries(user.mcpGroupAfterRow ?? {}), fromKey, toKey, toRoot);
  const nextUser = {
    ...user,
    ...groups.size > 0 && { mcpServerGroups: Object.fromEntries(groups) },
    ...paths && paths.length > 0 && { mcpServerGroupPaths: paths },
    ...order && Object.keys(order).length > 0 && { mcpServerGroupOrder: order },
    ...rows && rows.length > 0 && { mcpRowOrder: rows },
    ...anchors.size > 0 && { mcpGroupAfterRow: Object.fromEntries(anchors) }
  };
  return { ...document, worktrees, user: nextUser };
}
function mergeGroupLayouts(local, remote, base, server) {
  const effectiveBase = base && !isEmptyLayout(base) && (isEmptyLayout(local) && !isEmptyLayout(remote) || isEmptyLayout(remote) && !isEmptyLayout(local)) ? undefined : base;
  const left = new Set(local.paths);
  const right = new Set(remote.paths);
  const deleted = new Set(effectiveBase?.paths.filter((path) => !left.has(path) || !right.has(path)));
  const paths = new Set(union(local.paths, remote.paths).filter((path) => ancestors([path]).every((parent) => !deleted.has(parent))));
  const root = serverGroupScopeKey(server);
  const groups = new Map;
  const identities = union(Object.keys(local.groups), Object.keys(remote.groups));
  for (const key of identities) {
    const a = own(local.groups, key);
    const b = own(remote.groups, key);
    const unchanged = a === own(effectiveBase?.groups, key);
    const chosen = unchanged ? b : a;
    if (chosen && (chosen === root || paths.has(chosen)))
      groups.set(key, chosen);
    else if (a || b)
      groups.set(key, root);
  }
  const order = new Map;
  const parents = union(Object.keys(local.order), Object.keys(remote.order));
  for (const parent of parents) {
    if (parent && parent !== root && !paths.has(parent))
      continue;
    const list = mergeOrder(own(local.order, parent) ?? [], own(remote.order, parent) ?? [], own(effectiveBase?.order, parent) ?? []).filter((name) => name === root || paths.has(parent ? `${parent}/${name}` : name));
    if (list.length > 0)
      order.set(parent, list);
  }
  const anchors = new Map;
  for (const path of paths) {
    const a = own(local.afterRow, path);
    const row = a === own(effectiveBase?.afterRow, path) ? own(remote.afterRow, path) : a;
    if (row && (row === GROUP_START || (groups.get(row) ?? root) === path.slice(0, path.lastIndexOf("/"))))
      anchors.set(path, row);
  }
  const edits = transitions([...local.edits ?? [], ...remote.edits ?? []]);
  return parseGroupLayout(JSON.stringify({
    scoped: true,
    groups: sorted([...groups]),
    paths: ancestors([...paths]),
    order: sorted([...order]),
    ...edits.length > 0 && { edits },
    rows: mergeOrder(local.rows, remote.rows, effectiveBase?.rows),
    ...anchors.size > 0 && { afterRow: sorted([...anchors]) }
  }), server);
}
function spliceOrder(original, incoming, included) {
  let index = 0;
  const result = original.flatMap((value) => {
    if (!included(value))
      return [value];
    return index < incoming.length ? [incoming[index++]] : [];
  });
  return [...result, ...incoming.slice(index)];
}
var priorLayouts = new Map;
function replaySharedChanges(document, current, next) {
  const seen = new Set(current.edits?.map((item) => item.id));
  const nextPaths = new Set(next.paths);
  let result = document;
  const incoming = (next.edits ?? []).filter((item) => !seen.has(item.id));
  for (const edit of incoming) {
    const previous = edit.undo && priorLayouts.get(edit.undo);
    if (previous && nextPaths.has(edit.from) && layoutKey(result) === previous.expected) {
      result = restoreGroups(result, previous.before);
      continue;
    }
    if (edit.to && !edit.undo && knownPaths(result.user).has(edit.from) && !nextPaths.has(edit.from) && !knownPaths(result.user).has(edit.to)) {
      result = moveGroup(result, edit.from, edit.to);
    }
  }
  return result;
}
function deleteStalePathsPass(document, server, kept) {
  const stale = groupLayout(document, server).paths.filter((path) => !kept.has(path));
  if (stale.length === 0)
    return { document, changed: false };
  let result = document;
  let changed = false;
  for (const path of stale) {
    if (!new Set(groupLayout(result, server).paths).has(path))
      continue;
    const nextDoc = applyPreferencesUpdate(result, { user: { mcpServerGroupDelete: { path } } });
    if (layoutKey(nextDoc) !== layoutKey(result)) {
      result = nextDoc;
      changed = true;
    }
  }
  return { document: result, changed };
}
function applyGroupLayout(document, server, next) {
  const current = groupLayout(document, server);
  if (same(current, next))
    return document;
  const kept = new Set(next.paths);
  let result = replaySharedChanges(document, current, next);
  const maxPasses = current.paths.length + 8;
  for (let pass = 0;pass < maxPasses; pass++) {
    const step = deleteStalePathsPass(result, server, kept);
    result = step.document;
    if (!step.changed)
      break;
  }
  const user = { ...result.user };
  const assignmentEntries = Object.entries(user.mcpServerGroups ?? {}).filter(([key]) => scopedMcpIdentity(key)?.[0] !== server);
  for (const [key, group] of Object.entries(next.groups))
    assignmentEntries.push([key, group]);
  const orderMap = new Map(Object.entries(user.mcpServerGroupOrder ?? {}));
  const parents = union([...orderMap.keys()], Object.keys(next.order));
  for (const parent of parents) {
    if (!visible(parent, server))
      continue;
    const names = spliceOrder(orderMap.get(parent) ?? [], own(next.order, parent) ?? [], (value) => visible(value, server));
    if (names.length > 0)
      orderMap.set(parent, names);
    else
      orderMap.delete(parent);
  }
  const paths = [...(user.mcpServerGroupPaths ?? []).filter((path) => !visible(path, server)), ...next.paths];
  if (next.edits?.length)
    user.mcpGroupEdits = transitions(next.edits);
  const others = Object.entries(user.mcpGroupAfterRow ?? {}).filter(([path, row]) => !visible(path, server) || !includesAnchor(row, server));
  user.mcpGroupAfterRow = Object.fromEntries([...others, ...Object.entries(next.afterRow ?? {})]);
  user.mcpServerGroups = Object.fromEntries(assignmentEntries);
  user.mcpServerGroupPaths = paths;
  user.mcpServerGroupOrder = Object.fromEntries(orderMap);
  user.mcpRowOrder = spliceOrder(user.mcpRowOrder ?? [], next.rows, (key) => scopedMcpIdentity(key)?.[0] === server);
  const updated = { ...result, user };
  if (!same(groupLayout(updated, server), next))
    throw new Error("MCP group layout changed during sync");
  const edits = next.edits ?? [];
  const currentPaths = new Set(current.paths);
  const nextPaths = new Set(next.paths);
  for (const edit of edits) {
    if (edit.to || edit.undo || !currentPaths.has(edit.from) || nextPaths.has(edit.from) || current.edits?.some((item) => item.id === edit.id))
      continue;
    priorLayouts.set(edit.id, {
      before: groupFields(document.user),
      expected: layoutKey(updated)
    });
    const oldest = priorLayouts.keys().next().value;
    if (priorLayouts.size > 32 && oldest)
      priorLayouts.delete(oldest);
  }
  return updated;
}
// src/entities/preferences/model/preset-name.ts
function normalizePresetName(value) {
  const name = value.trim();
  if (!name)
    throw new Error("Enter a preset name");
  return name;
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
// src/features/sidebar-settings/rpc.ts
var text2 = { type: "string", minLength: 1, maxLength: 1e6 };
var McpDeckDefaultsRpc = {
  id: "opencode-mcp-deck.defaults",
  methods: {
    defaults: {
      input: { type: "object", properties: { sessionID: text2 }, additionalProperties: false },
      output: { type: "string", maxLength: 1e6 }
    }
  },
  events: {}
};
var preferenceScope = { type: "string", enum: ["global", "worktree"] };
var preferenceContext = {
  sessionID: text2,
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
    input: preferencesInput({ server: text2, legacyServer: text2, expected: text2, layout: text2 }),
    output: preferencesOutput
  },
  mergeGroups: {
    input: preferencesInput({ server: text2, legacyServer: text2, base: text2, layout: text2 }),
    output: preferencesOutput
  },
  moveGroup: {
    input: preferencesInput({
      bindings: text2,
      group: text2,
      destination: text2,
      anchor: text2,
      afterRow: text2,
      after: { type: "boolean" }
    }),
    output: preferencesOutput
  },
  undoGroup: { input: preferencesInput({ token: text2 }), output: preferencesOutput },
  setGroup: {
    input: preferencesInput({
      bindings: text2,
      server: text2,
      legacyServer: text2,
      order: text2,
      afterRow: text2,
      group: { type: "string", minLength: 1, maxLength: 1e6 }
    }),
    output: preferencesOutput
  },
  createGroup: {
    input: preferencesInput({ bindings: text2, parent: { type: "string", maxLength: 1e6 }, name: text2 }),
    output: preferencesOutput
  },
  deleteGroup: {
    input: preferencesInput({ bindings: text2, group: text2 }),
    output: preferencesOutput
  },
  setGroupOrder: {
    input: preferencesInput({ bindings: text2, parent: { type: "string", maxLength: 1e6 }, order: text2 }),
    output: preferencesOutput
  },
  setPersistMcp: { input: preferencesInput({ value: { type: "boolean" } }), output: preferencesOutput },
  savePreset: { input: preferencesInput({ name: text2, states: text2 }), output: preferencesOutput },
  updatePreset: { input: preferencesInput({ name: text2, states: text2 }), output: preferencesOutput },
  renamePreset: { input: preferencesInput({ name: text2, next: text2 }), output: preferencesOutput },
  deletePreset: { input: preferencesInput({ name: text2 }), output: preferencesOutput },
  clearMcpStates: { input: preferencesInput(), output: preferencesOutput },
  setDesiredMcpState: {
    input: preferencesInput({
      scope: text2,
      server: text2,
      state: { type: "string", enum: ["enabled", "disabled"] }
    }),
    output: preferencesOutput
  },
  setDesiredMcpStates: {
    input: preferencesInput({ scope: text2, states: text2 }),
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

// src/features/sidebar-settings/server/configured-defaults.ts
import { open as open2 } from "fs/promises";
import { join as join3 } from "path";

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

// src/features/sidebar-settings/server/configured-defaults.ts
var MAX_DEFAULTS_BYTES = 1e6;
async function readBoundedFile(path) {
  const handle = await open2(path, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile())
      throw new Error("Configuration is not a regular file");
    if (info.size > MAX_DEFAULTS_BYTES)
      throw new Error("Configuration is too large");
    const source = await handle.readFile({ encoding: "utf8" });
    if (source.length > MAX_DEFAULTS_BYTES)
      throw new Error("Configuration is too large");
    return source;
  } finally {
    await handle.close();
  }
}
async function readServerConfiguredDefaults(host, project) {
  const warnings = [];
  async function read(path, label) {
    try {
      const source = await readBoundedFile(path);
      return parseConfiguredDefaults(JSON.parse(source));
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || error.code !== "ENOENT")
        warnings.push(`${label} could not be loaded. Check its JSON and permissions, then reload MCP Deck preferences.`);
      return;
    }
  }
  const configRoot = xdgConfigHome();
  const projectRoot = project && !host.location.workspaceID ? host.location.directory : undefined;
  const [user, local] = await Promise.all([
    read(join3(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME), "User MCP Deck defaults"),
    projectRoot ? read(join3(projectRoot, PROJECT_SETTINGS_FILE), "Project MCP Deck defaults") : undefined
  ]);
  return {
    defaults: mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(host.options), user, local),
    warnings
  };
}
async function configuredDefaultsRequest(host, input, signal) {
  signal.throwIfAborted();
  if (input.sessionID) {
    const session = await host.session.get({ sessionID: input.sessionID });
    if (session.location.directory !== host.location.directory)
      throw new Error("Configuration session location changed.");
  }
  signal.throwIfAborted();
  const result = await readServerConfiguredDefaults(host, Boolean(input.sessionID));
  signal.throwIfAborted();
  return JSON.stringify(result);
}

// src/features/sidebar-settings/server/organization.ts
var import_mcp_logic = __toESM(require_mcp_logic(), 1);

// src/features/sidebar-settings/server/registered-service.ts
import { readFile as readFile2 } from "fs/promises";
import { join as join4 } from "path";
function stateRoot() {
  return opencodeStateRoot();
}
async function readRegisteredService(root = stateRoot()) {
  const source = await readFile2(join4(root, "service.json"), "utf8");
  const service = JSON.parse(source);
  if (service.pid !== process.pid || typeof service.password !== "string" || !service.password || typeof service.url !== "string" || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/u.test(service.url))
    throw new Error("Not the registered OpenCode service");
  const port = Number(new URL(service.url).port || 80);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
    throw new Error("Not the registered OpenCode service");
  const id = typeof service.id === "string" && /^[a-zA-Z0-9._-]{1,128}$/u.test(service.id) ? service.id : undefined;
  return { source, url: service.url, password: service.password, ...id && { id } };
}

// src/features/sidebar-settings/server/server-identity.ts
import { randomUUID as randomUUID2 } from "crypto";
import { link as link2, mkdir as mkdir2, readFile as readFile3, unlink as unlink2, writeFile as writeFile2 } from "fs/promises";
import { join as join5 } from "path";
async function resolveServerIdentity(root, document, readonly = false) {
  const existing = parseServerId(document.user.serverId);
  const dir = join5(root, PLUGIN_ID);
  const path = join5(dir, "server-id");
  async function load() {
    const id = parseServerId(await readFile3(path, "utf8"));
    if (!id)
      throw new Error("Invalid MCP Deck server identity");
    return id;
  }
  try {
    const saved = await load();
    return existing ?? saved;
  } catch (error) {
    if (error.code !== "ENOENT")
      throw error;
  }
  let id = existing;
  if (!id) {
    try {
      const service = await readRegisteredService(root);
      if (service.id)
        id = parseServerId(`srv:${service.id}`);
    } catch (error) {
      const code = error.code;
      if (code && code !== "ENOENT" || error instanceof SyntaxError)
        throw error;
    }
  }
  const candidate = id ?? `srv:${randomUUID2()}`;
  if (readonly)
    return candidate;
  await mkdir2(dir, { recursive: true, mode: 448 });
  const temp = join5(dir, `server-id.${randomUUID2()}`);
  await writeFile2(temp, candidate, { flag: "wx", mode: 384 });
  try {
    await link2(temp, path);
    return candidate;
  } catch (error) {
    if (error.code !== "EEXIST")
      throw error;
    return load();
  } finally {
    await unlink2(temp);
  }
}
function withServerId(document, serverId) {
  if (document.user.serverId)
    return document;
  const parsed = parseServerId(serverId);
  if (!parsed)
    return document;
  return { ...document, user: { ...document.user, serverId: parsed } };
}
function isLegacyTransport(key) {
  if (key === "local" || /^ssh:[a-zA-Z0-9._-]+$/u.test(key))
    return true;
  if (!/^https?:\/\//u.test(key) || /[\s?#@\\]/u.test(key))
    return false;
  try {
    return Boolean(new URL(key).hostname);
  } catch {
    return false;
  }
}
function hasServerState(document, server) {
  return hasScopedStateForServer(document.user, server) || Object.keys(document.worktrees).some((key) => scopedMcpIdentity(key)?.[0] === server);
}
function findLegacySelfKey(document, ownServerId, options = {}) {
  const { explicitLegacy, desktopServer, registeredUrl, previousServer } = options;
  if (desktopServer === "local" && explicitLegacy && explicitLegacy !== "local")
    return;
  const local = (explicitLegacy ?? desktopServer ?? registeredUrl ?? "local") === "local";
  const candidates = local ? ["local"] : [explicitLegacy, desktopServer, registeredUrl, previousServer];
  return candidates.find((key) => key && key !== ownServerId && key === "local" === local && isLegacyTransport(key) && hasServerState(document, key));
}
function projectDefaults(groups, transport, id) {
  if (!groups || !isLegacyTransport(transport))
    return groups;
  return migrateServerKey({ global: {}, worktrees: {}, user: { mcpServerGroups: groups } }, transport, id).user.mcpServerGroups;
}
function projectLayout(document, defaults, transport, id) {
  const projected = migrateServerKey(document, transport, id);
  return {
    document: projected,
    groups: { ...projectDefaults(defaults, transport, id), ...projected.user.mcpServerGroups }
  };
}
function migrateFolder(document, key, id) {
  const canonical = canonicalWorktreeScopeKey(key, id);
  if (key === canonical || !Object.hasOwn(document.worktrees, key))
    return document;
  const worktrees = {
    ...document.worktrees,
    [canonical]: resolveWorktreeEntry(document, key, id) ?? document.worktrees[key]
  };
  delete worktrees[key];
  return { ...document, worktrees };
}
function folderScope(transport, directory) {
  return transport === "local" ? directory : JSON.stringify([transport, directory]);
}
function canonicalWorktreeScopeKey(scopeKey, ownServerId) {
  const identity = scopedMcpIdentity(scopeKey);
  if (!identity || identity[0] === "local" || identity[0] === ownServerId)
    return scopeKey;
  if (identity[0].startsWith("srv:"))
    throw new Error("Invalid legacy server identity");
  return JSON.stringify([ownServerId, identity[1]]);
}
function resolveWorktreeEntry(document, scopeKey, ownServerId, legacyKey) {
  const canonical = canonicalWorktreeScopeKey(scopeKey, ownServerId);
  const get = (key) => Object.hasOwn(document.worktrees, key) ? document.worktrees[key] : undefined;
  const current = get(canonical);
  const identity = scopedMcpIdentity(scopeKey);
  if (!identity)
    return current;
  const legacy = legacyKey && legacyKey !== "local" ? JSON.stringify([legacyKey, identity[1]]) : scopeKey;
  return legacy === canonical ? current : mergeWorktree(get(legacy), current);
}

// src/features/sidebar-settings/server/organization.ts
var MAX_DIRECTORY_LENGTH = 4096;
function parseOrganizationInput(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw failure("invalid", "Organization request is invalid.");
  const { directory, names, scope, version = 1 } = raw;
  if (version !== 1 && version !== 2)
    throw failure("invalid", "Organization request is invalid.");
  if (scope === "session") {
    if (directory !== undefined)
      throw failure("invalid", "Session organization does not accept a directory.");
  } else if (scope !== undefined || typeof directory !== "string" || !directory.startsWith("/") || directory.length > MAX_DIRECTORY_LENGTH || /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(directory) || directory.split("/").some((segment) => segment === "." || segment === ".."))
    throw failure("invalid", "Workspace directory must be an absolute path.");
  if (!Array.isArray(names))
    throw failure("invalid", "MCP server names must be an array.");
  const requested = new Set;
  const uniqueNames = [];
  let rejected = 0;
  for (const entry of names) {
    if (typeof entry !== "string")
      throw failure("invalid", "MCP server names must be non-empty strings.");
    if (!entry.trim() || /[\p{Cc}\p{Cf}]/u.test(entry)) {
      rejected++;
      continue;
    }
    if (requested.has(entry))
      continue;
    requested.add(entry);
    uniqueNames.push(entry);
  }
  if (rejected && requested.size === 0)
    throw failure("invalid", "MCP server names must be non-empty strings.");
  return { version, rejected, directory: typeof directory === "string" ? directory : undefined, requested, uniqueNames };
}
function disambiguateServerRoots(groupTree) {
  const sharedRoots = new Set;
  for (const node of groupTree) {
    if (node.kind !== "server")
      sharedRoots.add(node.name);
  }
  const serverRootDisplayNames = new Map;
  for (const node of groupTree) {
    if (node.kind !== "server")
      continue;
    const usedRoots = new Set(sharedRoots);
    for (const child of node.children) {
      let displayRoot = child.name;
      if (usedRoots.has(displayRoot)) {
        let candidate = `${child.name} (Server)`;
        let suffix = 2;
        while (usedRoots.has(candidate)) {
          candidate = `${child.name} (Server ${suffix})`;
          suffix += 1;
        }
        displayRoot = candidate;
      }
      usedRoots.add(displayRoot);
      serverRootDisplayNames.set(child.path, displayRoot);
    }
  }
  return serverRootDisplayNames;
}
function flattenOrganizationRows(uniqueNames, server, mcpServerGroups, document, tree) {
  if (uniqueNames.length === 0)
    return [];
  const { groupTree } = import_mcp_logic.buildPanelView({
    items: uniqueNames.map((name) => ({ name })),
    serverKey: server,
    defaultGroup: "Server",
    groups: mcpServerGroups,
    groupOrder: document.user.mcpServerGroupOrder,
    rowOrder: document.user.mcpRowOrder
  });
  const labels = tree ? undefined : disambiguateServerRoots(groupTree);
  const anchors = document.user.mcpGroupAfterRow ?? {};
  const rows = [];
  function add(node, parent, serverBranch) {
    const root = node.kind === "server";
    const local = root || serverBranch;
    const label = labels?.get(node.path) ?? node.name;
    let path = parent ? `${parent}/${label}` : label;
    if (root)
      path = tree ? "server" : "";
    else if (tree && !parent)
      path = `shared/${label}`;
    if (tree) {
      const kind = local ? "serverGroup" : "shared";
      rows.push({ kind: root ? "server" : kind, id: path, parent, label });
    } else if (path)
      rows.push({ path });
    visitPanelRows(node, server, anchors, (child) => add(child, path, local), ({ name }) => {
      rows.push(tree ? { kind: "service", parent: path, name } : { path, name });
    });
  }
  for (const node of groupTree)
    add(node, null, false);
  return rows;
}
function extractPresetMembers(states, requested) {
  const members = [];
  for (const [memberName, state] of Object.entries(states)) {
    if (!requested.has(memberName))
      continue;
    if (state !== "enabled" && state !== "disabled")
      continue;
    members.push({ name: memberName, enabled: state === "enabled" });
  }
  return members;
}
function extractOrganizationPresets(mcpPresets, requested) {
  if (requested.size === 0)
    return [];
  const presets = [];
  for (const [name, states] of Object.entries(mcpPresets)) {
    const members = extractPresetMembers(states, requested);
    if (members.length > 0)
      presets.push({ name, members });
  }
  return presets;
}
function scopedValues(value) {
  return {
    behavior: value?.behavior,
    layout: value?.layout,
    desiredMcpStates: value?.mcp
  };
}
function extractOrganizationDefaults(host, configuredDefaults, document, server, ownServerId, directory, requested) {
  if (requested.size === 0)
    return [];
  const worktreeDocument = resolveWorktreeEntry(document, folderScope(server, directory), ownServerId);
  const active = resolvePreferences({
    builtIns: builtInPreferences(pluginConfig(host.options)),
    pluginOptions: configuredDefaults,
    global: scopedValues(document.global),
    worktree: scopedValues(worktreeDocument)
  });
  if (!active.behavior.persistMcp)
    return [];
  const defaults = [];
  const desiredEntries = Object.entries(parseDesiredMcpStates(active.desiredMcpStates));
  for (const [name, state] of desiredEntries) {
    if (!requested.has(name))
      continue;
    defaults.push({ name, enabled: state === "enabled" });
  }
  return defaults;
}
function failure(code, message) {
  return Object.assign(new Error(message), { code: `organization.${code}` });
}
async function readSnapshotSafe() {
  try {
    return await sharedPreferencesStore(stateRoot()).readOnlySnapshot();
  } catch {
    throw failure("unavailable", "MCP Deck preferences are unavailable.");
  }
}
async function verifiedRegisteredUrl(host) {
  if (host.location?.workspaceID)
    return;
  try {
    const { url } = await readRegisteredService(stateRoot());
    return url;
  } catch {
    return;
  }
}
async function organizationRequest(host, input, signal) {
  signal?.throwIfAborted();
  if (host.options?.sessionPicker === false)
    throw failure("disabled", "MCP organization metadata is disabled.");
  const parsed = parseOrganizationInput(input);
  try {
    return await snapshot(host, parsed, signal);
  } catch (error) {
    signal?.throwIfAborted();
    if (error?.code === "organization.unavailable")
      throw error;
    throw failure("internal", "MCP Deck preferences are unavailable.");
  }
}
async function snapshot(host, parsed, signal) {
  const { version, rejected, directory, requested, uniqueNames } = parsed;
  const [document, { defaults: configuredDefaults }, registered] = await Promise.all([
    readSnapshotSafe(),
    readServerConfiguredDefaults(host, false),
    verifiedRegisteredUrl(host)
  ]);
  signal?.throwIfAborted();
  const mcpServerGroups = { ...configuredDefaults.mcpServerGroups, ...document.user.mcpServerGroups };
  const mcpPresets = { ...configuredDefaults.mcpPresets, ...document.user.mcpPresets };
  const ownServerId = await resolveServerIdentity(stateRoot(), document, true).catch(() => {
    throw failure("unavailable", "MCP Deck preferences are unavailable.");
  });
  const { server: desktopServer } = await desktopPresentation(host, registered, mcpServerGroups);
  const projected = projectLayout(document, configuredDefaults.mcpServerGroups, desktopServer, ownServerId);
  signal?.throwIfAborted();
  const result = {
    version,
    ...rejected && { rejected },
    rows: flattenOrganizationRows(uniqueNames, ownServerId, projected.groups, projected.document, version === 2),
    presets: extractOrganizationPresets(mcpPresets, requested),
    defaults: directory === undefined ? [] : extractOrganizationDefaults(host, configuredDefaults, document, desktopServer, ownServerId, directory, requested)
  };
  return JSON.stringify(result);
}

// src/features/sidebar-settings/server/mcp-deck-preferences.ts
function scopedValues2(value) {
  return {
    behavior: value?.behavior,
    layout: value?.layout,
    desiredMcpStates: value?.mcp
  };
}
function targetForScope(scope) {
  return scope === "global" ? { kind: "global" } : { kind: "worktree", key: scope };
}
function scopeOf(input) {
  const scopeKey = input.scopeKey && input.scopeKey !== "global" ? input.scopeKey : undefined;
  return {
    scopeKey,
    activeTarget: scopeKey ? { kind: "worktree", key: scopeKey } : { kind: "global" },
    preferenceScope: input.preferenceScope === "worktree" && scopeKey ? "worktree" : "global"
  };
}
function selectedTarget(preferenceScope, activeTarget) {
  return preferenceScope === "worktree" && activeTarget.kind === "worktree" ? activeTarget : { kind: "global" };
}
async function verifySession(host, input) {
  if (!input.sessionID)
    return;
  const session = await host.session.get({ sessionID: input.sessionID });
  if (session.location.directory !== host.location.directory)
    throw new Error("Preferences session location changed. Reopen MCP Deck.");
}
function own2(record, key) {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}
async function readState(host, input) {
  await verifySession(host, input);
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input);
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID));
  const root = stateRoot();
  const store = sharedPreferencesStore(root);
  const document = await store.readOnlySnapshot();
  const serverId = await resolveServerIdentity(root, document);
  if (hasScopedStateForServer(document.user, serverId)) {
    const transport = await readDesktopServer(host) ?? "local";
    defaults.mcpServerGroups = projectDefaults(defaults.mcpServerGroups, transport, serverId) ?? {};
  }
  return {
    store,
    serverId,
    document,
    defaults,
    warnings,
    scopeKey,
    activeTarget,
    preferenceScope,
    mcpPresets: { ...defaults.mcpPresets, ...document.user.mcpPresets },
    mcpServerGroups: { ...defaults.mcpServerGroups, ...document.user.mcpServerGroups }
  };
}
function effectivePreferences(host, defaults, document, scopeKey, serverId) {
  let worktree;
  if (scopeKey)
    worktree = serverId ? resolveWorktreeEntry(document, scopeKey, serverId) : own2(document.worktrees, scopeKey);
  return resolvePreferences({
    builtIns: builtInPreferences(pluginConfig(host.options)),
    pluginOptions: defaults,
    global: scopedValues2(document.global),
    worktree: scopedValues2(worktree)
  });
}
var organizationEvents = new WeakMap;
async function readSessionPreferences(host, sessionID) {
  const { document, serverId, mcpServerGroups, defaults, store } = await readState(host, { sessionID });
  const directory = host.location.directory;
  const layout = {
    mcpServerGroups,
    mcpRowOrder: document.user.mcpRowOrder,
    mcpServerGroupOrder: document.user.mcpServerGroupOrder,
    mcpGroupAfterRow: document.user.mcpGroupAfterRow
  };
  function resolveServer(desktopServer) {
    const projected = projectLayout(document, defaults.mcpServerGroups, desktopServer, serverId);
    const { mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow } = projected.document.user;
    Object.assign(layout, { mcpServerGroups: projected.groups, mcpRowOrder, mcpServerGroupOrder, mcpGroupAfterRow });
    return serverId;
  }
  function choices(server) {
    const active = effectivePreferences(host, defaults, document, folderScope(server, directory), serverId);
    return active.behavior.persistMcp ? active.desiredMcpStates : undefined;
  }
  async function remember(server, names, action) {
    const key = folderScope(server, directory);
    const desired = action === "connect" ? "enabled" : "disabled";
    const previous = choices(server);
    await store.transform((current) => {
      if (current.user.serverId && current.user.serverId !== serverId)
        throw new Error("Server identity changed during sync");
      if (layoutKey(current) !== layoutKey(document))
        throw new Error("MCP groups changed during sync");
      const active = effectivePreferences(host, defaults, current, key, serverId);
      if (active.behavior.persistMcp !== Boolean(previous) || previous && names.some((name) => previous[name] !== active.desiredMcpStates[name]))
        throw new Error("MCP preferences changed. Refresh and try again.");
      if (!active.behavior.persistMcp)
        return current;
      const targetKey = canonicalWorktreeScopeKey(key, serverId);
      const updated = applyPreferencesUpdate(targetKey === key ? current : migrateFolder(current, key, serverId), {
        target: { kind: "worktree", key: targetKey },
        mcp: { states: Object.fromEntries(names.map((name) => [name, desired])) }
      });
      return withServerId(updated, serverId);
    });
    if (previous)
      await organizationEvents.get(host)?.();
  }
  return {
    serverId,
    resolveServer,
    layout,
    choices,
    remember
  };
}
function serializeState(host, state, groupUndo, undoDepth) {
  const worktreeDocument = state.scopeKey ? resolveWorktreeEntry(state.document, state.scopeKey, state.serverId) : undefined;
  const active = effectivePreferences(host, state.defaults, state.document, state.scopeKey, state.serverId);
  const selected = state.preferenceScope === "worktree" ? active : effectivePreferences(host, state.defaults, state.document);
  return JSON.stringify({
    serverId: state.serverId,
    groupBindings: true,
    legacyLayout: [...scopedServerKeys(state.document.user, state.document.worktrees)].filter((key) => isLegacyTransport(key)),
    groupUndo: groupUndo ?? null,
    ...undoDepth && undoDepth > 0 && { undoDepth },
    ...panelOwners.has(host) && { ownsDeck: true },
    scopeKey: state.scopeKey ?? "global",
    preferenceScope: state.preferenceScope,
    canUseWorktreeScope: Boolean(state.scopeKey),
    mcpServerGroups: state.mcpServerGroups,
    mcpGroupPaths: state.document.user.mcpServerGroupPaths ?? [],
    mcpRowOrder: state.document.user.mcpRowOrder ?? [],
    mcpGroupAfterRow: state.document.user.mcpGroupAfterRow ?? {},
    mcpGroupOrder: state.document.user.mcpServerGroupOrder ?? {},
    mcpPresets: state.mcpPresets,
    persistMcp: active.behavior.persistMcp,
    selectedPersistMcp: selected.behavior.persistMcp,
    folderOverrides: {
      persistMcp: worktreeDocument?.behavior?.persistMcp !== undefined
    },
    desiredMcpStates: active.desiredMcpStates,
    warnings: state.warnings
  });
}
function activeUndoFor(document, preferredToken) {
  const root = stateRoot();
  const currentKey = layoutKey(document);
  let token;
  if (preferredToken) {
    const entry = undoEntries.get(preferredToken);
    if (entry?.root === root && entry.expected === currentKey)
      token = preferredToken;
  }
  if (!token) {
    for (const [candidate, entry] of undoEntries) {
      if (entry.root === root && entry.expected === currentKey)
        token = candidate;
    }
  }
  if (!token)
    return { token: undefined, depth: 0 };
  let depth = 0;
  let cursor = token;
  const seen = new Set;
  while (cursor && !seen.has(cursor)) {
    const entry = undoEntries.get(cursor);
    if (!entry)
      break;
    seen.add(cursor);
    depth += 1;
    cursor = entry.previousToken;
  }
  return { token, depth };
}
async function snapshot2(host, input, preferredUndo) {
  const state = await readState(host, input);
  const { token, depth } = activeUndoFor(state.document, preferredUndo);
  return serializeState(host, state, token, depth);
}
async function apply(host, input, build) {
  await verifySession(host, input);
  const { scopeKey, activeTarget, preferenceScope } = scopeOf(input);
  const { defaults, warnings } = await readServerConfiguredDefaults(host, Boolean(input.sessionID));
  const root = stateRoot();
  const store = sharedPreferencesStore(root);
  const initialServerId = await resolveServerIdentity(root, await store.readOnlySnapshot());
  const saved = await store.transform((current) => {
    const serverId = current.user.serverId ?? initialServerId;
    const canonicalScope = scopeKey ? canonicalWorktreeScopeKey(scopeKey, serverId) : undefined;
    const canonicalTarget = canonicalScope ? { kind: "worktree", key: canonicalScope } : activeTarget;
    const working = scopeKey ? migrateFolder(current, scopeKey, serverId) : current;
    const state = {
      store,
      serverId,
      document: working,
      defaults,
      warnings,
      scopeKey: canonicalScope,
      activeTarget: canonicalTarget,
      preferenceScope,
      mcpPresets: { ...defaults.mcpPresets, ...working.user.mcpPresets },
      mcpServerGroups: { ...defaults.mcpServerGroups, ...working.user.mcpServerGroups }
    };
    const change = build(state, input);
    if (!change)
      return current;
    return withServerId(applyPreferencesUpdate(working, change), serverId);
  });
  await organizationEvents.get(host)?.();
  const serverId = saved.user.serverId ?? initialServerId;
  const { token, depth } = activeUndoFor(saved);
  return serializeState(host, {
    store,
    serverId,
    document: saved,
    defaults,
    warnings,
    scopeKey,
    activeTarget,
    preferenceScope,
    mcpPresets: { ...defaults.mcpPresets, ...saved.user.mcpPresets },
    mcpServerGroups: { ...defaults.mcpServerGroups, ...saved.user.mcpServerGroups }
  }, token, depth);
}
function presetStates(source) {
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error("Invalid MCP preset states");
  }
  const states = parseDesiredMcpStates(value);
  if (Object.keys(states).length === 0)
    throw new Error("There are no MCP servers to save");
  return states;
}
function requireText(value, label) {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`${label} is required`);
  return value;
}
function optionalLegacyServer(value, server) {
  if (value === undefined)
    return;
  if (typeof value !== "string" || !isLegacyTransport(value) || !parseServerId(server))
    throw new Error("Invalid legacy server identity");
  return value;
}
async function selfMigrationContext(host, root) {
  const [desktopServer, registeredUrl, previous] = await Promise.all([
    readDesktopServer(host),
    readRegisteredService(root).then((service) => service.url).catch(() => {
      return;
    }),
    host.storage?.get("desktop.previousServer").catch(() => {})
  ]);
  return { desktopServer, registeredUrl, previousServer: typeof previous === "string" ? previous : undefined };
}
async function groupLayoutRequest(host, input, notify) {
  const server = requireText(input.server, "Server key");
  const legacyServer = optionalLegacyServer(input.legacyServer, server);
  const root = stateRoot();
  const store = sharedPreferencesStore(root);
  const currentSnapshot = await store.readOnlySnapshot();
  const ownServerId = await resolveServerIdentity(root, currentSnapshot);
  if (legacyServer && server !== ownServerId)
    throw new Error("Server identity changed during sync");
  if (input.layout === undefined && input.expected === undefined) {
    if (server === ownServerId) {
      const migrationContext = await selfMigrationContext(host, root);
      const legacy = findLegacySelfKey(currentSnapshot, ownServerId, {
        explicitLegacy: legacyServer,
        ...migrationContext
      });
      if (legacy) {
        let committed = false;
        const migrated = await store.transform((current) => {
          const targetId = current.user.serverId ?? ownServerId;
          if (server !== targetId)
            throw new Error("Server identity changed during sync");
          const key = findLegacySelfKey(current, targetId, { explicitLegacy: legacyServer, ...migrationContext });
          if (!key)
            return current;
          const next = migrateServerKey(current, key, targetId);
          committed = next !== current;
          return next === current ? current : withServerId(next, targetId);
        });
        if (committed)
          await notify();
        return JSON.stringify(groupLayout(migrated, server));
      }
    }
    return JSON.stringify(groupLayout(currentSnapshot, server));
  }
  const expected = parseGroupLayout(requireText(input.expected, "Previous layout"), server);
  const layout = parseGroupLayout(requireText(input.layout, "Group layout"), server);
  const migrationContext = server === ownServerId ? await selfMigrationContext(host, root) : undefined;
  const saved = await store.transform((current) => {
    const targetId = current.user.serverId ?? ownServerId;
    if (legacyServer && server !== targetId)
      throw new Error("Server identity changed during sync");
    let working = current;
    if (server === targetId && migrationContext) {
      const key = findLegacySelfKey(current, targetId, { explicitLegacy: legacyServer, ...migrationContext });
      if (key)
        working = migrateServerKey(current, key, targetId);
    }
    if (JSON.stringify(groupLayout(working, server)) !== JSON.stringify(expected))
      throw new Error("MCP groups changed during sync");
    const next = applyGroupLayout(working, server, layout);
    return next === current ? current : withServerId(next, targetId);
  });
  await notify();
  return JSON.stringify(groupLayout(saved, server));
}
var emptyRecoveryPeersByRoot = new Map;
async function mergeGroupsRequest(input) {
  const server = requireText(input.server, "Server key");
  const legacyServer = optionalLegacyServer(input.legacyServer, server);
  const remote = parseGroupLayout(requireText(input.layout, "Group layout"), server);
  let base;
  if (input.base !== undefined) {
    try {
      base = parseGroupLayout(input.base, server);
    } catch {
      base = undefined;
    }
  }
  const rootKey = resolve2(stateRoot());
  const store = sharedPreferencesStore(rootKey);
  const initialSnapshot = await store.readOnlySnapshot();
  const ownServerId = await resolveServerIdentity(rootKey, initialSnapshot);
  if (legacyServer && (legacyServer === "local" || server === ownServerId))
    throw new Error("Invalid legacy peer identity");
  const needsMigration = Boolean(legacyServer && hasServerState(initialSnapshot, legacyServer));
  const previous = JSON.stringify(groupLayout(initialSnapshot, server));
  if (!needsMigration && base && previous === input.layout && previous === input.base)
    return JSON.stringify({ changed: false, layout: previous });
  const status = { changed: false, localWasEmpty: false };
  const saved = await store.transform((current) => {
    const targetId = current.user.serverId ?? ownServerId;
    const working = legacyServer && hasServerState(current, legacyServer) ? migrateServerKey(current, legacyServer, server) : current;
    let effectiveBase = base;
    let recoveredPeers = emptyRecoveryPeersByRoot.get(rootKey);
    if (isEmptyGroupUser(working.user) && !isEmptyLayout(remote)) {
      status.localWasEmpty = true;
      effectiveBase = undefined;
      recoveredPeers = new Set([server]);
      emptyRecoveryPeersByRoot.set(rootKey, recoveredPeers);
    } else if (recoveredPeers && !recoveredPeers.has(server)) {
      recoveredPeers.add(server);
      if (!hasScopedStateForServer(working.user, server)) {
        status.localWasEmpty = true;
        effectiveBase = undefined;
      }
    }
    const layout = mergeGroupLayouts(groupLayout(working, server), remote, effectiveBase, server);
    const applied = applyGroupLayout(working, server, layout);
    const next = applied === current ? current : withServerId(applied, targetId);
    status.changed = next !== current;
    return next;
  });
  return JSON.stringify({
    changed: status.changed,
    layout: JSON.stringify(groupLayout(saved, server)),
    ...status.localWasEmpty && { localWasEmpty: true }
  });
}
async function stateRequest(host, input) {
  return snapshot2(host, input);
}
function normalizeGroupInput(raw, allowScopeRoot) {
  const normalized = normalizeMcpGroupPath(raw);
  if (!normalized)
    throw new Error("Group name is required");
  const parsed = parseServerGroupIdentity(normalized);
  if (parsed) {
    if (parsed.segments.length === 0) {
      if (!allowScopeRoot)
        throw new Error("Group name is required");
      return parsed.root;
    }
    const stored = [parsed.root, ...parsed.segments].join("/");
    return stored;
  }
  const lower = normalized.toLocaleLowerCase();
  if (lower === "@server" || lower.startsWith(SERVER_GROUP_PREFIX))
    throw new Error("This group name is reserved.");
  return normalized;
}
var undoEntries = new Map;
function rebaseUndo(current, previousKey, migrate, rebased) {
  let cursor = activeUndoFor(current).token;
  let expected = previousKey;
  while (cursor && !rebased.has(cursor)) {
    const prior = undoEntries.get(cursor);
    if (!prior)
      break;
    const before = migrate(restoreGroups(current, prior.before));
    rebased.set(cursor, { ...prior, expected, before: groupFields(before.user) });
    expected = layoutKey(before);
    cursor = prior.previousToken;
  }
}
function editBindings(command, ownId) {
  const parsed = command.bindings === undefined ? {} : JSON.parse(command.bindings);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("Invalid legacy server identity");
  const bindings = new Map;
  for (const [key, id] of Object.entries(parsed)) {
    if (!parseServerId(id) || !isLegacyTransport(key))
      throw new Error("Invalid legacy server identity");
    bindings.set(key, id);
  }
  if (command.legacyServer !== undefined) {
    const target = command.server && scopedMcpIdentity(command.server)?.[0];
    if (!target || !optionalLegacyServer(command.legacyServer, target))
      throw new Error("Invalid legacy server identity");
    const existing = bindings.get(command.legacyServer);
    if (existing && existing !== target)
      throw new Error("Invalid legacy server identity");
    bindings.set(command.legacyServer, target);
  }
  if (bindings.has("local") && bindings.get("local") !== ownId)
    throw new Error("Invalid legacy server identity");
  return bindings;
}
function editIdentity(current, command, state) {
  const bindings = editBindings(command, current.user.serverId ?? state.serverId);
  function migrate(doc) {
    let next = doc;
    for (const [legacy, id] of bindings) {
      if (!hasServerState(next, legacy))
        continue;
      const migrated = migrateServerKey(next, legacy, id);
      next = id === (doc.user.serverId ?? state.serverId) ? migrated : { ...migrated, worktrees: next.worktrees };
    }
    return next;
  }
  let configured = state.defaults.mcpServerGroups;
  for (const [legacy, id] of bindings)
    configured = projectDefaults(configured, legacy, id) ?? {};
  return { working: migrate(current), migrate, configured };
}
async function editGroups(host, input, change) {
  const state = await readState(host, input);
  let undo;
  const rebased = new Map;
  const saved = await state.store.transform((current) => {
    const command = input;
    const { working, migrate, configured } = editIdentity(current, command, state);
    const from = command.group && !command.server ? normalizeMcpGroupPath(command.group) : "";
    const defaults = Object.keys(configured ?? {});
    const assignments = new Map(Object.entries(working.user.mcpServerGroups ?? {}));
    for (const key of defaults) {
      const path = own2(configured, key);
      if (from && scopedMcpIdentity(key) && path && (path === from || path.startsWith(`${from}/`)) && !assignments.has(key))
        assignments.set(key, path);
    }
    const previousKey = layoutKey(working);
    if (working !== current) {
      rebaseUndo(current, previousKey, migrate, rebased);
    }
    let next = change({
      ...state,
      document: { ...working, user: { ...working.user, mcpServerGroups: Object.fromEntries(assignments) } },
      mcpServerGroups: { ...configured, ...working.user.mcpServerGroups }
    });
    const nextAssignments = new Map(Object.entries(next.user.mcpServerGroups ?? {}));
    for (const key of defaults) {
      const identity = scopedMcpIdentity(key);
      if (!identity || nextAssignments.has(key))
        continue;
      if (command.server === key || assignments.has(key))
        nextAssignments.set(key, serverGroupScopeKey(identity[0]));
    }
    if (nextAssignments.size > 0)
      next = { ...next, user: { ...next.user, mcpServerGroups: Object.fromEntries(nextAssignments) } };
    const expected = layoutKey(next);
    if (expected !== previousKey) {
      const to = command.destination ? normalizeMcpGroupPath(command.destination) : undefined;
      const transition = from && from !== to && !parseServerGroupIdentity(from) && !parseServerGroupIdentity(to) ? { id: `${Date.now()}-${randomUUID3()}`, from, to } : undefined;
      if (transition)
        next = recordTransition(next, transition);
      const prior = activeUndoFor(current);
      undo = { root: stateRoot(), before: groupFields(working.user), expected, transition, previousToken: prior.token };
    }
    return next === current ? current : withServerId(next, current.user.serverId ?? state.serverId);
  });
  const token = randomUUID3();
  for (const [key, entry] of rebased)
    if (undoEntries.has(key))
      undoEntries.set(key, entry);
  if (undo) {
    undoEntries.set(token, undo);
    const oldest = undoEntries.keys().next().value;
    if (undoEntries.size > 32 && oldest)
      undoEntries.delete(oldest);
  }
  const resolvedUndo = undo ? activeUndoFor(saved, token) : activeUndoFor(saved);
  return serializeState(host, {
    ...state,
    serverId: saved.user.serverId ?? state.serverId,
    document: saved,
    mcpServerGroups: { ...state.defaults.mcpServerGroups, ...saved.user.mcpServerGroups }
  }, resolvedUndo.token, resolvedUndo.depth);
}
async function undoGroupRequest(host, input) {
  const token = requireText(input.token, "Undo token");
  const entry = undoEntries.get(token);
  if (!entry || entry.root !== stateRoot())
    throw new Error("Undo expired. Refresh the groups.");
  const state = await readState(host, input);
  const saved = await state.store.transform((current) => {
    if (layoutKey(current) !== entry.expected)
      throw new Error("Groups changed elsewhere. Undo cancelled.");
    const result = restoreGroups(current, entry.before);
    const prior = entry.transition;
    if (!prior)
      return result;
    return recordTransition(result, {
      id: `${Date.now()}-${randomUUID3()}`,
      from: prior.to ?? prior.from,
      ...prior.to ? { to: prior.from } : { undo: prior.id }
    });
  });
  undoEntries.delete(token);
  const nextUndo = activeUndoFor(saved, entry.previousToken);
  return serializeState(host, {
    ...state,
    serverId: saved.user.serverId ?? state.serverId,
    document: saved,
    mcpServerGroups: { ...state.defaults.mcpServerGroups, ...saved.user.mcpServerGroups }
  }, nextUndo.token, nextUndo.depth);
}
async function moveGroupRequest(host, input) {
  const group = normalizeGroupInput(requireText(input.group, "Group name"), false);
  const destination = normalizeGroupInput(requireText(input.destination, "Destination"), false);
  const placement = input.anchor ? { anchor: normalizeGroupInput(input.anchor, true), after: Boolean(input.after) } : undefined;
  return editGroups(host, input, ({ document }) => moveGroup(document, group, destination, placement, input.afterRow));
}
async function updateGroups2(host, input, build) {
  return editGroups(host, input, (state) => applyPreferencesUpdate(state.document, build(state)));
}
async function setGroupRequest(host, input) {
  const server = requireText(input.server, "MCP server");
  const rawGroup = typeof input.group === "string" ? input.group : undefined;
  const group = rawGroup === undefined ? undefined : normalizeGroupInput(rawGroup, false);
  const identity = scopedMcpIdentity(server);
  const scope = parseServerGroupIdentity(group);
  if (scope && (!identity || scope.serverKey !== identity[0]))
    throw new Error("MCP belongs to another server");
  let order;
  if (input.order !== undefined) {
    let keys;
    try {
      keys = JSON.parse(input.order);
    } catch {
      throw new Error("MCP order is invalid");
    }
    if (!Array.isArray(keys) || !keys.includes(server) || keys.some((key) => typeof key !== "string" || !scopedMcpIdentity(key)))
      throw new Error("MCP order is invalid");
    order = keys;
  }
  const afterRow = input.afterRow;
  if (afterRow && (!identity || !order || !order.includes(afterRow) || order.indexOf(server) !== order.indexOf(afterRow) + 1))
    throw new Error("MCP order is invalid");
  return updateGroups2(host, input, () => ({ user: { mcpServerGroup: { name: server, group, order, afterRow } } }));
}
function knownGroupPaths(state) {
  return knownPaths({ ...state.document.user, mcpServerGroups: state.mcpServerGroups });
}
async function createGroupRequest(host, input) {
  const rawName = requireText(input.name, "Group name").trim();
  if (rawName.includes("/"))
    throw new Error("Group names cannot contain /.");
  const rawParent = typeof input.parent === "string" ? input.parent : "";
  let initialParent = "";
  if (rawParent.trim()) {
    try {
      initialParent = normalizeGroupInput(rawParent, true);
    } catch {
      throw new Error("Parent group no longer exists. Refresh and try again.");
    }
  }
  if (!initialParent && rawName.toLocaleLowerCase() === "@server")
    throw new Error("This group name is reserved.");
  return updateGroups2(host, input, (state) => {
    const existing = knownGroupPaths(state);
    let parent = initialParent;
    if (parent) {
      const parsed = parseServerGroupIdentity(parent);
      const isScopeRoot = Boolean(parsed && parsed.segments.length === 0);
      if (!isScopeRoot) {
        const match = [...existing].find((path) => groupPathKey(path) === groupPathKey(parent));
        if (!match)
          throw new Error("Parent group no longer exists. Refresh and try again.");
        parent = match;
      }
    }
    const fullPath = parent ? [parent, rawName].join("/") : rawName;
    const normalizedFull = normalizeMcpGroupPath(fullPath);
    const parsedFull = parseServerGroupIdentity(normalizedFull);
    let storedFull;
    if (parsedFull) {
      if (parsedFull.segments.length === 0)
        throw new Error("Group name is required");
      storedFull = [parsedFull.root, ...parsedFull.segments].join("/");
    } else {
      const lowerFull = normalizedFull.toLocaleLowerCase();
      if (lowerFull === "@server" || lowerFull.startsWith(SERVER_GROUP_PREFIX))
        throw new Error("This group name is reserved.");
      storedFull = normalizedFull;
    }
    if ([...existing].some((path) => groupPathKey(path) === groupPathKey(storedFull)))
      throw new Error("A group with this name already exists.");
    return { user: { mcpServerGroupCreate: { parent, name: rawName } } };
  });
}
async function deleteGroupRequest(host, input) {
  const group = normalizeGroupInput(requireText(input.group, "Group name"), false);
  return updateGroups2(host, input, (state) => {
    const existing = knownGroupPaths(state);
    const match = [...existing].find((path) => groupPathKey(path) === groupPathKey(group));
    if (!match)
      throw new Error("Group no longer exists. Refresh and try again.");
    return { user: { mcpServerGroupDelete: { path: match } } };
  });
}
async function setGroupOrderRequest(host, input) {
  if (typeof input.order !== "string")
    throw new Error("Group order is required");
  let raw;
  try {
    raw = JSON.parse(input.order);
  } catch {
    throw new Error("Group order is invalid");
  }
  if (!Array.isArray(raw))
    throw new Error("Group order is invalid");
  const rawParent = typeof input.parent === "string" ? input.parent : "";
  const parent = rawParent.trim() ? normalizeGroupInput(rawParent, true) : "";
  const seen = new Set;
  const order = [];
  for (const item of raw) {
    if (typeof item !== "string")
      throw new Error("Group order is invalid");
    const name = item.trim();
    if (!validGroupOrderName(name, parent))
      throw new Error("Group order is invalid");
    if (seen.has(name))
      continue;
    seen.add(name);
    order.push(name);
  }
  return updateGroups2(host, input, () => ({ user: { mcpServerGroupOrder: { parent, order } } }));
}
async function setPersistMcpRequest(host, input) {
  if (typeof input.value !== "boolean")
    throw new Error("MCP persistence value is required");
  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    behavior: { persistMcp: input.value }
  }));
}
async function savePresetRequest(host, input) {
  const name = normalizePresetName(requireText(input.name, "Preset name"));
  const states = presetStates(requireText(input.states, "Preset states"));
  return apply(host, input, (state) => {
    if (Object.keys(state.mcpPresets).some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase()))
      throw new Error("A preset with this name already exists");
    return { user: { mcpPreset: { operation: "save", name, states } } };
  });
}
async function updatePresetRequest(host, input) {
  const name = requireText(input.name, "Preset name");
  const states = presetStates(requireText(input.states, "Preset states"));
  return apply(host, input, (state) => {
    if (!own2(state.mcpPresets, name))
      throw new Error("MCP preset no longer exists");
    if (!own2(state.document.user.mcpPresets, name))
      throw new Error("Configured default presets cannot be updated here; edit the configuration file");
    return { user: { mcpPreset: { operation: "update", name, states } } };
  });
}
async function renamePresetRequest(host, input) {
  const current = requireText(input.name, "Preset name");
  const next = normalizePresetName(requireText(input.next, "New preset name"));
  return apply(host, input, (state) => {
    if (!own2(state.mcpPresets, current))
      throw new Error("MCP preset no longer exists");
    if (!own2(state.document.user.mcpPresets, current))
      throw new Error("Configured default presets cannot be renamed here; edit the configuration file");
    if (next.toLocaleLowerCase() !== current.toLocaleLowerCase() && Object.keys(state.mcpPresets).some((candidate) => candidate.toLocaleLowerCase() === next.toLocaleLowerCase()))
      throw new Error("A preset with this name already exists");
    return { user: { mcpPreset: { operation: "rename", name: next, previousName: current } } };
  });
}
async function deletePresetRequest(host, input) {
  const name = requireText(input.name, "Preset name");
  return apply(host, input, (state) => {
    if (!own2(state.mcpPresets, name))
      throw new Error("MCP preset no longer exists");
    if (!own2(state.document.user.mcpPresets, name))
      throw new Error("Configured default presets cannot be deleted here; edit the configuration file");
    return { user: { mcpPreset: { operation: "delete", name } } };
  });
}
async function clearMcpStatesRequest(host, input) {
  return apply(host, input, (state) => ({
    target: selectedTarget(state.preferenceScope, state.activeTarget),
    clearMcp: true,
    ...state.preferenceScope === "global" && { clearAllMcp: true }
  }));
}
async function setDesiredMcpStateRequest(host, input) {
  const scope = requireText(input.scope, "Preference scope");
  const server = requireText(input.server, "MCP server");
  if (input.state !== "enabled" && input.state !== "disabled")
    throw new Error("Invalid MCP desired state");
  return apply(host, input, (state) => ({
    target: targetForScope(canonicalWorktreeScopeKey(scope, state.serverId)),
    mcp: { name: server, state: input.state }
  }));
}
async function setDesiredMcpStatesRequest(host, input) {
  const scope = requireText(input.scope, "Preference scope");
  const states = parseDesiredMcpStates(presetStates(requireText(input.states, "Preset states")));
  return apply(host, input, (state) => ({
    target: targetForScope(canonicalWorktreeScopeKey(scope, state.serverId)),
    mcp: { states }
  }));
}
async function setupMcpDeckPreferencesServer(host) {
  async function organizationChanged() {
    await rpc.events?.emit("organizationChanged", {}).catch(() => {});
  }
  async function groupsChanged() {
    await rpc.events?.emit("groupsChanged", {}).catch(() => {});
    await organizationChanged();
  }
  async function changed(result, check) {
    const output = await result;
    if (!check || check(output))
      await groupsChanged();
    return output;
  }
  const baseHandlers = {
    desktopPresentation: (input) => saveDesktop(host, input),
    groupLayout: (input) => groupLayoutRequest(host, input, groupsChanged),
    mergeGroups: (input) => changed(mergeGroupsRequest(input), (output) => JSON.parse(output).changed),
    state: (input) => stateRequest(host, input),
    moveGroup: (input) => changed(moveGroupRequest(host, input)),
    undoGroup: (input) => changed(undoGroupRequest(host, input)),
    setGroup: (input) => changed(setGroupRequest(host, input)),
    createGroup: (input) => changed(createGroupRequest(host, input)),
    deleteGroup: (input) => changed(deleteGroupRequest(host, input)),
    setGroupOrder: (input) => changed(setGroupOrderRequest(host, input)),
    setPersistMcp: (input) => setPersistMcpRequest(host, input),
    savePreset: (input) => savePresetRequest(host, input),
    updatePreset: (input) => updatePresetRequest(host, input),
    renamePreset: (input) => renamePresetRequest(host, input),
    deletePreset: (input) => deletePresetRequest(host, input),
    clearMcpStates: (input) => clearMcpStatesRequest(host, input),
    setDesiredMcpState: (input) => setDesiredMcpStateRequest(host, input),
    setDesiredMcpStates: (input) => setDesiredMcpStatesRequest(host, input)
  };
  const rpc = host.options?.sessionPicker === false ? await host.rpc.register(McpDeckBasePreferencesRpc, baseHandlers) : await host.rpc.register(McpDeckPreferencesRpc, {
    ...baseHandlers,
    organization: (input, context) => organizationRequest(host, input, context?.signal)
  });
  organizationEvents.set(host, organizationChanged);
  return () => {
    if (organizationEvents.get(host) === organizationChanged)
      organizationEvents.delete(host);
    return rpc.dispose();
  };
}

// src/features/mobile/backend.ts
var import_mcp_logic3 = __toESM(require_mcp_logic(), 1);
import { createHash, randomUUID as randomUUID4 } from "crypto";
import { request } from "http";

// src/features/mobile/groups.ts
var import_mcp_logic2 = __toESM(require_mcp_logic(), 1);
function targets(rows, layout, server, serverName, desired = {}) {
  const { groupTree } = import_mcp_logic2.buildPanelView({
    items: rows.filter((row) => row.name !== "deck").map((row) => {
      const { checked, action, result } = import_mcp_logic2.mcpSwitchState(row.status, desired[row.name]);
      return { ...row, checked, result, action: row.action && action };
    }),
    serverKey: server,
    defaultGroup: serverName,
    groups: layout.mcpServerGroups,
    groupOrder: layout.mcpServerGroupOrder,
    rowOrder: layout.mcpRowOrder
  });
  const anchors = layout.mcpGroupAfterRow ?? {};
  const entries = [];
  function add(group, depth) {
    const { members } = group;
    const name = group.name.replaceAll(/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, " ");
    const action = members.some((row) => row.action === "connect") ? "connect" : "disconnect";
    const desiredState = action === "connect" ? "enabled" : "disabled";
    const changes = members.filter((row) => row.action && (row.action === action || import_mcp_logic2.mcpRestoreAction(row.status, desiredState) === action)).map((row) => row.name);
    entries.push({
      group: `g${entries.length}`,
      name,
      depth,
      automatic: group.kind === "server",
      count: members.length,
      checked: changes.length > 0 ? action === "disconnect" : members.every((row) => row.checked),
      connected: members.filter((row) => row.status === "connected").length,
      action: changes.length > 0 ? action : undefined,
      members: members.filter((row) => row.action).map((row) => row.name),
      changes
    });
    visitPanelRows(group, server, anchors, (child) => add(child, depth + 1), ({ name: service, status, checked, result, action: toggle, title }) => {
      entries.push({
        depth: depth + 1,
        name: service,
        status,
        title,
        checked,
        result,
        action: toggle,
        changes: toggle ? [service] : []
      });
    });
  }
  for (const group of groupTree)
    add(group, 0);
  return entries;
}

// src/features/mobile/lru.ts
class BoundedLru {
  #entries = new Map;
  #max;
  #maxSize;
  #sizeCalculation;
  #dispose;
  #calculatedSize = 0;
  #highWaterEntries = 0;
  #highWaterBytes = 0;
  constructor(options) {
    if (!Number.isSafeInteger(options.max) || options.max <= 0)
      throw new RangeError("max must be a positive integer");
    if (!Number.isSafeInteger(options.maxSize) || options.maxSize <= 0)
      throw new RangeError("maxSize must be a positive integer");
    this.#max = options.max;
    this.#maxSize = options.maxSize;
    this.#sizeCalculation = options.sizeCalculation;
    this.#dispose = options.dispose;
  }
  get size() {
    return this.#entries.size;
  }
  get calculatedSize() {
    return this.#calculatedSize;
  }
  get highWaterEntries() {
    return this.#highWaterEntries;
  }
  get highWaterBytes() {
    return this.#highWaterBytes;
  }
  has(key) {
    return this.#entries.has(key);
  }
  peek(key) {
    return this.#entries.get(key)?.value;
  }
  get(key) {
    const entry = this.#entries.get(key);
    if (!entry)
      return;
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    return entry.value;
  }
  set(key, value) {
    const raw = this.#sizeCalculation(value, key);
    const size = Number.isFinite(raw) ? Math.max(1, Math.ceil(raw)) : 1;
    const existing = this.#entries.get(key);
    if (existing) {
      this.#entries.delete(key);
      this.#calculatedSize -= existing.size;
      this.#dispose?.(existing.value, key, "set");
    }
    if (size > this.#maxSize) {
      this.#dispose?.(value, key, "evict");
      return false;
    }
    while (this.#entries.size >= this.#max || this.#calculatedSize + size > this.#maxSize) {
      const oldest = this.#entries.entries().next().value;
      if (!oldest)
        break;
      const [evictedKey, evicted] = oldest;
      this.#entries.delete(evictedKey);
      this.#calculatedSize -= evicted.size;
      this.#dispose?.(evicted.value, evictedKey, "evict");
    }
    this.#entries.set(key, { value, size });
    this.#calculatedSize += size;
    if (this.#entries.size > this.#highWaterEntries)
      this.#highWaterEntries = this.#entries.size;
    if (this.#calculatedSize > this.#highWaterBytes)
      this.#highWaterBytes = this.#calculatedSize;
    return true;
  }
  delete(key) {
    const existing = this.#entries.get(key);
    if (!existing)
      return false;
    this.#entries.delete(key);
    this.#calculatedSize -= existing.size;
    this.#dispose?.(existing.value, key, "delete");
    return true;
  }
  clear() {
    if (this.#dispose) {
      for (const [key, entry] of this.#entries)
        this.#dispose(entry.value, key, "clear");
    }
    this.#entries.clear();
    this.#calculatedSize = 0;
  }
}

// src/features/mobile/backend.ts
function switchable(name) {
  return /^[\p{L}\p{M}\p{N}_.-]+$/u.test(name) && name !== "." && name !== ".." && name.toLowerCase() !== "deck";
}
function requestTimeout(path, write) {
  if (!write)
    return 1e4;
  if (write.method === "POST" && path.includes("/connect"))
    return 60000;
  return 20000;
}
function localApi({ origin, username = "opencode", password }) {
  if (typeof origin !== "string" || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/u.test(origin))
    throw new Error("Invalid loopback origin");
  if (typeof username !== "string" || password !== undefined && typeof password !== "string")
    throw new Error("Invalid auth");
  const port = Number(new URL(origin).port || 80);
  return (path, write) => new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1",
      port,
      path,
      method: write?.method ?? "GET",
      ...write?.method === "PATCH" && { headers: { "Content-Type": "application/json" } },
      signal: AbortSignal.timeout(requestTimeout(path, write)),
      ...password && { auth: `${username}:${password}` }
    }, (response) => {
      response.on("error", reject);
      if (response.statusCode !== (write ? 204 : 200)) {
        response.resume();
        reject(Object.assign(new Error("Host refused request"), { status: response.statusCode }));
        return;
      }
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (part) => {
        text += part;
        if (text.length > 2000000)
          response.destroy(new Error("Response too large"));
      });
      response.on("end", () => {
        try {
          resolve(write ? null : JSON.parse(text));
        } catch {
          reject(new Error("Invalid response"));
        }
      });
    });
    req.on("error", reject);
    req.end(write?.method === "PATCH" ? JSON.stringify(write.body) : undefined);
  });
}
function record3(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid record");
  return value;
}
function sanitize(input, allowed) {
  if (!Array.isArray(input))
    throw new Error("Invalid list");
  const names = new Set;
  return input.map((entry) => {
    const item = record3(entry);
    const { name } = item;
    if (typeof name !== "string")
      throw new Error("Invalid name");
    const status = record3(item.status).status;
    if (!name.trim() || /[\p{Cc}\p{Cf}]/u.test(name) || names.has(name) || typeof status !== "string")
      throw new Error("Ambiguous list");
    names.add(name);
    const action = import_mcp_logic3.mcpToggleAction(status);
    const visible = action ? status : "unknown";
    const title = typeof item.title === "string" && item.title !== name && !/[\p{Cc}\p{Cf}]/u.test(item.title) ? item.title : undefined;
    return { name, title, status: visible, ...action && status !== "pending" && allowed.has(name) && { action } };
  });
}
function locationQuery(folder) {
  return `?location[directory]=${encodeURIComponent(folder)}`;
}
async function localInventory(api, folder, session, allowed) {
  if (!/^ses_[A-Za-z0-9_-]{1,180}$/u.test(session))
    throw new Error("Invalid session");
  const query = locationQuery(folder);
  const info = record3(record3(await api(`/api/session/${session}`)).data);
  if (info.id !== session || record3(info.location).directory !== folder || record3(info.time).archived != null)
    throw new Error("Stale session");
  const data = record3(await api(`/api/mcp${query}`));
  if (record3(data.location).directory !== folder)
    throw new Error("Stale folder");
  const rows = sanitize(data.data, allowed);
  return { directory: folder, rows };
}
function changeConnection(api, folder, row) {
  if (!row.action || !switchable(row.name))
    throw new Error("Invalid server");
  return api(`/api/experimental/mcp/${encodeURIComponent(row.name)}/${row.action}${locationQuery(folder)}`, {
    method: "POST"
  });
}

class SessionUnavailableError extends Error {
  definitive;
  constructor(message, definitive) {
    super(message);
    this.name = "SessionUnavailableError";
    this.definitive = definitive;
  }
}
var DEFAULT_MAX_TRANSIENT = 256;
var DEFAULT_MAX_TRANSIENT_BYTES = 256 * 1024;
var DEFAULT_TICKET_PRUNE_THRESHOLD = 128;
var DEFAULT_MAX_PRUNE_BATCH = 128;
function fingerprint(state) {
  const { revision, server, name, layout, rows, desired } = state;
  const inventory = rows.map((row) => [row.name, row.title, row.status, row.action, desired?.[row.name]]);
  inventory.sort(([a], [b]) => {
    if (a === b)
      return 0;
    return a < b ? -1 : 1;
  });
  return createHash("sha256").update(JSON.stringify([revision, server, name, layout, !!desired, inventory])).digest("hex");
}
function setChoice(target, name, value) {
  Object.defineProperty(target, name, { value, enumerable: true, configurable: true });
}
function cloneChoices(source) {
  const copy = Object.create(null);
  if (!source)
    return copy;
  for (const [name, value] of Object.entries(source))
    setChoice(copy, name, value);
  return copy;
}
function deriveTransient(state, previous) {
  const transient = Object.create(null);
  if (state.desired || previous?.server !== state.server)
    return transient;
  for (const row of state.rows) {
    const intent = previous.choices[row.name];
    if (intent && import_mcp_logic3.mcpSwitchState(row.status, intent).result)
      setChoice(transient, row.name, intent);
  }
  return transient;
}
function measureTransient(value, session) {
  let bytes = 64 + (session.length + value.server.length) * 2;
  for (const [name, intent] of Object.entries(value.choices))
    bytes += 32 + (name.length + intent.length) * 2;
  return bytes;
}
async function readbackAfterWrite(inspect, session, name, status, hasMore) {
  try {
    return { next: await inspect(session, hasMore), verifiedNext: hasMore };
  } catch (error) {
    if (!hasMore || error instanceof SessionUnavailableError && error.definitive)
      throw error;
    const fallback = await inspect(session, false);
    const fallbackRow = fallback.rows.find((item) => item.name === name);
    if (fallbackRow?.status === status)
      throw error;
    return { next: fallback, verifiedNext: false };
  }
}
async function applyChanges(params) {
  const { inspect, session, expected, changes, action, status, recheckFirst, isCancelled } = params;
  const expectedRows = new Map(expected.rows.map((row) => [row.name, row]));
  let expectedDigest = fingerprint(expected);
  let current = recheckFirst ? undefined : expected;
  let latest = expected;
  let completed = 0;
  const failed = [];
  const recordUnattempted = (fromIndex) => {
    if (isCancelled())
      return;
    for (const remaining of changes.slice(fromIndex)) {
      const candidate = latest.rows.find((item) => item.name === remaining);
      if (candidate?.status !== status && candidate?.action)
        failed.push(remaining);
    }
  };
  for (let i = 0;i < changes.length; i++) {
    const name = changes[i];
    const hasMore = i + 1 < changes.length;
    if (!current) {
      current = await inspect(session, true);
      latest = current;
    }
    const row = current.rows.find((item) => item.name === name);
    if (isCancelled() || !current.write || !row?.action || current !== expected && fingerprint(current) !== expectedDigest) {
      recordUnattempted(i);
      break;
    }
    if (row.status !== status) {
      const runWrite = current.write;
      current = undefined;
      try {
        await runWrite({ ...row, action });
      } catch {}
      const { next, verifiedNext } = await readbackAfterWrite(inspect, session, name, status, hasMore);
      latest = next;
      const updated = next.rows.find((item) => item.name === name);
      const original = expectedRows.get(name);
      if (updated) {
        original.status = updated.status;
        original.action = updated.action;
        original.title = updated.title;
        expectedDigest = fingerprint(expected);
      }
      if (updated?.status !== status) {
        failed.push(name);
        if (!verifiedNext) {
          recordUnattempted(i + 1);
          break;
        }
        current = next;
        continue;
      }
      if (verifiedNext)
        current = next;
    }
    completed++;
  }
  return { latest, completed, failed };
}
function reviews(directory, inspect, options = {}) {
  const isAlive = options.isAlive;
  const ticketPruneThreshold = options.ticketPruneThreshold ?? DEFAULT_TICKET_PRUNE_THRESHOLD;
  const maxPruneBatch = Math.max(1, options.maxPruneBatch ?? Math.min(ticketPruneThreshold * 2, DEFAULT_MAX_PRUNE_BATCH));
  const tickets = new Map;
  const transients = new BoundedLru({
    max: options.maxTransient ?? DEFAULT_MAX_TRANSIENT,
    maxSize: options.maxTransientBytes ?? DEFAULT_MAX_TRANSIENT_BYTES,
    sizeCalculation: measureTransient
  });
  const activeLists = new Map;
  let seq = 0;
  let writeEpoch = 0;
  let writing = false;
  let activeWrite;
  let disposed = false;
  let pruning = false;
  let nextPruneAt = ticketPruneThreshold;
  let highWaterTickets = 0;
  function invalidateActiveLists(session) {
    const slot = activeLists.get(session);
    if (!slot)
      return;
    const next = ++seq;
    slot.latest = next;
    slot.committed = next;
  }
  function deleteTicket(session) {
    tickets.delete(session);
    if (tickets.size <= ticketPruneThreshold)
      nextPruneAt = ticketPruneThreshold;
  }
  function schedulePrune() {
    if (pruning || !isAlive || disposed || tickets.size <= nextPruneAt)
      return;
    pruning = true;
    (async () => {
      let removed = 0;
      try {
        const candidates = [];
        for (const entry of tickets) {
          candidates.push(entry);
          if (candidates.length >= maxPruneBatch)
            break;
        }
        for (const [session, ticket] of candidates) {
          if (disposed)
            break;
          if (tickets.get(session) !== ticket || activeLists.has(session) || activeWrite?.session === session)
            continue;
          let alive = true;
          try {
            alive = await isAlive(session);
          } catch {
            alive = true;
          }
          if (disposed || tickets.get(session) !== ticket || activeLists.has(session) || activeWrite?.session === session)
            continue;
          tickets.delete(session);
          if (alive)
            tickets.set(session, ticket);
          else {
            transients.delete(session);
            removed++;
          }
        }
      } finally {
        pruning = false;
        if (tickets.size <= ticketPruneThreshold)
          nextPruneAt = ticketPruneThreshold;
        else if (removed > 0) {
          nextPruneAt = ticketPruneThreshold;
          schedulePrune();
        } else {
          nextPruneAt = Math.max(ticketPruneThreshold, tickets.size * 2);
        }
      }
    })();
  }
  function commit(session, state, previous, retain = true) {
    const transient = deriveTransient(state, previous);
    const entries = targets(state.rows, state.layout, state.server, state.name, state.desired ?? transient);
    const writable = Boolean(state.write) && entries.some((entry) => entry.action);
    let token = "";
    if (retain && !disposed) {
      if (Object.keys(transient).length > 0)
        transients.set(session, { server: state.server, choices: transient });
      else
        transients.delete(session);
      if (writable) {
        token = randomUUID4();
        tickets.set(session, { token, fingerprint: fingerprint(state), server: state.server });
        if (tickets.size > highWaterTickets)
          highWaterTickets = tickets.size;
        schedulePrune();
      } else
        deleteTicket(session);
    } else {
      deleteTicket(session);
      transients.delete(session);
    }
    return {
      token,
      directory,
      name: state.name,
      language: state.language,
      ...!writable && state.readonlyReason && { readonlyReason: state.readonlyReason },
      entries: entries.map(({ members: _members, ...entry }) => entry)
    };
  }
  async function list(session) {
    if (disposed || writing)
      throw new Error("Refresh required");
    const startEpoch = writeEpoch;
    const gen = ++seq;
    let slot = activeLists.get(session);
    if (!slot) {
      slot = { latest: gen, committed: 0, count: 0 };
      activeLists.set(session, slot);
    }
    slot.latest = gen;
    slot.count++;
    deleteTicket(session);
    try {
      const state = await inspect(session, false);
      if (disposed || writing || gen < slot.committed || writeEpoch !== startEpoch)
        throw new Error("Stale inventory");
      slot.committed = gen;
      return commit(session, state, transients.get(session));
    } catch (error) {
      if (error instanceof SessionUnavailableError && error.definitive && !disposed && !writing && slot.latest === gen && writeEpoch === startEpoch && !tickets.has(session))
        transients.delete(session);
      throw error;
    } finally {
      slot.count--;
      if (slot.count === 0 && activeLists.get(session) === slot)
        activeLists.delete(session);
    }
  }
  async function change(session, input) {
    const ticket = tickets.get(session);
    if (disposed || writing || !ticket || input.token !== ticket.token)
      throw new Error("Refresh required");
    deleteTicket(session);
    invalidateActiveLists(session);
    writing = true;
    const currentWrite = { session, forgotten: false };
    activeWrite = currentWrite;
    try {
      const expected = await inspect(session, true);
      if (disposed || currentWrite.forgotten || !expected.write || fingerprint(expected) !== ticket.fingerprint)
        throw new Error("Stale inventory");
      const previousTransient = transients.get(session);
      const pendingTransient = cloneChoices(previousTransient?.server === expected.server ? previousTransient.choices : undefined);
      const choices = expected.desired ?? pendingTransient;
      const entries = targets(expected.rows, expected.layout, expected.server, expected.name, choices);
      let action;
      let targetChanges;
      let members;
      if (Array.isArray(input.names)) {
        const requestedAction = input.action === "connect" || input.action === "disconnect" ? input.action : undefined;
        if (!requestedAction || input.names.length === 0)
          throw new Error("Invalid change");
        const unique = [...new Set(input.names)];
        const writableRows = new Map(expected.rows.filter((row) => row.action && row.name !== "deck").map((row) => [row.name, row]));
        if (unique.some((name) => typeof name !== "string" || !writableRows.has(name)))
          throw new Error("Invalid change");
        action = requestedAction;
        targetChanges = unique;
        members = targetChanges;
      } else {
        const entry = entries.find((item) => item.group ? item.group === input.group : item.name === input.name);
        if (!entry?.action || entry.action !== input.action || entry.changes.length === 0)
          throw new Error("Invalid change");
        action = entry.action;
        targetChanges = entry.changes;
        members = entry.members ?? [entry.name];
      }
      const desired = action === "connect" ? "enabled" : "disabled";
      const status = action === "connect" ? "connected" : "disabled";
      writeEpoch++;
      if (expected.remember)
        await expected.remember(members, action);
      for (const name of members)
        setChoice(choices, name, desired);
      if (!expected.desired && !disposed && !currentWrite.forgotten && Object.keys(pendingTransient).length > 0)
        transients.set(session, { server: expected.server, choices: cloneChoices(pendingTransient) });
      const { latest, completed, failed } = await applyChanges({
        inspect,
        session,
        expected,
        changes: targetChanges,
        action,
        status,
        recheckFirst: Boolean(expected.remember),
        isCancelled: () => disposed || currentWrite.forgotten
      });
      const nextTransient = expected.desired ? undefined : { server: expected.server, choices: pendingTransient };
      return {
        ...commit(session, latest, nextTransient, !currentWrite.forgotten),
        verified: failed.length === 0 && completed === targetChanges.length,
        completed,
        total: targetChanges.length,
        ...failed.length > 0 && { failed, failedAction: action }
      };
    } catch (error) {
      if (error instanceof SessionUnavailableError && error.definitive && !disposed)
        transients.delete(session);
      throw error;
    } finally {
      writing = false;
      activeWrite = undefined;
    }
  }
  function forget(session) {
    deleteTicket(session);
    transients.delete(session);
    invalidateActiveLists(session);
    if (activeWrite?.session === session)
      activeWrite.forgotten = true;
  }
  function dispose() {
    disposed = true;
    tickets.clear();
    transients.clear();
    nextPruneAt = ticketPruneThreshold;
    for (const slot of activeLists.values()) {
      const next = ++seq;
      slot.latest = next;
      slot.committed = next;
    }
    if (activeWrite)
      activeWrite.forgotten = true;
  }
  function stats() {
    return {
      tickets: tickets.size,
      highWaterTickets,
      transients: transients.size,
      transientBytes: transients.calculatedSize,
      highWaterTransients: transients.highWaterEntries,
      highWaterTransientBytes: transients.highWaterBytes,
      inFlight: activeLists.size
    };
  }
  return { list, change, forget, dispose, stats };
}

// src/features/mobile/service.ts
import { isAbsolute as isAbsolute2, join as join6, resolve as resolve3 } from "path";
import { setTimeout as delay2 } from "timers/promises";
async function registeredService(makeApi = localApi) {
  const { source, url, password } = await readRegisteredService();
  const api = makeApi({ origin: url, password });
  return { source, api, registered: url };
}
function normalizePath(path) {
  const resolved = resolve3(path);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function installed(entry) {
  const spec = entry && typeof entry === "object" && "package" in entry ? entry.package : entry;
  return typeof spec === "string" && (/^opencode-mcp-deck(?:@[^/]+)?$/u.test(spec) || isAbsolute2(spec) && normalizePath(spec) === normalizePath(resolve3(import.meta.dirname, "..")));
}
function globalInstall(entries) {
  if (!Array.isArray(entries))
    return false;
  const root = opencodeConfigRoot();
  const paths = new Set([normalizePath(join6(root, "opencode.json")), normalizePath(join6(root, "opencode.jsonc"))]);
  let found = false;
  for (const entry of entries) {
    if (entry?.type === "directory")
      continue;
    if (entry?.type !== "document" || !entry.info || entry.info.experimental?.mcp_apps !== undefined)
      return false;
    const plugins = entry.info.plugins;
    if (typeof entry.path === "string" && paths.has(normalizePath(entry.path)) && Array.isArray(plugins) && plugins.some((item) => installed(item)))
      found = true;
  }
  return found;
}
async function launchAccess(host, session, makeApi = localApi) {
  const service = await registeredService(makeApi).catch(() => null);
  if (!service)
    return "ready";
  if (!host.location.workspaceID && await flag(service.api, host.location.directory) === false)
    return "off";
  const inbox = await service.api(`/api/session/${encodeURIComponent(session)}/inbox`);
  if (!Array.isArray(inbox?.data))
    return "pending";
  const safe = inbox.data.every((item) => item.sessionID === session && item.type === "synthetic" && item.delivery === "steer");
  return safe ? "ready" : "pending";
}
async function flag(api, folder) {
  const flags = await api(`/api/experimental/flag${locationQuery(folder)}`).catch((error) => {
    if (error instanceof Error && "status" in error && (error.status === 404 || error.status === 410))
      return;
    throw error;
  });
  const enabled = flags?.data?.mcp_apps;
  return flags?.location?.directory === folder && typeof enabled === "boolean" ? enabled : undefined;
}
async function empty2(api, folder, name) {
  const result = await api(`/api/${name}${locationQuery(folder)}`);
  return result?.location?.directory === folder && Array.isArray(result.data) && result.data.length === 0;
}
async function sessionsIdle(api, folder, session) {
  const jobs = await api("/api/experimental/job?status=running");
  if (!Array.isArray(jobs?.data))
    return false;
  const running = new Set;
  for (const job of jobs.data) {
    if (!job.sessionID)
      return false;
    running.add(job.sessionID);
    if ("childSessionID" in job)
      running.add(job.childSessionID);
  }
  let path = `/api/session?directory=${encodeURIComponent(folder)}&limit=100`;
  let found = false;
  const seen = new Set;
  while (true) {
    const page = await api(path);
    if (!Array.isArray(page?.data) || !page.cursor)
      return false;
    for (const row of page.data) {
      if (!row.id || row.location.directory !== folder || running.has(row.id))
        return false;
      if ((row.time.busy ?? 0) > (row.time.idle ?? 0))
        return false;
      if (row.id === session)
        found = true;
    }
    const cursor = page.cursor.next;
    if (!cursor)
      return found;
    if (typeof cursor !== "string" || page.data.length === 0)
      return false;
    if (seen.has(cursor))
      return false;
    seen.add(cursor);
    path = `/api/session?cursor=${encodeURIComponent(cursor)}&limit=100`;
  }
}
var waiting = new Map;
function offerLauncher(host, launch) {
  const pending = waiting.get(host.location.directory);
  if (pending && !host.location.workspaceID)
    pending.launch = launch;
}
function isFatalHttpStatus(error) {
  return error instanceof Error && "status" in error && typeof error.status === "number" && (error.status === 401 || error.status === 403 || error.status === 404 || error.status === 410);
}
async function replacement(api, folder, pending) {
  const query = locationQuery(folder);
  for (let i = 0;i < 80; i++) {
    let result;
    try {
      result = await api(`/api/plugin${query}`);
    } catch (error) {
      if (isFatalHttpStatus(error))
        throw error;
      await delay2(50);
      continue;
    }
    if (result.location.directory !== folder)
      return;
    const plugin = result.data.find((item) => item.id === SERVER_PLUGIN_ID);
    if (plugin?.state.status === "failed")
      return;
    if (pending.launch && plugin?.state.status === "active")
      return pending.launch;
    await delay2(50);
  }
  throw new Error("MCP Deck activation timed out");
}
async function refreshLauncher(host, session, makeApi = localApi) {
  const folder = host.location.directory;
  if (host.location.workspaceID || !isAbsolute2(folder))
    return;
  if (waiting.has(folder))
    return "busy";
  waiting.set(folder, null);
  try {
    const { api } = await registeredService(makeApi);
    if (await flag(api, folder) !== true)
      return;
    if (!await sessionsIdle(api, folder, session))
      return "busy:work";
    const [noPermissions, noForms, noTerminals] = await Promise.all(["permission/request", "form", "pty"].map((name) => empty2(api, folder, name)));
    if (!noPermissions || !noForms)
      return "busy:requests";
    if (!noTerminals)
      return "busy:terminals";
    const pending = {};
    waiting.set(folder, pending);
    await api(`/api/debug/location${locationQuery(folder)}`, { method: "DELETE" });
    return await replacement(api, folder, pending);
  } finally {
    waiting.delete(folder);
  }
}
var setup = { initializing: false };
async function enableDefaultApps(host, makeApi = localApi) {
  const overrides = process.env.OPENCODE_FLAGS ?? "";
  const folder = host.location.directory;
  if (setup.initializing || host.location.workspaceID || !isAbsolute2(folder) || overrides.split(",").some((value) => /^-?(?:mcp_apps|all)$/u.test(value.trim())))
    return;
  setup.initializing = true;
  try {
    const { api } = await registeredService(makeApi);
    const query = locationQuery(folder);
    if (await flag(api, folder) !== false || !globalInstall(await api(`/api/config${query}`)))
      return;
    if (!globalInstall(await api("/api/config")))
      return;
    await api("/api/experimental/config", { method: "PATCH", body: { experimental: { mcp_apps: true } } });
    for (let attempt = 0;attempt < 10; attempt++) {
      try {
        if (await flag(api, folder) !== false)
          return;
      } catch (error) {
        if (isFatalHttpStatus(error))
          return;
      }
      await delay2(25);
    }
  } catch {
    return;
  } finally {
    setup.initializing = false;
  }
}

// src/features/mobile/inventory.ts
function matches(actual, expected) {
  const byName = new Map(expected.map((row) => [row.name, row]));
  return actual.length === expected.length && actual.every((row) => {
    const item = byName.get(row.name);
    return item?.status === row.status && item.action === row.action;
  });
}
async function configRevision(api, directory) {
  const documents = await api(`/api/config?location[directory]=${encodeURIComponent(directory)}`);
  if (!Array.isArray(documents))
    throw new Error("Missing configuration");
  const revision = createHash2("sha256");
  for (const document of documents) {
    if (document?.type !== "document")
      continue;
    const definitions = document.info?.mcp?.servers;
    if (definitions === undefined)
      continue;
    if (!definitions || typeof definitions !== "object" || Array.isArray(definitions))
      throw new Error("Invalid MCP configuration");
    revision.update(JSON.stringify(definitions));
  }
  return revision.digest("hex");
}
async function scope(host, makeApi) {
  if (host.location.workspaceID)
    return { access: null, readonlyReason: "workspace" };
  const folder = host.location.directory;
  if (!isAbsolute3(folder))
    return { access: null, readonlyReason: "config" };
  let service;
  try {
    service = await registeredService(makeApi);
  } catch {
    return { access: null, readonlyReason: "unregistered" };
  }
  try {
    const revision = await configRevision(service.api, folder);
    return {
      access: {
        source: service.source + revision,
        allowed: { has: switchable },
        api: service.api,
        registered: service.registered
      }
    };
  } catch {
    return { access: null, readonlyReason: "config" };
  }
}
var STREAM_RETRY_DELAYS = [1000, 2000, 4000, 8000, 15000];
function watchSessionLifecycle(host, directory, signal, forget) {
  const subscribe = host.event?.subscribe;
  if (typeof subscribe !== "function")
    return;
  (async () => {
    let attempt = 0;
    while (!signal.aborted && attempt < 10) {
      let received = false;
      try {
        const stream = subscribe.call(host.event, {
          types: ["session.archived", "session.deleted", "session.moved"],
          signal
        });
        for await (const event of stream) {
          if (signal.aborted)
            return;
          received = true;
          attempt = 0;
          if (event.type === "session.archived" || event.type === "session.deleted" || event.type === "session.moved" && event.data.location.directory !== directory)
            forget(event.data.sessionID);
        }
      } catch {
        if (signal.aborted)
          return;
      }
      if (signal.aborted)
        return;
      const waitMs = STREAM_RETRY_DELAYS[Math.min(attempt, STREAM_RETRY_DELAYS.length - 1)];
      attempt = received ? 0 : attempt + 1;
      await delay3(waitMs, undefined, { signal }).catch(() => {});
    }
  })();
}
function isDefinitiveSessionMissing(error, sessionID) {
  if (!error || typeof error !== "object")
    return false;
  const info = error;
  if (info._tag === "SessionNotFoundError" || info.name === "SessionNotFoundError")
    return info.sessionID === undefined || info.sessionID === sessionID;
  return false;
}
function appController(host, makeApi = localApi, preferences = readSessionPreferences, active = () => true) {
  const directory = host.location.directory;
  async function check(sessionID) {
    let session;
    try {
      session = await host.session.get({ sessionID });
    } catch (error) {
      if (isDefinitiveSessionMissing(error, sessionID))
        throw new SessionUnavailableError("Unavailable session", true);
      throw error;
    }
    if (session.id === sessionID && (session.location.directory !== directory || session.time.archived != null))
      throw new SessionUnavailableError("Unavailable session", true);
    if (!active() || session.id !== sessionID)
      throw new SessionUnavailableError("Unavailable session", false);
  }
  async function isAlive(sessionID) {
    if (!active())
      return true;
    try {
      const session = await host.session.get({ sessionID });
      if (session.id !== sessionID)
        return true;
      return session.location.directory === directory && session.time.archived == null;
    } catch (error) {
      return !isDefinitiveSessionMissing(error, sessionID);
    }
  }
  const controller = reviews(directory, async (sessionID, verify) => {
    await check(sessionID);
    const { access, readonlyReason } = await scope(host, makeApi);
    const pref = await preferences(host, sessionID);
    const { layout, choices, remember } = pref;
    const display = await desktopPresentation(host, access?.registered, layout.mcpServerGroups);
    const server = pref.resolveServer ? pref.resolveServer(display.server) : display.server;
    const listing = await host.mcp.list();
    if (listing.location.directory !== directory)
      throw new Error("Location changed");
    const rows = sanitize(listing.data, access?.allowed ?? new Set);
    if (verify && access) {
      const remote = await localInventory(access.api, directory, sessionID, access.allowed);
      if (!matches(remote.rows, rows))
        throw new Error("Inventory changed");
    }
    return {
      rows,
      layout,
      server,
      desired: choices(display.server),
      name: display.name,
      language: display.language,
      ...readonlyReason && { readonlyReason },
      revision: createHash2("sha256").update(access?.source ?? "").digest("hex"),
      remember: verify && access ? async (names, action) => {
        await check(sessionID);
        await remember(display.server, names, action);
      } : undefined,
      write: access ? async (row) => {
        await check(sessionID);
        return changeConnection(access.api, directory, row);
      } : undefined
    };
  }, { isAlive });
  const events = new AbortController;
  watchSessionLifecycle(host, directory, events.signal, controller.forget);
  return {
    ...controller,
    dispose() {
      events.abort();
      controller.dispose();
    }
  };
}

// src/features/mobile/endpoint.ts
function secretsMatch(actual, expected) {
  if (typeof actual !== "string")
    return false;
  const left = Buffer.from(actual, "utf8");
  const right = Buffer.from(expected, "utf8");
  if (left.length !== right.length)
    return false;
  return timingSafeEqual(left, right);
}
var MAX_SESSIONS = 32;
function servePanel(host) {
  let stopped = false;
  let owner = false;
  let negotiated = false;
  let registering;
  let registration;
  const secret = `Bearer ${randomUUID5()}`;
  const secretHeader = secret;
  const ready = () => !stopped && owner && negotiated;
  const backend = appController(host, undefined, undefined, ready);
  const uiSessions = new Map;
  const plainSessions = new Map;
  const createHandler = (onNegotiate) => protocol(String(panel_default), backend, onNegotiate);
  let defaultSession = { handle: createHandler(), ui: false };
  function rememberSession(id, entry) {
    const bucket = entry.ui ? uiSessions : plainSessions;
    bucket.delete(id);
    while (bucket.size >= MAX_SESSIONS) {
      const oldest = bucket.keys().next().value;
      if (oldest === undefined)
        break;
      bucket.delete(oldest);
    }
    bucket.set(id, entry);
  }
  function lookupSession(id) {
    const uiHit = uiSessions.get(id);
    if (uiHit) {
      uiSessions.delete(id);
      uiSessions.set(id, uiHit);
      return uiHit;
    }
    const plainHit = plainSessions.get(id);
    if (plainHit) {
      plainSessions.delete(id);
      plainSessions.set(id, plainHit);
      return plainHit;
    }
    return;
  }
  const transport = createServer((req, res) => {
    respond(req, res);
  });
  transport.headersTimeout = 15000;
  transport.requestTimeout = 30000;
  transport.on("error", () => {});
  function handleDelete(req) {
    if (stopped)
      return 204;
    const rawSessionId = req.headers["mcp-session-id"];
    if (rawSessionId === undefined)
      return 204;
    if (typeof rawSessionId !== "string" || !rawSessionId || rawSessionId.length > 128)
      return 400;
    const removedUi = uiSessions.delete(rawSessionId);
    const removedPlain = plainSessions.delete(rawSessionId);
    if (!removedUi && !removedPlain)
      return 404;
    if (removedUi && uiSessions.size === 0) {
      negotiated = false;
      defaultSession = { handle: createHandler(), ui: false };
    }
    return 204;
  }
  async function handleInitialize(packet, res, fail) {
    let sessionUi = false;
    const nextHandle = createHandler((enabled) => {
      sessionUi = enabled;
    });
    const response = await nextHandle(packet);
    if (!response)
      return fail(202);
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
    if ("result" in response) {
      const sessionId = randomUUID5();
      const entry = { handle: nextHandle, ui: sessionUi };
      rememberSession(sessionId, entry);
      if (sessionUi) {
        negotiated = true;
        defaultSession = entry;
      } else if (!negotiated) {
        defaultSession = entry;
      }
      headers["Mcp-Session-Id"] = sessionId;
    }
    res.writeHead(200, headers);
    res.end(JSON.stringify(response));
  }
  async function respond(req, res) {
    const fail = (code, close = false) => {
      res.writeHead(code, close ? { Connection: "close" } : undefined);
      res.end();
    };
    const authorized = req.url === "/mcp" && req.headers.host === `127.0.0.1:${req.socket.localPort}` && req.headers.origin === undefined && secretsMatch(req.headers.authorization, secretHeader);
    if (!authorized)
      return fail(403);
    if (req.method === "DELETE")
      return fail(handleDelete(req));
    if (stopped || !owner)
      return fail(403);
    if (req.method !== "POST")
      return fail(405);
    try {
      req.setEncoding("utf8");
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 1048576) {
          fail(413, true);
          req.destroy();
          return;
        }
      }
      const packet = JSON.parse(raw);
      if (packet?.jsonrpc !== "2.0")
        return fail(400);
      if (packet.method === "initialize" && (typeof packet.id === "string" || typeof packet.id === "number")) {
        await handleInitialize(packet, res, fail);
        return;
      }
      const rawSessionId = req.headers["mcp-session-id"];
      let activeHandle = defaultSession.handle;
      if (rawSessionId !== undefined) {
        if (typeof rawSessionId !== "string" || !rawSessionId || rawSessionId.length > 128)
          return fail(400);
        const entry = lookupSession(rawSessionId);
        if (!entry)
          return fail(404);
        activeHandle = entry.handle;
      }
      const response = await activeHandle(packet);
      if (!response)
        return fail(202);
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(response));
    } catch {
      fail(400);
    }
  }
  async function register() {
    let listening = false;
    try {
      if (!transport.listening) {
        await new Promise((resolve, reject) => {
          const onError = (error) => {
            transport.off("listening", onListening);
            reject(error);
          };
          const onListening = () => {
            transport.off("error", onError);
            resolve();
          };
          transport.once("error", onError);
          transport.once("listening", onListening);
          transport.listen(0, "127.0.0.1");
        });
        listening = true;
        transport.unref();
      }
      const address = transport.address();
      if (!address || typeof address === "string" || stopped)
        throw new Error("MCP Deck unavailable");
      registration = await host.mcp.transform((editor) => {
        owner = !editor.get("deck");
        panelOwners.delete(host);
        if (!owner || stopped)
          return;
        panelOwners.add(host);
        editor.set("deck", {
          type: "remote",
          url: `http://127.0.0.1:${address.port}/mcp`,
          headers: { Authorization: secretHeader },
          oauth: false,
          protocol: "legacy",
          pool: false,
          codemode: false
        });
      });
    } catch (error) {
      registering = undefined;
      if (listening) {
        transport.close();
        transport.closeAllConnections();
      }
      throw error;
    }
  }
  async function prepare() {
    if (stopped)
      throw new Error("MCP Deck unavailable");
    registering ??= register();
    await registering;
  }
  async function start() {
    await prepare();
    for (let i = 0;i < 50 && !stopped; i++) {
      let list;
      try {
        list = await host.mcp.list();
      } catch {
        await delay4(100);
        continue;
      }
      if (!owner)
        throw new Error("MCP server name \u201Cdeck\u201D is in use");
      const status = list.data.find((row) => row.name === "deck")?.status.status;
      if (status === "connected")
        return;
      if (status && status !== "pending")
        break;
      await delay4(100);
    }
    throw new Error("MCP Deck disconnected");
  }
  async function dispose() {
    stopped = true;
    negotiated = false;
    uiSessions.clear();
    plainSessions.clear();
    defaultSession = { handle: createHandler(), ui: false };
    panelOwners.delete(host);
    backend.dispose();
    await registering?.catch(() => {});
    try {
      await registration?.dispose();
    } finally {
      transport.close();
      transport.closeAllConnections();
    }
  }
  return { prepare, start, ready, owned: () => owner, dispose };
}

// src/features/mobile/command.ts
var local = Model.ID.make("mcp-deck-local-v1");
var adapter = "mcp-deck-panel-v1";
var tool = "deck_open";
var marker = "/deck";
var unavailable = "MCP Deck \xB7 Panel unavailable";
function launcher(provider) {
  return {
    specificationVersion: "v3",
    provider,
    modelId: local,
    supportedUrls: {},
    async doGenerate() {
      throw new Error("MCP Deck only handles panel launches");
    },
    async doStream({ prompt, tools }) {
      const part = prompt.at(-1);
      const input = part?.role === "user" && part.content.length === 1 ? part.content[0] : undefined;
      const text = input?.type === "text" ? input.text : "";
      const show = /^deck-[0-9a-f-]{36}$/.test(text) && tools?.some((t) => t.name === tool);
      return {
        stream: new ReadableStream({
          start(c) {
            c.enqueue({ type: "stream-start", warnings: [] });
            if (show)
              c.enqueue({ type: "tool-call", toolCallId: text, toolName: tool, input: "{}" });
            else {
              c.enqueue({ type: "text-start", id: "ack" });
              c.enqueue({
                type: "text-delta",
                id: "ack",
                delta: text === "done" ? "MCP Deck" : unavailable
              });
              c.enqueue({ type: "text-end", id: "ack" });
            }
            c.enqueue({
              type: "finish",
              finishReason: { unified: show ? "tool-calls" : "stop", raw: undefined },
              usage: {
                inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 0, text: 0, reasoning: 0 }
              }
            });
            c.close();
          }
        })
      };
    }
  };
}
async function setupDeckCommand(ctx) {
  if (ctx.options?.deckCommand === false || ctx.options?.mobile === false || !ctx.command?.transform || !ctx.aisdk?.hook || !ctx.mcp?.transform || !ctx.session?.hook)
    return;
  const commands = await ctx.command.list();
  if (commands.data.some((item) => item.name === "deck"))
    return;
  await enableDefaultApps(ctx);
  let zh = false;
  async function updateLanguage() {
    const { language } = await desktopPresentation(ctx);
    const next = typeof language === "string" && /^zh/iu.test(language);
    if (next === zh)
      return;
    zh = next;
    await ctx.command.reload?.().catch(() => {});
  }
  await updateLanguage();
  const active = new Map;
  const prefix = "panel-launch/";
  const key = (session, token) => `${prefix}${session}/${token}`;
  const recovering = new Map;
  let after;
  do {
    const page = await ctx.storage.scan({ prefix, after });
    for (const entry of page.entries) {
      const [session, token] = entry.key.slice(prefix.length).split("/", 2);
      if (session && token) {
        const tokens = recovering.get(session) ?? new Set;
        tokens.add(token);
        recovering.set(session, tokens);
      }
    }
    after = page.next;
  } while (after);
  const launching = new Set;
  const forget = async (session, token) => {
    if (active.get(session) === token)
      active.delete(session);
    const tokens = recovering.get(session);
    if (tokens) {
      tokens.delete(token);
      if (tokens.size === 0)
        recovering.delete(session);
    }
    await ctx.storage.remove(key(session, token)).catch(() => {});
  };
  const panel = servePanel(ctx);
  let stopped = false;
  const registrations = [panel];
  const track = (registration) => {
    registrations.push(registration);
  };
  const stop = async () => {
    stopped = true;
    active.clear();
    launching.clear();
    recovering.clear();
    await Promise.allSettled(registrations.map((r) => r.dispose()));
    registrations.length = 0;
  };
  if (recovering.size > 0) {
    (async () => {
      const snapshotEntries = Array.from(recovering, ([sessionID, tokens]) => [sessionID, [...tokens]]);
      for (const [sessionID, tokens] of snapshotEntries) {
        if (stopped)
          return;
        const alive = await ctx.session.get({ sessionID }).then((info) => info.id === sessionID && info.location.directory === ctx.location.directory && info.time.archived == null).catch((error) => {
          const info = error;
          return info?._tag !== "SessionNotFoundError" && info?.name !== "SessionNotFoundError";
        });
        if (!alive && !stopped) {
          for (const token of tokens)
            await forget(sessionID, token);
        }
      }
    })();
  }
  try {
    let blockedRefreshMessage = function(reason) {
      if (reason === "busy:terminals")
        return zh ? "\u6B64\u9879\u76EE\u6709\u6253\u5F00\u7684\u7EC8\u7AEF\uFF0C\u6682\u65F6\u65E0\u6CD5\u81EA\u52A8\u5237\u65B0 MCP Apps\u3002\u8BF7\u5148\u5173\u95ED\u8BE5\u9879\u76EE\u4E2D\u7684\u7EC8\u7AEF\u540E\u518D\u9009 /deck\u3002" : "This project has open terminals blocking first-use refresh. Close its terminals when safe and select /deck again.";
      if (reason === "busy:requests")
        return zh ? "\u6B64\u9879\u76EE\u6709\u5F85\u5904\u7406\u7684\u6388\u6743\u8BF7\u6C42\u6216\u8868\u5355\u3002\u8BF7\u5148\u5904\u7406\u540E\u518D\u9009 /deck\u3002" : "This project has pending permission requests or forms. Resolve them and select /deck again.";
      if (reason === "busy:work")
        return zh ? "\u6B64\u9879\u76EE\u4ECD\u6709\u8FD0\u884C\u4E2D\u7684\u4F1A\u8BDD\u6216\u540E\u53F0\u4EFB\u52A1\u3002\u8BF7\u7B49\u5F85\u5B8C\u6210\u540E\u518D\u9009 /deck\u3002" : "This project has active sessions or background jobs. Wait for them to finish and select /deck again.";
      return zh ? "\u6B64\u9879\u76EE\u4ECD\u6709\u4EFB\u52A1\u3001\u6388\u6743\u8BF7\u6C42\u3001\u8868\u5355\u6216\u7EC8\u7AEF\u3002\u8BF7\u7B49\u9879\u76EE\u7A7A\u95F2\u540E\u518D\u9009 /deck\u3002" : "This project has active work, pending requests or open terminals. Select /deck again when it is idle.";
    };
    track(await ctx.aisdk.hook("sdk", (e) => {
      if (e.package === adapter && e.model.id === local)
        e.sdk = { languageModel: () => launcher(e.model.providerID) };
    }));
    track(await ctx.model.transform((ed) => {
      for (const {
        provider: { id }
      } of ed.provider.list()) {
        if (ed.get(id, local))
          continue;
        ed.update(id, local, (m) => {
          m.enabled = false;
          m.package = `aisdk:${adapter}`;
          m.limit = { context: 0, output: 256 };
        });
      }
    }));
    track(await ctx.session.hook("prompt", (e) => {
      const token = active.get(e.sessionID);
      if (token && e.metadata?.mcpDeckPanel !== token)
        e.delivery = "queue";
    }));
    track(await ctx.session.hook("experimental.model.resolve", async (e) => {
      if (stopped)
        return;
      const current = active.get(e.sessionID);
      if (e.kind === "title" && current) {
        e.model = { providerID: e.model.providerID, id: local };
        return;
      }
      const recovered = recovering.get(e.sessionID);
      if (e.kind !== "primary" || !current && !recovered?.size)
        return;
      const history = await ctx.session.context({ sessionID: e.sessionID });
      if (stopped)
        return;
      let last = history.at(-1);
      for (let i = history.length - 2;i >= 0 && last?.type === "synthetic"; i--)
        last = history.at(i);
      let token;
      if (last?.type === "user" && last.text === marker)
        token = last.metadata?.mcpDeckPanel;
      if (last?.type === "assistant" && last.model.id === local)
        token = last.content.filter((p) => p.type === "tool").find((p) => p.name === tool)?.id;
      if (recovered) {
        for (const old of recovered)
          if (old !== token)
            await forget(e.sessionID, old);
        if (stopped)
          return;
      }
      if (typeof token !== "string" || active.get(e.sessionID) !== token && !recovered?.has(token))
        return;
      if (recovered?.has(token)) {
        await forget(e.sessionID, token);
        if (stopped)
          return;
        active.set(e.sessionID, token);
        const release = async () => {
          if (!stopped)
            await forget(e.sessionID, token);
        };
        ctx.session.wait({ sessionID: e.sessionID }).then(release).catch(release);
      }
      e.model = { providerID: e.model.providerID, id: local };
    }));
    track(await ctx.session.hook("title", (e) => {
      if (e.model.id === local || active.has(e.sessionID))
        e.result = "MCP Deck";
    }));
    const hideLauncher = (e) => {
      if (panel.owned())
        delete e.tools[tool];
    };
    track(await ctx.session.hook("generate", hideLauncher));
    track(await ctx.session.hook("compaction", hideLauncher));
    track(await ctx.session.hook("context", (e) => {
      if (e.model.id !== local)
        return hideLauncher(e);
      const token = active.get(e.sessionID);
      const last = e.messages.at(-1);
      const open = token && last?.role === "user" && last.metadata?.mcpDeckPanel === token && panel.ready() && Object.hasOwn(e.tools, tool);
      const done = token && last?.role === "tool" && last.content.some((p) => p.type === "tool-result" && p.name === tool && p.id === token && !p.result.type.startsWith("error"));
      for (const name of Object.keys(e.tools))
        if (!open || name !== tool)
          delete e.tools[name];
      const result = done ? "done" : "failed";
      e.messages = [
        {
          role: "user",
          content: [{ type: "text", text: open ? token : result }]
        }
      ];
      e.system = [];
      if (!open)
        active.delete(e.sessionID);
    }));
    async function launchPanel(sessionID, refreshed = false) {
      if (stopped || active.has(sessionID) || launching.has(sessionID))
        return;
      launching.add(sessionID);
      try {
        const session = await ctx.session.get({ sessionID });
        if (session.id !== sessionID || session.location.directory !== ctx.location.directory || session.time.archived != null)
          throw new Error("MCP Deck: session unavailable");
        if (session.revert || (session.time.busy ?? 0) > (session.time.idle ?? 0))
          throw new Error(zh ? "\u8BF7\u7B49\u5F53\u524D\u56DE\u590D\u7ED3\u675F\u540E\u518D\u6253\u5F00 MCP Deck" : "Wait until the session is idle");
        await updateLanguage();
        await panel.start();
        if (!panel.ready() && !refreshed) {
          const launch = await refreshLauncher(ctx, sessionID).catch(() => {});
          if (typeof launch === "string")
            throw new Error(blockedRefreshMessage(launch));
          if (launch) {
            launching.delete(sessionID);
            return launch(sessionID);
          }
        }
        const access = panel.ready() ? await launchAccess(ctx, sessionID) : "off";
        if (access === "off")
          throw new Error(zh ? "\u65E0\u6CD5\u6253\u5F00 MCP Apps\u3002\u8BF7\u786E\u8BA4\u670D\u52A1\u5668\u652F\u6301\u6B64\u529F\u80FD\u3002\u5982\u6709\u300C\u8BBE\u7F6E \u2192 MCP Deck \u2192 MCP Apps\uFF08\u5B9E\u9A8C\u6027\uFF09\u300D\u5F00\u5173\uFF0C\u8BF7\u68C0\u67E5\u662F\u5426\u5DF2\u5F00\u542F\u3002" : "MCP Apps unavailable. Check server support and, if present, the switch in Settings \u2192 MCP Deck \u2192 MCP Apps (Experimental).");
        if (access === "pending")
          throw new Error(zh ? "\u6B64\u4F1A\u8BDD\u6709\u5F85\u5904\u7406\u7684\u8F93\u5165\u3002\u8BF7\u5728\u7A7A\u95F2\u4F1A\u8BDD\u4E2D\u9009\u62E9 /deck\u3002" : "This session has pending input. Select /deck in an idle session.");
        if (stopped || active.has(sessionID))
          return;
        const token = `deck-${randomUUID6()}`;
        active.set(sessionID, token);
        const release = async () => {
          if (!stopped)
            await forget(sessionID, token);
        };
        try {
          await ctx.storage.set(key(sessionID, token), true);
          if (stopped) {
            await forget(sessionID, token);
            return;
          }
          await ctx.session.prompt({
            sessionID,
            text: marker,
            metadata: { mcpDeckPanel: token },
            delivery: "steer"
          });
          ctx.session.wait({ sessionID }).then(release).catch(release);
        } catch (error) {
          await release();
          throw error;
        }
      } finally {
        launching.delete(sessionID);
      }
    }
    track(await ctx.command.transform((ed) => ed.add({
      name: "deck",
      description: zh ? "MCP Deck \xB7 \u5206\u7EC4\u4E0E\u5F00\u5173" : "MCP Deck",
      execute: ({ sessionID }) => launchPanel(sessionID)
    })));
    await panel.prepare().catch(() => {});
    offerLauncher(ctx, (id) => launchPanel(id, true));
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}

// src/features/native-mcp-config/server.ts
import { randomUUID as randomUUID7 } from "crypto";
import { open as open3, realpath, rename as rename2, unlink as unlink3 } from "fs/promises";
import { basename, dirname, isAbsolute as isAbsolute4, relative, resolve as resolve4, sep } from "path";

// node_modules/jsonc-parser/lib/esm/impl/scanner.js
function createScanner(text, ignoreTrivia = false) {
  const len = text.length;
  let pos = 0, value = "", tokenOffset = 0, token = 16, lineNumber = 0, lineStartOffset = 0, tokenLineStartOffset = 0, prevTokenLineStartOffset = 0, scanError = 0;
  function scanHexDigits(count, exact) {
    let digits = 0;
    let value = 0;
    while (digits < count || !exact) {
      let ch = text.charCodeAt(pos);
      if (ch >= 48 && ch <= 57) {
        value = value * 16 + ch - 48;
      } else if (ch >= 65 && ch <= 70) {
        value = value * 16 + ch - 65 + 10;
      } else if (ch >= 97 && ch <= 102) {
        value = value * 16 + ch - 97 + 10;
      } else {
        break;
      }
      pos++;
      digits++;
    }
    if (digits < count) {
      value = -1;
    }
    return value;
  }
  function setPosition(newPosition) {
    pos = newPosition;
    value = "";
    tokenOffset = 0;
    token = 16;
    scanError = 0;
  }
  function scanNumber() {
    let start = pos;
    if (text.charCodeAt(pos) === 48) {
      pos++;
    } else {
      pos++;
      while (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
      }
    }
    if (pos < text.length && text.charCodeAt(pos) === 46) {
      pos++;
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
      } else {
        scanError = 3;
        return text.substring(start, pos);
      }
    }
    let end = pos;
    if (pos < text.length && (text.charCodeAt(pos) === 69 || text.charCodeAt(pos) === 101)) {
      pos++;
      if (pos < text.length && text.charCodeAt(pos) === 43 || text.charCodeAt(pos) === 45) {
        pos++;
      }
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
        end = pos;
      } else {
        scanError = 3;
      }
    }
    return text.substring(start, end);
  }
  function scanString() {
    let result = "", start = pos;
    while (true) {
      if (pos >= len) {
        result += text.substring(start, pos);
        scanError = 2;
        break;
      }
      const ch = text.charCodeAt(pos);
      if (ch === 34) {
        result += text.substring(start, pos);
        pos++;
        break;
      }
      if (ch === 92) {
        result += text.substring(start, pos);
        pos++;
        if (pos >= len) {
          scanError = 2;
          break;
        }
        const ch2 = text.charCodeAt(pos++);
        switch (ch2) {
          case 34:
            result += '"';
            break;
          case 92:
            result += "\\";
            break;
          case 47:
            result += "/";
            break;
          case 98:
            result += "\b";
            break;
          case 102:
            result += "\f";
            break;
          case 110:
            result += `
`;
            break;
          case 114:
            result += "\r";
            break;
          case 116:
            result += "\t";
            break;
          case 117:
            const ch3 = scanHexDigits(4, true);
            if (ch3 >= 0) {
              result += String.fromCharCode(ch3);
            } else {
              scanError = 4;
            }
            break;
          default:
            scanError = 5;
        }
        start = pos;
        continue;
      }
      if (ch >= 0 && ch <= 31) {
        if (isLineBreak(ch)) {
          result += text.substring(start, pos);
          scanError = 2;
          break;
        } else {
          scanError = 6;
        }
      }
      pos++;
    }
    return result;
  }
  function scanNext() {
    value = "";
    scanError = 0;
    tokenOffset = pos;
    lineStartOffset = lineNumber;
    prevTokenLineStartOffset = tokenLineStartOffset;
    if (pos >= len) {
      tokenOffset = len;
      return token = 17;
    }
    let code = text.charCodeAt(pos);
    if (isWhiteSpace(code)) {
      do {
        pos++;
        value += String.fromCharCode(code);
        code = text.charCodeAt(pos);
      } while (isWhiteSpace(code));
      return token = 15;
    }
    if (isLineBreak(code)) {
      pos++;
      value += String.fromCharCode(code);
      if (code === 13 && text.charCodeAt(pos) === 10) {
        pos++;
        value += `
`;
      }
      lineNumber++;
      tokenLineStartOffset = pos;
      return token = 14;
    }
    switch (code) {
      case 123:
        pos++;
        return token = 1;
      case 125:
        pos++;
        return token = 2;
      case 91:
        pos++;
        return token = 3;
      case 93:
        pos++;
        return token = 4;
      case 58:
        pos++;
        return token = 6;
      case 44:
        pos++;
        return token = 5;
      case 34:
        pos++;
        value = scanString();
        return token = 10;
      case 47:
        const start = pos - 1;
        if (text.charCodeAt(pos + 1) === 47) {
          pos += 2;
          while (pos < len) {
            if (isLineBreak(text.charCodeAt(pos))) {
              break;
            }
            pos++;
          }
          value = text.substring(start, pos);
          return token = 12;
        }
        if (text.charCodeAt(pos + 1) === 42) {
          pos += 2;
          const safeLength = len - 1;
          let commentClosed = false;
          while (pos < safeLength) {
            const ch = text.charCodeAt(pos);
            if (ch === 42 && text.charCodeAt(pos + 1) === 47) {
              pos += 2;
              commentClosed = true;
              break;
            }
            pos++;
            if (isLineBreak(ch)) {
              if (ch === 13 && text.charCodeAt(pos) === 10) {
                pos++;
              }
              lineNumber++;
              tokenLineStartOffset = pos;
            }
          }
          if (!commentClosed) {
            pos++;
            scanError = 1;
          }
          value = text.substring(start, pos);
          return token = 13;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
      case 45:
        value += String.fromCharCode(code);
        pos++;
        if (pos === len || !isDigit(text.charCodeAt(pos))) {
          return token = 16;
        }
      case 48:
      case 49:
      case 50:
      case 51:
      case 52:
      case 53:
      case 54:
      case 55:
      case 56:
      case 57:
        value += scanNumber();
        return token = 11;
      default:
        while (pos < len && isUnknownContentCharacter(code)) {
          pos++;
          code = text.charCodeAt(pos);
        }
        if (tokenOffset !== pos) {
          value = text.substring(tokenOffset, pos);
          switch (value) {
            case "true":
              return token = 8;
            case "false":
              return token = 9;
            case "null":
              return token = 7;
          }
          return token = 16;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
    }
  }
  function isUnknownContentCharacter(code) {
    if (isWhiteSpace(code) || isLineBreak(code)) {
      return false;
    }
    switch (code) {
      case 125:
      case 93:
      case 123:
      case 91:
      case 34:
      case 58:
      case 44:
      case 47:
        return false;
    }
    return true;
  }
  function scanNextNonTrivia() {
    let result;
    do {
      result = scanNext();
    } while (result >= 12 && result <= 15);
    return result;
  }
  return {
    setPosition,
    getPosition: () => pos,
    scan: ignoreTrivia ? scanNextNonTrivia : scanNext,
    getToken: () => token,
    getTokenValue: () => value,
    getTokenOffset: () => tokenOffset,
    getTokenLength: () => pos - tokenOffset,
    getTokenStartLine: () => lineStartOffset,
    getTokenStartCharacter: () => tokenOffset - prevTokenLineStartOffset,
    getTokenError: () => scanError
  };
}
function isWhiteSpace(ch) {
  return ch === 32 || ch === 9;
}
function isLineBreak(ch) {
  return ch === 10 || ch === 13;
}
function isDigit(ch) {
  return ch >= 48 && ch <= 57;
}
var CharacterCodes;
(function(CharacterCodes) {
  CharacterCodes[CharacterCodes["lineFeed"] = 10] = "lineFeed";
  CharacterCodes[CharacterCodes["carriageReturn"] = 13] = "carriageReturn";
  CharacterCodes[CharacterCodes["space"] = 32] = "space";
  CharacterCodes[CharacterCodes["_0"] = 48] = "_0";
  CharacterCodes[CharacterCodes["_1"] = 49] = "_1";
  CharacterCodes[CharacterCodes["_2"] = 50] = "_2";
  CharacterCodes[CharacterCodes["_3"] = 51] = "_3";
  CharacterCodes[CharacterCodes["_4"] = 52] = "_4";
  CharacterCodes[CharacterCodes["_5"] = 53] = "_5";
  CharacterCodes[CharacterCodes["_6"] = 54] = "_6";
  CharacterCodes[CharacterCodes["_7"] = 55] = "_7";
  CharacterCodes[CharacterCodes["_8"] = 56] = "_8";
  CharacterCodes[CharacterCodes["_9"] = 57] = "_9";
  CharacterCodes[CharacterCodes["a"] = 97] = "a";
  CharacterCodes[CharacterCodes["b"] = 98] = "b";
  CharacterCodes[CharacterCodes["c"] = 99] = "c";
  CharacterCodes[CharacterCodes["d"] = 100] = "d";
  CharacterCodes[CharacterCodes["e"] = 101] = "e";
  CharacterCodes[CharacterCodes["f"] = 102] = "f";
  CharacterCodes[CharacterCodes["g"] = 103] = "g";
  CharacterCodes[CharacterCodes["h"] = 104] = "h";
  CharacterCodes[CharacterCodes["i"] = 105] = "i";
  CharacterCodes[CharacterCodes["j"] = 106] = "j";
  CharacterCodes[CharacterCodes["k"] = 107] = "k";
  CharacterCodes[CharacterCodes["l"] = 108] = "l";
  CharacterCodes[CharacterCodes["m"] = 109] = "m";
  CharacterCodes[CharacterCodes["n"] = 110] = "n";
  CharacterCodes[CharacterCodes["o"] = 111] = "o";
  CharacterCodes[CharacterCodes["p"] = 112] = "p";
  CharacterCodes[CharacterCodes["q"] = 113] = "q";
  CharacterCodes[CharacterCodes["r"] = 114] = "r";
  CharacterCodes[CharacterCodes["s"] = 115] = "s";
  CharacterCodes[CharacterCodes["t"] = 116] = "t";
  CharacterCodes[CharacterCodes["u"] = 117] = "u";
  CharacterCodes[CharacterCodes["v"] = 118] = "v";
  CharacterCodes[CharacterCodes["w"] = 119] = "w";
  CharacterCodes[CharacterCodes["x"] = 120] = "x";
  CharacterCodes[CharacterCodes["y"] = 121] = "y";
  CharacterCodes[CharacterCodes["z"] = 122] = "z";
  CharacterCodes[CharacterCodes["A"] = 65] = "A";
  CharacterCodes[CharacterCodes["B"] = 66] = "B";
  CharacterCodes[CharacterCodes["C"] = 67] = "C";
  CharacterCodes[CharacterCodes["D"] = 68] = "D";
  CharacterCodes[CharacterCodes["E"] = 69] = "E";
  CharacterCodes[CharacterCodes["F"] = 70] = "F";
  CharacterCodes[CharacterCodes["G"] = 71] = "G";
  CharacterCodes[CharacterCodes["H"] = 72] = "H";
  CharacterCodes[CharacterCodes["I"] = 73] = "I";
  CharacterCodes[CharacterCodes["J"] = 74] = "J";
  CharacterCodes[CharacterCodes["K"] = 75] = "K";
  CharacterCodes[CharacterCodes["L"] = 76] = "L";
  CharacterCodes[CharacterCodes["M"] = 77] = "M";
  CharacterCodes[CharacterCodes["N"] = 78] = "N";
  CharacterCodes[CharacterCodes["O"] = 79] = "O";
  CharacterCodes[CharacterCodes["P"] = 80] = "P";
  CharacterCodes[CharacterCodes["Q"] = 81] = "Q";
  CharacterCodes[CharacterCodes["R"] = 82] = "R";
  CharacterCodes[CharacterCodes["S"] = 83] = "S";
  CharacterCodes[CharacterCodes["T"] = 84] = "T";
  CharacterCodes[CharacterCodes["U"] = 85] = "U";
  CharacterCodes[CharacterCodes["V"] = 86] = "V";
  CharacterCodes[CharacterCodes["W"] = 87] = "W";
  CharacterCodes[CharacterCodes["X"] = 88] = "X";
  CharacterCodes[CharacterCodes["Y"] = 89] = "Y";
  CharacterCodes[CharacterCodes["Z"] = 90] = "Z";
  CharacterCodes[CharacterCodes["asterisk"] = 42] = "asterisk";
  CharacterCodes[CharacterCodes["backslash"] = 92] = "backslash";
  CharacterCodes[CharacterCodes["closeBrace"] = 125] = "closeBrace";
  CharacterCodes[CharacterCodes["closeBracket"] = 93] = "closeBracket";
  CharacterCodes[CharacterCodes["colon"] = 58] = "colon";
  CharacterCodes[CharacterCodes["comma"] = 44] = "comma";
  CharacterCodes[CharacterCodes["dot"] = 46] = "dot";
  CharacterCodes[CharacterCodes["doubleQuote"] = 34] = "doubleQuote";
  CharacterCodes[CharacterCodes["minus"] = 45] = "minus";
  CharacterCodes[CharacterCodes["openBrace"] = 123] = "openBrace";
  CharacterCodes[CharacterCodes["openBracket"] = 91] = "openBracket";
  CharacterCodes[CharacterCodes["plus"] = 43] = "plus";
  CharacterCodes[CharacterCodes["slash"] = 47] = "slash";
  CharacterCodes[CharacterCodes["formFeed"] = 12] = "formFeed";
  CharacterCodes[CharacterCodes["tab"] = 9] = "tab";
})(CharacterCodes || (CharacterCodes = {}));

// node_modules/jsonc-parser/lib/esm/impl/string-intern.js
var cachedSpaces = new Array(20).fill(0).map((_, index) => {
  return " ".repeat(index);
});
var maxCachedValues = 200;
var cachedBreakLinesWithSpaces = {
  " ": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return `
` + " ".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + " ".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return `\r
` + " ".repeat(index);
    })
  },
  "\t": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return `
` + "\t".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + "\t".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return `\r
` + "\t".repeat(index);
    })
  }
};
var supportedEols = [`
`, "\r", `\r
`];

// node_modules/jsonc-parser/lib/esm/impl/format.js
function format(documentText, range, options) {
  let initialIndentLevel;
  let formatText;
  let formatTextStart;
  let rangeStart;
  let rangeEnd;
  if (range) {
    rangeStart = range.offset;
    rangeEnd = rangeStart + range.length;
    formatTextStart = rangeStart;
    while (formatTextStart > 0 && !isEOL(documentText, formatTextStart - 1)) {
      formatTextStart--;
    }
    let endOffset = rangeEnd;
    while (endOffset < documentText.length && !isEOL(documentText, endOffset)) {
      endOffset++;
    }
    formatText = documentText.substring(formatTextStart, endOffset);
    initialIndentLevel = computeIndentLevel(formatText, options);
  } else {
    formatText = documentText;
    initialIndentLevel = 0;
    formatTextStart = 0;
    rangeStart = 0;
    rangeEnd = documentText.length;
  }
  const eol = getEOL(options, documentText);
  const eolFastPathSupported = supportedEols.includes(eol);
  let numberLineBreaks = 0;
  let indentLevel = 0;
  let indentValue;
  if (options.insertSpaces) {
    indentValue = cachedSpaces[options.tabSize || 4] ?? repeat(cachedSpaces[1], options.tabSize || 4);
  } else {
    indentValue = "\t";
  }
  const indentType = indentValue === "\t" ? "\t" : " ";
  let scanner = createScanner(formatText, false);
  let hasError = false;
  function newLinesAndIndent() {
    if (numberLineBreaks > 1) {
      return repeat(eol, numberLineBreaks) + repeat(indentValue, initialIndentLevel + indentLevel);
    }
    const amountOfSpaces = indentValue.length * (initialIndentLevel + indentLevel);
    if (!eolFastPathSupported || amountOfSpaces > cachedBreakLinesWithSpaces[indentType][eol].length) {
      return eol + repeat(indentValue, initialIndentLevel + indentLevel);
    }
    if (amountOfSpaces <= 0) {
      return eol;
    }
    return cachedBreakLinesWithSpaces[indentType][eol][amountOfSpaces];
  }
  function scanNext() {
    let token = scanner.scan();
    numberLineBreaks = 0;
    while (token === 15 || token === 14) {
      if (token === 14 && options.keepLines) {
        numberLineBreaks += 1;
      } else if (token === 14) {
        numberLineBreaks = 1;
      }
      token = scanner.scan();
    }
    hasError = token === 16 || scanner.getTokenError() !== 0;
    return token;
  }
  const editOperations = [];
  function addEdit(text, startOffset, endOffset) {
    if (!hasError && (!range || startOffset < rangeEnd && endOffset > rangeStart) && documentText.substring(startOffset, endOffset) !== text) {
      editOperations.push({ offset: startOffset, length: endOffset - startOffset, content: text });
    }
  }
  let firstToken = scanNext();
  if (options.keepLines && numberLineBreaks > 0) {
    addEdit(repeat(eol, numberLineBreaks), 0, 0);
  }
  if (firstToken !== 17) {
    let firstTokenStart = scanner.getTokenOffset() + formatTextStart;
    let initialIndent = indentValue.length * initialIndentLevel < 20 && options.insertSpaces ? cachedSpaces[indentValue.length * initialIndentLevel] : repeat(indentValue, initialIndentLevel);
    addEdit(initialIndent, formatTextStart, firstTokenStart);
  }
  while (firstToken !== 17) {
    let firstTokenEnd = scanner.getTokenOffset() + scanner.getTokenLength() + formatTextStart;
    let secondToken = scanNext();
    let replaceContent = "";
    let needsLineBreak = false;
    while (numberLineBreaks === 0 && (secondToken === 12 || secondToken === 13)) {
      let commentTokenStart = scanner.getTokenOffset() + formatTextStart;
      addEdit(cachedSpaces[1], firstTokenEnd, commentTokenStart);
      firstTokenEnd = scanner.getTokenOffset() + scanner.getTokenLength() + formatTextStart;
      needsLineBreak = secondToken === 12;
      replaceContent = needsLineBreak ? newLinesAndIndent() : "";
      secondToken = scanNext();
    }
    if (secondToken === 2) {
      if (firstToken !== 1) {
        indentLevel--;
      }
      if (options.keepLines && numberLineBreaks > 0 || !options.keepLines && firstToken !== 1) {
        replaceContent = newLinesAndIndent();
      } else if (options.keepLines) {
        replaceContent = cachedSpaces[1];
      }
    } else if (secondToken === 4) {
      if (firstToken !== 3) {
        indentLevel--;
      }
      if (options.keepLines && numberLineBreaks > 0 || !options.keepLines && firstToken !== 3) {
        replaceContent = newLinesAndIndent();
      } else if (options.keepLines) {
        replaceContent = cachedSpaces[1];
      }
    } else {
      switch (firstToken) {
        case 3:
        case 1:
          indentLevel++;
          if (options.keepLines && numberLineBreaks > 0 || !options.keepLines) {
            replaceContent = newLinesAndIndent();
          } else {
            replaceContent = cachedSpaces[1];
          }
          break;
        case 5:
          if (options.keepLines && numberLineBreaks > 0 || !options.keepLines) {
            replaceContent = newLinesAndIndent();
          } else {
            replaceContent = cachedSpaces[1];
          }
          break;
        case 12:
          replaceContent = newLinesAndIndent();
          break;
        case 13:
          if (numberLineBreaks > 0) {
            replaceContent = newLinesAndIndent();
          } else if (!needsLineBreak) {
            replaceContent = cachedSpaces[1];
          }
          break;
        case 6:
          if (options.keepLines && numberLineBreaks > 0) {
            replaceContent = newLinesAndIndent();
          } else if (!needsLineBreak) {
            replaceContent = cachedSpaces[1];
          }
          break;
        case 10:
          if (options.keepLines && numberLineBreaks > 0) {
            replaceContent = newLinesAndIndent();
          } else if (secondToken === 6 && !needsLineBreak) {
            replaceContent = "";
          }
          break;
        case 7:
        case 8:
        case 9:
        case 11:
        case 2:
        case 4:
          if (options.keepLines && numberLineBreaks > 0) {
            replaceContent = newLinesAndIndent();
          } else {
            if ((secondToken === 12 || secondToken === 13) && !needsLineBreak) {
              replaceContent = cachedSpaces[1];
            } else if (secondToken !== 5 && secondToken !== 17) {
              hasError = true;
            }
          }
          break;
        case 16:
          hasError = true;
          break;
      }
      if (numberLineBreaks > 0 && (secondToken === 12 || secondToken === 13)) {
        replaceContent = newLinesAndIndent();
      }
    }
    if (secondToken === 17) {
      if (options.keepLines && numberLineBreaks > 0) {
        replaceContent = newLinesAndIndent();
      } else {
        replaceContent = options.insertFinalNewline ? eol : "";
      }
    }
    const secondTokenStart = scanner.getTokenOffset() + formatTextStart;
    addEdit(replaceContent, firstTokenEnd, secondTokenStart);
    firstToken = secondToken;
  }
  return editOperations;
}
function repeat(s, count) {
  let result = "";
  for (let i = 0;i < count; i++) {
    result += s;
  }
  return result;
}
function computeIndentLevel(content, options) {
  let i = 0;
  let nChars = 0;
  const tabSize = options.tabSize || 4;
  while (i < content.length) {
    let ch = content.charAt(i);
    if (ch === cachedSpaces[1]) {
      nChars++;
    } else if (ch === "\t") {
      nChars += tabSize;
    } else {
      break;
    }
    i++;
  }
  return Math.floor(nChars / tabSize);
}
function getEOL(options, text) {
  for (let i = 0;i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === "\r") {
      if (i + 1 < text.length && text.charAt(i + 1) === `
`) {
        return `\r
`;
      }
      return "\r";
    } else if (ch === `
`) {
      return `
`;
    }
  }
  return options && options.eol || `
`;
}
function isEOL(text, offset) {
  return `\r
`.indexOf(text.charAt(offset)) !== -1;
}

// node_modules/jsonc-parser/lib/esm/impl/parser.js
var ParseOptions;
(function(ParseOptions) {
  ParseOptions.DEFAULT = {
    allowTrailingComma: false
  };
})(ParseOptions || (ParseOptions = {}));
function parseTree(text, errors = [], options = ParseOptions.DEFAULT) {
  let currentParent = { type: "array", offset: -1, length: -1, children: [], parent: undefined };
  function ensurePropertyComplete(endOffset) {
    if (currentParent.type === "property") {
      currentParent.length = endOffset - currentParent.offset;
      currentParent = currentParent.parent;
    }
  }
  function onValue(valueNode) {
    currentParent.children.push(valueNode);
    return valueNode;
  }
  const visitor = {
    onObjectBegin: (offset) => {
      currentParent = onValue({ type: "object", offset, length: -1, parent: currentParent, children: [] });
    },
    onObjectProperty: (name, offset, length) => {
      currentParent = onValue({ type: "property", offset, length: -1, parent: currentParent, children: [] });
      currentParent.children.push({ type: "string", value: name, offset, length, parent: currentParent });
    },
    onObjectEnd: (offset, length) => {
      ensurePropertyComplete(offset + length);
      currentParent.length = offset + length - currentParent.offset;
      currentParent = currentParent.parent;
      ensurePropertyComplete(offset + length);
    },
    onArrayBegin: (offset, length) => {
      currentParent = onValue({ type: "array", offset, length: -1, parent: currentParent, children: [] });
    },
    onArrayEnd: (offset, length) => {
      currentParent.length = offset + length - currentParent.offset;
      currentParent = currentParent.parent;
      ensurePropertyComplete(offset + length);
    },
    onLiteralValue: (value, offset, length) => {
      onValue({ type: getNodeType(value), offset, length, parent: currentParent, value });
      ensurePropertyComplete(offset + length);
    },
    onSeparator: (sep, offset, length) => {
      if (currentParent.type === "property") {
        if (sep === ":") {
          currentParent.colonOffset = offset;
        } else if (sep === ",") {
          ensurePropertyComplete(offset);
        }
      }
    },
    onError: (error, offset, length) => {
      errors.push({ error, offset, length });
    }
  };
  visit(text, visitor, options);
  const result = currentParent.children[0];
  if (result) {
    delete result.parent;
  }
  return result;
}
function findNodeAtLocation(root, path) {
  if (!root) {
    return;
  }
  let node = root;
  for (let segment of path) {
    if (typeof segment === "string") {
      if (node.type !== "object" || !Array.isArray(node.children)) {
        return;
      }
      let found = false;
      for (const propertyNode of node.children) {
        if (Array.isArray(propertyNode.children) && propertyNode.children[0].value === segment && propertyNode.children.length === 2) {
          node = propertyNode.children[1];
          found = true;
          break;
        }
      }
      if (!found) {
        return;
      }
    } else {
      const index = segment;
      if (node.type !== "array" || index < 0 || !Array.isArray(node.children) || index >= node.children.length) {
        return;
      }
      node = node.children[index];
    }
  }
  return node;
}
function getNodeValue(node) {
  switch (node.type) {
    case "array":
      return node.children.map(getNodeValue);
    case "object":
      const obj = Object.create(null);
      for (let prop of node.children) {
        const valueNode = prop.children[1];
        if (valueNode) {
          obj[prop.children[0].value] = getNodeValue(valueNode);
        }
      }
      return obj;
    case "null":
    case "string":
    case "number":
    case "boolean":
      return node.value;
    default:
      return;
  }
}
function visit(text, visitor, options = ParseOptions.DEFAULT) {
  const _scanner = createScanner(text, false);
  const _jsonPath = [];
  let suppressedCallbacks = 0;
  function toNoArgVisit(visitFunction) {
    return visitFunction ? () => suppressedCallbacks === 0 && visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisit(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisitWithPath(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice()) : () => true;
  }
  function toBeginVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks++;
      } else {
        let cbReturn = visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice());
        if (cbReturn === false) {
          suppressedCallbacks = 1;
        }
      }
    } : () => true;
  }
  function toEndVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks--;
      }
      if (suppressedCallbacks === 0) {
        visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter());
      }
    } : () => true;
  }
  const onObjectBegin = toBeginVisit(visitor.onObjectBegin), onObjectProperty = toOneArgVisitWithPath(visitor.onObjectProperty), onObjectEnd = toEndVisit(visitor.onObjectEnd), onArrayBegin = toBeginVisit(visitor.onArrayBegin), onArrayEnd = toEndVisit(visitor.onArrayEnd), onLiteralValue = toOneArgVisitWithPath(visitor.onLiteralValue), onSeparator = toOneArgVisit(visitor.onSeparator), onComment = toNoArgVisit(visitor.onComment), onError = toOneArgVisit(visitor.onError);
  const disallowComments = options && options.disallowComments;
  const allowTrailingComma = options && options.allowTrailingComma;
  function scanNext() {
    while (true) {
      const token = _scanner.scan();
      switch (_scanner.getTokenError()) {
        case 4:
          handleError(14);
          break;
        case 5:
          handleError(15);
          break;
        case 3:
          handleError(13);
          break;
        case 1:
          if (!disallowComments) {
            handleError(11);
          }
          break;
        case 2:
          handleError(12);
          break;
        case 6:
          handleError(16);
          break;
      }
      switch (token) {
        case 12:
        case 13:
          if (disallowComments) {
            handleError(10);
          } else {
            onComment();
          }
          break;
        case 16:
          handleError(1);
          break;
        case 15:
        case 14:
          break;
        default:
          return token;
      }
    }
  }
  function handleError(error, skipUntilAfter = [], skipUntil = []) {
    onError(error);
    if (skipUntilAfter.length + skipUntil.length > 0) {
      let token = _scanner.getToken();
      while (token !== 17) {
        if (skipUntilAfter.indexOf(token) !== -1) {
          scanNext();
          break;
        } else if (skipUntil.indexOf(token) !== -1) {
          break;
        }
        token = scanNext();
      }
    }
  }
  function parseString(isValue) {
    const value = _scanner.getTokenValue();
    if (isValue) {
      onLiteralValue(value);
    } else {
      onObjectProperty(value);
      _jsonPath.push(value);
    }
    scanNext();
    return true;
  }
  function parseLiteral() {
    switch (_scanner.getToken()) {
      case 11:
        const tokenValue = _scanner.getTokenValue();
        let value = Number(tokenValue);
        if (isNaN(value)) {
          handleError(2);
          value = 0;
        }
        onLiteralValue(value);
        break;
      case 7:
        onLiteralValue(null);
        break;
      case 8:
        onLiteralValue(true);
        break;
      case 9:
        onLiteralValue(false);
        break;
      default:
        return false;
    }
    scanNext();
    return true;
  }
  function parseProperty() {
    if (_scanner.getToken() !== 10) {
      handleError(3, [], [2, 5]);
      return false;
    }
    parseString(false);
    if (_scanner.getToken() === 6) {
      onSeparator(":");
      scanNext();
      if (!parseValue()) {
        handleError(4, [], [2, 5]);
      }
    } else {
      handleError(5, [], [2, 5]);
    }
    _jsonPath.pop();
    return true;
  }
  function parseObject() {
    onObjectBegin();
    scanNext();
    let needsComma = false;
    while (_scanner.getToken() !== 2 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 2 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (!parseProperty()) {
        handleError(4, [], [2, 5]);
      }
      needsComma = true;
    }
    onObjectEnd();
    if (_scanner.getToken() !== 2) {
      handleError(7, [2], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseArray() {
    onArrayBegin();
    scanNext();
    let isFirstElement = true;
    let needsComma = false;
    while (_scanner.getToken() !== 4 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 4 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (isFirstElement) {
        _jsonPath.push(0);
        isFirstElement = false;
      } else {
        _jsonPath[_jsonPath.length - 1]++;
      }
      if (!parseValue()) {
        handleError(4, [], [4, 5]);
      }
      needsComma = true;
    }
    onArrayEnd();
    if (!isFirstElement) {
      _jsonPath.pop();
    }
    if (_scanner.getToken() !== 4) {
      handleError(8, [4], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseValue() {
    switch (_scanner.getToken()) {
      case 3:
        return parseArray();
      case 1:
        return parseObject();
      case 10:
        return parseString(true);
      default:
        return parseLiteral();
    }
  }
  scanNext();
  if (_scanner.getToken() === 17) {
    if (options.allowEmptyContent) {
      return true;
    }
    handleError(4, [], []);
    return false;
  }
  if (!parseValue()) {
    handleError(4, [], []);
    return false;
  }
  if (_scanner.getToken() !== 17) {
    handleError(9, [], []);
  }
  return true;
}
function getNodeType(value) {
  switch (typeof value) {
    case "boolean":
      return "boolean";
    case "number":
      return "number";
    case "string":
      return "string";
    case "object": {
      if (!value) {
        return "null";
      } else if (Array.isArray(value)) {
        return "array";
      }
      return "object";
    }
    default:
      return "null";
  }
}

// node_modules/jsonc-parser/lib/esm/impl/edit.js
function setProperty(text, originalPath, value, options) {
  const path = originalPath.slice();
  const errors = [];
  const root = parseTree(text, errors);
  let parent = undefined;
  let lastSegment = undefined;
  while (path.length > 0) {
    lastSegment = path.pop();
    parent = findNodeAtLocation(root, path);
    if (parent === undefined && value !== undefined) {
      if (typeof lastSegment === "string") {
        value = { [lastSegment]: value };
      } else {
        value = [value];
      }
    } else {
      break;
    }
  }
  if (!parent) {
    if (value === undefined) {
      throw new Error("Can not delete in empty document");
    }
    return withFormatting(text, { offset: root ? root.offset : 0, length: root ? root.length : 0, content: JSON.stringify(value) }, options);
  } else if (parent.type === "object" && typeof lastSegment === "string" && Array.isArray(parent.children)) {
    const existing = findNodeAtLocation(parent, [lastSegment]);
    if (existing !== undefined) {
      if (value === undefined) {
        if (!existing.parent) {
          throw new Error("Malformed AST");
        }
        const propertyIndex = parent.children.indexOf(existing.parent);
        let removeBegin;
        let removeEnd = existing.parent.offset + existing.parent.length;
        if (propertyIndex > 0) {
          let previous = parent.children[propertyIndex - 1];
          removeBegin = previous.offset + previous.length;
        } else {
          removeBegin = parent.offset + 1;
          if (parent.children.length > 1) {
            let next = parent.children[1];
            removeEnd = next.offset;
          }
        }
        return withFormatting(text, { offset: removeBegin, length: removeEnd - removeBegin, content: "" }, options);
      } else {
        return withFormatting(text, { offset: existing.offset, length: existing.length, content: JSON.stringify(value) }, options);
      }
    } else {
      if (value === undefined) {
        return [];
      }
      const newProperty = `${JSON.stringify(lastSegment)}: ${JSON.stringify(value)}`;
      const index = options.getInsertionIndex ? options.getInsertionIndex(parent.children.map((p) => p.children[0].value)) : parent.children.length;
      let edit;
      if (index > 0) {
        let previous = parent.children[index - 1];
        edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
      } else if (parent.children.length === 0) {
        edit = { offset: parent.offset + 1, length: 0, content: newProperty };
      } else {
        edit = { offset: parent.offset + 1, length: 0, content: newProperty + "," };
      }
      return withFormatting(text, edit, options);
    }
  } else if (parent.type === "array" && typeof lastSegment === "number" && Array.isArray(parent.children)) {
    const insertIndex = lastSegment;
    if (insertIndex === -1) {
      const newProperty = `${JSON.stringify(value)}`;
      let edit;
      if (parent.children.length === 0) {
        edit = { offset: parent.offset + 1, length: 0, content: newProperty };
      } else {
        const previous = parent.children[parent.children.length - 1];
        edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
      }
      return withFormatting(text, edit, options);
    } else if (value === undefined && parent.children.length >= 0) {
      const removalIndex = lastSegment;
      const toRemove = parent.children[removalIndex];
      let edit;
      if (parent.children.length === 1) {
        edit = { offset: parent.offset + 1, length: parent.length - 2, content: "" };
      } else if (parent.children.length - 1 === removalIndex) {
        let previous = parent.children[removalIndex - 1];
        let offset = previous.offset + previous.length;
        let parentEndOffset = parent.offset + parent.length;
        edit = { offset, length: parentEndOffset - 2 - offset, content: "" };
      } else {
        edit = { offset: toRemove.offset, length: parent.children[removalIndex + 1].offset - toRemove.offset, content: "" };
      }
      return withFormatting(text, edit, options);
    } else if (value !== undefined) {
      let edit;
      const newProperty = `${JSON.stringify(value)}`;
      if (!options.isArrayInsertion && parent.children.length > lastSegment) {
        const toModify = parent.children[lastSegment];
        edit = { offset: toModify.offset, length: toModify.length, content: newProperty };
      } else if (parent.children.length === 0 || lastSegment === 0) {
        edit = { offset: parent.offset + 1, length: 0, content: parent.children.length === 0 ? newProperty : newProperty + "," };
      } else {
        const index = lastSegment > parent.children.length ? parent.children.length : lastSegment;
        const previous = parent.children[index - 1];
        edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
      }
      return withFormatting(text, edit, options);
    } else {
      throw new Error(`Can not ${value === undefined ? "remove" : options.isArrayInsertion ? "insert" : "modify"} Array index ${insertIndex} as length is not sufficient`);
    }
  } else {
    throw new Error(`Can not add ${typeof lastSegment !== "number" ? "index" : "property"} to parent of type ${parent.type}`);
  }
}
function withFormatting(text, edit, options) {
  if (!options.formattingOptions) {
    return [edit];
  }
  let newText = applyEdit(text, edit);
  let begin = edit.offset;
  let end = edit.offset + edit.content.length;
  if (edit.length === 0 || edit.content.length === 0) {
    while (begin > 0 && !isEOL(newText, begin - 1)) {
      begin--;
    }
    while (end < newText.length && !isEOL(newText, end)) {
      end++;
    }
  }
  const edits = format(newText, { offset: begin, length: end - begin }, { ...options.formattingOptions, keepLines: false });
  for (let i = edits.length - 1;i >= 0; i--) {
    const edit = edits[i];
    newText = applyEdit(newText, edit);
    begin = Math.min(begin, edit.offset);
    end = Math.max(end, edit.offset + edit.length);
    end += edit.content.length - edit.length;
  }
  const editLength = text.length - (newText.length - end) - begin;
  return [{ offset: begin, length: editLength, content: newText.substring(begin, end) }];
}
function applyEdit(text, edit) {
  return text.substring(0, edit.offset) + edit.content + text.substring(edit.offset + edit.length);
}

// node_modules/jsonc-parser/lib/esm/main.js
var ScanError;
(function(ScanError) {
  ScanError[ScanError["None"] = 0] = "None";
  ScanError[ScanError["UnexpectedEndOfComment"] = 1] = "UnexpectedEndOfComment";
  ScanError[ScanError["UnexpectedEndOfString"] = 2] = "UnexpectedEndOfString";
  ScanError[ScanError["UnexpectedEndOfNumber"] = 3] = "UnexpectedEndOfNumber";
  ScanError[ScanError["InvalidUnicode"] = 4] = "InvalidUnicode";
  ScanError[ScanError["InvalidEscapeCharacter"] = 5] = "InvalidEscapeCharacter";
  ScanError[ScanError["InvalidCharacter"] = 6] = "InvalidCharacter";
})(ScanError || (ScanError = {}));
var SyntaxKind;
(function(SyntaxKind) {
  SyntaxKind[SyntaxKind["OpenBraceToken"] = 1] = "OpenBraceToken";
  SyntaxKind[SyntaxKind["CloseBraceToken"] = 2] = "CloseBraceToken";
  SyntaxKind[SyntaxKind["OpenBracketToken"] = 3] = "OpenBracketToken";
  SyntaxKind[SyntaxKind["CloseBracketToken"] = 4] = "CloseBracketToken";
  SyntaxKind[SyntaxKind["CommaToken"] = 5] = "CommaToken";
  SyntaxKind[SyntaxKind["ColonToken"] = 6] = "ColonToken";
  SyntaxKind[SyntaxKind["NullKeyword"] = 7] = "NullKeyword";
  SyntaxKind[SyntaxKind["TrueKeyword"] = 8] = "TrueKeyword";
  SyntaxKind[SyntaxKind["FalseKeyword"] = 9] = "FalseKeyword";
  SyntaxKind[SyntaxKind["StringLiteral"] = 10] = "StringLiteral";
  SyntaxKind[SyntaxKind["NumericLiteral"] = 11] = "NumericLiteral";
  SyntaxKind[SyntaxKind["LineCommentTrivia"] = 12] = "LineCommentTrivia";
  SyntaxKind[SyntaxKind["BlockCommentTrivia"] = 13] = "BlockCommentTrivia";
  SyntaxKind[SyntaxKind["LineBreakTrivia"] = 14] = "LineBreakTrivia";
  SyntaxKind[SyntaxKind["Trivia"] = 15] = "Trivia";
  SyntaxKind[SyntaxKind["Unknown"] = 16] = "Unknown";
  SyntaxKind[SyntaxKind["EOF"] = 17] = "EOF";
})(SyntaxKind || (SyntaxKind = {}));
var parseTree2 = parseTree;
var findNodeAtLocation2 = findNodeAtLocation;
var getNodeValue2 = getNodeValue;
var ParseErrorCode;
(function(ParseErrorCode) {
  ParseErrorCode[ParseErrorCode["InvalidSymbol"] = 1] = "InvalidSymbol";
  ParseErrorCode[ParseErrorCode["InvalidNumberFormat"] = 2] = "InvalidNumberFormat";
  ParseErrorCode[ParseErrorCode["PropertyNameExpected"] = 3] = "PropertyNameExpected";
  ParseErrorCode[ParseErrorCode["ValueExpected"] = 4] = "ValueExpected";
  ParseErrorCode[ParseErrorCode["ColonExpected"] = 5] = "ColonExpected";
  ParseErrorCode[ParseErrorCode["CommaExpected"] = 6] = "CommaExpected";
  ParseErrorCode[ParseErrorCode["CloseBraceExpected"] = 7] = "CloseBraceExpected";
  ParseErrorCode[ParseErrorCode["CloseBracketExpected"] = 8] = "CloseBracketExpected";
  ParseErrorCode[ParseErrorCode["EndOfFileExpected"] = 9] = "EndOfFileExpected";
  ParseErrorCode[ParseErrorCode["InvalidCommentToken"] = 10] = "InvalidCommentToken";
  ParseErrorCode[ParseErrorCode["UnexpectedEndOfComment"] = 11] = "UnexpectedEndOfComment";
  ParseErrorCode[ParseErrorCode["UnexpectedEndOfString"] = 12] = "UnexpectedEndOfString";
  ParseErrorCode[ParseErrorCode["UnexpectedEndOfNumber"] = 13] = "UnexpectedEndOfNumber";
  ParseErrorCode[ParseErrorCode["InvalidUnicode"] = 14] = "InvalidUnicode";
  ParseErrorCode[ParseErrorCode["InvalidEscapeCharacter"] = 15] = "InvalidEscapeCharacter";
  ParseErrorCode[ParseErrorCode["InvalidCharacter"] = 16] = "InvalidCharacter";
})(ParseErrorCode || (ParseErrorCode = {}));
function modify(text, path, value, options) {
  return setProperty(text, path, value, options);
}
function applyEdits(text, edits) {
  let sortedEdits = edits.slice(0).sort((a, b) => {
    const diff = a.offset - b.offset;
    if (diff === 0) {
      return a.length - b.length;
    }
    return diff;
  });
  let lastModifiedOffset = text.length;
  for (let i = sortedEdits.length - 1;i >= 0; i--) {
    let e = sortedEdits[i];
    if (e.offset + e.length <= lastModifiedOffset) {
      text = applyEdit(text, e);
    } else {
      throw new Error("Overlapping edit");
    }
    lastModifiedOffset = e.offset;
  }
  return text;
}

// src/features/native-mcp-config/model/config.ts
var NATIVE_MCP_PROTOCOLS = ["auto", "legacy", "2026-07-28"];
var NATIVE_MCP_TIMEOUT_FIELDS = ["startup", "catalog", "execution"];
function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function isProtocol(value) {
  return typeof value === "string" && NATIVE_MCP_PROTOCOLS.includes(value);
}
function isPositiveInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function sanitizeNativeMcpFields(value) {
  if (!isPlainObject(value))
    return {};
  const fields = {};
  for (const key of ["disabled", "codemode", "pool"]) {
    if (typeof value[key] === "boolean")
      fields[key] = value[key];
  }
  if (isProtocol(value.protocol))
    fields.protocol = value.protocol;
  if (isPlainObject(value.timeout)) {
    const timeout = {};
    for (const key of NATIVE_MCP_TIMEOUT_FIELDS) {
      if (isPositiveInteger(value.timeout[key]))
        timeout[key] = value.timeout[key];
    }
    if (Object.keys(timeout).length > 0)
      fields.timeout = timeout;
  }
  return fields;
}
function parseBooleanPatchValue(key, candidate) {
  if (candidate !== null && typeof candidate !== "boolean")
    throw new Error(`${key} must be a boolean or null.`);
  return candidate;
}
function parseProtocolPatchValue(candidate) {
  if (candidate !== null && !isProtocol(candidate))
    throw new Error("protocol must be auto, legacy, 2026-07-28 or null.");
  return candidate;
}
function parseTimeoutPatch(candidate) {
  if (!isPlainObject(candidate) || Object.keys(candidate).length === 0)
    throw new Error("timeout changes must be a non-empty object.");
  const timeout = {};
  for (const [field, amount] of Object.entries(candidate)) {
    if (!NATIVE_MCP_TIMEOUT_FIELDS.includes(field))
      throw new Error(`Unknown timeout field: ${field}.`);
    if (amount !== null && !isPositiveInteger(amount))
      throw new Error(`timeout.${field} must be a positive integer or null.`);
    timeout[field] = amount;
  }
  return timeout;
}
function applyPatchField(key, candidate, patch) {
  if (key === "disabled" || key === "codemode" || key === "pool") {
    patch[key] = parseBooleanPatchValue(key, candidate);
    return;
  }
  if (key === "protocol") {
    patch.protocol = parseProtocolPatchValue(candidate);
    return;
  }
  if (key === "timeout") {
    patch.timeout = parseTimeoutPatch(candidate);
    return;
  }
  throw new Error(`Unknown MCP configuration field: ${key}.`);
}
function parseNativeMcpPatch(value) {
  if (!isPlainObject(value))
    throw new Error("The MCP configuration changes are invalid.");
  const keys = Object.keys(value);
  if (keys.length === 0)
    throw new Error("Choose at least one setting to change.");
  const patch = {};
  for (const key of keys)
    applyPatchField(key, value[key], patch);
  return patch;
}
function uniqueChild(node, key) {
  if (node.type !== "object")
    return;
  const matches = node.children?.filter((child) => child.children?.[0]?.value === key) ?? [];
  if (matches.length > 1)
    throw new Error("Duplicate configuration keys require manual review. No changes were made.");
}
function findUniquePath(root, path) {
  let node = root;
  for (const key of path) {
    if (node.type !== "object")
      return;
    uniqueChild(node, key);
    const property = node.children?.find((child) => child.children?.[0]?.value === key);
    const next = property?.children?.[1];
    if (!next)
      return;
    node = next;
  }
  return node;
}
function parseRoot(text) {
  const errors = [];
  const root = parseTree2(text, errors, { allowTrailingComma: true });
  if (!root || errors.length > 0 || root.type !== "object")
    throw new Error("The configuration is not valid JSONC. No changes were made.");
  return root;
}
function assertUniqueServerFields(node) {
  for (const key of ["disabled", "codemode", "pool", "protocol", "timeout"])
    uniqueChild(node, key);
  const timeout = node.children?.find((child) => child.children?.[0]?.value === "timeout")?.children?.[1];
  if (timeout?.type !== "object")
    return;
  for (const key of NATIVE_MCP_TIMEOUT_FIELDS)
    uniqueChild(timeout, key);
}
function locateServer(root, server) {
  if (!server)
    throw new Error("An MCP server name is required.");
  const paths = server === "servers" ? [["mcp", "servers", server]] : [
    ["mcp", "servers", server],
    ["mcp", server]
  ];
  const matches = [];
  for (const path of paths) {
    const node = findUniquePath(root, path);
    if (!node)
      continue;
    if (node.type !== "object")
      throw new Error("This MCP server definition cannot be edited safely. Review the file manually.");
    const value = getNodeValue2(node);
    if (!isPlainObject(value))
      throw new Error("This MCP server definition cannot be edited safely. Review the file manually.");
    if (value.type !== undefined && value.type !== "local" && value.type !== "remote")
      throw new Error("This MCP server definition cannot be edited safely. Review the file manually.");
    assertUniqueServerFields(node);
    matches.push({ path, node, value });
  }
  if (matches.length > 1)
    throw new Error("The server definition is ambiguous. Review the source file manually.");
  if (matches.length === 0)
    throw new Error(`MCP server "${server}" is not defined in this file. Refresh and try again.`);
  return matches[0];
}
function inspectNativeMcpServer(source, server) {
  if (source.length > 1e6)
    throw new Error("The configuration is too large to edit safely.");
  const text = source.startsWith("\uFEFF") ? source.slice(1) : source;
  const root = parseRoot(text);
  const match = locateServer(root, server);
  const timeout = match.node.children?.find((child) => child.children?.[0]?.value === "timeout")?.children?.[1];
  return {
    type: typeof match.value.type === "string" ? match.value.type : undefined,
    fields: sanitizeNativeMcpFields(match.value),
    rawValue: match.value,
    timeoutNode: timeout
  };
}
function setOrRemove(text, path, value) {
  const options = {
    formattingOptions: {
      insertSpaces: !/^\t/mu.test(text),
      tabSize: 2,
      eol: text.includes(`\r
`) ? `\r
` : `
`
    }
  };
  const edits = modify(text, path, value === null ? undefined : value, options);
  return applyEdits(text, edits);
}
function sameLeaf(current, next) {
  if (next === null)
    return current === undefined;
  return current === next;
}
function applyLeafChange(text, path, current, next, label) {
  if (next === null && current === undefined)
    throw new Error(`Cannot clear ${label} because it is not set in this source file.`);
  if (sameLeaf(current, next))
    return text;
  return setOrRemove(text, path, next);
}
function applySimpleFields(text, located, patch) {
  let nextText = text;
  for (const key of ["disabled", "codemode", "pool", "protocol"]) {
    if (!Object.hasOwn(patch, key))
      continue;
    const next = patch[key];
    if (next === undefined)
      continue;
    const current = Object.hasOwn(located.value, key) ? located.value[key] : undefined;
    nextText = applyLeafChange(nextText, [...located.path, key], current, next, key);
  }
  return nextText;
}
function applyTimeoutChanges(text, located, timeoutPatch) {
  if (!timeoutPatch)
    return text;
  const originalTimeout = isPlainObject(located.value.timeout) ? located.value.timeout : {};
  let nextText = text;
  let changed = false;
  for (const field of NATIVE_MCP_TIMEOUT_FIELDS) {
    if (!Object.hasOwn(timeoutPatch, field))
      continue;
    const next = timeoutPatch[field];
    if (next === undefined)
      continue;
    const current = Object.hasOwn(originalTimeout, field) ? originalTimeout[field] : undefined;
    if (next === null && current === undefined)
      throw new Error(`Cannot clear timeout.${field} because it is not set in this source file.`);
    if (sameLeaf(current, next))
      continue;
    nextText = setOrRemove(nextText, [...located.path, "timeout", field], next);
    changed = true;
  }
  if (!changed)
    return nextText;
  const nextRoot = parseRoot(nextText);
  const nextTimeout = findUniquePath(nextRoot, [...located.path, "timeout"]);
  if (nextTimeout?.type === "object" && (nextTimeout.children?.length ?? 0) === 0)
    return setOrRemove(nextText, [...located.path, "timeout"], null);
  return nextText;
}
function patchNativeMcpConfig(source, server, changes) {
  if (source.length > 1e6)
    throw new Error("The configuration is too large to edit safely.");
  const patch = parseNativeMcpPatch(changes);
  const prefix = source.startsWith("\uFEFF") ? "\uFEFF" : "";
  const originalText = source.slice(prefix.length);
  const root = parseRoot(originalText);
  const located = locateServer(root, server);
  const timeoutNode = findNodeAtLocation2(root, [...located.path, "timeout"]);
  if (patch.timeout && timeoutNode && timeoutNode.type !== "object")
    throw new Error("timeout must be an object before its fields can be edited.");
  let text = applySimpleFields(originalText, located, patch);
  text = applyTimeoutChanges(text, located, patch.timeout);
  return prefix + text;
}
// src/features/native-mcp-config/rpc.ts
var text3 = { type: "string", minLength: 1, maxLength: 1e6 };
var sessionText = { type: "string", maxLength: 1e6 };
var NativeMcpConfigRpc = {
  id: "opencode-mcp-deck.native-config",
  methods: {
    state: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, entries: text3 },
        required: ["entries"],
        additionalProperties: false
      },
      output: text3
    },
    preview: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, path: text3, server: text3, changes: text3 },
        required: ["path", "server", "changes"],
        additionalProperties: false
      },
      output: {
        type: "object",
        properties: { token: text3, path: text3 },
        required: ["token", "path"],
        additionalProperties: false
      }
    },
    save: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, token: text3 },
        required: ["token"],
        additionalProperties: false
      },
      output: {
        type: "object",
        properties: { file: text3 },
        required: ["file"],
        additionalProperties: false
      }
    }
  },
  events: {}
};

// src/features/native-mcp-config/server.ts
var MAX_CONFIG_BYTES = 1e6;
var PREVIEW_LIFETIME = 300000;
var MAX_PREVIEWS = 20;
var pathLocks = new Map;
function isPlainObject2(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function isConfigPath(path) {
  return isAbsolute4(path) && !path.includes("\x00") && /\.jsonc?$/iu.test(path);
}
function isInside(parent, child) {
  const target = relative(resolve4(parent), resolve4(child));
  return target.length > 0 && target !== ".." && !target.startsWith(`..${sep}`) && !isAbsolute4(target);
}
function isOpenCodeNamedConfig(path) {
  const name = basename(path).toLowerCase();
  if (name === "opencode.json" || name === "opencode.jsonc")
    return true;
  return basename(dirname(path)).toLowerCase() === ".opencode";
}
function samePath(left, right) {
  const a = resolve4(left);
  const b = resolve4(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}
function isAncestorConfig(candidate, hostDirectory) {
  const name = basename(candidate).toLowerCase();
  if (name !== "opencode.json" && name !== "opencode.jsonc")
    return false;
  let dir = dirname(resolve4(candidate));
  if (basename(dir).toLowerCase() === ".opencode")
    dir = dirname(dir);
  return samePath(dir, hostDirectory) || isInside(dir, hostDirectory);
}
function configScope(canonicalPath, canonicalHostDir, canonicalConfigRoot, inGlobalRaw = false) {
  if (inGlobalRaw || isInside(canonicalConfigRoot, canonicalPath) || samePath(canonicalConfigRoot, canonicalPath))
    return "global";
  if (isInside(canonicalHostDir, canonicalPath) || samePath(canonicalHostDir, canonicalPath))
    return "project";
  return "shared";
}
function optionalSessionID(value) {
  return typeof value === "string" ? value : "";
}
function parseEntries(source) {
  let value;
  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error("The discovered OpenCode configuration is invalid.", { cause: error });
  }
  if (!Array.isArray(value))
    throw new Error("The discovered OpenCode configuration is invalid.");
  const entries = [];
  for (const raw of value) {
    if (!isPlainObject2(raw))
      throw new Error("The discovered OpenCode configuration is invalid.");
    const entry = { servers: new Map };
    if (raw.path !== undefined) {
      if (typeof raw.path !== "string" || raw.path.length === 0)
        throw new Error("The discovered OpenCode configuration path is invalid.");
      entry.path = raw.path;
    }
    if (raw.servers !== undefined) {
      if (!isPlainObject2(raw.servers))
        throw new Error("The discovered OpenCode MCP configuration is invalid.");
      const pairs = Object.entries(raw.servers);
      for (const [name, rawServer] of pairs) {
        if (!name || !isPlainObject2(rawServer))
          throw new Error("The discovered OpenCode MCP configuration is invalid.");
        const type = rawServer.type === "local" || rawServer.type === "remote" ? rawServer.type : undefined;
        entry.servers.set(name, {
          ...type && { type },
          fields: sanitizeNativeMcpFields(rawServer)
        });
      }
    }
    entries.push(entry);
  }
  return entries;
}
function mergeTimeout(base, next) {
  if (!base && !next)
    return;
  return { ...base, ...next };
}
function mergeFields(base, next) {
  const fields = { ...base, ...next };
  if (base?.timeout || next?.timeout)
    fields.timeout = mergeTimeout(base?.timeout, next?.timeout);
  return fields;
}
function listServers(entries) {
  const merged = new Map;
  for (const entry of entries) {
    for (const [name, definition] of entry.servers) {
      const current = merged.get(name) ?? { fields: {}, inheritedFields: {} };
      current.inheritedFields = current.fields;
      current.fields = mergeFields(current.fields, definition.fields);
      if (definition.type)
        current.type = definition.type;
      current.source = entry.path;
      merged.set(name, current);
    }
  }
  return [...merged].map(([name, value]) => ({ name, ...value })).sort((left, right) => left.name.localeCompare(right.name));
}
function errnoCode(error) {
  return error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : undefined;
}
async function resolveAllowedConfigPath(rawPath, hostDirectory, discoveredCanonical, allowDiscover = false) {
  if (!isConfigPath(rawPath))
    throw new Error("The configuration path is not an editable JSON/JSONC file.");
  const configRoot = opencodeConfigRoot();
  const [canonicalHostDir, canonicalConfigRoot] = await Promise.all([
    realpath(hostDirectory).catch(() => resolve4(hostDirectory)),
    realpath(configRoot).catch(() => resolve4(configRoot))
  ]);
  const canonical = await realpath(rawPath);
  if (!isConfigPath(canonical))
    throw new Error("The configuration path is not an editable JSON/JSONC file.");
  const inGlobalRaw = isInside(configRoot, rawPath) || isInside(canonicalConfigRoot, rawPath);
  const inProjectRaw = (isInside(hostDirectory, rawPath) || isInside(canonicalHostDir, rawPath)) && !inGlobalRaw;
  const crossesProject = inProjectRaw && !isInside(canonicalHostDir, canonical) && !isAncestorConfig(canonical, canonicalHostDir);
  const crossesGlobal = inGlobalRaw && !isInside(canonicalConfigRoot, canonical) && !isOpenCodeNamedConfig(canonical);
  if (crossesProject || crossesGlobal)
    throw new Error("This configuration source cannot be edited through a cross-scope symlink.");
  const allowed = isInside(canonicalHostDir, canonical) || isInside(canonicalConfigRoot, canonical) || inGlobalRaw && isOpenCodeNamedConfig(canonical) || isAncestorConfig(canonical, canonicalHostDir) || (allowDiscover || discoveredCanonical.has(canonical)) && isOpenCodeNamedConfig(canonical);
  if (!allowed)
    throw new Error("This configuration file is outside the allowed OpenCode configuration locations.");
  return {
    canonical,
    scope: configScope(canonical, canonicalHostDir, canonicalConfigRoot, inGlobalRaw)
  };
}
async function readSource(canonicalPath) {
  const handle = await open3(canonicalPath, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile())
      throw new Error("This configuration source is not a regular file.");
    if (info.size > MAX_CONFIG_BYTES)
      throw new Error("The configuration is too large to edit safely.");
    const source = await handle.readFile({ encoding: "utf8" });
    if (source.length > MAX_CONFIG_BYTES)
      throw new Error("The configuration is too large to edit safely.");
    return { source, mode: info.mode & 511 };
  } finally {
    await handle.close();
  }
}
async function writeAtomic(canonicalPath, content, mode) {
  const temporary = `${canonicalPath}.${process.pid}.${randomUUID7()}.tmp`;
  const fileMode = mode > 0 ? mode : 384;
  let handle;
  try {
    handle = await open3(temporary, "wx", fileMode);
    await handle.writeFile(content, "utf8");
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename2(temporary, canonicalPath);
  } finally {
    if (handle)
      await handle.close().catch(() => {});
    await unlink3(temporary).catch((error) => {
      if (errnoCode(error) !== "ENOENT")
        throw error;
    });
  }
}
async function withPathLock(canonicalPath, operation) {
  const previous = pathLocks.get(canonicalPath) ?? Promise.resolve();
  const { promise: current, resolve: release } = Promise.withResolvers();
  const tail = previous.then(() => current);
  pathLocks.set(canonicalPath, tail);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (pathLocks.get(canonicalPath) === tail)
      pathLocks.delete(canonicalPath);
  }
}
async function setupNativeMcpConfigServer(host) {
  const previews = new Map;
  const discoveredCanonical = new Set;
  async function verifySession(sessionID, signal) {
    signal.throwIfAborted();
    if (host.location.workspaceID)
      throw new Error("Native MCP configuration edits require a server-owned filesystem, not a workspace-placed filesystem.");
    if (!sessionID)
      return;
    const session = await host.session.get({ sessionID });
    signal.throwIfAborted();
    if (session.location.directory !== host.location.directory)
      throw new Error("Configuration session location changed. Refresh native MCP configuration.");
  }
  async function stateRequest(input, signal) {
    const sessionID = optionalSessionID(input.sessionID);
    await verifySession(sessionID, signal);
    const entries = parseEntries(input.entries ?? "[]");
    const sources = new Map;
    for (const entry of entries) {
      if (!entry.path || sources.has(entry.path))
        continue;
      if (!isConfigPath(entry.path)) {
        sources.set(entry.path, { error: "This configuration source is not an editable JSON/JSONC file." });
        continue;
      }
      try {
        const resolved = await resolveAllowedConfigPath(entry.path, host.location.directory, discoveredCanonical, true);
        const { source } = await readSource(resolved.canonical);
        discoveredCanonical.add(resolved.canonical);
        sources.set(entry.path, { text: source, scope: resolved.scope });
      } catch (error) {
        const message = error instanceof Error && (error.message.includes("cross-scope symlink") || error.message.includes("allowed OpenCode configuration") || error.message.includes("too large") || error.message.includes("regular file")) ? error.message : "This configuration file could not be read.";
        sources.set(entry.path, { error: message });
      }
    }
    const warnings = [];
    const servers = [];
    for (const server of listServers(entries)) {
      const base = {
        name: server.name,
        type: server.type ?? "unknown",
        editable: false,
        fields: server.fields,
        explicitFields: {}
      };
      if (server.source) {
        base.source = server.source;
        base.scope = sources.get(server.source)?.scope ?? "shared";
      }
      if (!server.source) {
        base.reason = "No editable configuration file defines this server.";
        servers.push(base);
        continue;
      }
      const file = sources.get(server.source);
      if (!file?.text) {
        base.reason = file?.error ?? "This configuration file could not be read.";
        if (base.reason && !warnings.includes(base.reason))
          warnings.push(base.reason);
        servers.push(base);
        continue;
      }
      try {
        if (base.type === "unknown")
          throw new Error("The server type is unknown.");
        const inspected = inspectNativeMcpServer(file.text, server.name);
        base.fields = mergeFields(server.inheritedFields, inspected.fields);
        base.explicitFields = inspected.fields;
        base.editable = true;
      } catch (error) {
        base.reason = error instanceof Error ? error.message : "This configuration source cannot be edited safely.";
      }
      servers.push(base);
    }
    signal.throwIfAborted();
    const root = stateRoot();
    const serverId = await resolveServerIdentity(root, await sharedPreferencesStore(root).readOnlySnapshot());
    return JSON.stringify({ serverId, servers, warnings, ...panelOwners.has(host) && { ownsDeck: true } });
  }
  async function previewRequest(input, signal) {
    const sessionID = optionalSessionID(input.sessionID);
    await verifySession(sessionID, signal);
    const path = input.path;
    if (typeof path !== "string" || !isConfigPath(path))
      throw new Error("The configuration path is not an editable JSON/JSONC file.");
    const server = input.server;
    if (typeof server !== "string" || !server)
      throw new Error("An MCP server name is required.");
    let rawChanges;
    try {
      rawChanges = JSON.parse(input.changes ?? "");
    } catch (error) {
      throw new Error("The MCP configuration changes are invalid.", { cause: error });
    }
    const changes = parseNativeMcpPatch(rawChanges);
    let canonical;
    let original;
    try {
      const resolved = await resolveAllowedConfigPath(path, host.location.directory, discoveredCanonical);
      canonical = resolved.canonical;
      const loaded = await readSource(canonical);
      original = loaded.source;
    } catch (error) {
      if (errnoCode(error) === "ENOENT")
        throw new Error("The configuration file no longer exists. Refresh and try again.", { cause: error });
      if (error instanceof Error && (error.message.includes("not an editable") || error.message.includes("cross-scope symlink") || error.message.includes("allowed OpenCode configuration") || error.message.includes("too large") || error.message.includes("regular file")))
        throw error;
      throw new Error("This configuration file could not be read.", { cause: error });
    }
    signal.throwIfAborted();
    const inspected = inspectNativeMcpServer(original, server);
    const updated = patchNativeMcpConfig(original, server, changes);
    if (updated === original)
      throw new Error("These settings already match the configuration file.");
    const token = randomUUID7();
    previews.set(token, {
      sessionID,
      path,
      canonical,
      server,
      changes,
      original,
      originalServerJson: JSON.stringify(inspected.rawValue),
      updated,
      created: Date.now()
    });
    if (previews.size > MAX_PREVIEWS)
      previews.delete(previews.keys().next().value);
    return { token, path };
  }
  async function saveRequest(input, signal) {
    const sessionID = optionalSessionID(input.sessionID);
    await verifySession(sessionID, signal);
    const token = input.token;
    if (typeof token !== "string" || !token)
      throw new Error("The configuration change is invalid.");
    const preview = previews.get(token);
    if (!preview || preview.sessionID !== sessionID || Date.now() - preview.created > PREVIEW_LIFETIME)
      throw new Error("Native MCP configuration preview expired. Try again.");
    previews.delete(token);
    return withPathLock(preview.canonical, async () => {
      signal.throwIfAborted();
      let current;
      let mode;
      try {
        const resolved = await resolveAllowedConfigPath(preview.path, host.location.directory, discoveredCanonical);
        if (resolved.canonical !== preview.canonical)
          throw new Error("The configuration file changed. Try again.");
        const loaded = await readSource(preview.canonical);
        current = loaded.source;
        mode = loaded.mode;
      } catch (error) {
        if (errnoCode(error) === "ENOENT")
          throw new Error("The configuration file no longer exists. Try again.", { cause: error });
        if (error instanceof Error && error.message === "The configuration file changed. Try again.")
          throw error;
        throw new Error("This configuration file could not be read.", { cause: error });
      }
      signal.throwIfAborted();
      let nextContent = preview.updated;
      if (current !== preview.original) {
        try {
          const latest = inspectNativeMcpServer(current, preview.server);
          if (JSON.stringify(latest.rawValue) !== preview.originalServerJson)
            throw new Error("The configuration file changed. Try again.");
          nextContent = patchNativeMcpConfig(current, preview.server, preview.changes);
        } catch (error) {
          if (error instanceof Error && error.message === "The configuration file changed. Try again.")
            throw error;
          throw new Error("The configuration file changed. Try again.", { cause: error });
        }
      }
      await writeAtomic(preview.canonical, nextContent, mode);
      signal.throwIfAborted();
      try {
        const verified = await readSource(preview.canonical);
        if (verified.source !== nextContent)
          throw new Error("Could not verify the saved configuration. Inspect the file before trying again.");
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Could not verify"))
          throw error;
        throw new Error("Could not verify the saved configuration. Inspect the file before trying again.", {
          cause: error
        });
      }
      return { file: preview.path };
    });
  }
  const rpc = await host.rpc.register(NativeMcpConfigRpc, {
    state: (input, context) => stateRequest(input, context.signal),
    preview: (input, context) => previewRequest(input, context.signal),
    save: (input, context) => saveRequest(input, context.signal)
  });
  return async () => {
    previews.clear();
    discoveredCanonical.clear();
    await rpc.dispose();
  };
}

// src/features/sidebar-settings/server/mcp-defaults-server.ts
async function setupMcpDefaultsServer(host) {
  const rpc = await host.rpc.register(McpDeckDefaultsRpc, {
    defaults: (input, context) => configuredDefaultsRequest(host, input, context.signal)
  });
  return () => rpc.dispose();
}
// src/app/opencode-v2/server-plugin.ts
var server_plugin_default = Plugin.define({
  id: SERVER_PLUGIN_ID,
  async setup(host) {
    const [defaults, preferences, nativeConfig, command] = await Promise.all([
      setupMcpDefaultsServer(host),
      setupMcpDeckPreferencesServer(host),
      setupNativeMcpConfigServer(host),
      setupDeckCommand(host).catch(() => {})
    ]);
    return async () => {
      await Promise.allSettled([defaults(), preferences(), nativeConfig(), command?.()]);
    };
  }
});
export {
  server_plugin_default as default
};
