import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'

import { version } from '../../package.json'
import { desktopLocales } from '../desktop-locales'

import { api, command, environment } from './github'
import { assertReview, reviewedRelease } from './guards'

const sha = environment('GITHUB_SHA')

assert.equal(command('git', ['rev-parse', 'HEAD']), sha, 'Review checkout differs from the workflow commit')

if (process.argv[2] === 'record') {
  const locales = desktopLocales()

  const visual = assertReview(environment('RELEASE_REVIEW'), sha, locales, version)
  const results = {
    unchanged: ['- Visual review: not applicable (no UI changes confirmed by reviewer)'],
    skipped: ['- Visual review: skipped by request for 2.2.0'],
    passed: locales.map((locale) => `- ${locale}: live Desktop text, typography, layout and visual consistency passed`),
  }

  appendFileSync(
    environment('GITHUB_STEP_SUMMARY'),
    [
      '### Manual release review',
      `Confirmed by ${environment('GITHUB_ACTOR')} for \`${sha}\`.`,
      '',
      '- Existing features, entry points and upgrade behavior: passed',
      ...results[visual],
      '',
    ].join('\n'),
  )
} else {
  assert.equal(process.argv[2], 'verify')
  // Both direct dispatch and release events must have passed the same Release gates.
  const repo = environment('GITHUB_REPOSITORY')
  const runs = api<{
    workflow_runs: { id: number; head_sha: string; head_repository: { full_name: string } | null }[]
  }>(
    `repos/${repo}/actions/workflows/release.yml/runs?branch=main&event=workflow_dispatch&head_sha=${sha}&per_page=100`,
  ).workflow_runs
  const reviewed = runs.find((run) => {
    if (run.head_sha !== sha || run.head_repository?.full_name !== repo) return false

    const { jobs } = api<{ jobs: Parameters<typeof reviewedRelease>[0] }>(`repos/${repo}/actions/runs/${run.id}/jobs`)

    return reviewedRelease(jobs)
  })

  assert.ok(reviewed, 'No successful manual review and source CI in one Release run for this commit')
  console.log(`Verified Release review and source CI: https://github.com/${repo}/actions/runs/${reviewed.id}`)
}
