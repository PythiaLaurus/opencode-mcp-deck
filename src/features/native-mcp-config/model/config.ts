import { applyEdits, findNodeAtLocation, getNodeValue, modify, parseTree } from 'jsonc-parser'

import type { Node, ParseError } from 'jsonc-parser'

export const NATIVE_MCP_PROTOCOLS = ['auto', 'legacy', '2026-07-28'] as const
export const NATIVE_MCP_TIMEOUT_FIELDS = ['startup', 'catalog', 'execution'] as const

export type NativeMcpProtocol = (typeof NATIVE_MCP_PROTOCOLS)[number]
export type NativeMcpTimeoutField = (typeof NATIVE_MCP_TIMEOUT_FIELDS)[number]

export type NativeMcpTimeout = Partial<Record<NativeMcpTimeoutField, number>>

export type NativeMcpFields = {
  disabled?: boolean
  codemode?: boolean
  pool?: boolean
  protocol?: NativeMcpProtocol
  timeout?: NativeMcpTimeout
}

export type NativeMcpPatch = {
  disabled?: boolean | null
  codemode?: boolean | null
  pool?: boolean | null
  protocol?: NativeMcpProtocol | null
  timeout?: Partial<Record<NativeMcpTimeoutField, number | null>>
}

export type NativeMcpScope = 'global' | 'project' | 'shared'

export type NativeMcpStateServer = {
  name: string
  type: 'local' | 'remote' | 'unknown'
  source?: string
  scope?: NativeMcpScope
  editable: boolean
  reason?: string
  fields: NativeMcpFields
  explicitFields?: NativeMcpFields
}

type ConfigObject = Record<string, unknown>

type LocatedServer = {
  path: string[]
  node: Node
  value: ConfigObject
}

