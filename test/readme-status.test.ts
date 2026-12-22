import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'

test('README documents only user-facing plugin information', async () => {
  const readme = await readFile('README.md', 'utf8')

  expect(readme).toContain('[OpenCode Navigator](https://github.com/St1ggy/opencode-navigator)')
  expect(readme).toContain('OpenCode 1.x')
  expect(readme).toContain('OpenCode 2.x')
  expect(readme).toContain('OpenCode Desktop')
  expect(readme).toContain('## Features')
  expect(readme).toContain('## Installation')
  expect(readme).toContain('## Using MCP Deck')
  expect(readme).toContain('## Configuration')
  expect(readme).toContain('## License')
  for (const internal of [
    'ci.yml',
    'publish.yml',
    'Unit coverage',
    'codecov',
    'Star History',
    'RELEASE_APP_ID',
    'RELEASE_APP_PRIVATE_KEY',
    'Release App',
    '## Develop locally',
    '## Scripts',
  ]) {
    expect(readme).not.toContain(internal)
  }
})

test('coverage reports stay in read-only CI without an external upload job or skipped required checks', async () => {
  const workflow = Bun.YAML.parse(await readFile('.github/workflows/ci.yml', 'utf8')) as {
    permissions: Record<string, string>
    jobs: Record<
      string,
      {
        if?: string
        needs?: string
        permissions?: Record<string, string>
        steps: { run?: string; uses?: string; with?: Record<string, unknown> }[]
      }
    >
  }

  expect(workflow.permissions).toEqual({ contents: 'read' })
  for (const name of [
    'check',
    'opencode-smoke-v1',
    'opencode-smoke-v2',
    'headless-contracts',
    'corner-font',
    'desktop-smoke',
  ]) {
    expect(workflow.jobs[name].if).toBeUndefined()
    expect(workflow.jobs[name].permissions?.['id-token']).toBeUndefined()
  }
  expect(workflow.jobs.check.steps.some((step) => step.run === 'bun run check')).toBe(true)
  expect(workflow.jobs.check.steps.some((step) => step.run === 'bun run test:coverage')).toBe(true)
  expect(workflow.jobs['coverage-upload']).toBeUndefined()
  const artifact = workflow.jobs.check.steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'))!

  expect(artifact.with).toMatchObject({ name: 'unit-coverage', path: 'coverage/', 'if-no-files-found': 'error' })
  expect(await Bun.file('codecov.yml').exists()).toBe(false)
})
