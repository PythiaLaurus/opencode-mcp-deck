const bundle = Bun.file(new URL('../dist/tui.js', import.meta.url))

if (!(await bundle.exists())) {
  console.error('dist/tui.js is missing; run the build before checking bundle size')
  process.exit(1)
}

const MAX_BUNDLE_BYTES = 260_000
const size = bundle.size

console.log(`dist/tui.js: ${size.toLocaleString('en-US')} bytes (budget: ${MAX_BUNDLE_BYTES.toLocaleString('en-US')})`)

if (size > MAX_BUNDLE_BYTES) {
  console.error(`Bundle exceeds the ${MAX_BUNDLE_BYTES.toLocaleString('en-US')}-byte budget`)
  process.exit(1)
}

const expected = ['tui.js', 'server.js', 'rpc.js'].sort()
const actual = [...new Bun.Glob('**/*').scanSync('dist')].sort()

if (JSON.stringify(actual) !== JSON.stringify(expected))
  throw new Error(`Unexpected runtime files: ${actual.join(', ')}`)