function isPlainObject(value: unknown): value is ConfigObject {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isProtocol(value: unknown): value is NativeMcpProtocol {
  return typeof value === 'string' && (NATIVE_MCP_PROTOCOLS as readonly string[]).includes(value)
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function sanitizeNativeMcpFields(value: unknown): NativeMcpFields {
  if (!isPlainObject(value)) return {}

  const fields: NativeMcpFields = {}

  for (const key of ['disabled', 'codemode', 'pool'] as const) {
    if (typeof value[key] === 'boolean') fields[key] = value[key]
  }

  if (isProtocol(value.protocol)) fields.protocol = value.protocol

  if (isPlainObject(value.timeout)) {
    const timeout: NativeMcpTimeout = {}

    for (const key of NATIVE_MCP_TIMEOUT_FIELDS) {
      if (isPositiveInteger(value.timeout[key])) timeout[key] = value.timeout[key]
    }

    if (Object.keys(timeout).length > 0) fields.timeout = timeout
  }

  return fields
}

function parseBooleanPatchValue(key: string, candidate: unknown) {
  if (candidate !== null && typeof candidate !== 'boolean') throw new Error(`${key} must be a boolean or null.`)

  return candidate
}

function parseProtocolPatchValue(candidate: unknown) {
  if (candidate !== null && !isProtocol(candidate))
    throw new Error('protocol must be auto, legacy, 2026-07-28 or null.')

  return candidate
}

function parseTimeoutPatch(candidate: unknown) {
  if (!isPlainObject(candidate) || Object.keys(candidate).length === 0)
    throw new Error('timeout changes must be a non-empty object.')

  const timeout: Partial<Record<NativeMcpTimeoutField, number | null>> = {}

  for (const [field, amount] of Object.entries(candidate)) {
    if (!(NATIVE_MCP_TIMEOUT_FIELDS as readonly string[]).includes(field))
      throw new Error(`Unknown timeout field: ${field}.`)

    if (amount !== null && !isPositiveInteger(amount))
      throw new Error(`timeout.${field} must be a positive integer or null.`)

    timeout[field as NativeMcpTimeoutField] = amount
  }

  return timeout
}

function applyPatchField(key: string, candidate: unknown, patch: NativeMcpPatch) {
  if (key === 'disabled' || key === 'codemode' || key === 'pool') {
    patch[key] = parseBooleanPatchValue(key, candidate)

    return
  }

  if (key === 'protocol') {
    patch.protocol = parseProtocolPatchValue(candidate)

    return
  }

  if (key === 'timeout') {
    patch.timeout = parseTimeoutPatch(candidate)

    return
  }

  throw new Error(`Unknown MCP configuration field: ${key}.`)
}

export function parseNativeMcpPatch(value: unknown): NativeMcpPatch {
  if (!isPlainObject(value)) throw new Error('The MCP configuration changes are invalid.')

  const keys = Object.keys(value)

  if (keys.length === 0) throw new Error('Choose at least one setting to change.')

  const patch: NativeMcpPatch = {}

  for (const key of keys) applyPatchField(key, value[key], patch)

  return patch
}

function uniqueChild(node: Node, key: string) {
  if (node.type !== 'object') return

  const matches = node.children?.filter((child) => child.children?.[0]?.value === key) ?? []

  if (matches.length > 1) throw new Error('Duplicate configuration keys require manual review. No changes were made.')
}

function findUniquePath(root: Node, path: string[]) {
  let node = root

  for (const key of path) {
    if (node.type !== 'object') return

    uniqueChild(node, key)
    const property = node.children?.find((child) => child.children?.[0]?.value === key)
    const next = property?.children?.[1]

    if (!next) return

    node = next
  }

  return node
}

function parseRoot(text: string) {
  const errors: ParseError[] = []
  const root = parseTree(text, errors, { allowTrailingComma: true })

  if (!root || errors.length > 0 || root.type !== 'object')
    throw new Error('The configuration is not valid JSONC. No changes were made.')

  return root
}

function assertUniqueServerFields(node: Node) {
  for (const key of ['disabled', 'codemode', 'pool', 'protocol', 'timeout']) uniqueChild(node, key)

  const timeout = node.children?.find((child) => child.children?.[0]?.value === 'timeout')?.children?.[1]

  if (timeout?.type !== 'object') return

  for (const key of NATIVE_MCP_TIMEOUT_FIELDS) uniqueChild(timeout, key)
}

function locateServer(root: Node, server: string): LocatedServer {
  if (!server) throw new Error('An MCP server name is required.')

  const paths =
    server === 'servers'
      ? [['mcp', 'servers', server]]
      : [
          ['mcp', 'servers', server],
          ['mcp', server],
        ]
  const matches: LocatedServer[] = []

  for (const path of paths) {
    const node = findUniquePath(root, path)

    if (!node) continue

    if (node.type !== 'object')
      throw new Error('This MCP server definition cannot be edited safely. Review the file manually.')

    const value = getNodeValue(node)

    if (!isPlainObject(value))
      throw new Error('This MCP server definition cannot be edited safely. Review the file manually.')

    if (value.type !== undefined && value.type !== 'local' && value.type !== 'remote')
      throw new Error('This MCP server definition cannot be edited safely. Review the file manually.')

    assertUniqueServerFields(node)
    matches.push({ path, node, value })
  }

  if (matches.length > 1) throw new Error('The server definition is ambiguous. Review the source file manually.')

  if (matches.length === 0)
    throw new Error(`MCP server "${server}" is not defined in this file. Refresh and try again.`)

  return matches[0]
}

export function inspectNativeMcpServer(source: string, server: string) {
  if (source.length > 1_000_000) throw new Error('The configuration is too large to edit safely.')

  const text = source.startsWith('\u{FEFF}') ? source.slice(1) : source
  const root = parseRoot(text)
  const match = locateServer(root, server)
  const timeout = match.node.children?.find((child) => child.children?.[0]?.value === 'timeout')?.children?.[1]

  return {
    type: typeof match.value.type === 'string' ? match.value.type : undefined,
    fields: sanitizeNativeMcpFields(match.value),
    rawValue: match.value,
    timeoutNode: timeout,
  }
}

function setOrRemove(text: string, path: string[], value: unknown) {
  const options = {
    formattingOptions: {
      insertSpaces: !/^\t/mu.test(text),
      tabSize: 2,
      eol: text.includes('\r\n') ? '\r\n' : '\n',
    },
  }
  const edits = modify(text, path, value === null ? undefined : value, options)

  return applyEdits(text, edits)
}

function sameLeaf(current: unknown, next: unknown) {
  if (next === null) return current === undefined

  return current === next
}

function applyLeafChange(text: string, path: string[], current: unknown, next: unknown, label: string) {
  if (next === null && current === undefined)
    throw new Error(`Cannot clear ${label} because it is not set in this source file.`)

  if (sameLeaf(current, next)) return text

  return setOrRemove(text, path, next)
}

function applySimpleFields(text: string, located: LocatedServer, patch: NativeMcpPatch) {
  let nextText = text

  for (const key of ['disabled', 'codemode', 'pool', 'protocol'] as const) {
    if (!Object.hasOwn(patch, key)) continue

    const next = patch[key]

    if (next === undefined) continue

    const current = Object.hasOwn(located.value, key) ? located.value[key] : undefined

    nextText = applyLeafChange(nextText, [...located.path, key], current, next, key)
  }

  return nextText
}

function applyTimeoutChanges(text: string, located: LocatedServer, timeoutPatch: NativeMcpPatch['timeout']) {
  if (!timeoutPatch) return text

  const originalTimeout = isPlainObject(located.value.timeout) ? located.value.timeout : {}
  let nextText = text
  let changed = false

  for (const field of NATIVE_MCP_TIMEOUT_FIELDS) {
    if (!Object.hasOwn(timeoutPatch, field)) continue

    const next = timeoutPatch[field]

    if (next === undefined) continue

    const current = Object.hasOwn(originalTimeout, field) ? originalTimeout[field] : undefined

    if (next === null && current === undefined)
      throw new Error(`Cannot clear timeout.${field} because it is not set in this source file.`)

    if (sameLeaf(current, next)) continue

    nextText = setOrRemove(nextText, [...located.path, 'timeout', field], next)
    changed = true
  }

  if (!changed) return nextText

  const nextRoot = parseRoot(nextText)
  const nextTimeout = findUniquePath(nextRoot, [...located.path, 'timeout'])

  if (nextTimeout?.type === 'object' && (nextTimeout.children?.length ?? 0) === 0)
    return setOrRemove(nextText, [...located.path, 'timeout'], null)

  return nextText
}

export function patchNativeMcpConfig(source: string, server: string, changes: NativeMcpPatch) {
  if (source.length > 1_000_000) throw new Error('The configuration is too large to edit safely.')

  const patch = parseNativeMcpPatch(changes)
  const prefix = source.startsWith('\u{FEFF}') ? '\u{FEFF}' : ''
  const originalText = source.slice(prefix.length)
  const root = parseRoot(originalText)
  const located = locateServer(root, server)
  const timeoutNode = findNodeAtLocation(root, [...located.path, 'timeout'])

  if (patch.timeout && timeoutNode && timeoutNode.type !== 'object')
    throw new Error('timeout must be an object before its fields can be edited.')

  let text = applySimpleFields(originalText, located, patch)

  text = applyTimeoutChanges(text, located, patch.timeout)

  return prefix + text
}
