import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { api, environment, waitFor } from './github'
import { assertRun } from './guards'
import { assertProvenance } from './provenance'
import { registryAsset, registryManifest } from './registry'
import { packageVersionFor } from './versions'

import type { ProvenanceStatement } from './provenance'

type PublishRun = {
  id: number
  head_sha: string
  status: string
  conclusion: string | null
  event: string
  path: string
  head_branch: string
}

const repository = environment('GITHUB_REPOSITORY')
const sha = environment('RELEASE_SHA')
const { name, version } = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string; version: string }
const tag = `v${version}`
// Resolve the executable installed by setup-node; never run a package-provided CLI.
const npm = Bun.which('npm')

assert.ok(npm)
const run = await waitFor('npm Publish', () => {
  const releaseRuns = api<{ workflow_runs: PublishRun[] }>(
    `repos/${repository}/actions/workflows/publish.yml/runs?event=release&head_sha=${sha}&per_page=100`,
  ).workflow_runs
  const dispatchRuns = api<{ workflow_runs: PublishRun[] }>(
    `repos/${repository}/actions/workflows/publish.yml/runs?event=workflow_dispatch&head_sha=${sha}&per_page=100`,
  ).workflow_runs
  const runs = [...releaseRuns, ...dispatchRuns]
    .filter((candidate) => candidate.head_branch === tag)
    .sort((left, right) => right.id - left.id)
  const latest = runs[0]

  if (!latest || latest.status !== 'completed') return

  return latest
})

assertRun(run, sha, 'publish.yml', run.event === 'workflow_dispatch' ? 'workflow_dispatch' : 'release')
// All propagation reads share one bounded budget after the successful Publish.
const registryDeadline = Date.now() + 20 * 60_000
const registryMinutes = () => Math.max(0, (registryDeadline - Date.now()) / 60_000)

for (const distTag of ['no-gui', 'latest'] as const) {
  const packageVersion = packageVersionFor(version, distTag)
  const manifest = await waitFor(
    `${name}@${distTag} availability (do not republish)`,
    () => registryManifest(name, packageVersion, distTag),
    registryMinutes(),
  )

  const archiveResponse = await waitFor(
    'published tarball availability (do not republish)',
    () => registryAsset(manifest.dist.tarball),
    registryMinutes(),
  )
  const archive = Buffer.from(await archiveResponse.arrayBuffer())
  const sha512 = createHash('sha512').update(archive).digest('hex')

  assert.equal(manifest.dist.integrity, `sha512-${Buffer.from(sha512, 'hex').toString('base64')}`)
  const attestationResponse = await waitFor(
    'published provenance availability (do not republish)',
    () => registryAsset(manifest.dist.attestations.url),
    registryMinutes(),
  )
  const attestations = (await attestationResponse.json()) as {
    attestations: { predicateType: string; bundle: { dsseEnvelope: { payload: string } } }[]
  }
  const provenance = attestations.attestations.find(
    (attestation) => attestation.predicateType === 'https://slsa.dev/provenance/v1',
  )

  assert.ok(provenance, 'No npm provenance')
  assertProvenance(
    JSON.parse(Buffer.from(provenance.bundle.dsseEnvelope.payload, 'base64').toString()) as ProvenanceStatement,
    { version, distTag, sha, run: run.id, sha512, repository },
  )
  const directory = mkdtempSync(join(tmpdir(), 'mcp-deck-registry-verification-'))

  try {
    execFileSync(
      npm,
      ['install', '--ignore-scripts', '--legacy-peer-deps', '--no-audit', '--no-fund', `${name}@${packageVersion}`],
      { cwd: directory, stdio: 'inherit' },
    )
    execFileSync(npm, ['audit', 'signatures'], { cwd: directory, stdio: 'inherit' })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }

  appendFileSync(
    environment('GITHUB_STEP_SUMMARY'),
    `Published and verified **${name}@${distTag}** (${packageVersion}) from \`${sha}\`.\n\nRegistry integrity, signatures and exact Publish-run provenance verified.\n`,
  )
}
