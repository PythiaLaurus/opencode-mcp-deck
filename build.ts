import solidPlugin from '@opentui/solid/bun-plugin'
import { rm } from 'node:fs/promises'

import metadata from './package.json'

await rm('dist', { recursive: true, force: true })

await Bun.build({
  entrypoints: ['src/tui.tsx', 'src/server.ts', 'src/rpc.ts'],
  outdir: 'dist',
  target: 'bun',
  format: 'esm',
  // OpenCode rewrites external renderer imports; keep their standard ESM spacing.
  external: [...Object.keys(metadata.peerDependencies), '@opencode/schema', '@opencode/client', '@opentui/keymap'],
  plugins: [solidPlugin],
  define: { __MCP_DECK_VERSION__: JSON.stringify(metadata.version) },
  throw: true,
})
