// @bun
import {
  PLUGIN_ID
} from "./chunk-g1wvkbk3.js";

// src/features/provider-limits/model/codex-app-server.ts
function createCodexAppServerClient2(input) {
  const command = input.command ?? ["codex", "app-server", "--stdio"];
  const timeoutMs = input.timeoutMs ?? 1e4;
  const pending = new Map;
  let child;
  let startup;
  let sequence = 0;
  let disposed = false;
  function failAll(error) {
    for (const [id, request] of pending) {
      clearTimeout(request.timer);
      request.cleanup();
      request.reject(error);
      pending.delete(id);
    }
  }
  function write(message) {
    if (!child?.stdin || typeof child.stdin === "number")
      throw new Error("Codex app-server is unavailable");
    Promise.resolve(child.stdin.write(`${JSON.stringify(message)}
`)).catch((error) => {
      failAll(error instanceof Error ? error : new Error("Codex app-server write failed"));
    });
  }
  function accept(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (typeof message.id !== "number")
      return;
    const request = pending.get(message.id);
    if (!request)
      return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    request.cleanup();
    if (message.error) {
      request.reject(new Error(message.error.code === -32601 ? "Codex app-server method unavailable" : "Codex app-server request failed"));
      return;
    }
    request.resolve(message.result);
  }
  function stop(process, error) {
    if (child !== process)
      return;
    child = undefined;
    startup = undefined;
    failAll(error);
    process.kill();
  }
  async function read(process) {
    const output = process.stdout;
    if (!output || typeof output === "number")
      return;
    const decoder = new TextDecoder;
    const reader = output.getReader();
    let buffer = "";
    try {
      while (true) {
        const next = await reader.read();
        if (next.done)
          break;
        buffer += decoder.decode(next.value, { stream: true });
        if (buffer.length > 1e6)
          throw new Error("Codex app-server response exceeds 1 MB");
        let end;
        while ((end = buffer.indexOf(`
`)) !== -1) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 1);
          if (line.length > 0)
            accept(line);
        }
      }
    } catch (error) {
      stop(process, error instanceof Error ? error : new Error("Codex app-server stream failed"));
    } finally {
      stop(process, new Error("Codex app-server closed"));
    }
  }
  function send(method, params, signal) {
    if (disposed)
      return Promise.reject(new DOMException("Codex app-server closed", "AbortError"));
    if (!child)
      return Promise.reject(new Error("Codex app-server is unavailable"));
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const abort = () => {
        const request = pending.get(id);
        if (!request)
          return;
        pending.delete(id);
        clearTimeout(request.timer);
        request.cleanup();
        reject(new DOMException("Codex request cancelled", "AbortError"));
      };
      const timer = setTimeout(() => {
        pending.delete(id);
        signal?.removeEventListener("abort", abort);
        reject(new Error("Codex app-server timed out"));
      }, timeoutMs);
      if (signal?.aborted) {
        clearTimeout(timer);
        reject(new DOMException("Codex request cancelled", "AbortError"));
        return;
      }
      signal?.addEventListener("abort", abort, { once: true });
      pending.set(id, { resolve, reject, timer, cleanup: () => signal?.removeEventListener("abort", abort) });
      try {
        write({ id, method, params });
      } catch (error) {
        abort();
        reject(error);
      }
    });
  }
  async function initialize() {
    if (disposed)
      throw new Error("Codex app-server is unavailable");
    const process = Bun.spawn([...command], { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
    child = process;
    read(process);
    process.exited.then(() => stop(process, new Error("Codex app-server closed")));
    try {
      await send("initialize", {
        clientInfo: { name: "opencode-navigator", title: "Navigator", version: input.version },
        capabilities: null
      });
      write({ method: "initialized" });
    } catch (error) {
      stop(process, error instanceof Error ? error : new Error("Codex initialization failed"));
      throw error;
    }
  }
  return {
    async request(method, params = {}, signal) {
      if (disposed)
        throw new DOMException("Codex app-server closed", "AbortError");
      const starting = startup ??= initialize();
      try {
        await starting;
      } catch (error) {
        if (startup === starting)
          startup = undefined;
        throw error;
      }
      return await send(method, params, signal);
    },
    dispose() {
      disposed = true;
      failAll(new DOMException("Codex app-server closed", "AbortError"));
      child?.kill();
    }
  };
}
// src/entities/provider-limit/model/types.ts
function windowScopeMatches(snapshot, window) {
  if (window.scope === "workspace")
    return Boolean(snapshot.workspaceId) && (window.modelID === undefined || window.modelID === snapshot.model.modelID);
  if (window.scope === "account")
    return Boolean(snapshot.accountId) && window.modelID === undefined;
  return window.modelID === snapshot.model.modelID;
}
function normalizeProviderQuota(snapshot) {
  if (!snapshot.providerId || !snapshot.providerName || !snapshot.model.providerID || !snapshot.model.modelID || !snapshot.model.sessionID || snapshot.workspaceId !== undefined && (typeof snapshot.workspaceId !== "string" || !snapshot.workspaceId.trim()) || !Number.isFinite(snapshot.fetchedAt)) {
    throw new Error("Invalid provider quota identity");
  }
  const windows = snapshot.windows.map((window) => {
    if (!window.id || !window.label || window.scope !== undefined && window.scope !== "account" && window.scope !== "model" && window.scope !== "workspace" || !windowScopeMatches(snapshot, window) || !window.unit || window.used !== undefined && !Number.isFinite(window.used) || window.remaining !== undefined && !Number.isFinite(window.remaining) || window.used === undefined && window.remaining === undefined && window.total === undefined || window.total !== undefined && (!Number.isFinite(window.total) || window.total < 0) || window.durationMinutes !== undefined && (!Number.isFinite(window.durationMinutes) || window.durationMinutes < 0) || window.resetsAt !== undefined && !Number.isFinite(window.resetsAt)) {
      throw new Error("Quota window does not match the selected model or contains invalid values");
    }
    return { ...window };
  });
  const bankedResets = snapshot.bankedResets;
  const balances = snapshot.balances?.map((balance) => {
    if (!balance.id || !balance.label || balance.scope !== "account" && balance.scope !== "key" || balance.amount === undefined && !balance.unlimited || balance.amount !== undefined && (typeof balance.amount !== "string" || !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(balance.amount) || !Number.isFinite(Number(balance.amount))) || balance.unit !== undefined && (typeof balance.unit !== "string" || !balance.unit))
      throw new Error("Invalid provider balance");
    return { ...balance };
  });
  if (bankedResets && (!Number.isSafeInteger(bankedResets.availableCount) || bankedResets.availableCount < 0)) {
    throw new Error("Invalid banked reset count");
  }
  return {
    ...snapshot,
    windows,
    ...balances && { balances },
    ...bankedResets && {
      bankedResets: {
        availableCount: bankedResets.availableCount,
        ...bankedResets.credits && { credits: [...bankedResets.credits] }
      }
    }
  };
}
// src/entities/provider-limit/model/reset-credit-lifetime.ts
function remainingLabel(seconds) {
  if (seconds === 0)
    return "Expired";
  if (seconds < 60)
    return "Expires in less than a minute";
  for (const [unit, duration] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60]
  ]) {
    if (seconds < duration)
      continue;
    const count = Math.ceil(seconds / duration);
    return `Expires in ${count} ${unit}${count === 1 ? "" : "s"}`;
  }
  return "Expiry not supplied by the provider";
}
function resetCreditLifetime(credit, now) {
  const expiry = credit.expiresAt;
  if (expiry === undefined)
    return { label: "Expiry not supplied by the provider", remaining: undefined, expired: false };
  if (!Number.isFinite(expiry) || expiry <= 0 || !Number.isFinite(new Date(expiry * 1000).getTime()))
    return { label: "Expiry date is invalid", remaining: undefined, expired: false };
  const seconds = Math.max(0, expiry - now / 1000);
  const lifetime = expiry - credit.grantedAt;
  const remaining = Number.isFinite(credit.grantedAt) && credit.grantedAt >= 0 && lifetime > 0 ? Math.max(0, Math.min(1, seconds / lifetime)) : undefined;
  return { label: remainingLabel(seconds), remaining, expired: seconds === 0 };
}
// src/entities/provider-limit/model/account-identity.ts
var CHATGPT_METHODS = new Set(["chatgpt-browser", "chatgpt-headless", "chatgpt-token-sharing"]);
function providerAccountIdentity(provider, credentials) {
  if (!provider.integrationID || provider.activation === "disabled")
    return { status: "unsupported" };
  const active = credentials.filter((entry) => entry.integrationID === provider.integrationID && entry.active);
  if (active.length !== 1)
    return { status: "unavailable" };
  const credential = active[0];
  const id = `credential:${credential.id}`;
  if (credential.value.type === "external")
    return { status: "unsupported", id };
  const providerID = provider.canonical ?? provider.id;
  if (credential.value.type === "key")
    return { status: "ready", id, method: "api", providerID };
  if (provider.integrationID !== "openai")
    return { status: "ready", id, method: "oauth", providerID };
  if (!credential.value.methodID || !CHATGPT_METHODS.has(credential.value.methodID))
    return { status: "unsupported", id };
  const account = credential.value.metadata?.accountID;
  const accountID = typeof account === "string" && account.trim() ? account : undefined;
  const header = Object.entries(provider.headers ?? {}).find(([name]) => name.toLowerCase() === "chatgpt-account-id")?.[1];
  if (accountID && header && header !== accountID)
    return { status: "loading" };
  return { status: "ready", id, method: "oauth", providerID, ...accountID && { accountID } };
}
// src/entities/provider-limit/model/controller.ts
import { createSignal as createSignal2, untrack } from "solid-js";

