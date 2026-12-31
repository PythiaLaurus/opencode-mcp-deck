import { type PanelGroup, buildPanelView } from '../../../../gui/mcp-logic'
import {
  GROUP_START,
  type PreferencesDocument,
  builtInPreferences,
  hasScopedStateForServer,
  parseDesiredMcpStates,
  resolvePreferences,
  scopedMcpIdentity,
  sharedPreferencesStore,
} from '../../../entities/preferences/server'
import { pluginConfig } from '../../../shared/config'

import { readServerConfiguredDefaults } from './configured-defaults'
import { desktopPresentation } from './desktop'
import { readRegisteredService, stateRoot } from './registered-service'
import { findLegacySelfKey, resolveServerIdentity, resolveWorktreeEntry } from './server-identity'

import type { Context } from '@opencode/plugin/promise/plugin'

export type OrganizationInput = {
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
  rows: OrganizationRow[]
  presets: OrganizationPreset[]
  defaults: OrganizationDefault[]
}

const MAX_DIRECTORY_LENGTH = 4096
const MAX_ORGANIZATION_NAMES = 5000
const MAX_ORGANIZATION_NAME_LENGTH = 4096

function parseOrganizationInput(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Organization request is invalid.')

  const { directory, names, scope } = raw as OrganizationInput

  if (scope === 'session') {
    if (directory !== undefined) throw new Error('Session organization does not accept a directory.')
  } else if (
    scope !== undefined ||
    typeof directory !== 'string' ||
    !directory.startsWith('/') ||
    directory.length > MAX_DIRECTORY_LENGTH ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(directory) ||
    directory.split('/').some((segment) => segment === '.' || segment === '..')
  )
    throw new Error('Workspace directory must be an absolute path.')

  if (!Array.isArray(names) || names.length > MAX_ORGANIZATION_NAMES)
    throw new Error('MCP server names must be an array.')

  const requested = new Set<string>()
  const uniqueNames: string[] = []

  for (const entry of names) {
    if (
      typeof entry !== 'string' ||
      !entry.trim() ||
      entry.length > MAX_ORGANIZATION_NAME_LENGTH ||
      /[\p{Cc}\p{Cf}]/u.test(entry)
    )
      throw new Error('MCP server names must be non-empty strings.')

    if (requested.has(entry)) continue

    requested.add(entry)
    uniqueNames.push(entry)
  }

  return { directory: typeof directory === 'string' ? directory : undefined, requested, uniqueNames }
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

function childDisplayPath(
  parent: PanelGroup<{ name: string }>,
  parentDisplayPath: string,
  child: PanelGroup<{ name: string }>,
  serverRootDisplayNames: ReadonlyMap<string, string>,
) {
  if (parent.kind === 'server') return serverRootDisplayNames.get(child.path) ?? child.name

  return parentDisplayPath ? `${parentDisplayPath}/${child.name}` : child.name
}

function appendOrganizationGroup(
  rows: OrganizationRow[],
  node: PanelGroup<{ name: string }>,
  displayPath: string,
  server: string,
  anchors: Readonly<Record<string, string>>,
  serverRootDisplayNames: ReadonlyMap<string, string>,
) {
  if (displayPath) rows.push({ path: displayPath })

  const items = node.bucket?.visibleItems ?? []
  const byRow = new Map<string, PanelGroup<{ name: string }>[]>()
  const trailing: PanelGroup<{ name: string }>[] = []

  for (const child of node.children) {
    const anchor = Object.hasOwn(anchors, child.path) ? anchors[child.path] : undefined

    if (anchor === GROUP_START) {
      appendOrganizationGroup(
        rows,
        child,
        childDisplayPath(node, displayPath, child, serverRootDisplayNames),
        server,
        anchors,
        serverRootDisplayNames,
      )
      continue
    }

    if (anchor) {
      const anchored = byRow.get(anchor)

      if (anchored) anchored.push(child)
      else byRow.set(anchor, [child])
    }

    trailing.push(child)
  }

  const placed = byRow.size > 0 ? new Set<PanelGroup<{ name: string }>>() : undefined

  for (const item of items) {
    rows.push({ path: displayPath, name: item.name })

    if (byRow.size === 0) continue

    const key = JSON.stringify([server, item.name])
    const anchored = byRow.get(key)

    if (!anchored) continue

    for (const child of anchored) {
      placed?.add(child)
      appendOrganizationGroup(
        rows,
        child,
        childDisplayPath(node, displayPath, child, serverRootDisplayNames),
        server,
        anchors,
        serverRootDisplayNames,
      )
    }

    byRow.delete(key)
  }

  for (const child of trailing) {
    if (placed?.has(child)) continue

    appendOrganizationGroup(
      rows,
      child,
      childDisplayPath(node, displayPath, child, serverRootDisplayNames),
      server,
      anchors,
      serverRootDisplayNames,
    )
  }
}

function flattenOrganizationRows(
  uniqueNames: readonly string[],
  server: string,
  mcpServerGroups: Record<string, string>,
  document: PreferencesDocument,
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
  const serverRootDisplayNames = disambiguateServerRoots(groupTree)
  const anchors = document.user.mcpGroupAfterRow ?? {}
  const rows: OrganizationRow[] = []

  for (const node of groupTree) {
    appendOrganizationGroup(
      rows,
      node,
      node.kind === 'server' ? '' : node.name,
      server,
      anchors,
      serverRootDisplayNames,
    )
  }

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

  const scopeKey = server === 'local' ? directory : JSON.stringify([server, directory])
  let worktreeDocument: PreferencesDocument['worktrees'][string] | undefined

  if (server === ownServerId) worktreeDocument = resolveWorktreeEntry(document, scopeKey, ownServerId)
  else if (Object.hasOwn(document.worktrees, scopeKey)) worktreeDocument = document.worktrees[scopeKey]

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

async function readSnapshotSafe() {
  try {
    return await sharedPreferencesStore(stateRoot()).readOnlySnapshot()
  } catch {
    throw new Error('MCP Deck preferences are unavailable.')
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

  if (host.options?.sessionPicker === false) throw new Error('MCP organization metadata is disabled.')

  const { directory, requested, uniqueNames } = parseOrganizationInput(input)

  const [document, { defaults: configuredDefaults }, registered] = await Promise.all([
    readSnapshotSafe(),
    readServerConfiguredDefaults(host, false),
    verifiedRegisteredUrl(host),
  ])

  signal?.throwIfAborted()

  const mcpServerGroups = { ...configuredDefaults.mcpServerGroups, ...document.user.mcpServerGroups }
  const mcpPresets = { ...configuredDefaults.mcpPresets, ...document.user.mcpPresets }
  const ownServerId = await resolveServerIdentity(stateRoot(), document)
  const { server: desktopServer } = await desktopPresentation(host, registered, mcpServerGroups)

  let server = desktopServer

  if (
    hasScopedStateForServer(document.user, ownServerId) ||
    Object.keys(mcpServerGroups).some((key) => scopedMcpIdentity(key)?.[0] === ownServerId)
  ) {
    server = ownServerId
  } else if (
    !hasScopedStateForServer(document.user, desktopServer) &&
    Object.keys(mcpServerGroups).every((key) => scopedMcpIdentity(key)?.[0] !== desktopServer)
  ) {
    server = findLegacySelfKey(document, ownServerId, { desktopServer, registeredUrl: registered }) ?? desktopServer
  }

  signal?.throwIfAborted()

  const result: OrganizationSnapshot = {
    version: 1,
    rows: flattenOrganizationRows(uniqueNames, server, mcpServerGroups, document),
    presets: extractOrganizationPresets(mcpPresets, requested),
    defaults:
      directory === undefined
        ? []
        : extractOrganizationDefaults(host, configuredDefaults, document, server, ownServerId, directory, requested),
  }

  return JSON.stringify(result)
}
