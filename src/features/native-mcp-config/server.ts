import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

import { inspectNativeMcpServer, parseNativeMcpPatch, patchNativeMcpConfig, sanitizeNativeMcpFields } from './model'
import { NativeMcpConfigRpc } from './rpc'

import type { NativeMcpFields, NativeMcpScope, NativeMcpStateServer } from './model'
import type { Context } from '@opencode/plugin/promise/plugin'

type ConfigEntry = {
  path?: string
  servers: Map<string, { type?: 'local' | 'remote'; fields: NativeMcpFields }>
}

type Preview = {
  sessionID: string
  path: string
  server: string
  original: string
  updated: string
  created: number
}

const MAX_CONFIG_BYTES = 1_000_000
const MAX_ENTRIES = 256
const MAX_SERVERS = 500
const MAX_PATH_LENGTH = 4096
const MAX_SERVER_LENGTH = 512
const PREVIEW_LIFETIME = 300_000
const MAX_PREVIEWS = 20

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isConfigPath(path: string) {
  return path.length <= MAX_PATH_LENGTH && isAbsolute(path) && /\.jsonc?$/iu.test(path)
}

function isInside(parent: string, child: string) {
  const target = relative(resolve(parent), resolve(child))

  return target.length > 0 && target !== '..' && !target.startsWith(`..${sep}`) && !isAbsolute(target)
}

function configScope(path: string, directory: string): NativeMcpScope {
  const configRoot = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'opencode')

  if (isInside(configRoot, path)) return 'global'

  if (isInside(directory, path)) return 'project'

  return 'shared'
}

function requireSessionID(value: unknown) {
  if (typeof value !== 'string' || !value) throw new Error('A session is required to edit native MCP configuration.')

  return value
}

function parseEntries(source: string) {
  let value: unknown

  try {
    value = JSON.parse(source)
  } catch (error) {
    throw new Error('The discovered OpenCode configuration is invalid.', { cause: error })
  }

  if (!Array.isArray(value) || value.length > MAX_ENTRIES)
    throw new Error('The discovered OpenCode configuration is invalid.')

  const entries: ConfigEntry[] = []

  for (const raw of value) {
    if (!isPlainObject(raw)) throw new Error('The discovered OpenCode configuration is invalid.')

    const entry: ConfigEntry = { servers: new Map() }

    if (raw.path !== undefined) {
      if (typeof raw.path !== 'string' || raw.path.length === 0 || raw.path.length > MAX_PATH_LENGTH)
        throw new Error('The discovered OpenCode configuration path is invalid.')

      entry.path = raw.path
    }

    if (raw.servers !== undefined) {
      if (!isPlainObject(raw.servers)) throw new Error('The discovered OpenCode MCP configuration is invalid.')

      const pairs = Object.entries(raw.servers)

      if (pairs.length > MAX_SERVERS) throw new Error('Too many MCP servers in the OpenCode configuration.')

      for (const [name, rawServer] of pairs) {
        if (!name || name.length > MAX_SERVER_LENGTH || !isPlainObject(rawServer))
          throw new Error('The discovered OpenCode MCP configuration is invalid.')

        const type = rawServer.type === 'local' || rawServer.type === 'remote' ? rawServer.type : undefined

        entry.servers.set(name, {
          ...(type && { type }),
          fields: sanitizeNativeMcpFields(rawServer),
        })
      }
    }

    entries.push(entry)
  }

  return entries
}

function mergeTimeout(base: NativeMcpFields['timeout'], next: NativeMcpFields['timeout']) {
  if (!base && !next) return

  return { ...base, ...next }
}

function mergeFields(base: NativeMcpFields | undefined, next: NativeMcpFields | undefined): NativeMcpFields {
  const fields: NativeMcpFields = { ...base, ...next }

  if (base?.timeout || next?.timeout) fields.timeout = mergeTimeout(base?.timeout, next?.timeout)

  return fields
}

function listServers(entries: readonly ConfigEntry[]) {
  const merged = new Map<
    string,
    { type?: 'local' | 'remote'; fields: NativeMcpFields; inheritedFields: NativeMcpFields; source?: string }
  >()

  for (const entry of entries) {
    for (const [name, definition] of entry.servers) {
      const current = merged.get(name) ?? { fields: {}, inheritedFields: {} }

      current.inheritedFields = current.fields
      current.fields = mergeFields(current.fields, definition.fields)

      if (definition.type) current.type = definition.type

      current.source = entry.path
      merged.set(name, current)
    }
  }

  return [...merged]
    .map(([name, value]) => ({ name, ...value }))
    .sort((left, right) => left.name.localeCompare(right.name))
}

async function readSource(path: string) {
  const source = await readFile(path, 'utf8')

  if (source.length > MAX_CONFIG_BYTES) throw new Error('The configuration is too large to edit safely.')

  return source
}

