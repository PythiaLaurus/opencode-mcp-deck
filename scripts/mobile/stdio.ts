import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { createInterface } from 'node:readline'

import { controller, localApi } from '../../src/features/mobile/backend'

import html from './panel.html' with { type: 'text' }
import { protocol } from './protocol'

function connect(file?: string) {
  if (!file || !isAbsolute(file)) return

  try {
    const settings = JSON.parse(readFileSync(file, 'utf8').replace(/^\u{FEFF}/u, ''))
    const folder = process.cwd()

    if (settings.directory !== folder) return

    return controller(localApi(settings), folder, settings.writable)
  } catch {
    return
  }
}
const handle = protocol(String(html), connect(process.argv[2]))
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })

for await (const line of lines) {
  try {
    if (line.length > 1_048_576) throw new Error('Oversize')

    const reply = await handle(JSON.parse(line))

    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`)
  } catch {
    process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Invalid request"}}\n')
  }
}
