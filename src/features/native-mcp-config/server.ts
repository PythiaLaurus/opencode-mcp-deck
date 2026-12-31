import { randomUUID } from 'node:crypto'
import { open, realpath, rename, unlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path'

import { emptyPreferencesDocument, sharedPreferencesStore } from '../../entities/preferences/server'
import { opencodeConfigRoot } from '../../shared/lib/xdg'
import { panelOwners } from '../sidebar-settings/server/desktop'
import { stateRoot } from '../sidebar-settings/server/registered-service'
import { resolveServerIdentity } from '../sidebar-settings/server/server-identity'

import { inspectNativeMcpServer, parseNativeMcpPatch, patchNativeMcpConfig, sanitizeNativeMcpFields } from './model'
import { NativeMcpConfigRpc } from './rpc'

import type { NativeMcpFields, NativeMcpPatch, NativeMcpScope, NativeMcpStateServer } from './model'
import type { Context } from '@opencode/plugin/promise/plugin'

type ConfigEntry = {
  path?: string
  servers: Map<string, { type?: 'local' | 'remote'; fields: NativeMcpFields }>
}

type Preview = {
  sessionID: string
  path: string
  canonical: string
  server: string
  changes: NativeMcpPatch
  original: string
  originalServerJson: string
  updated: string
  created: number
}

const MAX_CONFIG_BYTES = 1_000_000
const PREVIEW_LIFETIME = 300_000
const MAX_PREVIEWS = 20
const pathLocks = new Map<string, Promise<void>>()

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isConfigPath(path: string) {
  return isAbsolute(path) && !path.includes('\0') && /\.jsonc?$/iu.test(path)
}

function isInside(parent: string, child: string) {
  const target = relative(resolve(parent), resolve(child))

  return target.length > 0 && target !== '..' && !target.startsWith(`..${sep}`) && !isAbsolute(target)
}

function isOpenCodeNamedConfig(path: string) {
  const name = basename(path).toLowerCase()

  if (name === 'opencode.json' || name === 'opencode.jsonc') return true

  return basename(dirname(path)).toLowerCase() === '.opencode'
}

function samePath(left: string, right: string) {
  const a = resolve(left)
  const b = resolve(right)

  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function isAncestorConfig(candidate: string, hostDirectory: string) {
  const name = basename(candidate).toLowerCase()

  if (name !== 'opencode.json' && name !== 'opencode.jsonc') return false

  let dir = dirname(resolve(candidate))

  if (basename(dir).toLowerCase() === '.opencode') dir = dirname(dir)

  return samePath(dir, hostDirectory) || isInside(dir, hostDirectory)
}

function configScope(
  canonicalPath: string,
  canonicalHostDir: string,
  canonicalConfigRoot: string,
  inGlobalRaw = false,
): NativeMcpScope {
  if (inGlobalRaw || isInside(canonicalConfigRoot, canonicalPath) || samePath(canonicalConfigRoot, canonicalPath))
    return 'global'

  if (isInside(canonicalHostDir, canonicalPath) || samePath(canonicalHostDir, canonicalPath)) return 'project'

  return 'shared'
}

function optionalSessionID(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function parseEntries(source: string) {
  let value: unknown

  try {
    value = JSON.parse(source)
  } catch (error) {
    throw new Error('The discovered OpenCode configuration is invalid.', { cause: error })
  }

  if (!Array.isArray(value)) throw new Error('The discovered OpenCode configuration is invalid.')

  const entries: ConfigEntry[] = []

  for (const raw of value) {
    if (!isPlainObject(raw)) throw new Error('The discovered OpenCode configuration is invalid.')

    const entry: ConfigEntry = { servers: new Map() }

    if (raw.path !== undefined) {
      if (typeof raw.path !== 'string' || raw.path.length === 0)
        throw new Error('The discovered OpenCode configuration path is invalid.')

      entry.path = raw.path
    }

    if (raw.servers !== undefined) {
      if (!isPlainObject(raw.servers)) throw new Error('The discovered OpenCode MCP configuration is invalid.')

      const pairs = Object.entries(raw.servers)

      for (const [name, rawServer] of pairs) {
        if (!name || !isPlainObject(rawServer)) throw new Error('The discovered OpenCode MCP configuration is invalid.')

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

function errnoCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

async function resolveAllowedConfigPath(
  rawPath: string,
  hostDirectory: string,
  discoveredCanonical: Set<string>,
  allowDiscover = false,
) {
  if (!isConfigPath(rawPath)) throw new Error('The configuration path is not an editable JSON/JSONC file.')

  const configRoot = opencodeConfigRoot()
  const [canonicalHostDir, canonicalConfigRoot] = await Promise.all([
    realpath(hostDirectory).catch(() => resolve(hostDirectory)),
    realpath(configRoot).catch(() => resolve(configRoot)),
  ])
  const canonical = await realpath(rawPath)

  if (!isConfigPath(canonical)) throw new Error('The configuration path is not an editable JSON/JSONC file.')

  const inGlobalRaw = isInside(configRoot, rawPath) || isInside(canonicalConfigRoot, rawPath)
  const inProjectRaw = (isInside(hostDirectory, rawPath) || isInside(canonicalHostDir, rawPath)) && !inGlobalRaw
  const crossesProject =
    inProjectRaw && !isInside(canonicalHostDir, canonical) && !isAncestorConfig(canonical, canonicalHostDir)
  const crossesGlobal = inGlobalRaw && !isInside(canonicalConfigRoot, canonical) && !isOpenCodeNamedConfig(canonical)

  if (crossesProject || crossesGlobal)
    throw new Error('This configuration source cannot be edited through a cross-scope symlink.')

  const allowed =
    isInside(canonicalHostDir, canonical) ||
    isInside(canonicalConfigRoot, canonical) ||
    (inGlobalRaw && isOpenCodeNamedConfig(canonical)) ||
    isAncestorConfig(canonical, canonicalHostDir) ||
    ((allowDiscover || discoveredCanonical.has(canonical)) && isOpenCodeNamedConfig(canonical))

  if (!allowed) throw new Error('This configuration file is outside the allowed OpenCode configuration locations.')

  return {
    canonical,
    scope: configScope(canonical, canonicalHostDir, canonicalConfigRoot, inGlobalRaw),
  }
}

async function readSource(canonicalPath: string) {
  const handle = await open(canonicalPath, 'r')

  try {
    const info = await handle.stat()

    if (!info.isFile()) throw new Error('This configuration source is not a regular file.')

    if (info.size > MAX_CONFIG_BYTES) throw new Error('The configuration is too large to edit safely.')

    const source = await handle.readFile({ encoding: 'utf8' })

    if (source.length > MAX_CONFIG_BYTES) throw new Error('The configuration is too large to edit safely.')

    return { source, mode: info.mode & 0o777 }
  } finally {
    await handle.close()
  }
}

async function writeAtomic(canonicalPath: string, content: string, mode: number) {
  const temporary = `${canonicalPath}.${process.pid}.${randomUUID()}.tmp`
  const fileMode = mode > 0 ? mode : 0o600
  let handle: Awaited<ReturnType<typeof open>> | undefined

  try {
    handle = await open(temporary, 'wx', fileMode)
    await handle.writeFile(content, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporary, canonicalPath)
  } finally {
    if (handle) await handle.close().catch(() => {})

    await unlink(temporary).catch((error) => {
      if (errnoCode(error) !== 'ENOENT') throw error
    })
  }
}

async function withPathLock<Value>(canonicalPath: string, operation: () => Promise<Value>): Promise<Value> {
  const previous = pathLocks.get(canonicalPath) ?? Promise.resolve()
  const { promise: current, resolve: release } = Promise.withResolvers<void>()
  const tail = previous.then(() => current)

  pathLocks.set(canonicalPath, tail)
  await previous

  try {
    return await operation()
  } finally {
    release()

    if (pathLocks.get(canonicalPath) === tail) pathLocks.delete(canonicalPath)
  }
}

export async function setupNativeMcpConfigServer(host: Context) {
  const previews = new Map<string, Preview>()
  const discoveredCanonical = new Set<string>()

  async function verifySession(sessionID: string, signal: AbortSignal) {
    signal.throwIfAborted()

    if (host.location.workspaceID)
      throw new Error(
        'Native MCP configuration edits require a server-owned filesystem, not a workspace-placed filesystem.',
      )

    if (!sessionID) return

    const session = await host.session.get({ sessionID })

    signal.throwIfAborted()

    if (session.location.directory !== host.location.directory)
      throw new Error('Configuration session location changed. Refresh native MCP configuration.')
  }

  async function stateRequest(input: { sessionID?: string; entries?: string }, signal: AbortSignal) {
    const sessionID = optionalSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const entries = parseEntries(input.entries ?? '[]')
    const sources = new Map<string, { text?: string; scope?: NativeMcpScope; error?: string }>()

    for (const entry of entries) {
      if (!entry.path || sources.has(entry.path)) continue

      if (!isConfigPath(entry.path)) {
        sources.set(entry.path, { error: 'This configuration source is not an editable JSON/JSONC file.' })
        continue
      }

      try {
        const resolved = await resolveAllowedConfigPath(entry.path, host.location.directory, discoveredCanonical, true)
        const { source } = await readSource(resolved.canonical)

        discoveredCanonical.add(resolved.canonical)
        sources.set(entry.path, { text: source, scope: resolved.scope })
      } catch (error) {
        const message =
          error instanceof Error &&
          (error.message.includes('cross-scope symlink') ||
            error.message.includes('allowed OpenCode configuration') ||
            error.message.includes('too large') ||
            error.message.includes('regular file'))
            ? error.message
            : 'This configuration file could not be read.'

        sources.set(entry.path, { error: message })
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
        base.scope = sources.get(server.source)?.scope ?? 'shared'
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

    const root = stateRoot()
    const serverId = await resolveServerIdentity(
      root,
      await sharedPreferencesStore(root)
        .readOnlySnapshot()
        .catch(() => emptyPreferencesDocument()),
    )

    return JSON.stringify({ serverId, servers, warnings, ...(panelOwners.has(host) && { ownsDeck: true }) })
  }

  async function previewRequest(
    input: { sessionID?: string; path?: string; server?: string; changes?: string },
    signal: AbortSignal,
  ) {
    const sessionID = optionalSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const path = input.path

    if (typeof path !== 'string' || !isConfigPath(path))
      throw new Error('The configuration path is not an editable JSON/JSONC file.')

    const server = input.server

    if (typeof server !== 'string' || !server) throw new Error('An MCP server name is required.')

    let rawChanges: unknown

    try {
      rawChanges = JSON.parse(input.changes ?? '')
    } catch (error) {
      throw new Error('The MCP configuration changes are invalid.', { cause: error })
    }

    const changes = parseNativeMcpPatch(rawChanges)
    let canonical: string
    let original: string

    try {
      const resolved = await resolveAllowedConfigPath(path, host.location.directory, discoveredCanonical)

      canonical = resolved.canonical
      const loaded = await readSource(canonical)

      original = loaded.source
    } catch (error) {
      if (errnoCode(error) === 'ENOENT')
        throw new Error('The configuration file no longer exists. Refresh and try again.', { cause: error })

      if (
        error instanceof Error &&
        (error.message.includes('not an editable') ||
          error.message.includes('cross-scope symlink') ||
          error.message.includes('allowed OpenCode configuration') ||
          error.message.includes('too large') ||
          error.message.includes('regular file'))
      )
        throw error

      throw new Error('This configuration file could not be read.', { cause: error })
    }

    signal.throwIfAborted()
    const inspected = inspectNativeMcpServer(original, server)
    const updated = patchNativeMcpConfig(original, server, changes)

    if (updated === original) throw new Error('These settings already match the configuration file.')

    const token = randomUUID()

    previews.set(token, {
      sessionID,
      path,
      canonical,
      server,
      changes,
      original,
      originalServerJson: JSON.stringify(inspected.rawValue),
      updated,
      created: Date.now(),
    })

    if (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value!)

    return { token, path }
  }

  async function saveRequest(input: { sessionID?: string; token?: string }, signal: AbortSignal) {
    const sessionID = optionalSessionID(input.sessionID)

    await verifySession(sessionID, signal)
    const token = input.token

    if (typeof token !== 'string' || !token) throw new Error('The configuration change is invalid.')

    const preview = previews.get(token)

    if (!preview || preview.sessionID !== sessionID || Date.now() - preview.created > PREVIEW_LIFETIME)
      throw new Error('Native MCP configuration preview expired. Try again.')

    previews.delete(token)

    return withPathLock(preview.canonical, async () => {
      signal.throwIfAborted()
      let current: string
      let mode: number

      try {
        const resolved = await resolveAllowedConfigPath(preview.path, host.location.directory, discoveredCanonical)

        if (resolved.canonical !== preview.canonical) throw new Error('The configuration file changed. Try again.')

        const loaded = await readSource(preview.canonical)

        current = loaded.source
        mode = loaded.mode
      } catch (error) {
        if (errnoCode(error) === 'ENOENT')
          throw new Error('The configuration file no longer exists. Try again.', { cause: error })

        if (error instanceof Error && error.message === 'The configuration file changed. Try again.') throw error

        throw new Error('This configuration file could not be read.', { cause: error })
      }

      signal.throwIfAborted()
      let nextContent = preview.updated

      if (current !== preview.original) {
        // Allow concurrent edits to unrelated sections of opencode.json,
        // while rejecting any change to the target MCP server's own definition.
        try {
          const latest = inspectNativeMcpServer(current, preview.server)

          if (JSON.stringify(latest.rawValue) !== preview.originalServerJson)
            throw new Error('The configuration file changed. Try again.')

          nextContent = patchNativeMcpConfig(current, preview.server, preview.changes)
        } catch (error) {
          if (error instanceof Error && error.message === 'The configuration file changed. Try again.') throw error

          throw new Error('The configuration file changed. Try again.', { cause: error })
        }
      }

      await writeAtomic(preview.canonical, nextContent, mode)
      signal.throwIfAborted()

      try {
        const verified = await readSource(preview.canonical)

        if (verified.source !== nextContent)
          throw new Error('Could not verify the saved configuration. Inspect the file before trying again.')
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('Could not verify')) throw error

        throw new Error('Could not verify the saved configuration. Inspect the file before trying again.', {
          cause: error,
        })
      }

      return { file: preview.path }
    })
  }

  const rpc = await host.rpc.register(NativeMcpConfigRpc, {
    state: (input, context) => stateRequest(input as { sessionID?: string; entries?: string }, context.signal),
    preview: (input, context) =>
      previewRequest(input as { sessionID?: string; path?: string; server?: string; changes?: string }, context.signal),
    save: (input, context) => saveRequest(input as { sessionID?: string; token?: string }, context.signal),
  })

  return async () => {
    previews.clear()
    discoveredCanonical.clear()
    await rpc.dispose()
  }
}
