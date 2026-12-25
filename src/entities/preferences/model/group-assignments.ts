export function normalizeMcpGroupPath(value?: string) {
  return String(value ?? '')
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join('/')
}

export function assignGroup(groups: Readonly<Record<string, string>> | undefined, key?: string, value?: string) {
  const next = { ...groups }

  if (!key) return next

  const group = value?.trim().slice(0, 64)

  if (!group) {
    delete next[key]

    return next
  }

  const canonical = Object.values(next).find((item) => item.toLocaleLowerCase() === group.toLocaleLowerCase())

  next[key] = canonical ?? group

  return next
}

// Unlike scoped row identities, this position belongs to the parent on every server.
export const GROUP_START = '@start'
export const SERVER_GROUP_PREFIX = '@server/'
export const MAX_GROUP_NAME_LENGTH = 64
export const MAX_GROUP_STORED_LENGTH = 512

export function serverGroupScopeKey(serverKey: string) {
  return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey ?? ''))
}

export function parseServerGroupIdentity(value?: string) {
  const normalized = normalizeMcpGroupPath(value)
  const segments = normalized.split('/').filter(Boolean)

  if (segments.length < 2 || segments[0].toLocaleLowerCase() !== '@server' || !segments[1]) return

  let serverKey: string

  try {
    serverKey = decodeURIComponent(segments[1])
  } catch {
    return
  }

  if (!serverKey) return

  return {
    serverKey,
    relative: segments.slice(2).join('/'),
    root: serverGroupScopeKey(serverKey),
    segments: segments.slice(2),
  }
}

function canonicalGroupSegments(normalized: string) {
  const parsed = parseServerGroupIdentity(normalized)

  if (!parsed) return normalized.split('/').filter(Boolean)

  return [parsed.root, ...parsed.segments]
}

export function groupPathKey(value?: string) {
  return canonicalGroupStoragePath(value)
}

export function normalizeGroupStorageValue(value: string | undefined, allowScopeRoot = false) {
  const normalized = normalizeMcpGroupPath(value)

  if (!normalized) return ''

  const parsed = parseServerGroupIdentity(normalized)

  if (parsed) {
    if (parsed.segments.length === 0) return allowScopeRoot ? parsed.root.slice(0, MAX_GROUP_STORED_LENGTH) : ''

    const relative = parsed.segments.join('/')

    if (relative.length > MAX_GROUP_NAME_LENGTH) return ''

    const stored = [parsed.root, ...parsed.segments].join('/')

    return stored.length <= MAX_GROUP_STORED_LENGTH ? stored : ''
  }

  const lower = normalized.toLocaleLowerCase()

  if (lower === '@server' || lower.startsWith(SERVER_GROUP_PREFIX)) return ''

  return normalized.slice(0, MAX_GROUP_NAME_LENGTH)
}

export function scopedMcpIdentity(key: string): [string, string] | undefined {
  if (!key.startsWith('[')) return

  try {
    const parts: unknown = JSON.parse(key)

    if (
      Array.isArray(parts) &&
      parts.length === 2 &&
      parts.every((item) => typeof item === 'string' && item) &&
      JSON.stringify(parts) === key
    )
      return [parts[0], parts[1]]
  } catch {
    // Legacy keys can be arbitrary MCP names.
  }

  return undefined
}

export function validGroupOrderName(name: string, parent: string) {
  if (!name.includes('/')) return name.length > 0 && name.length <= MAX_GROUP_NAME_LENGTH

  return !parent && name.length <= MAX_GROUP_STORED_LENGTH && parseServerGroupIdentity(name)?.root === name
}

export function assignMcpGroup(groups: Readonly<Record<string, string>> | undefined, key?: string, value?: string) {
  const next = { ...groups }

  if (!key) return next

  const group = normalizeGroupStorageValue(value)

  if (!group) {
    delete next[key]

    return next
  }

  const wanted = groupPathKey(group)
  const canonical = Object.values(next).find((item) => groupPathKey(item) === wanted)

  next[key] = canonical ?? group

  return next
}

export function canonicalGroupStoragePath(value?: string) {
  const normalized = normalizeMcpGroupPath(value)

  if (!normalized) return ''

  return canonicalGroupSegments(normalized).join('/')
}
