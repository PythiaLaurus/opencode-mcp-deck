import assert from 'node:assert/strict'

// A development build may be ahead of the log. Rebuilding the latest
// release is valid too. Neither needs a draft section in the public file.
export function checkCandidateVersion(version: string, changelog: string) {
  const lines = changelog.split(/\r?\n/u).map((line) => line.trim())
  const headings = lines.filter((line) => /^##(?:\s|$)/u.test(line))

  assert.equal(lines[0], '# Changelog')
  assert.ok(headings.length > 0 && lines.slice(1).find(Boolean) === headings[0], 'Start with a dated release')
  assert.doesNotMatch(changelog, /\bunreleased\b|未发布/iu, 'Keep pending changes out of CHANGELOG.md')

  const [latest] = headings.map((heading) => {
    const match = /^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$/u.exec(heading)

    assert.ok(match, 'Expected a dated release heading')

    return match[1]
  })

  assert.ok(Bun.semver.order(version, latest) >= 0, `Package version must be ${latest} or newer`)
}

// OpenCode follows ^0.0.1-no-gui across releases. The stable 0.0.1 would also
// satisfy that range and take precedence over every no-GUI build.
export function packageVersionFor(version: string, tag: 'latest' | 'no-gui') {
  assert.match(version, /^\d+\.\d+\.\d+$/u)
  assert.notEqual(version, '0.0.1', '0.0.1 is reserved for no-GUI updates')

  return tag === 'no-gui' ? `0.0.1-no-gui.${version}` : version
}
