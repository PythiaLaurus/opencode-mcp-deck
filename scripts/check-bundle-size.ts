import { fileURLToPath } from 'node:url'

const distDir = fileURLToPath(new URL('../dist', import.meta.url))
const budgets: readonly [string, number][] = [
  ['tui.js', 285_000],
  ['server.js', 320_000],
  ['rpc.js', 12_000],
]

for (const [name, budget] of budgets) {
  const bundle = Bun.file(new URL(`../dist/${name}`, import.meta.url))

  if (!(await bundle.exists())) {
    console.error(`dist/${name} is missing; run the build before checking bundle size`)
    process.exit(1)
  }

  const size = bundle.size

  console.log(`dist/${name}: ${size.toLocaleString('en-US')} bytes (budget: ${budget.toLocaleString('en-US')})`)

  if (size > budget) {
    console.error(`dist/${name} exceeds the ${budget.toLocaleString('en-US')}-byte budget`)
    process.exit(1)
  }
}

const expected = budgets.map(([name]) => name).sort()
const actual = [...new Bun.Glob('**/*').scanSync(distDir)].sort()

if (JSON.stringify(actual) !== JSON.stringify(expected))
  throw new Error(`Unexpected runtime files: ${actual.join(', ')}`)
