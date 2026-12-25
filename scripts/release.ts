import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { runCI } from './release/ci'
import { command, environment, mainSha, output } from './release/github'
import { requiredContexts } from './release/guards'
import { packageVersionFor } from './release/versions'

const metadata = JSON.parse(readFileSync('package.json', 'utf8')) as {
  name: string
  version: string
}
const repository = environment('GITHUB_REPOSITORY')
const contexts = requiredContexts()
const sha = environment('RELEASE_SHA')

assert.equal(repository, 'PythiaLaurus/opencode-mcp-deck')
assert.match(sha, /^[a-f\d]{40}$/u)
assert.match(metadata.version, /^\d+\.\d+\.\d+$/u)
assert.equal(command('git', ['rev-parse', 'HEAD']), sha, 'Checkout does not match the release target')

switch (process.argv[2]) {
  case 'preflight': {
    packageVersionFor(metadata.version, 'latest')
    assert.equal(environment('GITHUB_REF'), 'refs/heads/main', 'Release must be launched on main')
    assert.equal(mainSha(repository), sha)
    output('sha', sha)
    output('version', metadata.version)
    break
  }

  case 'ci': {
    assert.equal(mainSha(repository), sha, 'Main changed before CI')
    await runCI(repository, 'main', sha, contexts, environment('RELEASE_PHASE'))
    assert.equal(mainSha(repository), sha, 'Main changed during CI')
    output('sha', sha)
    break
  }

  default: {
    throw new Error('Unknown release operation')
  }
}
