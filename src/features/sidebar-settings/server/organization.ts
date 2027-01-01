import { type PanelGroup, buildPanelView } from '../../../../gui/mcp-logic'
import {
  type PreferencesDocument,
  builtInPreferences,
  parseDesiredMcpStates,
  resolvePreferences,
  sharedPreferencesStore,
  visitPanelRows,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'

import { readServerConfiguredDefaults } from './configured-defaults'
import { desktopPresentation } from './desktop'
import { readRegisteredService, stateRoot } from './registered-service'
import { folderScope, projectLayout, resolveServerIdentity, resolveWorktreeEntry } from './server-identity'

import type { Context } from '@opencode/plugin/promise/plugin'

export type OrganizationInput = {
  version?: unknown
  scope?: unknown
  directory?: unknown
  names?: unknown
}

export type OrganizationGroupRow = {
  path: string
  collapsed?: boolean
}

export type OrganizationServiceRow = {
  path: string
  name: string
  title?: string
}

export type OrganizationRow = OrganizationGroupRow | OrganizationServiceRow

export type OrganizationPreset = {
  name: string
  members: { name: string; enabled: boolean }[]
}

export type OrganizationDefault = {
  name: string
  enabled: boolean
}

export type OrganizationSnapshot = {
  version: 1
  rejected?: number
  rows: OrganizationRow[]
  presets: OrganizationPreset[]
  defaults: OrganizationDefault[]
}

const MAX_DIRECTORY_LENGTH = 4096

type TreeRow =
  | { kind: 'service'; parent: string; name: string }
  | { kind: 'shared' | 'server' | 'serverGroup'; id: string; parent: string | null; label: string }

function parseOrganizationInput(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw failure('invalid', 'Organization request is invalid.')

  const { directory, names, scope, version = 1 } = raw as OrganizationInput

  if (version !== 1 && version !== 2) throw failure('invalid', 'Organization request is invalid.')

  if (scope === 'session') {
    if (directory !== undefined) throw failure('invalid', 'Session organization does not accept a directory.')
  } else if (
    scope !== undefined ||
    typeof directory !== 'string' ||
    !directory.startsWith('/') ||
    directory.length > MAX_DIRECTORY_LENGTH ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(directory) ||
    directory.split('/').some((segment) => segment === '.' || segment === '..')
  )
    throw failure('invalid', 'Workspace directory must be an absolute path.')

  if (!Array.isArray(names)) throw failure('invalid', 'MCP server names must be an array.')

  const requested = new Set<string>()
  const uniqueNames: string[] = []

  let rejected = 0

  for (const entry of names) {
    if (typeof entry !== 'string') throw failure('invalid', 'MCP server names must be non-empty strings.')

    if (!entry.trim() || /[\p{Cc}\p{Cf}]/u.test(entry)) {
      rejected++
      continue
    }

    if (requested.has(entry)) continue

    requested.add(entry)
    uniqueNames.push(entry)
  }

  if (rejected && requested.size === 0) throw failure('invalid', 'MCP server names must be non-empty strings.')

  return { version, rejected, directory: typeof directory === 'string' ? directory : undefined, requested, uniqueNames }
}

function disambiguateServerRoots(groupTree: readonly PanelGroup<{ name: string }>[]) {
  const sharedRoots = new Set<string>()

  for (const node of groupTree) {
    if (node.kind !== 'server') sharedRoots.add(node.name)
  }

  const serverRootDisplayNames = new Map<string, string>()

  for (const node of groupTree) {
    if (node.kind !== 'server') continue

    const usedRoots = new Set(sharedRoots)

    for (const child of node.children) {
      let displayRoot = child.name

      if (usedRoots.has(displayRoot)) {
        let candidate = `${child.name} (Server)`
        let suffix = 2

        while (usedRoots.has(candidate)) {
          candidate = `${child.name} (Server ${suffix})`
          suffix += 1
        }

        displayRoot = candidate
      }

      usedRoots.add(displayRoot)
      serverRootDisplayNames.set(child.path, displayRoot)
    }
  }

  return serverRootDisplayNames
}

function flattenOrganizationRows(
  uniqueNames: readonly string[],
  server: string,
  mcpServerGroups: Record<string, string>,
  document: PreferencesDocument,
  tree: boolean,
) {
  if (uniqueNames.length === 0) return []

  const { groupTree } = buildPanelView({
    items: uniqueNames.map((name) => ({ name })),
    serverKey: server,
    defaultGroup: 'Server',
    groups: mcpServerGroups,
    groupOrder: document.user.mcpServerGroupOrder,
    rowOrder: document.user.mcpRowOrder,
  })
  const labels = tree ? undefined : disambiguateServerRoots(groupTree)
  const anchors = document.user.mcpGroupAfterRow ?? {}
  const rows: (OrganizationRow | TreeRow)[] = []

  function add(node: PanelGroup<{ name: string }>, parent: string | null, serverBranch: boolean) {
    const root = node.kind === 'server'
    const local = root || serverBranch
    const label = labels?.get(node.path) ?? node.name
    let path = parent ? `${parent}/${label}` : label

    if (root) path = tree ? 'server' : ''
    else if (tree && !parent) path = `shared/${label}`

    if (tree) {
      const kind = local ? 'serverGroup' : 'shared'

      rows.push({ kind: root ? 'server' : kind, id: path, parent, label })
    } else if (path) rows.push({ path })

    visitPanelRows(
      node,
      server,
      anchors,
      (child) => add(child, path, local),
      ({ name }) => {
        rows.push(tree ? { kind: 'service', parent: path, name } : { path, name })
      },
    )
  }
  for (const node of groupTree) add(node, null, false)

  return rows
}

function extractPresetMembers(states: Record<string, 'enabled' | 'disabled'>, requested: ReadonlySet<string>) {
  const members: { name: string; enabled: boolean }[] = []

  for (const [memberName, state] of Object.entries(states)) {
    if (!requested.has(memberName)) continue

    if (state !== 'enabled' && state !== 'disabled') continue

    members.push({ name: memberName, enabled: state === 'enabled' })
  }

  return members
}

function extractOrganizationPresets(
  mcpPresets: Record<string, Record<string, 'enabled' | 'disabled'>>,
  requested: ReadonlySet<string>,
) {
  if (requested.size === 0) return []

  const presets: OrganizationPreset[] = []

  for (const [name, states] of Object.entries(mcpPresets)) {
    const members = extractPresetMembers(states, requested)

    if (members.length > 0) presets.push({ name, members })
  }

  return presets
}

function scopedValues(value: PreferencesDocument['global'] | undefined) {
  return {
    behavior: value?.behavior,
    layout: value?.layout,
    desiredMcpStates: value?.mcp,
  }
}

function extractOrganizationDefaults(
  host: Context,
  configuredDefaults: Awaited<ReturnType<typeof readServerConfiguredDefaults>>['defaults'],
  document: PreferencesDocument,
  server: string,
  ownServerId: string,
  directory: string,
  requested: ReadonlySet<string>,
) {
  if (requested.size === 0) return []

  const worktreeDocument = resolveWorktreeEntry(document, folderScope(server, directory), ownServerId)

  const active = resolvePreferences({
    builtIns: builtInPreferences(pluginConfig(host.options)),
    pluginOptions: configuredDefaults,
    global: scopedValues(document.global),
    worktree: scopedValues(worktreeDocument),
  })

  if (!active.behavior.persistMcp) return []

  const defaults: OrganizationDefault[] = []
  const desiredEntries = Object.entries(parseDesiredMcpStates(active.desiredMcpStates))

  for (const [name, state] of desiredEntries) {
    if (!requested.has(name)) continue

    defaults.push({ name, enabled: state === 'enabled' })
  }

  return defaults
}

function failure(code: string, message: string) {
  return Object.assign(new Error(message), { code: `organization.${code}` })
}

async function readSnapshotSafe() {
  try {
    return await sharedPreferencesStore(stateRoot()).readOnlySnapshot()
  } catch {
    throw failure('unavailable', 'MCP Deck preferences are unavailable.')
  }
}

async function verifiedRegisteredUrl(host: Context) {
  if (host.location?.workspaceID) return

  try {
    const { url } = await readRegisteredService(stateRoot())

    return url
  } catch {
    return
  }
}

export async function organizationRequest(
  host: Context,
  input: OrganizationInput,
  signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted()

  if (host.options?.sessionPicker === false) throw failure('disabled', 'MCP organization metadata is disabled.')

  const parsed = parseOrganizationInput(input)

  try {
    return await snapshot(host, parsed, signal)
  } catch (error) {
    signal?.throwIfAborted()

    if ((error as { code?: string })?.code === 'organization.unavailable') throw error

    throw failure('internal', 'MCP Deck preferences are unavailable.')
  }
}
async function snapshot(host: Context, parsed: ReturnType<typeof parseOrganizationInput>, signal?: AbortSignal) {
  const { version, rejected, directory, requested, uniqueNames } = parsed

  const [document, { defaults: configuredDefaults }, registered] = await Promise.all([
    readSnapshotSafe(),
    readServerConfiguredDefaults(host, false),
    verifiedRegisteredUrl(host),
  ])

  signal?.throwIfAborted()

  const mcpServerGroups = { ...configuredDefaults.mcpServerGroups, ...document.user.mcpServerGroups }
  const mcpPresets = { ...configuredDefaults.mcpPresets, ...document.user.mcpPresets }
  const ownServerId = await resolveServerIdentity(stateRoot(), document, true).catch(() => {
    throw failure('unavailable', 'MCP Deck preferences are unavailable.')
  })
  const { server: desktopServer } = await desktopPresentation(host, registered, mcpServerGroups)
  const projected = projectLayout(document, configuredDefaults.mcpServerGroups, desktopServer, ownServerId)

  signal?.throwIfAborted()

  const result = {
    version,
    ...(rejected && { rejected }),
    rows: flattenOrganizationRows(uniqueNames, ownServerId, projected.groups, projected.document, version === 2),
    presets: extractOrganizationPresets(mcpPresets, requested),
    defaults:
      directory === undefined
        ? []
        : extractOrganizationDefaults(
            host,
            configuredDefaults,
            document,
            desktopServer,
            ownServerId,
            directory,
            requested,
          ),
  }

  return JSON.stringify(result)
}
