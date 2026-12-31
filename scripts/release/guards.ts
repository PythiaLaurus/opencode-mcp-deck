import assert from 'node:assert/strict'

export const reviewStep = 'Verify feature preservation and Desktop visual review'

export function assertReview(input: string, sha: string, locales: string[], version: string) {
  const [commit, ...results] = input.trim().split(/\s+/u)

  assert.match(sha, /^[a-f\d]{40}$/u)
  assert.equal(commit, sha, 'Review must cover the exact release commit')
  assert.ok(locales.includes('en') && locales.includes('zh'), 'Missing required Desktop catalog')

  if (results.length === 2 && results.includes('features:pass')) {
    if (results.includes('visual:no-ui-change')) return 'unchanged'

    if (version === '2.2.0' && results.includes('visual:skip-2.2.0')) return 'skipped'
  }

  assert.deepEqual(
    results.sort(),
    ['features:pass', ...locales.map((locale) => `${locale}:pass`)].sort(),
    'Confirm feature preservation and the visual review scope for this release',
  )

  return 'passed'
}

type ReleaseJob = { name: string; conclusion: string | null; steps?: { name: string; conclusion: string | null }[] }

export function reviewedRelease(jobs: ReleaseJob[]) {
  return (
    jobs.some((job) => job.name === 'source-ci' && job.conclusion === 'success') &&
    jobs.some(
      (job) =>
        job.name === 'preflight' &&
        job.conclusion === 'success' &&
        job.steps?.some((step) => step.name === reviewStep && step.conclusion === 'success'),
    )
  )
}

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
    'Mobile MCP App (2.x)',
    'Cross-platform (windows-latest)',
    'Cross-platform (macos-latest)',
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
