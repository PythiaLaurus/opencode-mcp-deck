import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const destination = process.argv[2]

if (!destination) throw new Error('Usage: node scripts/create-peer.mjs <new-directory>')

const peer = resolve(destination)
const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

// Desktop selects a GUI by plugin ID and origin. Only the local package should contribute it.
delete metadata.exports['./gui-experimental']
metadata.files = metadata.files.filter((file) => file !== 'gui' && file !== 'scripts/create-peer.mjs')
metadata.private = true

await mkdir(dirname(peer), { recursive: true })
await mkdir(peer)
try {
  for (const file of metadata.files) await cp(join(root, file), join(peer, file), { recursive: true })

  await writeFile(join(peer, 'package.json'), `${JSON.stringify(metadata, null, 2)}\n`)
} catch (error) {
  await rm(peer, { recursive: true, force: true })
  throw error
}
