import assert from 'node:assert/strict'

// Local candidates go through the same packer as releases. A dated release
// may be rebuilt, but new work must have a newer version before packaging.
export function checkCandidateVersion(version: string, changelog: string) {
  const pending = /^## Unreleased\r?\n([\s\S]*?)^## \[(\d+\.\d+\.\d+)\] - /mu.exec(changelog)

  if (pending?.[1].trim())
    assert.ok(
      Bun.semver.order(version, pending[2]) > 0,
      `Unreleased changes require a version newer than ${pending[2]}`,
    )
}

// OpenCode follows ^0.0.1-no-gui across releases. The stable 0.0.1 would also
// satisfy that range and take precedence over every no-GUI build.
export function packageVersionFor(version: string, tag: 'latest' | 'no-gui') {
  assert.match(version, /^\d+\.\d+\.\d+$/u)
  assert.notEqual(version, '0.0.1', '0.0.1 is reserved for no-GUI updates')

  return tag === 'no-gui' ? `0.0.1-no-gui.${version}` : version
}
