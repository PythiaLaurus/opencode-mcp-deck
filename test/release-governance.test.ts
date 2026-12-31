import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

import {
  assertChecks,
  assertReview,
  assertRun,
  requiredContexts,
  reviewStep,
  reviewedRelease,
} from '../scripts/release/guards'
import { assertProvenance } from '../scripts/release/provenance'

const contexts = requiredContexts()
const success = contexts.map((name) => ({ name, app: { id: 15_368 }, status: 'completed', conclusion: 'success' }))

test('CI, publication and registry verification use the same pinned npm CLI', () => {
  const commands = ['ci', 'publish', 'release'].map((name) => {
    const workflow = readFileSync(`.github/workflows/${name}.yml`, 'utf8')

    return /npm install --global npm@(\S+)/u.exec(workflow)?.[1]
  })

  expect(commands[0]).toMatch(/^\d+\.\d+\.\d+$/u)
  expect(new Set(commands).size).toBe(1)
})

test('both package variants are distinct required checks in the release workflow', () => {
  const workflow = Bun.YAML.parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as any
  const smoke = workflow.jobs['desktop-smoke']

  expect(smoke.strategy.matrix.variant).toEqual(['full', 'no-gui'])
  for (const variant of smoke.strategy.matrix.variant) {
    expect(contexts).toContain(smoke.name.replace('${{ matrix.variant }}', () => variant))
  }
  expect(smoke.env.MCP_DECK_VARIANT).toBe('${{ matrix.variant }}')
})

test('missing, skipped, failed, cancelled, pending or foreign checks cannot authorize publication', () => {
  expect(() => assertChecks(success, contexts)).not.toThrow()
  expect(() => assertChecks(success.slice(1), contexts)).toThrow('Missing')
  for (const conclusion of ['failure', 'cancelled', 'skipped', 'neutral', null]) {
    expect(() => assertChecks([{ ...success[0], conclusion }, ...success.slice(1)], contexts)).toThrow('not successful')
  }

  expect(() => assertChecks([{ ...success[0], status: 'in_progress' }, ...success.slice(1)], contexts)).toThrow()
  expect(() =>
    assertChecks(
      success.map((check) => ({ ...check, app: { id: 42 } })),
      contexts,
    ),
  ).toThrow('Missing')
})

test('dispatched CI and npm Publish must complete successfully on the exact release commit', () => {
  const run = { head_sha: 'sha', event: 'workflow_dispatch', path: '.github/workflows/ci.yml', conclusion: 'success' }

  expect(() => assertRun(run, 'sha', 'ci.yml', 'workflow_dispatch')).not.toThrow()
  expect(() => assertRun(run, 'other', 'ci.yml', 'workflow_dispatch')).toThrow('different commit')
  expect(() => assertRun(run, 'sha', 'publish.yml', 'release')).toThrow()
  for (const conclusion of ['failure', 'cancelled', 'skipped', null]) {
    expect(() => assertRun({ ...run, conclusion }, 'sha', 'ci.yml', 'workflow_dispatch')).toThrow('did not succeed')
  }
})

test('registry provenance binds the package digest to the tag, commit and original npm Publish identity', () => {
  const expected = {
    version: '1.2.3',
    distTag: 'latest' as const,
    sha: 'source-sha',
    sha512: 'digest',
    run: 123,
    repository: 'synthetic/mcpDeck',
  }
  const statement = {
    subject: [{ name: 'pkg:npm/opencode-mcp-deck@1.2.3', digest: { sha512: 'digest' } }],
    predicate: {
      buildDefinition: {
        externalParameters: {
          workflow: {
            ref: 'refs/tags/v1.2.3',
            repository: 'https://github.com/synthetic/mcpDeck',
            path: '.github/workflows/publish.yml',
          },
        },
        resolvedDependencies: [{ digest: { gitCommit: 'source-sha' } }],
      },
      runDetails: { metadata: { invocationId: 'https://github.com/synthetic/mcpDeck/actions/runs/123/attempts/1' } },
    },
  }

  const remote = { ...expected, distTag: 'no-gui' as const }
  const remoteStatement = {
    ...statement,
    subject: [{ name: 'pkg:npm/opencode-mcp-deck@0.0.1-no-gui.1.2.3', digest: { sha512: 'digest' } }],
  }

  expect(() => assertProvenance(remoteStatement, remote)).not.toThrow()
  expect(() => assertProvenance(remoteStatement, expected)).toThrow()
  expect(() => assertProvenance(statement, remote)).toThrow()
  expect(() => assertProvenance(statement, expected)).not.toThrow()
  for (const changed of [
    { sha: 'other' },
    { sha512: 'other' },
    { run: 456 },
    { version: '1.2.4' },
    { repository: 'other/mcpDeck' },
  ]) {
    expect(() => assertProvenance(statement, { ...expected, ...changed })).toThrow()
  }
})

test('review must cover the exact commit, existing features and every shipped locale', () => {
  const sha = 'a'.repeat(40)
  const locales = ['en', 'zh']
  const version = '2.3.0'
  const passed = `${sha} features:pass en:pass zh:pass`

  expect(() => assertReview(passed, sha, locales, version)).not.toThrow()
  expect(() => assertReview(passed, 'b'.repeat(40), locales, version)).toThrow()
  expect(() => assertReview(passed, sha, [...locales, 'fr'], version)).toThrow()
  expect(() => assertReview(`${passed} fr:pass`, sha, [...locales, 'fr'], version)).not.toThrow()
  for (const input of [
    '',
    `${sha} en:pass zh:pass`,
    `${sha} features:pass en:pass`,
    `${passed} zh:pass`,
    passed.replace('zh:pass', 'zh:skipped'),
    passed.replace('en:pass', 'en:fail'),
  ]) {
    expect(() => assertReview(input, sha, locales, version)).toThrow()
  }
})

