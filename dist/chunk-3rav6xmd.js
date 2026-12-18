// @bun
import {
  QUICK_ACTION_IDS,
  LEGACY_VERSION_FIELDS
} from "./chunk-2m4sr9ab.js";

// src/entities/preferences/model/preferences-controller.ts
import { batch, createSignal } from "solid-js";

// src/entities/preferences/model/toolbar-pins.ts
function toolbarPinKey(pin) {
  return pin.kind === "action" ? `action:${pin.id}` : `skill:${pin.location}`;
}
function identifier(value) {
  return typeof value === "string" && /^[a-z][a-z\d-]{0,47}$/u.test(value);
}
function iconList(value) {
  return Array.isArray(value) && value.length <= 3 && value.every((item) => identifier(item));
}
function validToolbarPinText(text) {
  return text.length <= 128 && [...text].every((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point >= 32 && point !== 127 && point !== 8232 && point !== 8233;
  });
}
function toolbarPinIcons(pin, state) {
  if (state && pin.stateIconLists?.[state])
    return pin.stateIconLists[state];
  if (state && pin.stateIcons?.[state])
    return [pin.stateIcons[state]];
  return pin.icons ?? [pin.icon];
}
function parsePin(value) {
  if (!value || typeof value !== "object")
    return;
  const input = value;
  if (!identifier(input.icon))
    return;
  if (input.icons !== undefined && !iconList(input.icons))
    return;
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!validToolbarPinText(text))
    return;
  const stateIcons = Object.fromEntries(Object.entries(input.stateIcons && typeof input.stateIcons === "object" ? input.stateIcons : {}).filter(([key, icon]) => identifier(key) && identifier(icon)));
  const stateIconLists = Object.fromEntries(Object.entries(input.stateIconLists && typeof input.stateIconLists === "object" ? input.stateIconLists : {}).filter(([key, entry]) => identifier(key) && iconList(entry)));
  const base = input.icons;
  if (!text && (base?.length === 0 || Object.values(stateIconLists).some((list) => list.length === 0)))
    return;
  const icons = {
    icon: input.icon,
    ...base && { icons: [...base] },
    ...text && { text },
    ...Object.keys(stateIcons).length > 0 && { stateIcons },
    ...Object.keys(stateIconLists).length > 0 && { stateIconLists }
  };
  if (input.kind === "action" && QUICK_ACTION_IDS.includes(input.id))
    return { kind: "action", id: input.id, ...icons };
  if (input.kind === "skill" && typeof input.location === "string" && input.location.trim() && typeof input.name === "string" && input.name.trim())
    return { kind: "skill", location: input.location, name: input.name.trim().slice(0, 128), ...icons };
  return;
}
function parseToolbarPins(value) {
  if (!Array.isArray(value))
    return [];
  const keys = new Set;
  return value.flatMap((candidate) => {
    const pin = parsePin(candidate);
    if (!pin || keys.has(toolbarPinKey(pin)) || keys.size >= 100)
      return [];
    keys.add(toolbarPinKey(pin));
    return [pin];
  });
}
// src/entities/preferences/model/toolbar-appearance.ts
function toolbarPinAppearance(pin) {
  return {
    base: [...toolbarPinIcons(pin)],
    text: pin.text ?? "",
    states: Object.fromEntries(Object.keys({ ...pin.stateIcons, ...pin.stateIconLists }).map((state) => [
      state,
      [...toolbarPinIcons(pin, state)]
    ]))
  };
}
function toolbarPinAppearanceChange(source, draft, expected) {
  const text = draft.text.trim();
  if (!validToolbarPinText(draft.text))
    throw new Error("Use a single line of up to 128 characters");
  if (!iconList(draft.base) || Object.entries(draft.states).some(([key, values]) => !identifier(key) || !iconList(values)))
    throw new Error("Choose zero to three valid icons for each appearance");
  if (!text && (draft.base.length === 0 || Object.values(draft.states).some((value) => value.length === 0)))
    throw new Error("Add an icon or text for every configured appearance");
  const stateIcons = Object.fromEntries(Object.entries(draft.states).filter(([, value]) => value.length === 1).map(([key, value]) => [key, value[0]]));
  const stateIconLists = Object.fromEntries(Object.entries(draft.states).filter(([, value]) => value.length !== 1).map(([key, value]) => [key, [...value]]));
  const pin = {
    ...source,
    icon: draft.base[0] ?? source.icon,
    icons: draft.base.length === 1 ? undefined : [...draft.base],
    text: text || undefined,
    stateIcons,
    stateIconLists
  };
  if (parseToolbarPins([pin]).length !== 1)
    throw new Error("Choose up to three icons and a single-line label");
  if (!expected)
    return { operation: "pin", pin };
  const keys = Object.keys({ ...toolbarPinAppearance(source).states, ...draft.states });
  return {
    operation: "configure",
    key: toolbarPinKey(pin),
    icon: pin.icon,
    icons: pin.icons ?? null,
    text: pin.text ?? null,
    expected,
    stateIcons: Object.fromEntries(keys.map((key) => [key, stateIcons[key] ?? null])),
    stateIconLists: Object.fromEntries(keys.map((key) => [key, stateIconLists[key] ?? null]))
  };
}
// src/entities/preferences/model/project-profile-document.ts
var PRIVATE_KEYS = new Set([
  LEGACY_VERSION_FIELDS.last,
  LEGACY_VERSION_FIELDS.previous,
  "favoriteSkills",
  "favoriteMcpServers",
  "favoriteQuickActions",
  "skillGroups",
  "recentSkills",
  "recentQuickActions",
  "skippedSkillConfirmations",
  "onboardingCompleted",
  "codexAccountBindings",
  "pendingResetAttempt",
  "lastMcpDeckVersion",
  "previousMcpDeckVersion",
  "worktrees",
  "user"
]);
export { toolbarPinKey, validToolbarPinText, toolbarPinIcons, toolbarPinAppearance, toolbarPinAppearanceChange };
