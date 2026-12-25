import { readdirSync } from 'node:fs'

export function desktopLocales() {
  return readdirSync('gui/locales')
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5))
    .sort()
}