// src/shared/lib/request-state/model.ts
import { createSignal } from "solid-js";
var idle = { status: "idle" };
function isAbortError(cause) {
  return typeof DOMException !== "undefined" && cause instanceof DOMException && cause.name === "AbortError" || cause instanceof Error && cause.name === "AbortError" || typeof cause === "object" && cause !== null && "name" in cause && cause.name === "AbortError";
}
function isRetryableError(cause) {
  if (isAbortError(cause))
    return false;
  if (typeof cause !== "object" || cause === null)
    return true;
  const value = cause;
  const status = typeof value.status === "number" ? value.status : value.response?.status;
  if (typeof status !== "number")
    return true;
  return status === 408 || status === 425 || status === 429 || status >= 500;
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
  function state(target) {
    return states()[target] ?? idle;
  }
  function abort(target) {
    const request = active.get(target);
    if (!request)
      return;
    request.controller.abort();
    active.delete(target);
    const current = state(target);
    setStates((values) => ({
      ...values,
      [target]: current.lastSuccessfulAt ? { status: "ready", lastSuccessfulAt: current.lastSuccessfulAt } : idle
    }));
  }
  function abortAll() {
    for (const target of active.keys())
      abort(target);
  }
  lifecycleSignal?.addEventListener("abort", abortAll, { once: true });
  function start(target, operation, hasData, force = false) {
    const previous = active.get(target);
    if (previous && !force)
      return;
    previous?.controller.abort();
    const id = ++sequence;
    const controller = new AbortController;
    if (lifecycleSignal?.aborted)
      controller.abort(lifecycleSignal.reason);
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
      return active.get(target)?.id === id;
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
          setStates((values) => ({
            ...values,
            [target]: current.lastSuccessfulAt ? { status: "ready", lastSuccessfulAt: current.lastSuccessfulAt } : idle
          }));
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
  return { state, start, abort, abortAll };
}
// src/entities/provider-limit/model/controller.ts
function createProviderLimitsController2(adapters, selectedModel, signal, refreshContext) {
  const requests = createRequestState(signal);
  const pending = new Map;
  const [snapshots, setSnapshots] = createSignal2({});
  const targetKey = (model) => JSON.stringify(model);
  let activeKey;
  let targetAbort = new AbortController;
  function current() {
    const model = selectedModel();
    const adapter = model && adapters.find((candidate) => candidate.supports(model));
    const key = model ? targetKey(model) : undefined;
    if (activeKey !== key) {
      untrack(requests.abortAll);
      pending.clear();
      targetAbort.abort();
      targetAbort = new AbortController;
      activeKey = key;
    }
    return { model, adapter };
  }
  async function refresh(force = false) {
    if (force && refreshContext)
      await refreshContext();
    const { model, adapter } = current();
    if (!model || !adapter)
      return;
    const key = targetKey(model);
    const existing = pending.get(key);
    if (existing && !force)
      return existing;
    const request = requests.start(key, "read provider limits", Boolean(snapshots()[key]), force);
    if (!request)
      return;
    const promise = (async () => {
      try {
        const snapshot = normalizeProviderQuota(await adapter.read(model, request.signal, force));
        if (!request.isCurrent() || targetKey(current().model ?? model) !== key)
          return;
        setSnapshots((value) => ({ ...value, [key]: snapshot }));
        request.succeed();
      } catch (error) {
        const status = error?.status ?? error?.response?.status;
        if (status === 429 && request.isCurrent()) {
          setSnapshots((value) => ({
            ...value,
            [key]: {
              model,
              providerId: adapter.id,
              providerName: adapter.name,
              fetchedAt: Date.now(),
              availability: "rate_limited",
              windows: []
            }
          }));
          request.succeed();
        } else
          request.fail(error);
      } finally {
        request.finish();
      }
    })();
    pending.set(key, promise);
    try {
      await promise;
    } finally {
      if (pending.get(key) === promise)
        pending.delete(key);
    }
  }
  return {
    current,
    targetSignal() {
      current();
      return signal ? AbortSignal.any([signal, targetAbort.signal]) : targetAbort.signal;
    },
    refresh,
    snapshot() {
      const { model, adapter } = current();
      return model && adapter ? snapshots()[targetKey(model)] : undefined;
    },
    state() {
      const { model, adapter } = current();
      return model && adapter ? requests.state(targetKey(model)) : { status: "idle" };
    },
    dispose() {
      targetAbort.abort();
      requests.abortAll();
      pending.clear();
      for (const adapter of adapters)
        adapter.dispose?.();
    }
  };
}
// src/entities/provider-limit/model/workspace-usage.ts
function projectWorkspaceUsage(info, model, provider, costs = []) {
  if (!info.workspace.id || provider.id !== model.providerID || provider.integrationID !== "opencode")
    throw new Error("Workspace usage does not match the active provider");
  let windows = [];
  if (provider.id === "opencode-go") {
    windows = Object.entries(info.go ?? {}).map(([id, meter]) => {
      if (!Number.isFinite(meter.percent) || meter.percent < 0 || meter.percent > 100 || !Number.isFinite(meter.resetsAt))
        throw new Error("Invalid native Go meter");
      return {
        id: `go:${id}`,
        label: id,
        unit: "%",
        kind: "subscription",
        scope: "workspace",
        total: 100,
        used: meter.percent,
        remaining: 100 - meter.percent,
        resetsAt: meter.resetsAt / 1000,
        limited: meter.limited
      };
    });
  } else if (!(costs.length > 0 && costs.every((cost) => cost.input === 0))) {
    windows = info.budgets.flatMap((budget) => {
      const entry = budget.models.find((item) => item.providerID === model.providerID && item.modelID === model.modelID);
      if (budget.coverage === "models" && !entry)
        return [];
      const spent = budget.per === "model" && entry ? entry.spent ?? 0 : budget.spent;
      if ([spent, budget.limit, budget.resetsAt].some((value) => !Number.isFinite(value)) || spent < 0 || budget.limit < 0)
        throw new Error("Invalid native Console budget");
      return [
        {
          id: `budget:${budget.id}`,
          label: "Workspace budget",
          unit: "USD",
          kind: "configured_limit",
          scope: "workspace",
          ...budget.per === "model" && entry && { modelID: model.modelID },
          total: budget.limit,
          used: spent,
          remaining: Math.max(0, budget.limit - spent),
          resetsAt: budget.resetsAt / 1000,
          budget: { scope: budget.scope, per: budget.per, shared: budget.shared }
        }
      ];
    });
  }
  return {
    model,
    providerId: provider.id,
    providerName: provider.name,
    workspaceId: info.workspace.id,
    ...info.workspace.name && { workspaceName: info.workspace.name },
    fetchedAt: Date.now(),
    availability: "ready",
    windows,
    ...windows.length === 0 && {
      message: provider.id === "opencode-go" ? "No Go allowance was reported for this workspace." : "No workspace budgets apply to this model."
    }
  };
}
// src/features/provider-limits/model/codex-credit-balance.ts
function codexCreditBalance(usage) {
  const ordinary = usage.rateLimitsByLimitId?.codex;
  const legacy = usage.rateLimits;
  const bucket = ordinary ?? (legacy.limitId === "codex" || !legacy.limitId && !legacy.normalModelSlug ? legacy : undefined);
  const credit = bucket?.credits;
  if (!credit || bucket?.limitId && bucket.limitId !== "codex")
    return [];
  const base = { id: "codex.credits", label: "Credits", scope: "account", unit: "credits" };
  if (credit.unlimited)
    return [{ ...base, unlimited: true }];
  return typeof credit.balance === "string" && credit.balance.trim() !== "" ? [{ ...base, amount: credit.balance }] : [];
}

// src/features/provider-limits/model/codex-quota-windows.ts
function codexQuotaWindows(usage, modelID) {
  const buckets = new Map;
  const legacy = usage.rateLimits;
  if (legacy.limitId === "codex" || !legacy.limitId && !legacy.normalModelSlug)
    buckets.set("codex", legacy);
  const entries = Object.entries(usage.rateLimitsByLimitId ?? {});
  for (const [key, limit] of entries)
    buckets.set(limit.limitId ?? key, limit);
  if (legacy.limitId && !buckets.has(legacy.limitId))
    buckets.set(legacy.limitId, legacy);
  return [...buckets].flatMap(([id, limit]) => {
    const account = id === "codex";
    if (!account && limit.normalModelSlug !== modelID)
      return [];
    return ["primary", "secondary"].flatMap((name) => {
      const value = limit[name];
      if (!value)
        return [];
      return [
        {
          id: `${id}.${name}`,
          label: account ? `Codex account \xB7 ${name}` : `${limit.limitName ?? id} \xB7 ${name}`,
          limitID: id,
          ...account ? { scope: "account" } : { modelID },
          unit: "%",
          used: value.usedPercent,
          ...value.windowDurationMins !== null && { durationMinutes: value.windowDurationMins },
          ...value.resetsAt !== null && { resetsAt: value.resetsAt }
        }
      ];
    });
  });
}

// src/features/provider-limits/model/codex-quota-adapter.ts
function supportsCodexQuota(model) {
  return (model.providerID === "openai" || model.hostConnection?.providerID === "openai") && model.hostConnection?.method !== "api" && Boolean(model.accountID) && (!model.hostConnection || model.hostConnection.status === "ready");
}
function createCodexQuotaAdapter2(client, validateHost) {
  const adapter = {
    id: "codex",
    name: "Codex CLI",
    supports: supportsCodexQuota,
    ...validateHost && { validateHost },
    async discoverAccount(signal) {
      const account = await client.request("account/read", { refreshToken: false }, signal);
      if (account.account?.type !== "chatgpt")
        throw new Error("Sign in to Codex CLI with ChatGPT");
      const usage = await client.request("account/rateLimits/read", { supportsLunaReserve: false, excludeResetCreditDetails: true }, signal);
      if (!usage.accountId)
        throw new Error("Codex account identity is unavailable");
      return usage.accountId;
    },
    async read(model, signal) {
      const base = {
        model,
        providerId: "codex",
        providerName: "Codex CLI",
        fetchedAt: Date.now(),
        windows: []
      };
      if (validateHost && !await validateHost(model, signal))
        return { ...base, availability: "unauthenticated" };
      const account = await client.request("account/read", { refreshToken: false }, signal);
      if (account.account?.type !== "chatgpt")
        return { ...base, availability: "unauthenticated" };
      const usage = await client.request("account/rateLimits/read", { supportsLunaReserve: false, excludeResetCreditDetails: false }, signal);
      if (!usage.accountId || usage.accountId !== model.accountID)
        return { ...base, availability: "unauthenticated" };
      const windows = codexQuotaWindows(usage, model.modelID);
      const balances = codexCreditBalance(usage);
      const creditSummary = usage.rateLimitResetCredits;
      return normalizeProviderQuota({
        ...base,
        accountId: usage.accountId,
        availability: windows.length > 0 || balances.length > 0 ? "ready" : "unavailable",
        ordinaryUsageAllowed: usage.ordinaryUsageAllowed ?? undefined,
        windows,
        ...balances.length > 0 && { balances },
        ...windows.some((window) => window.scope === "account") && {
          message: "Codex account quota; shared across models, not a model-specific allowance."
        },
        ...windows.length === 0 && balances.length === 0 && {
          message: "Codex reported no applicable usage windows for this account and model."
        },
        ...creditSummary && {
          bankedResets: {
            availableCount: creditSummary.availableCount,
            ...creditSummary.credits && {
              credits: creditSummary.credits.map((credit) => ({
                id: credit.id,
                type: credit.resetType,
                status: credit.status,
                grantedAt: credit.grantedAt,
                ...credit.expiresAt !== null && { expiresAt: credit.expiresAt },
                ...credit.title && { title: credit.title },
                ...credit.description && { description: credit.description }
              }))
            }
          }
        }
      });
    },
    async prepareResetCreditConsumption(model, creditID, signal) {
      const snapshot = await adapter.read(model, signal);
      if (snapshot.availability === "unauthenticated" || !snapshot.accountId || snapshot.accountId !== model.accountID) {
        throw new Error("Codex account is unavailable or changed");
      }
      if (snapshot.availability !== "ready" || snapshot.ordinaryUsageAllowed !== false || snapshot.windows.length === 0) {
        throw new Error("Selected model has no eligible rate-limit window");
      }
      const credits = snapshot.bankedResets;
      if (!credits?.availableCount)
        throw new Error("Codex reset credit is unavailable");
      if (creditID) {
        const credit = credits.credits?.find((item) => item.id === creditID);
        if (!credit || credit.type !== "codexRateLimits" || credit.status !== "available" || credit.expiresAt !== undefined && credit.expiresAt <= Math.floor(Date.now() / 1000)) {
          throw new Error("Selected banked reset is no longer available");
        }
      }
      return snapshot;
    },
    async consumeResetCredit(model, attempt, signal) {
      if (!model.accountID || model.accountID !== attempt.accountID)
        throw new Error("Codex account changed");
      if (attempt.uncertain) {
        const latest = await adapter.read(model, signal);
        if (latest.accountId !== attempt.accountID)
          throw new Error("Codex account changed");
      } else
        await adapter.prepareResetCreditConsumption(model, attempt.creditID, signal);
      signal.throwIfAborted();
      if (validateHost && !await validateHost(model, signal))
        throw new Error("OpenCode account or connection changed");
      signal.throwIfAborted();
      const result = await client.request("account/rateLimitResetCredit/consume", { idempotencyKey: attempt.idempotencyKey, ...attempt.creditID && { creditId: attempt.creditID } }, signal);
      return result.outcome;
    },
    dispose: client.dispose
  };
  return adapter;
}
// src/features/provider-limits/model/account-link.tsx
import { createComponent as _$createComponent } from "@opentui/solid";
import { createSignal as createSignal3 } from "solid-js";
import { GuardedConfirmation } from "./tui.js";

// src/features/provider-limits/model/account-link-model.ts
var alwaysCurrent = () => true;

class CodexAccountMismatchError extends Error {
  constructor() {
    super("Sign in to Codex CLI with the account selected in OpenCode.");
    this.name = "CodexAccountMismatchError";
  }
}
function canLinkCodexAccount(model) {
  return (model.providerID === "openai" || model.hostConnection?.providerID === "openai") && model.hostConnection?.method !== "api" && (!model.hostConnection || model.hostConnection.status === "ready");
}
function createCodexAccountLinkModel(input) {
  const model = input.selected();
  const key = JSON.stringify(model);
  const current = () => !input.signal.aborted && (input.current ?? alwaysCurrent)() && JSON.stringify(input.selected()) === key;
  const validHost = async () => Boolean(model && (!input.adapter.validateHost || await input.adapter.validateHost(model, input.signal)));
  async function discover() {
    if (!model || !current() || !input.adapter.discoverAccount || !canLinkCodexAccount(model))
      return;
    if (!await validHost() || !current())
      return;
    const accountID = await input.adapter.discoverAccount(input.signal);
    if (!current())
      return;
    if (model.hostConnection?.accountID && model.hostConnection.accountID !== accountID)
      throw new CodexAccountMismatchError;
    return { accountID, model };
  }
  return {
    current,
    discover,
    async confirm(preview) {
      const latest = await discover();
      if (!latest || !current() || latest.accountID !== preview.accountID)
        return false;
      await input.bind(latest.model.providerID, latest.model.hostConnection?.id, latest.accountID);
      return true;
    }
  };
}

// src/features/provider-limits/model/account-link.tsx
function createCodexAccountLink(input) {
  const [busy, setBusy] = createSignal3(false);
  async function link() {
    const selected = input.model();
    if (busy() || !selected || selected.providerID !== "openai" && selected.hostConnection?.providerID !== "openai" || !input.adapter.discoverAccount)
      return;
    if (selected.hostConnection && selected.hostConnection.status !== "ready")
      return;
    const signal = input.api.lifecycle?.signal ?? new AbortController().signal;
    const model = createCodexAccountLinkModel({
      adapter: input.adapter,
      selected: input.model,
      signal,
      bind: input.preferences.setCodexConnectionBinding
    });
    const current = model.current;
    setBusy(true);
    try {
      const preview = await model.discover();
      if (!preview)
        return;
      const {
        accountID
      } = preview;
      async function confirm() {
        if (busy() || !current())
          return;
        setBusy(true);
        try {
          if (await model.confirm({
            accountID
          }))
            input.dialogs.back();
        } catch {
          if (current())
            input.api.ui.toast({
              variant: "warning",
              title: "Codex account",
              message: "Account verification failed; try again."
            });
        } finally {
          setBusy(false);
        }
      }
      input.dialogs.open(() => _$createComponent(GuardedConfirmation, {
        get api() {
          return input.api;
        },
        current,
        title: "Link Codex CLI account",
        get message() {
          return `Use Codex CLI account ${accountID} for ${selected.providerID}${selected.hostConnection?.id ? " connection" : ""} across models? Only confirm matching accounts.`;
        },
        onConfirm: () => void confirm()
      }));
    } catch (error) {
      if (current())
        input.api.ui.toast({
          variant: "warning",
          title: "Codex account",
          message: error instanceof CodexAccountMismatchError ? error.message : "Install a supported Codex CLI and sign in with ChatGPT, then try again."
        });
    } finally {
      setBusy(false);
    }
  }
  return {
    link,
    busy
  };
}
// src/features/provider-limits/ui/quota-window-row.tsx
import { effect as _$effect2 } from "@opentui/solid";
import { insert as _$insert2 } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent3 } from "@opentui/solid";
import { setProp as _$setProp2 } from "@opentui/solid";
import { createElement as _$createElement2 } from "@opentui/solid";
import { Show as Show2, createSignal as createSignal5, untrack as untrack2 } from "solid-js";
import { useIcons as useIcons2 } from "./tui.js";