export async function setupNativeMcpConfigServer(host: Context) {
  const previews = new Map<string, Preview>()

  async function verifySession(sessionID: string, signal: AbortSignal) {
    signal.throwIfAborted()

    if (host.location.workspaceID)
      throw new Error(
        'Native MCP configuration edits require a server-owned filesystem, not a workspace-placed filesystem.',
      )

    const session = await host.session.get({ sessionID })

    signal.throwIfAborted()

    if (session.location.directory !== host.location.directory)
      throw new Error('Configuration session location changed. Refresh native MCP configuration.')
  }

  async function stateRequest(input: { sessionID?: string; entries?: string }, signal: AbortSignal) {
    const sessionID = requireSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const entries = parseEntries(input.entries ?? '[]')
    const sources = new Map<string, { text?: string; error?: string }>()

    for (const entry of entries) {
      if (!entry.path || sources.has(entry.path)) continue

      if (!isConfigPath(entry.path)) {
        sources.set(entry.path, { error: 'This configuration source is not an editable JSON/JSONC file.' })
        continue
      }

      try {
        sources.set(entry.path, { text: await readSource(entry.path) })
      } catch {
        sources.set(entry.path, { error: 'This configuration file could not be read.' })
      }
    }

    const warnings: string[] = []
    const servers: NativeMcpStateServer[] = []

    for (const server of listServers(entries)) {
      const base: NativeMcpStateServer = {
        name: server.name,
        type: server.type ?? 'unknown',
        editable: false,
        fields: server.fields,
        explicitFields: {},
      }

      if (server.source) {
        base.source = server.source
        base.scope = configScope(server.source, host.location.directory)
      }

      if (!server.source) {
        base.reason = 'No editable configuration file defines this server.'
        servers.push(base)
        continue
      }

      const file = sources.get(server.source)

      if (!file?.text) {
        base.reason = file?.error ?? 'This configuration file could not be read.'

        if (base.reason && !warnings.includes(base.reason)) warnings.push(base.reason)

        servers.push(base)
        continue
      }

      try {
        if (base.type === 'unknown') throw new Error('The server type is unknown.')

        const inspected = inspectNativeMcpServer(file.text, server.name)

        base.fields = mergeFields(server.inheritedFields, inspected.fields)
        base.explicitFields = inspected.fields
        base.editable = true
      } catch (error) {
        base.reason = error instanceof Error ? error.message : 'This configuration source cannot be edited safely.'
      }

      servers.push(base)
    }

    signal.throwIfAborted()

    return JSON.stringify({ servers, warnings })
  }

  async function previewRequest(
    input: { sessionID?: string; path?: string; server?: string; changes?: string },
    signal: AbortSignal,
  ) {
    const sessionID = requireSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const path = input.path

    if (typeof path !== 'string' || !isConfigPath(path))
      throw new Error('The configuration path is not an editable JSON/JSONC file.')

    const server = input.server

    if (typeof server !== 'string' || !server || server.length > MAX_SERVER_LENGTH)
      throw new Error('An MCP server name is required.')

    let rawChanges: unknown

    try {
      rawChanges = JSON.parse(input.changes ?? '')
    } catch (error) {
      throw new Error('The MCP configuration changes are invalid.', { cause: error })
    }

    const changes = parseNativeMcpPatch(rawChanges)
    let original: string

    try {
      original = await readSource(path)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
        throw new Error('The configuration file no longer exists. Refresh and try again.', { cause: error })

      throw error
    }

    signal.throwIfAborted()
    const updated = patchNativeMcpConfig(original, server, changes)

    if (updated === original) throw new Error('These settings already match the configuration file.')

    const token = randomUUID()

    previews.set(token, { sessionID, path, server, original, updated, created: Date.now() })

    if (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value!)

    return { token, path }
  }

  async function saveRequest(input: { sessionID?: string; token?: string }, signal: AbortSignal) {
    const sessionID = requireSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const token = input.token

    if (typeof token !== 'string' || !token) throw new Error('The configuration change is invalid.')

    const preview = previews.get(token)

    if (!preview || preview.sessionID !== sessionID || Date.now() - preview.created > PREVIEW_LIFETIME)
      throw new Error('Native MCP configuration preview expired. Try again.')

    previews.delete(token)
    let current: string

    try {
      current = await readSource(preview.path)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
        throw new Error('The configuration file no longer exists. Try again.', { cause: error })

      throw error
    }

    signal.throwIfAborted()

    if (current !== preview.original) throw new Error('The configuration file changed. Try again.')

    await writeFile(preview.path, preview.updated, 'utf8')
    signal.throwIfAborted()

    try {
      if ((await readSource(preview.path)) !== preview.updated)
        throw new Error('Could not verify the saved configuration. Inspect the file before trying again.')
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Could not verify')) throw error

      throw new Error('Could not verify the saved configuration. Inspect the file before trying again.', {
        cause: error,
      })
    }

    return { file: preview.path }
  }

  const rpc = await host.rpc.register(NativeMcpConfigRpc, {
    state: (input, context) => stateRequest(input as { sessionID?: string; entries?: string }, context.signal),
    preview: (input, context) =>
      previewRequest(input as { sessionID?: string; path?: string; server?: string; changes?: string }, context.signal),
    save: (input, context) => saveRequest(input as { sessionID?: string; token?: string }, context.signal),
  })

  return async () => {
    previews.clear()
    await rpc.dispose()
  }
}
