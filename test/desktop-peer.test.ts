import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('a Desktop peer retains the server, RPC and TUI without shadowing the local GUI', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'mcp-deck-peer-'))
  const peer = join(temporary, 'peer')
  const create = () => execFileSync(process.execPath, ['scripts/create-peer.mjs', peer], { stdio: 'pipe' })

  try {
    const source = JSON.parse(await readFile('package.json', 'utf8'))

    expect(source.files).toContain('scripts/create-peer.mjs')
    expect(source.exports['./gui-experimental']).toBe('./gui/plugin.toml')
    create()
    const manifest = await readFile(join(peer, 'package.json'), 'utf8')
    const metadata = JSON.parse(manifest)

    expect(metadata.exports['./gui-experimental']).toBeUndefined()
    expect(existsSync(join(peer, 'gui'))).toBe(false)
    for (const entry of ['./server', './rpc', './tui']) {
      expect(metadata.exports[entry]).toEqual(source.exports[entry])
      expect(existsSync(join(peer, metadata.exports[entry].import))).toBe(true)
    }

    expect(create).toThrow('EEXIST')
    expect(await readFile(join(peer, 'package.json'), 'utf8')).toBe(manifest)
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
})