// src/features/provider-limits/model/quota-period.ts
function duration(seconds) {
  if (seconds < 60)
    return "<1m";
  const minutes = Math.ceil(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  if (days)
    return `${days}d ${hours}h`;
  if (hours)
    return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
}
function quotaPeriod(window, now) {
  const reset = window.resetsAt;
  const missing = {
    ratio: undefined,
    seconds: undefined,
    active: false,
    countdown: "Reset time unknown",
    detail: "Period progress unknown"
  };
  if (reset === undefined)
    return missing;
  if (!Number.isFinite(now) || !Number.isFinite(reset) || reset <= 0 || !Number.isFinite(new Date(reset * 1000).getTime()))
    return { ...missing, countdown: "Reset date invalid" };
  const seconds = reset - now / 1000;
  const countdown = seconds <= 0 ? "Reset due; refresh to verify" : `Reset in ${duration(seconds)}`;
  const dated = { ...missing, seconds, countdown };
  const length = window.durationMinutes;
  if (length === undefined)
    return { ...dated, detail: "Period duration unknown" };
  if (!Number.isFinite(length * 60) || length <= 0)
    return { ...dated, detail: "Period duration invalid" };
  if (seconds > length * 60)
    return { ...dated, detail: "Window has not started; progress unknown" };
  const ratio = Math.max(0, Math.min(1, seconds / (length * 60)));
  return { ...dated, ratio, active: seconds > 0, detail: `${Math.round(ratio * 100)}%` };
}
function quotaPace(quota, period) {
  if (quota === undefined || !Number.isFinite(quota) || !period.active || period.ratio === undefined)
    return "normal";
  const deficit = Math.round((period.ratio - quota) * 1e5) / 1000;
  if (deficit >= 30)
    return "red";
  if (deficit >= 15)
    return "orange";
  return deficit > 0 ? "yellow" : "normal";
}
var quotaPaceLabels = {
  normal: "",
  yellow: "Above pace",
  orange: "High usage pace",
  red: "Critical usage pace"
};

// src/features/provider-limits/model/quota-presentation.ts
function measurement(window, remaining) {
  if (remaining !== undefined)
    return `${remaining}${window.unit === "%" ? "" : " "}${window.unit} left`;
  if (window.used !== undefined)
    return `${window.used} ${window.unit} used`;
  return `${window.total} ${window.unit} capacity`;
}
function resetTime(seconds, now) {
  if (seconds === undefined)
    return "Reset time unknown";
  if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(new Date(seconds * 1000).getTime()))
    return "Reset date invalid";
  const date = new Date(seconds * 1000);
  const clock = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date(now).toDateString())
    return `Resets ${clock}`;
  return `Resets ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${clock}`;
}
function quotaPresentation(window, now = Date.now()) {
  const total = window.unit === "%" ? 100 : window.total;
  const remaining = window.remaining ?? (total !== undefined && window.used !== undefined ? total - window.used : undefined);
  const ratio = remaining !== undefined && total !== undefined && total > 0 ? Math.max(0, Math.min(1, remaining / total)) : undefined;
  const period = quotaPeriod(window, now);
  const pace = quotaPace(ratio, period);
  const reset = resetTime(window.resetsAt, now);
  const resetSummary = period.seconds !== undefined && period.seconds > 0 ? `${period.countdown} \xB7 ${reset}` : period.countdown;
  return {
    value: measurement(window, remaining),
    compactValue: window.unit === "%" && ratio !== undefined ? `${Math.round(ratio * 100)}%` : measurement(window, remaining),
    ratio,
    reset,
    resetSummary,
    canToggleReset: reset.startsWith("Resets "),
    relativeReset: period.ratio === undefined ? `${period.countdown} \xB7 ${period.detail}` : period.countdown,
    absoluteReset: period.ratio === undefined ? `${reset} \xB7 ${period.detail}` : reset,
    period,
    pace,
    paceLabel: quotaPaceLabels[pace]
  };
}

// src/features/provider-limits/ui/quota-colors.ts
var quotaColors = { blue: "#42a5f5", yellow: "#c4a000", orange: "#ef8b2c", red: "#ef5350" };

// src/features/provider-limits/ui/quota-meter.tsx
import { effect as _$effect } from "@opentui/solid";
import { createComponent as _$createComponent2 } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { Show, createSignal as createSignal4 } from "solid-js";
import { subtleLineColor, useIcons } from "./tui.js";
function QuotaMeter(props) {
  const icons = useIcons();
  const [columns, setColumns] = createSignal4(0);
  const scale = () => {
    if (props.ratio === undefined)
      return {
        filled: "",
        unfilled: "Scale unknown"
      };
    const filled = Math.round(props.ratio * columns());
    const symbols = icons.style() === "text" ? ["=", "-"] : ["\u2501", "\u2500"];
    let line = symbols[0].repeat(filled) + symbols[1].repeat(columns() - filled);
    if (props.cap && icons.style() !== "text" && columns() >= 2)
      line = (props.cap === "top" ? "\u256D" : "\u2570") + line.slice(1, -1) + (props.cap === "top" ? "\u256E" : "\u256F");
    return {
      filled: line.slice(0, filled),
      unfilled: line.slice(filled)
    };
  };
  const valueWidth = () => Math.min(columns(), Bun.stringWidth(props.value));
  const gap = () => columns() > valueWidth() ? 1 : 0;
  return (() => {
    var _el$ = _$createElement("box"), _el$2 = _$createElement("text"), _el$3 = _$createElement("span");
    _$insertNode(_el$, _el$2);
    _$setProp(_el$, "width", "100%");
    _$setProp(_el$, "minWidth", 0);
    _$setProp(_el$, "height", 2);
    _$setProp(_el$, "overflow", "hidden");
    _$setProp(_el$, "onSizeChange", function() {
      setColumns(this.width);
    });
    _$insertNode(_el$2, _el$3);
    _$setProp(_el$2, "width", "100%");
    _$setProp(_el$2, "height", 1);
    _$setProp(_el$2, "wrapMode", "none");
    _$setProp(_el$2, "truncate", true);
    _$insert(_el$2, () => scale().filled, _el$3);
    _$insert(_el$3, () => scale().unfilled);
    _$insert(_el$, _$createComponent2(Show, {
      get when() {
        return props.row;
      },
      get fallback() {
        return (() => {
          var _el$4 = _$createElement("box"), _el$5 = _$createElement("text"), _el$6 = _$createElement("text");
          _$insertNode(_el$4, _el$5);
          _$insertNode(_el$4, _el$6);
          _$setProp(_el$4, "width", "100%");
          _$setProp(_el$4, "height", 1);
          _$setProp(_el$4, "flexDirection", "row");
          _$setProp(_el$4, "overflow", "hidden");
          _$setProp(_el$4, "onMouseUp", (event) => {
            event.stopPropagation();
            props.onActivate?.();
          });
          _$setProp(_el$5, "minWidth", 0);
          _$setProp(_el$5, "height", 1);
          _$setProp(_el$5, "wrapMode", "none");
          _$setProp(_el$5, "truncate", true);
          _$insert(_el$5, () => props.label);
          _$setProp(_el$6, "height", 1);
          _$setProp(_el$6, "wrapMode", "none");
          _$setProp(_el$6, "truncate", true);
          _$insert(_el$6, () => props.value);
          _$effect((_p$) => {
            var _v$4 = Math.max(0, columns() - valueWidth() - gap()), _v$5 = props.api.theme.current.textMuted, _v$6 = valueWidth(), _v$7 = gap(), _v$8 = props.api.theme.current.text;
            _v$4 !== _p$.e && (_p$.e = _$setProp(_el$5, "width", _v$4, _p$.e));
            _v$5 !== _p$.t && (_p$.t = _$setProp(_el$5, "fg", _v$5, _p$.t));
            _v$6 !== _p$.a && (_p$.a = _$setProp(_el$6, "width", _v$6, _p$.a));
            _v$7 !== _p$.o && (_p$.o = _$setProp(_el$6, "marginLeft", _v$7, _p$.o));
            _v$8 !== _p$.i && (_p$.i = _$setProp(_el$6, "fg", _v$8, _p$.i));
            return _p$;
          }, {
            e: undefined,
            t: undefined,
            a: undefined,
            o: undefined,
            i: undefined
          });
          return _el$4;
        })();
      },
      get children() {
        return props.row;
      }
    }), null);
    _$effect((_p$) => {
      var _v$ = props.labelAbove ? "column-reverse" : "column", _v$2 = props.color, _v$3 = {
        fg: subtleLineColor(props.api.theme.current.backgroundPanel, props.api.theme.current.borderSubtle)
      };
      _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "flexDirection", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp(_el$2, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp(_el$3, "style", _v$3, _p$.a));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined
    });
    return _el$;
  })();
}

// src/features/provider-limits/ui/quota-window-row.tsx
function QuotaWindowRow(props) {
  const icons = useIcons2();
  const [absolute, setAbsolute] = createSignal5(false);
  const view = () => quotaPresentation(props.window, props.now);
  const toggle = () => {
    if (view().canToggleReset)
      setAbsolute((value) => !value);
  };
  const resetLabel = () => `${icons.icon("swap")} ${absolute() ? view().absoluteReset : view().relativeReset}`;
  const resetControl = untrack2(() => props.renderResetTime?.({
    get id() {
      return props.window.id;
    },
    get index() {
      return props.index ?? 0;
    },
    get label() {
      return resetLabel();
    },
    get value() {
      return "";
    },
    get disabled() {
      return !view().canToggleReset;
    },
    onActivate: toggle
  }));
  const color = () => {
    const pace = view().pace;
    return pace === "normal" ? props.api.theme.current.textMuted : quotaColors[pace];
  };
  return (() => {
    var _el$ = _$createElement2("box");
    _$setProp2(_el$, "width", "100%");
    _$setProp2(_el$, "minWidth", 0);
    _$setProp2(_el$, "flexShrink", 1);
    _$setProp2(_el$, "height", 5);
    _$setProp2(_el$, "overflow", "hidden");
    _$insert2(_el$, _$createComponent3(QuotaMeter, {
      get api() {
        return props.api;
      },
      get label() {
        return icons.icon("quota");
      },
      get value() {
        return view().compactValue;
      },
      get ratio() {
        return view().ratio;
      },
      get color() {
        return color();
      },
      labelAbove: true,
      cap: "top"
    }), null);
    _$insert2(_el$, _$createComponent3(QuotaMeter, {
      get api() {
        return props.api;
      },
      get label() {
        return icons.icon("clock");
      },
      get value() {
        return _$memo(() => view().period.ratio === undefined)() ? "Unknown" : view().period.detail;
      },
      get ratio() {
        return view().period.ratio;
      },
      get color() {
        return quotaColors.blue;
      },
      cap: "bottom"
    }), null);
    _$insert2(_el$, _$createComponent3(Show2, {
      when: resetControl,
      get fallback() {
        return (() => {
          var _el$2 = _$createElement2("text");
          _$setProp2(_el$2, "width", "100%");
          _$setProp2(_el$2, "height", 1);
          _$setProp2(_el$2, "wrapMode", "none");
          _$setProp2(_el$2, "truncate", true);
          _$setProp2(_el$2, "onMouseUp", (event) => {
            event.stopPropagation();
            toggle();
          });
          _$insert2(_el$2, resetLabel);
          _$effect2((_$p) => _$setProp2(_el$2, "fg", props.api.theme.current.textMuted, _$p));
          return _el$2;
        })();
      },
      children: resetControl
    }), null);
    return _el$;
  })();
}
// src/features/provider-limits/ui/reset-credit-dialog.tsx
import { memo as _$memo4 } from "@opentui/solid";
import { createComponent as _$createComponent7 } from "@opentui/solid";
import { createEffect, createMemo, createSignal as createSignal7, onCleanup } from "solid-js";
import { SelectionMenu, useDialogs } from "./tui.js";

// src/features/provider-limits/tui/reset-credit-actions.tsx
import { createComponent as _$createComponent4 } from "@opentui/solid";
import { randomUUID } from "crypto";
import { GuardedConfirmation as GuardedConfirmation2, useDialogState } from "./tui.js";

