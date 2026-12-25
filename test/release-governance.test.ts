import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

import { assertChecks, assertRun, requiredContexts } from '../scripts/release/guards'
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
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))

  expect(rules).toEqual(['* @PythiaLaurus'])
})

test('submitted reviews retain full read-only PR-associated CI without skipped required jobs', () => {
  const source = readFileSync('.github/workflows/ci.yml', 'utf8')

  expect(source).toContain('pull_request_review:\n    types: [submitted]')
  expect(source).not.toContain('github.event.review.state')
  expect(source).not.toContain('pull_request_target:')
  expect(source).toContain('permissions:\n  contents: read')
})
