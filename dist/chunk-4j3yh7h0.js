// @bun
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
export { mcpPresetPreview };