// src/features/provider-limits/model/reset-credit-message.ts
var resetCreditOutcomeMessage = {
  reset: "Reset applied. Restart or continue your Codex session.",
  alreadyRedeemed: "This attempt was already redeemed; no second credit was used.",
  noCredit: "No reset credit is available.",
  nothingToReset: "There is no eligible usage window to reset."
};

// src/features/provider-limits/model/reset-credit-model.ts
function resetAttemptMatches(model, attempt) {
  return attempt.accountID === model.accountID && attempt.modelID === model.modelID && attempt.providerID === model.providerID && (attempt.connectionID === undefined || attempt.connectionID === model.hostConnection?.id);
}
function createResetCreditModel(input) {
  async function consume(creditID) {
    if (input.busy() || !input.current() || !input.model.accountID || !input.adapter.consumeResetCredit)
      return;
    input.setBusy(true);
    const previous = input.preferences.pendingResetAttempt();
    const attempt = previous ?? {
      providerID: input.model.providerID,
      modelID: input.model.modelID,
      accountID: input.model.accountID,
      ...creditID && { creditID },
      idempotencyKey: input.id(),
      createdAt: input.now(),
      ...input.model.hostConnection?.id && { connectionID: input.model.hostConnection.id }
    };
    try {
      if (!resetAttemptMatches(input.model, attempt))
        throw new Error("Resolve the earlier attempt on its linked account and model first");
      if (!previous)
        await input.preferences.beginResetAttempt(attempt);
      if (!input.current())
        return;
      const outcome = await input.adapter.consumeResetCredit(input.model, { ...attempt, uncertain: Boolean(previous) }, input.signal());
      await input.preferences.finishResetAttempt(attempt.idempotencyKey);
      await input.refresh();
      return outcome;
    } finally {
      input.setBusy(false);
    }
  }
  async function review(creditID) {
    if (input.busy() || !input.current() || !input.adapter.prepareResetCreditConsumption || !input.adapter.consumeResetCredit)
      return;
    input.setBusy(true);
    try {
      const snapshot = await input.adapter.prepareResetCreditConsumption(input.model, creditID, input.signal());
      if (!input.current() || snapshot.accountId !== input.model.accountID)
        return;
      return snapshot;
    } finally {
      input.setBusy(false);
    }
  }
  return { review, consume, busy: input.busy };
}

// src/features/provider-limits/tui/reset-credit-actions.tsx
function createResetCreditActions(input) {
  const [busy, setBusy] = useDialogState("credit-busy", false);
  const signal = input.controller.targetSignal;
  const warn = (message) => input.api.ui.toast({
    variant: "warning",
    title: "Codex reset credit",
    message
  });
  const model = createResetCreditModel({
    preferences: input.preferences,
    adapter: input.adapter,
    model: input.model,
    current: input.current,
    signal,
    busy,
    setBusy,
    id: randomUUID,
    now: Date.now,
    refresh: () => input.controller.refresh(true)
  });
  async function consume(creditID) {
    try {
      const outcome = await model.consume(creditID);
      if (!outcome)
        return;
      input.api.ui.toast({
        variant: outcome === "reset" || outcome === "alreadyRedeemed" ? "success" : "info",
        title: "Codex reset credit",
        message: resetCreditOutcomeMessage[outcome]
      });
      if (input.current())
        input.dialogs.close();
    } catch (error) {
      if (input.current()) {
        warn(`${error instanceof Error ? error.message : "Reset request failed"} \xB7 retry keeps the same attempt`);
        input.dialogs.back();
      }
    }
  }
  async function review(creditID) {
    try {
      const snapshot = await model.review(creditID);
      if (!snapshot)
        return;
      const credit = snapshot.bankedResets?.credits?.find((item) => item.id === creditID);
      input.dialogs.open(() => _$createComponent4(GuardedConfirmation2, {
        get api() {
          return input.api;
        },
        get current() {
          return input.current;
        },
        title: "Use one banked reset?",
        get message() {
          return [`Account ${snapshot.accountId} \xB7 model ${input.model.modelID}. This may reset other eligible Codex windows.`, credit?.description].filter(Boolean).join(`

`);
        },
        onConfirm: () => void consume(creditID)
      }));
    } catch (error) {
      if (input.current())
        warn(error instanceof Error ? error.message : "Credit eligibility is unavailable");
    }
  }
  return {
    review,
    consume,
    busy
  };
}
// src/features/provider-limits/model/reset-credit-view.ts
function resetCreditView(credit, now) {
  const expired = resetCreditLifetime(credit, now).expired;
  const labels = { available: "Available", redeeming: "In progress", redeemed: "Used", unknown: "Status unknown" };
  const status = expired && (credit.status === "available" || credit.status === "unknown") ? "Expired" : labels[credit.status];
  return {
    title: credit.title || `Credit ${credit.id}`,
    status,
    canReview: credit.status === "available" && !expired && credit.type === "codexRateLimits"
  };
}

// src/features/provider-limits/ui/reset-credit-card.tsx
import { effect as _$effect4 } from "@opentui/solid";
import { memo as _$memo3 } from "@opentui/solid";
import { createComponent as _$createComponent6 } from "@opentui/solid";
import { createTextNode as _$createTextNode2 } from "@opentui/solid";
import { insertNode as _$insertNode3 } from "@opentui/solid";
import { insert as _$insert4 } from "@opentui/solid";
import { setProp as _$setProp4 } from "@opentui/solid";
import { createElement as _$createElement4 } from "@opentui/solid";
import { TextAttributes } from "@opentui/core";
import { useIcons as useIcons4 } from "./tui.js";

