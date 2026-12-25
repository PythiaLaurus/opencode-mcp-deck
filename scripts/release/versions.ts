import assert from 'node:assert/strict'

// OpenCode follows ^0.0.1-no-gui across releases. The stable 0.0.1 would also
// satisfy that range and take precedence over every no-GUI build.
export function packageVersionFor(version: string, tag: 'latest' | 'no-gui') {
  assert.match(version, /^\d+\.\d+\.\d+$/u)
  assert.notEqual(version, '0.0.1', '0.0.1 is reserved for no-GUI updates')

  return tag === 'no-gui' ? `0.0.1-no-gui.${version}` : version
}
