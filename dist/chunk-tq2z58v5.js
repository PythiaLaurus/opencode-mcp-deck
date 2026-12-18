// @bun
// src/entities/navigator-release/model/update-progress.ts
function updateProgressView(progress) {
  const labels = {
    preparing: "Preparing",
    downloading: "Downloading",
    installing: "Downloading / installing",
    verifying: "Verifying"
  };
  const known = progress.total !== undefined && Number.isFinite(progress.total) && progress.total > 0 && progress.received !== undefined && Number.isFinite(progress.received) && progress.received >= 0;
  const fraction = known ? Math.min(1, progress.received / progress.total) : undefined;
  const label = fraction === undefined ? labels[progress.phase] : `${labels[progress.phase]} ${Math.floor(fraction * 100)}%`;
  return { label, fraction };
}
// src/entities/navigator-release/model/update-action.ts
function navigatorUpdateAction(input) {
  if (input.restart)
    return {
      kind: "restart",
      label: "Restart OpenCode",
      detail: typeof input.restart === "string" ? `Load Navigator ${input.restart} after restarting` : "Restart to load the updated Navigator"
    };
  if (input.progress)
    return {
      kind: "waiting",
      label: updateProgressView(input.progress).label,
      detail: "Keep OpenCode open until this step finishes"
    };
  if (input.checking)
    return {
      kind: "waiting",
      label: "Checking for updates\u2026",
      detail: "Checking the published Navigator version"
    };
  if (input.busy)
    return {
      kind: "waiting",
      label: "Waiting for confirmation\u2026",
      detail: "No update starts before confirmation"
    };
  if (input.available)
    return {
      kind: "update",
      label: "Update Navigator\u2026",
      detail: input.latest ? `Install ${input.latest}` : "Review and confirm the available update"
    };
  return { kind: "check", label: "Check for updates", detail: "Check the published Navigator version" };
}
export { navigatorUpdateAction };
