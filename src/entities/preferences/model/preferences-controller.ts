import { createSignal } from 'solid-js'

import { type PluginConfig, type SidebarSection } from '../../../shared/config'

import { builtInPreferences } from './built-ins'
import { assignMcpGroup } from './group-assignments'
import { createPreferencePresetActions } from './preset-actions'
import { applyPreferencesUpdate } from './reducer'
import {
  type DesiredMcpState,
  type McpPresets,
  type McpServerGroups,
  type PreferenceValues,
  type PreferencesDocument,
  type ScopedPreferences,
  type SectionLayoutDefault,
  emptyPreferencesDocument,
  resolvePreferences,
} from './schema'

import type { Notifications } from '../../../shared/lib/lifecycle'
import type { ConfiguredDefaults } from './configured-defaults'
import type { PreferenceTarget, PreferencesStore, PreferencesUpdate } from './updates'

type PreferenceScope = 'global' | 'worktree'
type McpPresetUpdate = NonNullable<NonNullable<PreferencesUpdate['user']>['mcpPreset']>
type SessionLayout = NonNullable<PreferenceValues['layout']>

function targetKey(target: PreferenceTarget) {
  return target.kind === 'global' ? 'global' : `worktree:${target.key}`
}

function targetForScope(scope: string): PreferenceTarget {
  return scope === 'global' ? { kind: 'global' } : { kind: 'worktree', key: scope }
}

function values(scope: ScopedPreferences | undefined): PreferenceValues | undefined {
  if (!scope) return

  return {
    behavior: scope.behavior,
    layout: scope.layout,
    desiredMcpStates: scope.mcp,
  }
}

function mergeSessionLayout(base: SectionLayoutDefault | undefined, session: SessionLayout): SectionLayoutDefault {
  return {
    expanded: { ...base?.expanded, ...session.expanded },
  }
}

