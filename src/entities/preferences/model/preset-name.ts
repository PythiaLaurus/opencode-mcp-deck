export function normalizePresetName(value: string) {
  const name = value.trim()

  if (!name) throw new Error('Enter a preset name')

  return name
}