// src/features/provider-limits/ui/reset-credit-expiry.tsx
import { memo as _$memo2 } from "@opentui/solid";
import { createComponent as _$createComponent5 } from "@opentui/solid";
import { effect as _$effect3 } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode2 } from "@opentui/solid";
import { insert as _$insert3 } from "@opentui/solid";
import { setProp as _$setProp3 } from "@opentui/solid";
import { createElement as _$createElement3 } from "@opentui/solid";
import { Show as Show3, createSignal as createSignal6 } from "solid-js";
import { subtleLineColor as subtleLineColor2, useIcons as useIcons3 } from "./tui.js";
function ResetCreditExpiry(props) {
  const icons = useIcons3();
  const [columns, setColumns] = createSignal6(0);
  const lifetime = () => resetCreditLifetime(props.credit, props.now);
  const expiry = () => {
    const timestamp = props.credit.expiresAt;
    if (timestamp === undefined || timestamp <= 0)
      return;
    const date = new Date(timestamp * 1000);
    return Number.isFinite(date.getTime()) ? date : undefined;
  };
  const scale = () => {
    const width = Math.max(0, Math.floor(columns()));
    const filled = Math.round((lifetime().remaining ?? 0) * width);
    const symbols = icons.style() === "text" ? ["=", "-"] : ["\u2501", "\u2500"];
    return {
      filled: symbols[0].repeat(filled),
      unfilled: symbols[1].repeat(width - filled)
    };
  };
  return (() => {
    var _el$ = _$createElement3("box"), _el$2 = _$createElement3("text"), _el$3 = _$createTextNode(` `);
    _$insertNode2(_el$, _el$2);
    _$setProp3(_el$, "width", "100%");
    _$setProp3(_el$, "minWidth", 0);
    _$setProp3(_el$, "overflow", "hidden");
    _$setProp3(_el$, "onSizeChange", function() {
      setColumns(this.width);
    });
    _$insertNode2(_el$2, _el$3);
    _$setProp3(_el$2, "wrapMode", "word");
    _$insert3(_el$2, () => icons.icon("recent"), _el$3);
    _$insert3(_el$2, () => lifetime().label, null);
    _$insert3(_el$, _$createComponent5(Show3, {
      get when() {
        return lifetime().remaining !== undefined;
      },
      get children() {
        var _el$4 = _$createElement3("text"), _el$5 = _$createElement3("span");
        _$insertNode2(_el$4, _el$5);
        _$setProp3(_el$4, "height", 1);
        _$setProp3(_el$4, "width", "100%");
        _$setProp3(_el$4, "wrapMode", "none");
        _$setProp3(_el$4, "truncate", true);
        _$insert3(_el$4, () => scale().filled, _el$5);
        _$insert3(_el$5, () => scale().unfilled);
        _$effect3((_p$) => {
          var _v$ = props.api.theme.current.textMuted, _v$2 = {
            fg: subtleLineColor2(props.api.theme.current.backgroundElement, props.api.theme.current.borderSubtle)
          };
          _v$ !== _p$.e && (_p$.e = _$setProp3(_el$4, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp3(_el$5, "style", _v$2, _p$.t));
          return _p$;
        }, {
          e: undefined,
          t: undefined
        });
        return _el$4;
      }
    }), null);
    _$insert3(_el$, _$createComponent5(Show3, {
      get when() {
        return expiry();
      },
      children: (date) => (() => {
        var _el$8 = _$createElement3("text");
        _$setProp3(_el$8, "wrapMode", "word");
        _$insert3(_el$8, () => `Expires ${date().toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short"
        })}`);
        _$effect3((_$p) => _$setProp3(_el$8, "fg", props.api.theme.current.textMuted, _$p));
        return _el$8;
      })()
    }), null);
    _$insert3(_el$, _$createComponent5(Show3, {
      get when() {
        return _$memo2(() => lifetime().remaining === undefined)() && expiry();
      },
      get children() {
        var _el$6 = _$createElement3("text");
        _$insertNode2(_el$6, _$createTextNode(`Grant date unavailable or invalid; progress unknown`));
        _$setProp3(_el$6, "wrapMode", "word");
        _$effect3((_$p) => _$setProp3(_el$6, "fg", props.api.theme.current.textMuted, _$p));
        return _el$6;
      }
    }), null);
    _$effect3((_$p) => _$setProp3(_el$2, "fg", props.api.theme.current.text, _$p));
    return _el$;
  })();
}

// src/features/provider-limits/ui/reset-credit-card.tsx
function ResetCreditCard(props) {
  const icons = useIcons4();
  const view = () => resetCreditView(props.credit, props.now);
  return (() => {
    var _el$ = _$createElement4("box"), _el$2 = _$createElement4("text"), _el$3 = _$createTextNode2(` `), _el$4 = _$createElement4("text"), _el$5 = _$createTextNode2(` `), _el$6 = _$createElement4("text");
    _$insertNode3(_el$, _el$2);
    _$insertNode3(_el$, _el$4);
    _$insertNode3(_el$, _el$6);
    _$setProp4(_el$, "width", "100%");
    _$setProp4(_el$, "minWidth", 0);
    _$setProp4(_el$, "border", true);
    _$setProp4(_el$, "paddingLeft", 1);
    _$setProp4(_el$, "paddingRight", 1);
    _$insertNode3(_el$2, _el$3);
    _$setProp4(_el$2, "wrapMode", "word");
    _$insert4(_el$2, () => icons.icon("reset"), _el$3);
    _$insert4(_el$2, () => view().title, null);
    _$insertNode3(_el$4, _el$5);
    _$setProp4(_el$4, "wrapMode", "word");
    _$insert4(_el$4, () => icons.icon(view().canReview ? "done" : "info"), _el$5);
    _$insert4(_el$4, () => view().status, null);
    _$insert4(_el$, _$createComponent6(ResetCreditExpiry, {
      get api() {
        return props.api;
      },
      get credit() {
        return props.credit;
      },
      get now() {
        return props.now;
      }
    }), _el$6);
    _$setProp4(_el$6, "wrapMode", "word");
    _$insert4(_el$6, (() => {
      var _c$ = _$memo3(() => !!view().canReview);
      return () => _c$() ? `${icons.icon("right")} ${props.disabled ? "Review unavailable" : "Review credit"}` : "Cannot use this credit";
    })());
    _$effect4((_p$) => {
      var _v$ = `opencode-navigator.reset-credit.${props.credit.id}`, _v$2 = props.api.theme.current.borderSubtle, _v$3 = TextAttributes.BOLD, _v$4 = props.api.theme.current.text, _v$5 = props.api.theme.current.textMuted, _v$6 = props.disabled || !view().canReview ? props.api.theme.current.textMuted : props.api.theme.current.primary;
      _v$ !== _p$.e && (_p$.e = _$setProp4(_el$, "id", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp4(_el$, "borderColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = _$setProp4(_el$2, "attributes", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = _$setProp4(_el$2, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = _$setProp4(_el$4, "fg", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = _$setProp4(_el$6, "fg", _v$6, _p$.n));
      return _p$;
    }, {
      e: undefined,
      t: undefined,
      a: undefined,
      o: undefined,
      i: undefined,
      n: undefined
    });
    return _el$;
  })();
}

// src/features/provider-limits/ui/reset-credit-dialog.tsx
function ResetCreditDialog(props) {
  const dialogs = useDialogs(props.api);
  const key = JSON.stringify(props.model);
  const current = () => JSON.stringify(props.controller.current().model) === key;
  const pending = props.preferences.pendingResetAttempt;
  const credits = () => props.controller.snapshot()?.bankedResets;
  const actions = createResetCreditActions({
    ...props,
    dialogs,
    current
  });
  const [now, setNow] = createSignal7(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 30000);
  onCleanup(() => clearInterval(timer));
  createEffect(() => {
    if (!current())
      dialogs.close();
  });
  const options = createMemo(() => [...credits()?.credits?.map((credit) => ({
    title: credit.title ?? `Credit ${credit.id}`,
    value: `credit:${credit.id}`,
    icon: "presets",
    description: ""
  })) ?? [], ...credits()?.availableCount && (credits()?.credits?.length ?? 0) < credits().availableCount ? [{
    title: "Use next available credit",
    value: "credit:",
    icon: "presets",
    description: "Credit details unavailable"
  }] : [], ...pending() ? [{
    title: "Reconcile pending attempt",
    value: "retry",
    icon: "retry",
    description: "Reuse the previous idempotency key"
  }] : [], {
    title: "Cancel",
    value: "cancel",
    icon: "close",
    description: "No credit is used"
  }]);
  return _$createComponent7(SelectionMenu, {
    get api() {
      return props.api;
    },
    get title() {
      return `Banked resets \xB7 ${credits()?.availableCount ?? 0} available${actions.busy() ? " \xB7 pending" : ""}`;
    },
    description: "Review a credit first. Nothing is used until you confirm.",
    get options() {
      return options();
    },
    get height() {
      return Math.min(24, options().length * 8);
    },
    adaptive: true,
    renderOption: (option) => {
      const credit = credits()?.credits?.find((item) => option.value === `credit:${item.id}`);
      return credit && _$createComponent7(ResetCreditCard, {
        get api() {
          return props.api;
        },
        credit,
        get now() {
          return now();
        },
        get disabled() {
          return actions.busy() || Boolean(pending());
        }
      });
    },
    onSelect: (option) => {
      if (option.value === "cancel")
        dialogs.back();
      else if (!actions.busy()) {
        if (option.value === "retry")
          actions.consume(pending()?.creditID);
        else if (!pending() && option.value.startsWith("credit:")) {
          const id = option.value.slice("credit:".length) || undefined;
          const credit = credits()?.credits?.find((item) => item.id === id);
          if (!credit || resetCreditView(credit, now()).canReview)
            actions.review(id);
        }
      }
    }
  });
}
// src/features/provider-limits/ui/quota-snapshot-rows.tsx
import { createComponent as _$createComponent9 } from "@opentui/solid";
import { For as For2, Show as Show4 } from "solid-js";

// src/features/provider-limits/ui/quota-balance-row.tsx
import { effect as _$effect5 } from "@opentui/solid";
import { insertNode as _$insertNode4 } from "@opentui/solid";
import { insert as _$insert5 } from "@opentui/solid";
import { setProp as _$setProp5 } from "@opentui/solid";
import { createElement as _$createElement5 } from "@opentui/solid";

// src/features/provider-limits/model/balance-value.ts
function creditAmount(amount) {
  const match = /^([+-]?)(\d{1,1000})(?:\.(\d{1,1000}))?$/u.exec(amount.trim());
  if (!match)
    return amount;
  const fraction = (match[3] ?? "").padEnd(3, "0");
  const cents = BigInt(match[2]) * 100n + BigInt(fraction.slice(0, 2)) + (fraction[2] >= "5" ? 1n : 0n);
  return `${match[1] === "-" && cents !== 0n ? "-" : ""}${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}
function quotaBalanceValue(balance) {
  if (balance.unlimited)
    return "Unlimited";
  if (balance.amount === undefined)
    return "Unavailable";
  const unit = balance.unit === "credits" && balance.label === "Credits" ? "" : ` ${balance.unit ?? "(provider unit not specified)"}`;
  return `${balance.unit === "credits" ? creditAmount(balance.amount) : balance.amount}${unit}`;
}

// src/features/provider-limits/ui/quota-balance-row.tsx
function QuotaBalanceRow(props) {
  return (() => {
    var _el$ = _$createElement5("text"), _el$2 = _$createElement5("span");
    _$insertNode4(_el$, _el$2);
    _$setProp5(_el$, "wrapMode", "none");
    _$setProp5(_el$, "truncate", true);
    _$insert5(_el$, () => `${props.balance.label}: `, _el$2);
    _$insert5(_el$2, () => quotaBalanceValue(props.balance));
    _$effect5((_p$) => {
      var _v$ = props.api.theme.current.textMuted, _v$2 = {
        fg: props.api.theme.current.text
      };
      _v$ !== _p$.e && (_p$.e = _$setProp5(_el$, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = _$setProp5(_el$2, "style", _v$2, _p$.t));
      return _p$;
    }, {
      e: undefined,
      t: undefined
    });
    return _el$;
  })();
}

// src/features/provider-limits/ui/quota-window-group.tsx
import { insert as _$insert6 } from "@opentui/solid";
import { createComponent as _$createComponent8 } from "@opentui/solid";
import { setProp as _$setProp6 } from "@opentui/solid";
import { createElement as _$createElement6 } from "@opentui/solid";
import { For } from "solid-js";

// src/features/provider-limits/model/quota-clock.ts
import { createSignal as createSignal8, onCleanup as onCleanup2 } from "solid-js";
function createQuotaClock() {
  const [now, setNow] = createSignal8(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 30000);
  onCleanup2(() => clearInterval(timer));
  return now;
}

// src/features/provider-limits/ui/quota-window-group.tsx
function QuotaWindowGroup(props) {
  const now = createQuotaClock();
  return (() => {
    var _el$ = _$createElement6("box");
    _$setProp6(_el$, "width", "100%");
    _$setProp6(_el$, "minWidth", 0);
    _$setProp6(_el$, "gap", 1);
    _$setProp6(_el$, "overflow", "hidden");
    _$insert6(_el$, _$createComponent8(For, {
      get each() {
        return props.windows.map((window) => window.id);
      },
      children: (_, index) => _$createComponent8(QuotaWindowRow, {
        get api() {
          return props.api;
        },
        get window() {
          return props.windows[index()];
        },
        get now() {
          return now();
        },
        get index() {
          return index();
        },
        get renderResetTime() {
          return props.renderResetTime;
        }
      })
    }));
    return _el$;
  })();
}

// src/features/provider-limits/ui/quota-snapshot-rows.tsx
function QuotaSnapshotRows(props) {
  return [_$createComponent9(Show4, {
    get when() {
      return props.snapshot.windows.length > 0;
    },
    get children() {
      return _$createComponent9(QuotaWindowGroup, {
        get api() {
          return props.api;
        },
        get windows() {
          return props.snapshot.windows;
        },
        get renderResetTime() {
          return props.renderResetTime;
        }
      });
    }
  }), _$createComponent9(For2, {
    get each() {
      return props.snapshot.balances;
    },
    children: (balance) => _$createComponent9(QuotaBalanceRow, {
      get api() {
        return props.api;
      },
      balance
    })
  })];
}
// src/entities/provider-limit/model/quota-rpc.ts
var text = { type: "string", minLength: 1, maxLength: 512 };
var model2 = {
  type: "object",
  properties: {
    providerID: text,
    modelID: text,
    sessionID: text,
    connectionID: text,
    variant: text,
    force: { type: "boolean" }
  },
  required: ["providerID", "modelID", "sessionID"],
  additionalProperties: false
};
var NavigatorQuotaRpc = {
  id: "opencode-navigator.quotas",
  methods: {
    read: { input: model2, output: { type: "object", additionalProperties: true } },
    capabilities: {
      input: { type: "object", additionalProperties: false },
      output: { type: "array", items: { type: "object", additionalProperties: true } }
    }
  },
  events: {
    updated: {
      schema: {
        type: "object",
        properties: { providerID: text, modelID: text },
        required: ["providerID", "modelID"],
        additionalProperties: false
      }
    }
  }
};
// src/features/provider-limits/model/native-quota-adapter.ts
function missing(error) {
  return typeof error === "object" && error !== null && "type" in error && error.type === "rpc.unavailable";
}
function createNativeQuotaAdapter(context) {
  const rpc = context.client.rpc(NavigatorQuotaRpc);
  const listeners = new Set;
  const unsubscribe = rpc.events.on("updated", (event) => {
    const location = context.location ?? context.data.location.default();
    if (event.location.directory !== location.directory)
      return;
    if (typeof event.data.providerID !== "string" || typeof event.data.modelID !== "string")
      return;
    for (const listener of listeners)
      listener(event.data.providerID, event.data.modelID);
  });
  const adapter = {
    id: "provider-api",
    name: "Provider-native quotas",
    supports: (model) => model.hostConnection?.status !== "loading",
    async read(model, signal, force) {
      const base = {
        model,
        providerId: model.providerID,
        providerName: model.providerID,
        availability: "setup_required",
        fetchedAt: Date.now(),
        windows: []
      };
      try {
        if (typeof rpc.read !== "function")
          return {
            ...base,
            message: "Enable the Navigator OpenCode 2 server plugin for native provider quotas and balances."
          };
        const value = await rpc.read({
          providerID: model.providerID,
          modelID: model.modelID,
          sessionID: model.sessionID,
          ...model.variant && { variant: model.variant },
          ...model.hostConnection?.id && { connectionID: model.hostConnection.id },
          force
        }, { location: context.location ?? context.data.location.default(), signal });
        if (model.hostConnection?.id && value.connectionID && value.connectionID !== model.hostConnection.id)
          return {
            ...base,
            availability: "unauthenticated",
            message: "The provider connection changed during this read."
          };
        return normalizeProviderQuota({
          model,
          providerId: value.providerId,
          providerName: value.providerName,
          availability: value.availability,
          fetchedAt: value.fetchedAt,
          windows: value.windows,
          ...value.balances && { balances: value.balances },
          ...value.accountId && { accountId: value.accountId },
          ...value.connectionID && { connectionID: value.connectionID },
          ...value.message && { message: value.message }
        });
      } catch (error) {
        if (!missing(error))
          throw error;
        return {
          ...base,
          message: "Enable the Navigator OpenCode 2 server plugin for native provider quotas and balances."
        };
      }
    },
    dispose() {
      unsubscribe();
      listeners.clear();
    }
  };
  return {
    adapter,
    onUpdated(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
// src/features/provider-limits/model/provider-capabilities.ts
var rows = [
  [
    "openai",
    "OpenAI / Codex",
    ["subscription", "api-rate-limits"],
    "Verified Codex account quota shared across models; HTTP response request/token limits for API connections.",
    "https://developers.openai.com/api/docs/guides/rate-limits"
  ],
  [
    "anthropic",
    "Anthropic / Claude",
    ["api-rate-limits", "configured-limits"],
    "Model HTTP headers; eligible organization/admin credentials can read configured model limits. Claude subscription windows are separate.",
    "https://platform.claude.com/docs/en/manage-claude/rate-limits-api"
  ],
  [
    "openrouter",
    "OpenRouter",
    ["key-budget", "account-balance"],
    "Inference-key budget; account credits require a management key. Free-model request limits apply only to free variants.",
    "https://openrouter.ai/docs/api/api-reference/api-keys/get-current-api-key"
  ],
  [
    "deepseek",
    "DeepSeek",
    ["account-balance"],
    "Provider-reported USD/CNY available, granted and topped-up balances.",
    "https://api-docs.deepseek.com/api/get-user-balance"
  ],
  [
    "moonshotai",
    "Moonshot / Kimi API",
    ["account-balance"],
    "International USD balances; coding subscriptions are a different product.",
    "https://platform.moonshot.ai/docs/api/balance"
  ],
  [
    "moonshotai-cn",
    "Moonshot / Kimi API China",
    ["account-balance"],
    "China CNY balances; never reuse an international key against the China endpoint.",
    "https://platform.moonshot.cn/docs/api/balance"
  ],
  [
    "minimax",
    "MiniMax",
    ["subscription", "account-balance"],
    "Token Plan model rows/explicit percentages; official SDK balance response for pay-as-you-go keys.",
    "https://platform.minimax.io/docs/token-plan/faq"
  ],
  [
    "minimax-cn",
    "MiniMax China",
    ["subscription", "account-balance"],
    "Region-specific native Token Plan and SDK balance endpoints.",
    "https://github.com/MiniMax-AI/cli/tree/main/src/sdk/quota"
  ],
  [
    "github-copilot",
    "GitHub Copilot",
    ["subscription"],
    "Official SDK token-scoped quota/model RPC; no direct copilot_internal calls or ambient CLI login.",
    "https://github.com/github/copilot-sdk/blob/main/docs/features/usage-and-billing.md"
  ],
  [
    "groq",
    "Groq",
    ["api-rate-limits"],
    "Native model response headers: requests per day and tokens per minute.",
    "https://console.groq.com/docs/rate-limits"
  ],
  [
    "fireworks-ai",
    "Fireworks",
    ["configured-limits", "api-rate-limits"],
    "Native model token/second capacities and account monthly spend quota; GPU quotas are excluded.",
    "https://docs.fireworks.ai/serverless/rate-limits"
  ],
  [
    "siliconflow",
    "SiliconFlow",
    ["account-balance"],
    "Native current-user balances; retain unknown currency when the API does not report it.",
    "https://docs.siliconflow.com/en/api-reference/userinfo/get-user-info"
  ],
  [
    "siliconflow-cn",
    "SiliconFlow China",
    ["account-balance"],
    "Region-specific current-user balances; currency is unknown when the API omits it.",
    "https://docs.siliconflow.cn/"
  ],
  [
    "novita-ai",
    "Novita",
    ["account-balance"],
    "Native current-user balances in 1/10000 USD.",
    "https://novita.ai/docs/api-reference/basic-get-user-balance"
  ],
  [
    "poe",
    "Poe",
    ["account-balance"],
    "API account point balance; includes plan and add-on points, not session token usage.",
    "https://creator.poe.com/docs/resources/usage-api"
  ],
  [
    "nano-gpt",
    "NanoGPT",
    ["account-balance", "subscription"],
    "Native USD/Nano balance and documented subscription token windows; null/degraded counters remain unknown.",
    "https://docs.nano-gpt.com/api-reference/endpoint/subscription-usage"
  ],
  [
    "aihubmix",
    "AIHubMix",
    ["account-balance"],
    "Current-account balance API needs a Manage Key; inference keys do not grant management access.",
    "https://docs.aihubmix.com/en/api/CliEndpoints/get-self"
  ],
  [
    "azure",
    "Azure OpenAI",
    ["api-rate-limits"],
    "Remaining request/token headers for the actual deployment; no ChatGPT subscription or inferred cloud balance.",
    "https://learn.microsoft.com/en-us/azure/ai-foundry/openai/quotas-limits"
  ],
  [
    "cerebras",
    "Cerebras",
    ["api-rate-limits"],
    "Only self-describing native counters actually returned for the selected model; console tier examples are not live quota.",
    "https://inference-docs.cerebras.ai/support/rate-limits"
  ],
  [
    "mistral",
    "Mistral",
    [],
    "Documented remaining header lacks a verified unit/window association; no inferred subscription balance.",
    "https://docs.mistral.ai/resources/known-limitations"
  ],
  [
    "togetherai",
    "Together AI",
    [],
    "Dynamic model limits expose retry intervals, not remaining quota; billing UI does not establish a remaining-credit API.",
    "https://docs.together.ai/docs/rate-limits"
  ],
  [
    "xai",
    "xAI / Grok",
    [],
    "Management billing needs separate team credentials; no verified portable remaining API for this inference connection.",
    "https://docs.x.ai/"
  ],
  [
    "perplexity",
    "Perplexity",
    [],
    "No verified remaining-credit API for an inference key. API credits, consumer subscriptions and Computer credits are distinct.",
    "https://www.perplexity.ai/help-center/en/articles/10354847-api-payment-and-billing"
  ],
  [
    "google",
    "Google Gemini",
    ["configured-limits"],
    "Native model-matched QuotaFailure responses when provided; cloud quota permissions differ from an inference key.",
    "https://ai.google.dev/gemini-api/docs/rate-limits"
  ],
  [
    "google-vertex",
    "Google Vertex AI",
    ["configured-limits"],
    "Native model-matched quota error details; cloud project/region management and dynamic shared quotas are separate.",
    "https://cloud.google.com/vertex-ai/generative-ai/docs/quotas"
  ],
  [
    "amazon-bedrock",
    "Amazon Bedrock",
    [],
    "Service Quotas/CloudWatch require cloud IAM/region/model mapping not exposed by a portable inference connection.",
    "https://docs.aws.amazon.com/bedrock/latest/userguide/quotas.html"
  ],
  [
    "cloudflare-workers-ai",
    "Cloudflare Workers AI",
    [],
    "Account analytics do not prove remaining free allowance; separate account management capability is required.",
    "https://developers.cloudflare.com/workers-ai/platform/limits/"
  ],
  [
    "huggingface",
    "Hugging Face Inference Providers",
    [],
    "Hub request quota is not an inference-model quota or inference-credit balance.",
    "https://huggingface.co/docs/inference-providers/pricing"
  ],
  [
    "zai",
    "Z.ai / GLM Coding Plan",
    [],
    "No verified external quota contract for monitor/dashboard APIs; private endpoints are excluded.",
    "https://docs.z.ai/devpack/overview"
  ],
  [
    "kimi-for-coding",
    "Kimi Code subscription",
    [],
    "Keep separate from Moonshot API balance; an external subscription usage contract/model mapping must be verified.",
    "https://www.kimi.com/code/docs/en/"
  ],
  [
    "alibaba",
    "Alibaba Cloud / Qwen / DashScope",
    [],
    "Cloud account/project billing permissions and model mapping are required; browser OAuth state is not a quota source.",
    "https://www.alibabacloud.com/help/en/model-studio/"
  ],
  [
    "opencode",
    "OpenCode Console / Go",
    ["workspace-budget", "subscription"],
    "OpenCode 2.2 public usage API: applicable workspace USD budgets and percent-based Go allowance; not a universal account balance API.",
    "https://github.com/anomalyco/opencode/blob/v2.2.5/packages/schema/src/usage-limits.ts"
  ],
  [
    "cursor",
    "Cursor",
    [],
    "Consumer usage needs a supported external API; no cookie or credential-file integrations.",
    "https://docs.cursor.com/"
  ],
  [
    "windsurf",
    "Windsurf / Codeium",
    [],
    "Consumer plan windows need a supported external API; no private account endpoints.",
    "https://docs.windsurf.com/"
  ],
  [
    "amp",
    "Amp",
    [],
    "Product credits need a supported external account API; no cookie or local credential extraction.",
    "https://ampcode.com/manual"
  ],
  [
    "ollama",
    "Ollama",
    [],
    "Local inference has no provider subscription window; cloud products require their own account API.",
    "https://docs.ollama.com/api"
  ],
  [
    "lmstudio",
    "LM Studio",
    [],
    "Local inference has no provider subscription quota to read.",
    "https://lmstudio.ai/docs/developer"
  ],
  [
    "nvidia",
    "NVIDIA NIM / NGC",
    [],
    "Inference access does not identify cloud/trial NGC credit balance or self-hosted resource quota.",
    "https://docs.nvidia.com/nim/"
  ],
  [
    "cohere",
    "Cohere",
    [],
    "No verified native remaining-counter contract for this integration; static organization tier examples are not live quotas.",
    "https://docs.cohere.com/docs/rate-limits"
  ],
  [
    "ai21",
    "AI21",
    [],
    "No verified native remaining-counter contract or subscription balance endpoint for this integration.",
    "https://docs.ai21.com/"
  ],
  [
    "replicate",
    "Replicate",
    [],
    "Prediction cost is not remaining account credit; no inferred balance from execution cost.",
    "https://replicate.com/docs/topics/billing"
  ],
  [
    "chutes",
    "Chutes",
    [],
    "Current-user quota APIs exist, but their public schemas do not establish native units/model allowance semantics yet.",
    "https://chutes.ai/docs/api-reference/users"
  ],
  [
    "requesty",
    "Requesty",
    [],
    "Enterprise management key and key ID are required; dated usage reports alone are not remaining budget.",
    "https://docs.requesty.ai/features/key-management-api"
  ],
  [
    "baseten",
    "Baseten",
    [],
    "No independently verified portable remaining quota API for the configured inference connection.",
    "https://docs.baseten.co/"
  ],
  [
    "modelscope",
    "ModelScope",
    [],
    "No independently verified portable remaining quota API/model mapping for the selected connection.",
    "https://opencode.ai/docs/providers/"
  ],
  [
    "nebius",
    "Nebius",
    [],
    "Cloud billing/management access is separate from a plain inference credential.",
    "https://docs.nebius.com/"
  ],
  [
    "vultr",
    "Vultr",
    [],
    "Cloud management quota/billing permissions are separate from inference access.",
    "https://docs.vultr.com/"
  ],
  [
    "v0",
    "Vercel v0",
    [],
    "Consumer/product credits need their own documented external account API.",
    "https://v0.dev/docs"
  ]
];
var PROVIDER_QUOTA_CAPABILITIES = /* @__PURE__ */ rows.map(([id, name, sources, reason, url]) => ({ id, name, sources, reason, documentation: [url] }));
var aliases = {
  fireworks: "fireworks-ai",
  novita: "novita-ai",
  moonshot: "moonshotai",
  "minimax-coding-plan": "minimax",
  "minimax-coding-plan-cn": "minimax-cn",
  together: "togetherai",
  "silicon-flow": "siliconflow",
  "github-copilot-enterprise": "github-copilot",
  "google-vertex-anthropic": "google-vertex",
  "z-ai": "zai",
  zhipuai: "zai",
  dashscope: "alibaba",
  "alibaba-cn": "alibaba",
  qwen: "alibaba",
  "opencode-go": "opencode",
  "opencode-zen": "opencode",
  codeium: "windsurf",
  "azure-cognitive-services": "azure"
};
function providerQuotaCapability(id, canonical) {
  const key = aliases[canonical ?? id] ?? canonical ?? id;
  const found = PROVIDER_QUOTA_CAPABILITIES.find((entry) => entry.id === key);
  return found ?? {
    id,
    name: id,
    sources: [],
    reason: "No independent quota/balance API or native counter semantics are verified for this provider.",
    documentation: ["https://opencode.ai/docs/providers/"]
  };
}
// src/features/provider-limits/model/opencode-usage-adapter.ts
import { createSignal as createSignal9 } from "solid-js";
function createOpenCodeUsageAdapter2(context) {
  const [revision, setRevision] = createSignal9(0);
  let generation = 0;
  const location = () => context.location ?? context.data.location.default();
  const provider = (model) => context.data.location.provider?.list(location())?.find((item) => item.id === model.providerID);
  const connection = () => {
    const item = context.data.location.integration?.list(location())?.find((entry) => entry.id === "opencode")?.connections[0];
    if (!item)
      return null;
    if (item.type === "credential")
      return [item.type, item.id, item.method, item.status];
    return [item.type, item.name, item.status];
  };
  const key = () => JSON.stringify([location(), connection(), revision()]);
  const invalidate = () => {
    generation++;
  };
  const disposers = [
    context.data.on("credential.updated", invalidate),
    context.data.on("integration.updated", (event) => {
      const directory = event.location?.directory;
      if (!directory || directory === location().directory)
        invalidate();
    }),
    context.data.on("credential.switched", (event) => {
      if (event.data.integrationID !== "opencode")
        return;
      generation++;
      setRevision((value) => value + 1);
    }),
    context.data.on("server.connected", () => {
      generation++;
      setRevision((value) => value + 1);
    })
  ];
  const adapter = {
    id: "opencode-usage",
    name: "OpenCode workspace limits",
    supports: (model) => typeof context.client.experimental?.usage?.limits === "function" && provider(model)?.integrationID === "opencode",
    async read(model, signal) {
      signal.throwIfAborted();
      const epoch = generation;
      const target = key();
      const activeProvider = provider(model);
      if (!activeProvider || activeProvider.integrationID !== "opencode")
        throw new Error("Native usage provider changed");
      try {
        const result = await context.client.experimental.usage.limits({ location: { directory: location().directory } }, { signal });
        if (epoch !== generation || target !== key() || signal.aborted || result.location.directory !== location().directory)
          throw new DOMException("Workspace usage target changed", "AbortError");
        if (!result.data)
          return {
            model,
            providerId: model.providerID,
            providerName: activeProvider.name,
            fetchedAt: Date.now(),
            availability: "unauthenticated",
            windows: [],
            message: "Sign in to OpenCode Console to view workspace limits."
          };
        const costs = context.data.location.model?.list(location())?.find((item) => item.providerID === model.providerID && item.id === model.modelID)?.cost;
        return projectWorkspaceUsage(result.data, model, activeProvider, costs);
      } catch (error) {
        if (signal.aborted || epoch !== generation || target !== key() || error instanceof DOMException && error.name === "AbortError")
          throw error;
        const status = error?.status ?? error?.response?.status;
        const tag = error?._tag;
        if (status === undefined && tag !== "UnauthorizedError" && tag !== "ForbiddenError")
          throw new Error("OpenCode workspace limits are unavailable. Refresh to retry the native source.", {
            cause: error
          });
        const states = { 401: "unauthenticated", 403: "permission_required", 429: "rate_limited" };
        let availability = "unavailable";
        if (status !== undefined && status in states)
          availability = states[status];
        if (tag === "UnauthorizedError")
          availability = "unauthenticated";
        else if (tag === "ForbiddenError")
          availability = "permission_required";
        return {
          model,
          providerId: model.providerID,
          providerName: activeProvider.name,
          fetchedAt: Date.now(),
          windows: [],
          availability,
          message: "OpenCode workspace limits are unavailable. Refresh to retry the native source."
        };
      }
    },
    dispose() {
      for (const dispose of disposers)
        dispose();
    }
  };
  return { adapter, target: (model) => ({ ...model, quotaContext: key() }) };
}
// src/pages/session-sidebar/ui/provider-limits-section.tsx
import { insert as _$insert12 } from "@opentui/solid";
import { mergeProps as _$mergeProps } from "@opentui/solid";
import { setProp as _$setProp13 } from "@opentui/solid";
import { effect as _$effect12 } from "@opentui/solid";
import { createTextNode as _$createTextNode6 } from "@opentui/solid";
import { insertNode as _$insertNode8 } from "@opentui/solid";
import { createElement as _$createElement13 } from "@opentui/solid";
import { memo as _$memo11 } from "@opentui/solid";
import { createComponent as _$createComponent17 } from "@opentui/solid";
import { Show as Show11 } from "solid-js";
import { useDialogs as useDialogs3 } from "./tui.js";

// src/pages/session-sidebar/ui/codex-account-controls.tsx
import { setProp as _$setProp8 } from "@opentui/solid";
import { effect as _$effect7 } from "@opentui/solid";
import { createTextNode as _$createTextNode3 } from "@opentui/solid";
import { insertNode as _$insertNode5 } from "@opentui/solid";
import { createElement as _$createElement8 } from "@opentui/solid";
import { memo as _$memo6 } from "@opentui/solid";
import { createComponent as _$createComponent11 } from "@opentui/solid";
import { Show as Show6 } from "solid-js";
import { useDialogs as useDialogs2, useIcons as useIcons5 } from "./tui.js";

// src/pages/session-sidebar/ui/limits-action.tsx
import { createComponent as _$createComponent10 } from "@opentui/solid";
import { effect as _$effect6 } from "@opentui/solid";
import { insert as _$insert7 } from "@opentui/solid";
import { setProp as _$setProp7 } from "@opentui/solid";
import { createElement as _$createElement7 } from "@opentui/solid";
import { memo as _$memo5 } from "@opentui/solid";
import { Show as Show5 } from "solid-js";
import { SelectionBox } from "./tui.js";

// src/pages/session-sidebar/ui/sidebar-item.ts
import { createSignal as createSignal10, onCleanup as onCleanup3 } from "solid-js";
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
  const [hovered, setHovered] = createSignal10(false);
  const disabled = () => descriptor.disabled?.() === true;
  const focused = () => Boolean(interaction?.ownsFocus() && interaction.isSelected(descriptor.id));
  const colors = () => sidebarInteractiveColors(api.theme.current, { focused: focused(), hovered: hovered(), disabled: disabled() }, normalColor(), mode);
  const ref = (renderable) => {
    unregister?.();
    unregister = interaction?.register({ ...descriptor, renderable });
  };
  onCleanup3(() => unregister?.());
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

// src/pages/session-sidebar/ui/limits-action.tsx
function LimitsAction(props) {
  const item = useSidebarItem(props.api, props.interaction, {
    id: props.id,
    position: () => props.position,
    disabled: () => props.disabled === true,
    activate: props.onActivate
  }, () => props.api.theme.current.text, props.inline ? "control" : "row");
  return _$createComponent10(SelectionBox, {
    ref: (node) => item.ref(node),
    get id() {
      return props.id;
    },
    height: 1,
    get width() {
      return props.fullWidth ? "100%" : undefined;
    },
    flexDirection: "row",
    get flexGrow() {
      return props.flexGrow;
    },
    get maxWidth() {
      return props.maxWidth;
    },
    flexShrink: 1,
    minWidth: 3,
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
        var _el$ = _$createElement7("text");
        _$setProp7(_el$, "flexGrow", 1);
        _$setProp7(_el$, "minWidth", 0);
        _$setProp7(_el$, "wrapMode", "none");
        _$setProp7(_el$, "truncate", true);
        _$insert7(_el$, () => props.label);
        _$effect6((_$p) => _$setProp7(_el$, "fg", item.foregroundColor(), _$p));
        return _el$;
      })(), _$createComponent10(Show5, {
        get when() {
          return props.trailingLabel;
        },
        get children() {
          var _el$2 = _$createElement7("text");
          _$setProp7(_el$2, "flexShrink", 0);
          _$insert7(_el$2, () => props.trailingLabel);
          _$effect6((_$p) => _$setProp7(_el$2, "fg", item.foregroundColor(), _$p));
          return _el$2;
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/codex-account-controls.tsx
function CodexAccountControls(props) {
  const icons = useIcons5();
  const model = () => props.controller.current().model;
  const accountLink = createCodexAccountLink({
    api: props.api,
    preferences: props.preferences,
    adapter: props.codex,
    model,
    dialogs: useDialogs2(props.api)
  });
  const eligible = () => (props.model.providerID === "openai" || props.model.hostConnection?.providerID === "openai") && props.model.hostConnection?.method !== "api";
  const action = (id, row, label, onActivate) => _$createComponent11(LimitsAction, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    id: `${PLUGIN_ID}.limits.${id}`,
    get position() {
      return {
        section: props.navigationSection,
        row,
        column: 0
      };
    },
    label,
    onActivate,
    get disabled() {
      return accountLink.busy();
    }
  });
  return _$createComponent11(Show6, {
    get when() {
      return eligible();
    },
    get children() {
      return [_$createComponent11(Show6, {
        get when() {
          return _$memo6(() => !!!props.model.accountID)() && (!props.model.hostConnection || props.model.hostConnection.status === "ready");
        },
        get children() {
          return [(() => {
            var _el$ = _$createElement8("text");
            _$insertNode5(_el$, _$createTextNode3(`Link the matching Codex account once for this connection`));
            _$effect7((_$p) => _$setProp8(_el$, "fg", props.api.theme.current.textMuted, _$p));
            return _el$;
          })(), _$memo6(() => action("link", 2, `${icons.icon("scope")} Link Codex CLI account`, () => void accountLink.link()))];
        }
      }), _$createComponent11(Show6, {
        get when() {
          return _$memo6(() => !!(props.model.accountID && props.model.accountSource !== "host"))() && props.controller.snapshot()?.availability === "unauthenticated";
        },
        get children() {
          return [_$memo6(() => action("unlink", 4, `${icons.icon("close")} Unlink Codex account`, () => props.preferences.setCodexConnectionBinding(props.model.providerID, props.model.hostConnection?.id))), _$createComponent11(Show6, {
            get when() {
              return props.controller.snapshot()?.availability === "unauthenticated";
            },
            get children() {
              return action("relink", 5, `${icons.icon("scope")} Relink Codex account`, () => void accountLink.link());
            }
          })];
        }
      })];
    }
  });
}

// src/pages/session-sidebar/ui/limits-header-controls.tsx
import { createComponent as _$createComponent13 } from "@opentui/solid";
import { Show as Show7 } from "solid-js";
import { useIcons as useIcons6 } from "./tui.js";

// src/pages/session-sidebar/ui/section-header-control.tsx
import { createComponent as _$createComponent12 } from "@opentui/solid";
import { effect as _$effect8 } from "@opentui/solid";
import { insert as _$insert8 } from "@opentui/solid";
import { setProp as _$setProp9 } from "@opentui/solid";
import { createElement as _$createElement9 } from "@opentui/solid";
import { memo as _$memo7 } from "@opentui/solid";
import { createEffect as createEffect2, createSignal as createSignal11, on } from "solid-js";
import { SelectionBox as SelectionBox2 } from "./tui.js";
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
  createEffect2(on(() => [props.action.label(), props.resetWidth], () => setWidth(undefined)));
  const label = () => width() === undefined || props.iconOnly ? props.action.label() : truncateEnd(props.action.label(), width() - 2);
  return _$createComponent12(SelectionBox2, {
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
      var _el$ = _$createElement9("text");
      _$setProp9(_el$, "wrapMode", "none");
      _$setProp9(_el$, "height", 1);
      _$insert8(_el$, label);
      _$effect8((_$p) => _$setProp9(_el$, "fg", control.foregroundColor(), _$p));
      return _el$;
    }
  });
}

// src/pages/session-sidebar/ui/limits-header-controls.tsx
function LimitsHeaderControls(props) {
  const icons = useIcons6();
  return [_$createComponent13(Show7, {
    get when() {
      return props.credits;
    },
    get children() {
      return _$createComponent13(SectionHeaderControl, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        get position() {
          return {
            section: props.navigationSection,
            row: 0,
            column: 1
          };
        },
        get action() {
          return {
            id: `${PLUGIN_ID}.limits.credits`,
            label: () => typeof props.credits === "number" ? `${props.credits} Banked Resets` : "Banked Resets",
            disabled: () => false,
            onActivate: props.onCredits
          };
        }
      });
    }
  }), _$createComponent13(SectionHeaderControl, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    iconOnly: true,
    get position() {
      return {
        section: props.navigationSection,
        row: 0,
        column: 2
      };
    },
    get action() {
      return {
        id: `${PLUGIN_ID}.limits.refresh`,
        label: () => icons.icon(props.refreshing ? "pending" : "retry"),
        disabled: () => props.refreshing || !props.canRefresh,
        onActivate: props.onRefresh
      };
    }
  })];
}

// src/pages/session-sidebar/ui/limits-model-row.tsx
import { insert as _$insert9 } from "@opentui/solid";
import { effect as _$effect9 } from "@opentui/solid";
import { createTextNode as _$createTextNode4 } from "@opentui/solid";
import { insertNode as _$insertNode6 } from "@opentui/solid";
import { memo as _$memo8 } from "@opentui/solid";
import { createComponent as _$createComponent14 } from "@opentui/solid";
import { setProp as _$setProp10 } from "@opentui/solid";
import { createElement as _$createElement10 } from "@opentui/solid";
import { Show as Show8 } from "solid-js";
function LimitsModelRow(props) {
  const names = () => props.selection?.names(props.model) ?? {
    provider: props.model.providerID,
    model: props.model.modelID
  };
  return (() => {
    var _el$ = _$createElement10("box");
    _$setProp10(_el$, "flexDirection", "row");
    _$setProp10(_el$, "minWidth", 0);
    _$insert9(_el$, _$createComponent14(LimitsAction, {
      get api() {
        return props.api;
      },
      get interaction() {
        return props.interaction;
      },
      inline: true,
      flexGrow: 1,
      get maxWidth() {
        return Bun.stringWidth(names().model) + 2;
      },
      id: `${PLUGIN_ID}.limits.model`,
      get position() {
        return {
          section: props.navigationSection,
          row: 1,
          column: 0
        };
      },
      get label() {
        return names().model;
      },
      get disabled() {
        return !props.selection?.canOpen("model", props.model);
      },
      onActivate: () => props.selection?.open("model", props.model)
    }), null);
    _$insert9(_el$, _$createComponent14(Show8, {
      get when() {
        return props.model.variant || props.selection?.variants(props.model).length;
      },
      get children() {
        return [(() => {
          var _el$2 = _$createElement10("text"), _el$3 = _$createTextNode4(` \xB7 `);
          _$insertNode6(_el$2, _el$3);
          _$setProp10(_el$2, "flexShrink", 0);
          _$effect9((_$p) => _$setProp10(_el$2, "fg", props.api.theme.current.textMuted, _$p));
          return _el$2;
        })(), _$createComponent14(LimitsAction, {
          get api() {
            return props.api;
          },
          get interaction() {
            return props.interaction;
          },
          inline: true,
          id: `${PLUGIN_ID}.limits.variant`,
          get position() {
            return {
              section: props.navigationSection,
              row: 1,
              column: 1
            };
          },
          get label() {
            return props.model.variant ?? "Default";
          },
          get disabled() {
            return !props.selection?.canOpen("variant", props.model);
          },
          onActivate: () => props.selection?.open("variant", props.model)
        })];
      }
    }), null);
    return _el$;
  })();
}

// src/pages/session-sidebar/ui/limits-status.tsx
import { effect as _$effect10 } from "@opentui/solid";
import { insert as _$insert10 } from "@opentui/solid";
import { setProp as _$setProp11 } from "@opentui/solid";
import { createElement as _$createElement11 } from "@opentui/solid";
import { createComponent as _$createComponent15 } from "@opentui/solid";
import { memo as _$memo9 } from "@opentui/solid";
import { Show as Show9 } from "solid-js";
// src/features/provider-limits/model/account-source.ts
import { createSignal as createSignal12 } from "solid-js";
function createProviderAccountSource(ports) {
  const [connections, setConnections] = createSignal12({});
  let generation = 0;
  let disposed = false;
  let lastModel;
  let pending;
  function save(target, connection) {
    if (JSON.stringify(connections()[target]) !== JSON.stringify(connection))
      setConnections((values) => ({ ...values, [target]: connection }));
  }
  async function read(model, signal = ports.lifecycle) {
    if (disposed || ports.lifecycle.aborted || signal.aborted)
      return { status: "unavailable" };
    const target = ports.key(model);
    const epoch = generation;
    if (pending?.key === target && pending.generation === epoch)
      return pending.promise;
    const promise = (async () => {
      try {
        const connection = await ports.read(model, AbortSignal.any([ports.lifecycle, signal]));
        if (disposed || ports.lifecycle.aborted || signal.aborted || epoch !== generation || ports.key(model) !== target)
          return { status: "unavailable" };
        save(target, connection);
        return connection;
      } catch {
        if (!disposed && !ports.lifecycle.aborted && !signal.aborted && epoch === generation)
          save(target, { status: "unavailable" });
        return { status: "unavailable" };
      }
    })();
    pending = { key: target, generation: epoch, promise };
    try {
      return await promise;
    } finally {
      if (pending?.promise === promise)
        pending = undefined;
    }
  }
  const unsubscribe = ports.subscribe((eager = true) => {
    generation++;
    if (eager)
      setConnections({});
    else {
      const active = lastModel && ports.key(lastModel);
      setConnections((values) => Object.fromEntries(Object.entries(values).filter(([target]) => target === active)));
    }
    if (lastModel && !disposed)
      read(lastModel);
  });
  return {
    suspend() {
      if (!lastModel)
        return;
      lastModel = undefined;
      generation++;
      pending = undefined;
    },
    current(model) {
      lastModel = model;
      return { ...model, hostConnection: connections()[ports.key(model)] ?? { status: "loading" } };
    },
    async refresh(model) {
      await read(model);
    },
    async validate(model, signal) {
      const actual = await read(model, signal);
      const expected = model.hostConnection;
      return actual.status === "ready" && expected?.status === "ready" && actual.id === expected.id && actual.accountID === expected.accountID && (!actual.accountID || actual.accountID === model.accountID);
    },
    dispose() {
      disposed = true;
      generation++;
      unsubscribe();
    }
  };
}
// src/features/provider-limits/model/bind-account.ts
function bindCodexAccount2(model, preferences) {
  const connection = model.hostConnection;
  if (model.providerID !== "openai" && connection?.providerID !== "openai" || connection?.method === "api")
    return { ...model, accountID: undefined, accountSource: undefined };
  if (connection && connection.status !== "ready")
    return { ...model, accountID: undefined, accountSource: undefined };
  const accountID = connection?.accountID ?? preferences?.codexAccountForConnection(model.providerID, connection?.id, model.modelID);
  const accountSource = connection?.accountID ? "host" : "binding";
  return { ...model, accountID, accountSource: accountID ? accountSource : undefined };
}
// src/features/provider-limits/model/refresh.ts
import { createEffect as createEffect3, createMemo as createMemo2, on as on2, onCleanup as onCleanup4 } from "solid-js";
// src/features/provider-limits/model/status-message.ts
function quotaStatusMessage(input) {
  const { model, snapshot, state } = input;
  if (state.status === "error")
    return snapshot ? "Stale \xB7 refresh failed" : "Quota read failed \xB7 refresh to retry";
  if (snapshot?.availability === "ready" && (snapshot.windows.length > 0 || snapshot.balances?.length))
    return input.showUpdatedAt ? `${input.providerName ?? snapshot.providerName} \xB7 Updated ${new Date(snapshot.fetchedAt).toLocaleTimeString()}` : undefined;
  if (snapshot?.message) {
    if (snapshot.availability === "stale")
      return `Stale \xB7 ${snapshot.message}`;
    return snapshot.availability === "ready" ? `Updated ${new Date(snapshot.fetchedAt).toLocaleTimeString()} \xB7 ${snapshot.message}` : snapshot.message;
  }
  const connection = model?.hostConnection;
  if (connection?.status === "loading")
    return "Checking the OpenCode account\u2026";
  if (connection?.status === "unavailable")
    return "Account metadata unavailable \xB7 refresh to retry";
  if (connection?.status === "unsupported")
    return "Codex quotas require an active ChatGPT OAuth connection";
  if (!snapshot) {
    if (state.status === "loading")
      return "Reading provider limits\u2026";
    return input.hasAdapter ? "Refresh to read provider limits" : providerQuotaCapability(model?.providerID ?? "").reason;
  }
  if (snapshot.availability === "unauthenticated")
    return model?.accountSource === "host" ? "Sign in to Codex CLI with the account selected in OpenCode" : "Codex sign-in or linked account changed \xB7 relink below";
  if (snapshot.availability === "unsupported")
    return "No documented quota bucket for this model";
  if (snapshot.availability === "rate_limited")
    return "Provider rate-limited this read \xB7 try again later";
  if (snapshot.availability === "stale")
    return "Stale provider data \xB7 refresh to update";
  return `Updated ${new Date(snapshot.fetchedAt).toLocaleTimeString()}`;
}
// src/pages/session-sidebar/ui/limits-status.tsx
function LimitsStatus(props) {
  const message = () => {
    const {
      model,
      adapter
    } = props.controller.current();
    return quotaStatusMessage({
      model,
      snapshot: props.controller.snapshot(),
      state: props.controller.state(),
      hasAdapter: Boolean(adapter),
      showUpdatedAt: true,
      providerName: props.providerName
    });
  };
  return _$createComponent15(Show9, {
    get when() {
      return _$memo9(() => !!props.controller.current().model)() && message();
    },
    children: (value) => (() => {
      var _el$ = _$createElement11("text");
      _$setProp11(_el$, "wrapMode", "word");
      _$insert10(_el$, value);
      _$effect10((_$p) => _$setProp11(_el$, "fg", props.api.theme.current.textMuted, _$p));
      return _el$;
    })()
  });
}

// src/pages/session-sidebar/ui/section.tsx
import { createComponent as _$createComponent16 } from "@opentui/solid";
import { effect as _$effect11 } from "@opentui/solid";
import { createTextNode as _$createTextNode5 } from "@opentui/solid";
import { insertNode as _$insertNode7 } from "@opentui/solid";
import { memo as _$memo10 } from "@opentui/solid";
import { insert as _$insert11 } from "@opentui/solid";
import { setProp as _$setProp12 } from "@opentui/solid";
import { createElement as _$createElement12 } from "@opentui/solid";
import { Show as Show10, createSignal as createSignal13 } from "solid-js";
import { SelectionBox as SelectionBox3, useIcons as useIcons7 } from "./tui.js";
function Section(props) {
  const icons = useIcons7();
  const [headerWidth, setHeaderWidth] = createSignal13(0);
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
    var _el$ = _$createElement12("box");
    _$setProp12(_el$, "gap", 1);
    _$insert11(_el$, _$createComponent16(SelectionBox3, {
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
          var _el$2 = _$createElement12("text"), _el$3 = _$createElement12("span"), _el$4 = _$createTextNode5(` `), _el$5 = _$createElement12("span"), _el$6 = _$createElement12("b");
          _$insertNode7(_el$2, _el$3);
          _$insertNode7(_el$2, _el$4);
          _$insertNode7(_el$2, _el$5);
          _$insertNode7(_el$2, _el$6);
          _$setProp12(_el$2, "flexShrink", 0);
          _$setProp12(_el$2, "wrapMode", "none");
          _$insert11(_el$3, () => icons.icon(props.open ? "expanded" : "collapsed"));
          _$insert11(_el$5, (() => {
            var _c$ = _$memo10(() => !!icon());
            return () => _c$() ? `${icon()} ` : "";
          })());
          _$insert11(_el$6, () => props.title);
          _$effect11((_p$) => {
            var _v$ = item.foregroundColor(), _v$2 = {
              fg: item.focused() ? item.foregroundColor() : theme().accent
            }, _v$3 = {
              fg: item.focused() ? item.foregroundColor() : theme().accent
            };
            _v$ !== _p$.e && (_p$.e = _$setProp12(_el$2, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = _$setProp12(_el$3, "style", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = _$setProp12(_el$5, "style", _v$3, _p$.a));
            return _p$;
          }, {
            e: undefined,
            t: undefined,
            a: undefined
          });
          return _el$2;
        })(), (() => {
          var _el$7 = _$createElement12("box");
          _$setProp12(_el$7, "flexDirection", "row");
          _$setProp12(_el$7, "gap", 1);
          _$setProp12(_el$7, "flexGrow", 1);
          _$setProp12(_el$7, "minWidth", 0);
          _$setProp12(_el$7, "justifyContent", "flex-end");
          _$insert11(_el$7, () => props.headerControls, null);
          _$insert11(_el$7, _$createComponent16(Show10, {
            get when() {
              return props.headerAction;
            },
            children: (action) => _$createComponent16(SectionHeaderControl, {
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
              get position() {
                return {
                  section: props.navigationSection ?? 0,
                  row: 0,
                  column: 1
                };
              }
            })
          }), null);
          _$insert11(_el$7, _$createComponent16(Show10, {
            get when() {
              return props.summary;
            },
            get children() {
              var _el$8 = _$createElement12("text");
              _$setProp12(_el$8, "wrapMode", "none");
              _$setProp12(_el$8, "truncate", true);
              _$setProp12(_el$8, "height", 1);
              _$insert11(_el$8, () => props.summary);
              _$effect11((_p$) => {
                var _v$4 = item.focused() ? item.foregroundColor() : theme().textMuted, _v$5 = props.headerAction ? 0 : 1;
                _v$4 !== _p$.e && (_p$.e = _$setProp12(_el$8, "fg", _v$4, _p$.e));
                _v$5 !== _p$.t && (_p$.t = _$setProp12(_el$8, "flexShrink", _v$5, _p$.t));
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
    _$insert11(_el$, _$createComponent16(Show10, {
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

// src/pages/session-sidebar/ui/provider-limits-section.tsx
function ProviderLimitsSection2(props) {
  const dialogs = useDialogs3(props.api);
  const model = () => props.controller.current().model;
  const snapshot = props.controller.snapshot;
  function openCredits() {
    const selected = model();
    if (selected)
      dialogs.open(() => _$createComponent17(ResetCreditDialog, {
        get api() {
          return props.api;
        },
        get preferences() {
          return props.preferences;
        },
        get controller() {
          return props.controller;
        },
        get adapter() {
          return props.codex;
        },
        model: selected
      }));
  }
  return _$createComponent17(Section, {
    get api() {
      return props.api;
    },
    get interaction() {
      return props.interaction;
    },
    sectionId: `${PLUGIN_ID}.section.limits`,
    get navigationSection() {
      return props.navigationSection;
    },
    title: "LIMITS",
    section: "limits",
    summary: "",
    get headerControls() {
      return _$createComponent17(LimitsHeaderControls, {
        get api() {
          return props.api;
        },
        get interaction() {
          return props.interaction;
        },
        get navigationSection() {
          return props.navigationSection;
        },
        get credits() {
          return snapshot()?.bankedResets?.availableCount || Boolean(props.preferences.pendingResetAttempt());
        },
        get refreshing() {
          return ["loading", "refreshing"].includes(props.controller.state().status);
        },
        get canRefresh() {
          return Boolean(model() && (props.controller.current().adapter ?? model()?.hostConnection?.status === "unavailable"));
        },
        onCredits: openCredits,
        onRefresh: () => void props.controller.refresh(true)
      });
    },
    get open() {
      return props.preferences.expanded().limits;
    },
    onToggle: () => props.preferences.toggleSectionExpanded("limits"),
    get children() {
      return _$createComponent17(Show11, {
        get when() {
          return model();
        },
        get fallback() {
          return (() => {
            var _el$ = _$createElement13("text");
            _$insertNode8(_el$, _$createTextNode6(`Open a session to view model limits`));
            _$effect12((_$p) => _$setProp13(_el$, "fg", props.api.theme.current.textMuted, _$p));
            return _el$;
          })();
        },
        children: (selected) => (() => {
          var _el$3 = _$createElement13("box");
          _$setProp13(_el$3, "width", "100%");
          _$setProp13(_el$3, "minWidth", 0);
          _$setProp13(_el$3, "flexShrink", 1);
          _$setProp13(_el$3, "overflow", "hidden");
          _$insert12(_el$3, _$createComponent17(LimitsStatus, {
            get api() {
              return props.api;
            },
            get controller() {
              return props.controller;
            },
            get providerName() {
              return props.modelSelection?.names(selected()).provider ?? selected().providerID;
            }
          }), null);
          _$insert12(_el$3, _$createComponent17(LimitsModelRow, _$mergeProps(props, {
            get model() {
              return selected();
            },
            get selection() {
              return props.modelSelection;
            }
          })), null);
          _$insert12(_el$3, _$createComponent17(CodexAccountControls, _$mergeProps(props, {
            get model() {
              return selected();
            }
          })), null);
          _$insert12(_el$3, _$createComponent17(Show11, {
            get when() {
              return _$memo11(() => !!(snapshot() && ["ready", "stale"].includes(snapshot().availability)))() ? snapshot() : undefined;
            },
            children: (quota) => _$createComponent17(QuotaSnapshotRows, {
              get api() {
                return props.api;
              },
              get snapshot() {
                return quota();
              },
              renderResetTime: (reset) => _$createComponent17(LimitsAction, {
                get api() {
                  return props.api;
                },
                get interaction() {
                  return props.interaction;
                },
                fullWidth: true,
                get id() {
                  return `${PLUGIN_ID}.limits.reset.${reset.id}`;
                },
                get position() {
                  return {
                    section: props.navigationSection,
                    row: 10 + reset.index,
                    column: 0
                  };
                },
                get label() {
                  return reset.label;
                },
                get trailingLabel() {
                  return reset.value;
                },
                get disabled() {
                  return reset.disabled;
                },
                get onActivate() {
                  return reset.onActivate;
                }
              })
            })
          }), null);
          return _el$3;
        })()
      });
    }
  });
}

export { createCodexAppServerClient2, providerAccountIdentity, isAbortError, createProviderLimitsController2, createCodexQuotaAdapter2, createNativeQuotaAdapter, createOpenCodeUsageAdapter2, useSidebarItem, createProviderAccountSource, bindCodexAccount2, Section, SectionWithHeaderAction, ProviderLimitsSection2 };
