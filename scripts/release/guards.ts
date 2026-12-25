import assert from 'node:assert/strict'

export type CheckRun = {
  name: string
  status: string
  conclusion: string | null
  app?: { id: number }
}

export function requiredContexts() {
  return [
    'check',
    'OpenCode 1.x (1.19.5)',
    'OpenCode 2.x (2.6.0)',
    'Headless boundaries and lifecycle contracts',
    'corner-font',
    'Packaged MCP Deck (full)',
    'Packaged MCP Deck (no-gui)',
  ]
}

export function assertChecks(checks: CheckRun[], contexts: string[]) {
  for (const context of contexts) {
    const matching = checks.filter((check) => check.name === context && check.app?.id === 15_368)

    assert.ok(matching.length > 0, `Missing GitHub Actions check: ${context}`)
    assert.ok(
      matching.every((check) => check.status === 'completed' && check.conclusion === 'success'),
      `Required check is not successful: ${context}`,
    )
  }
}

export function assertRun(
  run: { head_sha: string; conclusion: string | null; event: string; path: string },
  sha: string,
  workflow: string,
  event: string,
) {
  assert.equal(run.head_sha, sha, 'Workflow ran a different commit')
  assert.equal(run.path, `.github/workflows/${workflow}`)
  assert.equal(run.event, event)
  assert.equal(run.conclusion, 'success', 'Workflow did not succeed; no publication is allowed')
}