export function createPreferencesModel(
  ports: { notifications: Notifications; validKey(value: string): boolean },
  defaults: PluginConfig,
  store: PreferencesStore,
  configured: ConfiguredDefaults = {},
) {
  const builtIns = builtInPreferences(defaults)
  const [resolved, setResolved] = createSignal(resolvePreferences({ builtIns, pluginOptions: configured }))
  const [activeTarget, setActiveTarget] = createSignal<PreferenceTarget>({ kind: 'global' })
  const [preferenceScope, setPreferenceScope] = createSignal<PreferenceScope>('global')
  const [mcpPresets, setMcpPresets] = createSignal<McpPresets>(configured.mcpPresets ?? {})
  const [favoriteMcpServers, setFavoriteMcpServers] = createSignal(new Set<string>())
  const [mcpServerGroups, setMcpServerGroups] = createSignal<McpServerGroups>(configured.mcpServerGroups ?? {})
  const [ready, setReady] = createSignal(false)
  const [revision, setRevision] = createSignal(0)
  const sessionLayouts = new Map<string, SessionLayout>()
  const pendingUpdates: PreferencesUpdate[] = []
  let document: PreferencesDocument = emptyPreferencesDocument()
  let isHydrated = false
  let hydration: Promise<void> | undefined
  let mcpPresetRevision = 0
  let mcpPresetReconciliation = Promise.resolve()
  let updateRevision = 0
  let reloading: Promise<void> | undefined
  let isPersistenceWarningShown = false

  function showPersistenceWarning(cause?: unknown) {
    if (isPersistenceWarningShown) return

    isPersistenceWarningShown = true
    ports.notifications.show({
      variant: 'warning',
      title: 'MCP Deck settings',
      message: cause instanceof Error ? cause.message : 'MCP Deck settings could not be saved',
    })
  }

  function persist(request: Promise<void>) {
    void request.catch(showPersistenceWarning)
  }

  function validKey(value: string) {
    try {
      return ports.validKey(value)
    } catch {
      return false
    }
  }

  function resolveTarget(target: PreferenceTarget, session = true) {
    const worktree = target.kind === 'worktree' ? document.worktrees[target.key] : undefined
    const globalSession = session ? sessionLayouts.get('global') : undefined
    const global = values(document.global)
    const result = resolvePreferences({
      builtIns,
      pluginOptions: configured,
      global: {
        ...global,
        ...(globalSession && { layout: mergeSessionLayout(document.global.layout, globalSession) }),
      },
      worktree: values(worktree),
      session: session && target.kind === 'worktree' ? { layout: sessionLayouts.get(targetKey(target)) } : undefined,
    })

    return {
      ...result,
      behavior: {
        ...result.behavior,
        focusKey: validKey(result.behavior.focusKey) ? result.behavior.focusKey : defaults.focusKey,
      },
    }
  }

  function refreshResolved() {
    setResolved(resolveTarget(activeTarget()))
    setRevision((value) => value + 1)
  }

  function selectedTarget() {
    const active = activeTarget()

    return preferenceScope() === 'worktree' && active.kind === 'worktree' ? active : { kind: 'global' as const }
  }

  function selectedResolved() {
    revision()

    return resolveTarget(selectedTarget(), false)
  }

  function update(change: PreferencesUpdate) {
    updateRevision++
    document = applyPreferencesUpdate(document, change)

    if (isHydrated) persist(store.update(change))
    else pendingUpdates.push(change)

    refreshResolved()
  }

  function applyDocument(value: PreferencesDocument) {
    document = value
    setMcpPresets({ ...configured.mcpPresets, ...value.user.mcpPresets })
    setFavoriteMcpServers(new Set(value.user.favoriteMcpServers))
    setMcpServerGroups({ ...configured.mcpServerGroups, ...value.user.mcpServerGroups })
    setReady(true)
    refreshResolved()
  }

  function load() {
    if (isHydrated) return Promise.resolve()

    if (hydration) return hydration

    hydration = store
      .load()
      .catch((error) => {
        showPersistenceWarning(error)

        return emptyPreferencesDocument()
      })
      .then((loaded) => {
        document = loaded
        for (const change of pendingUpdates) document = applyPreferencesUpdate(document, change)
        isHydrated = true
        const queued = [...pendingUpdates]

        pendingUpdates.length = 0

        for (const change of queued) persist(store.update(change))
        applyDocument(document)
      })

    return hydration
  }

  async function reloadFromFile() {
    if (reloading) return reloading

    const request = (async () => {
      await load()

      while (true) {
        const observedRevision = updateRevision

        await store.flush()
        await mcpPresetReconciliation
        const latest = await store.load()

        if (observedRevision !== updateRevision) continue

        sessionLayouts.clear()
        applyDocument(latest)

        return
      }
    })()

    reloading = request
    try {
      await request
    } finally {
      if (reloading === request) reloading = undefined
    }
  }

  function setSessionLayout(layout: SessionLayout) {
    sessionLayouts.set(targetKey(activeTarget()), layout)
    refreshResolved()
  }

  function persistMcpPresets(next: McpPresets, mcpPreset: McpPresetUpdate) {
    const generation = ++mcpPresetRevision

    setMcpPresets(next)
    update({ user: { mcpPreset } })

    if (!isHydrated) return

    mcpPresetReconciliation = store
      .flush()
      .then(() => store.load())
      .then((latest) => {
        if (generation !== mcpPresetRevision) return

        const actual = latest.user.mcpPresets ?? {}

        document = {
          ...document,
          user: { ...document.user, mcpPresets: Object.keys(actual).length > 0 ? actual : undefined },
        }
        setMcpPresets({ ...configured.mcpPresets, ...actual })
        const name = Object.keys(actual).find(
          (candidate) => candidate.toLocaleLowerCase() === mcpPreset.name.toLocaleLowerCase(),
        )
        let isApplied: boolean

        if (mcpPreset.operation === 'delete') isApplied = !name
        else if (mcpPreset.operation === 'rename') {
          isApplied =
            name === mcpPreset.name && (mcpPreset.previousName === mcpPreset.name || !actual[mcpPreset.previousName])
        } else {
          isApplied =
            Boolean(name) &&
            Object.keys(actual[name!]).length === Object.keys(mcpPreset.states).length &&
            Object.entries(mcpPreset.states).every(([server, state]) => actual[name!][server] === state)
        }

        if (!isApplied) {
          ports.notifications.show({
            variant: 'warning',
            title: 'MCP presets',
            message: 'Preset changed in another OpenCode instance; reloaded saved presets',
          })
        }
      })
      .catch(showPersistenceWarning)
  }

  function requireHydration() {
    void load()

    if (!isHydrated) throw new Error('MCP Deck preferences are still loading')
  }

  function toggleFavoriteMcpServer(name: string) {
    if (!isHydrated) {
      void load().then(() => toggleFavoriteMcpServer(name))

      return
    }

    if (!name) return

    const next = new Set(favoriteMcpServers())

    if (next.has(name)) next.delete(name)
    else next.add(name)

    setFavoriteMcpServers(next)
    update({ user: { favoriteMcpServer: { name, favorite: next.has(name) } } })
  }

  return {
    expanded: () => resolved().layout.expanded,
    focusKey: () => resolved().behavior.focusKey,
    persistMcp: () => resolved().behavior.persistMcp,
    cornerFont: () => resolved().behavior.cornerFont,
    iconStyle: () => resolved().behavior.iconStyle,
    rowDensity: () => resolved().behavior.rowDensity,
    selectedPersistMcp: () => selectedResolved().behavior.persistMcp,
    sectionItemLimit: (section: SidebarSection) => resolved().behavior.sectionItemLimits[section] ?? 0,
    selectedSectionItemLimit: (section: SidebarSection) => selectedResolved().behavior.sectionItemLimits[section] ?? 0,
    setSectionItemLimit(section: SidebarSection, value: number) {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error('Enter a non-negative whole number (0 for All)')

      void load()
      update({ target: selectedTarget(), behavior: { sectionItemLimits: { [section]: value } } })
    },
    mcpPresets,
    favoriteMcpServers,
    toggleFavoriteMcpServer,
    mcpServerGroups,
    setMcpServerGroup(name: string, value?: string) {
      setMcpServerGroups(assignMcpGroup(mcpServerGroups(), name, value))
      update({ user: { mcpServerGroup: { name, group: value } } })
    },
    ready,
    preferenceScope,
    selectedScopeKey: () => targetKey(selectedTarget()),
    canUseWorktreeScope: () => activeTarget().kind === 'worktree',
    preferenceScopeLabel: () => {
      const target = activeTarget()

      return preferenceScope() === 'worktree' && target.kind === 'worktree' ? target.key : 'Global'
    },
    load,
    setActiveScope(scope: string) {
      const next = targetForScope(scope)

      if (targetKey(next) === targetKey(activeTarget())) return

      setActiveTarget(next)

      if (next.kind === 'global' && preferenceScope() === 'worktree') setPreferenceScope('global')

      refreshResolved()
    },
    setPreferenceScope(scope: PreferenceScope) {
      setPreferenceScope(scope === 'worktree' && activeTarget().kind === 'global' ? 'global' : scope)
      setRevision((value) => value + 1)
    },
    async flush() {
      await hydration
      await store.flush()
      await mcpPresetReconciliation
    },
    reloadFromFile,
    toggleSectionExpanded(name: SidebarSection) {
      void load()
      setSessionLayout({
        expanded: { [name]: !resolved().layout.expanded[name] },
      })
    },
    ...createPreferencePresetActions({
      requireHydration,
      mcpPresets,
      persistMcpPresets,
    }),
    toggleMcpPersistence() {
      void load()
      update({ target: selectedTarget(), behavior: { persistMcp: !selectedResolved().behavior.persistMcp } })
    },
    resetMcpStates() {
      void load()
      update({ target: selectedTarget(), clearMcp: true })
    },
    desiredMcpState(scope: string, name: string) {
      revision()

      return resolveTarget(targetForScope(scope), false).desiredMcpStates[name]
    },
    setDesiredMcpState(scope: string, name: string, state: DesiredMcpState) {
      void load()
      update({ target: targetForScope(scope), mcp: { name, state } })
    },
    setDesiredMcpStates(scope: string, states: Record<string, DesiredMcpState>) {
      void load()
      update({ target: targetForScope(scope), mcp: { states } })
    },
  }
}

export type PreferencesController = ReturnType<typeof createPreferencesModel>