test('visual review distinguishes unchanged UI from a version-specific deferral', () => {
  const sha = 'a'.repeat(40)
  const review = (result: string, version = '2.2.0') => assertReview(`${sha} ${result}`, sha, ['en', 'zh'], version)

  expect(review('features:pass en:pass zh:pass')).toBe('passed')
  expect(review('features:pass visual:no-ui-change', '2.3.0')).toBe('unchanged')
  expect(review('features:pass visual:skip-2.2.0')).toBe('skipped')
  expect(() => review('features:pass visual:skip-2.2.0', '2.3.0')).toThrow()
  for (const scope of ['visual:no-ui-change', 'visual:skip-2.2.0']) {
    expect(() => review(scope)).toThrow()
    expect(() => review(`features:pass ${scope} en:pass`)).toThrow()
    expect(() => review(`features:pass ${scope} ${scope}`)).toThrow()
    expect(() => assertReview(`${sha} features:pass ${scope}`, 'b'.repeat(40), ['en', 'zh'], '2.2.0')).toThrow()
  }
})

test('npm publication requires a successful review and source checks from one Release run', () => {
  const step = { name: reviewStep, conclusion: 'success' }
  const preflight = { name: 'preflight', conclusion: 'success', steps: [step] }
  const ci = { name: 'source-ci', conclusion: 'success' }

  expect(reviewedRelease([preflight, ci])).toBe(true)
  expect(reviewedRelease([preflight])).toBe(false)
  expect(reviewedRelease([ci])).toBe(false)
  expect(reviewedRelease([{ ...preflight, steps: [] }, ci])).toBe(false)
  for (const conclusion of ['failure', 'skipped', 'cancelled', null]) {
    expect(reviewedRelease([{ ...preflight, steps: [{ ...step, conclusion }] }, ci])).toBe(false)
    expect(reviewedRelease([{ ...preflight, conclusion }, ci])).toBe(false)
    expect(reviewedRelease([preflight, { ...ci, conclusion }])).toBe(false)
  }
})

test('Release records manual review before source CI and both Publish triggers enforce it', () => {
  const workflow = Bun.YAML.parse(readFileSync('.github/workflows/release.yml', 'utf8')) as any
  const publish = Bun.YAML.parse(readFileSync('.github/workflows/publish.yml', 'utf8')) as any

  expect(workflow.on.workflow_dispatch.inputs.review).toEqual(
    expect.objectContaining({ type: 'string', required: true }),
  )
  expect(workflow.on.workflow_dispatch.inputs.review).not.toHaveProperty('default')
  const review = workflow.jobs.preflight.steps.find((step: { name?: string }) => step.name === reviewStep)

  expect(review).toEqual({
    name: reviewStep,
    env: { RELEASE_REVIEW: '${{ inputs.review }}' },
    run: 'bun scripts/release/review.ts record',
  })
  expect(publish.on).toHaveProperty('workflow_dispatch')
  expect(publish.on.release.types).toEqual(['published'])
  expect(publish.concurrency['cancel-in-progress']).toBe(false)
  const steps = publish.jobs.npm.steps as { run?: string }[]
  const verification = steps.findIndex((step) => step.run === 'bun scripts/release/review.ts verify')
  const tagCheck = steps.find((step) => step.run?.includes('GITHUB_REF'))

  expect(tagCheck?.run).toContain('refs/tags/')
  expect(verification).toBeGreaterThanOrEqual(0)
  expect(verification).toBeLessThan(steps.findIndex((step) => step.run?.includes('npm publish ')))
  expect(steps[verification]).not.toHaveProperty('if')
  expect(steps[verification]).not.toHaveProperty('continue-on-error')
})

test('single Release launch orders all stages without environments, reviews or owner credentials', () => {
  const source = readFileSync('.github/workflows/release.yml', 'utf8')
  const workflow = Bun.YAML.parse(source) as any

  expect(workflow.on).toHaveProperty('workflow_dispatch')
  expect(workflow.concurrency['cancel-in-progress']).toBe(false)
  expect(workflow.jobs['source-ci'].needs).toBe('preflight')
  expect(workflow.jobs.publish.needs).toEqual(['preflight', 'source-ci'])
  expect(workflow.jobs.publish.steps[0].with.ref).toBe('${{ needs.preflight.outputs.sha }}')
  expect(source).not.toContain('pull-requests: write')
  expect(source).not.toContain('environment:')
  expect(source).not.toContain('OWNER_TOKEN')
  expect(source).not.toContain('gh pr review')
  expect(source).toContain('bun scripts/release/verify.ts')
})

test('all repository paths retain the sole designated code owner', () => {
  const rules = readFileSync('.github/CODEOWNERS', 'utf8')
    .split(/\r?\n/u)
    .filter((line) => line.trim() && !line.startsWith('#'))

  expect(rules).toEqual(['* @PythiaLaurus'])
})

test('submitted reviews retain full read-only PR-associated CI without skipped required jobs', () => {
  const source = readFileSync('.github/workflows/ci.yml', 'utf8').replaceAll('\r\n', '\n')

  expect(source).toContain('pull_request_review:\n    types: [submitted]')
  expect(source).not.toContain('github.event.review.state')
  expect(source).not.toContain('pull_request_target:')
  expect(source).toContain('permissions:\n  contents: read')
})
