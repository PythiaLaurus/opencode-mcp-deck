// @bun
// src/shared/lib/version/semver.ts
function versionParts(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([^+]+))?/.exec(value);
  return match ? { numbers: match.slice(1, 4).map(Number), prerelease: match[4] || undefined } : undefined;
}
function isNewerVersion(latest, current) {
  const next = versionParts(latest);
  const installed = versionParts(current);
  if (!next || !installed)
    return false;
  for (let index = 0;index < 3; index++) {
    if (next.numbers[index] !== installed.numbers[index])
      return next.numbers[index] > installed.numbers[index];
  }
  return installed.prerelease !== undefined && next.prerelease === undefined;
}
function isSameMajorVersion(left, right) {
  const first = versionParts(left);
  const second = versionParts(right);
  return Boolean(first && second && first.numbers[0] === second.numbers[0]);
}
// src/entities/navigator-release/model/changelog-data.ts
function parseChangelog2(source) {
  const entries = [];
  let entry;
  for (const line of source.split(/\r?\n/)) {
    const heading = /^## \[(\d+\.\d+\.\d+(?:-[\w.-]+)?)\]/.exec(line);
    if (heading) {
      entry = { version: heading[1], changes: [] };
      entries.push(entry);
    } else if (line.startsWith("## "))
      entry = undefined;
    else if (entry && line.startsWith("- "))
      entry.changes.push(line.slice(2));
  }
  return entries;
}
function changesSince2(source, previous, current) {
  return parseChangelog2(source).filter((entry) => entry.changes.length > 0 && isNewerVersion(entry.version, previous) && !isNewerVersion(entry.version, current));
}

export { isNewerVersion, isSameMajorVersion, parseChangelog2, changesSince2 };
