import { batch, createSignal } from 'solid-js'

import {
  type PluginConfig,
  type QuickActionId,
  type SidebarSection,
  parseLimitsRefreshMinutes,
} from '../../../shared/config'
import { layoutPresetPreview } from '../../../shared/lib/preset-preview'
import { reorderItems } from '../../../shared/lib/reorder'

import { builtInPreferences } from './built-ins'
import { changeCodexBinding, codexBindingAccount } from './codex-account-bindings'
import { assignGroup, assignMcpGroup } from './group-assignments'
import { type PortableSettings, parsePortableSettings, serializePortableSettings } from './portable-settings'
import { createPreferencePresetActions } from './preset-actions'
import { applyPreferencesUpdate } from './reducer'
import {
  type DesiredMcpState,
  type LayoutPresets,
  type McpPresets,
  type McpServerGroups,
  type PendingResetAttempt,
  type PreferenceValues,
  type PreferencesDocument,
  type ScopedPreferences,
  type SectionLayoutDefault,
  type SkillGroups,
  emptyPreferencesDocument,
  parseRecentQuickActions,
  parseRecentSkills,
  resolvePreferences,
} from './schema'
import { type ToolbarPinUpdate } from './toolbar-pins'

import type { Notifications } from '../../../shared/lib/lifecycle'
import type { ConfiguredDefaults } from './configured-defaults'
import type { PreferenceTarget, PreferencesStore, PreferencesUpdate } from './updates'

type PreferenceSkill = { location: string }

function skillKey(skill: PreferenceSkill) {
  return skill.location
}

export type McpPreferencesAccess = {
  load(): Promise<void> | undefined
  desiredMcpState(scope: string, name: string): DesiredMcpState | undefined
  setDesiredMcpState(scope: string, name: string, state: DesiredMcpState): void
  setDesiredMcpStates?(scope: string, states: Record<string, DesiredMcpState>): void
}

type PreferenceScope = 'global' | 'worktree'
type McpPresetUpdate = NonNullable<NonNullable<PreferencesUpdate['user']>['mcpPreset']>
type SessionLayout = NonNullable<PreferenceValues['layout']>

function swap(items: unknown[], first: number, second: number) {
  const value = items[first]

  items[first] = items[second]
  items[second] = value
}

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
  const order = session.order ?? base?.order

  return {
    sections: { ...base?.sections, ...session.sections },
    expanded: { ...base?.expanded, ...session.expanded },
    ...(order && { order: [...order] }),
  }
}

export function createPreferencesModel(
  ports: { notifications: Notifications; validKey(value: string): boolean },
  defaults: PluginConfig,
  store: PreferencesStore,
  configuredInput: ConfiguredDefaults = {},
) {
  let configured = configuredInput
  const builtIns = builtInPreferences(defaults)
  const [resolved, setResolved] = createSignal(resolvePreferences({ builtIns, pluginOptions: configured }))
  const [skippedSkills, setSkippedSkills] = createSignal(new Set<string>())
  const [onboardingCompleted, setOnboardingCompleted] = createSignal(false)
  const [activeTarget, setActiveTarget] = createSignal<PreferenceTarget>({ kind: 'global' })
  const [preferenceScope, setPreferenceScope] = createSignal<PreferenceScope>('global')
  const [layoutPresets, setLayoutPresets] = createSignal<LayoutPresets>(configured.layoutPresets ?? {})
  const [mcpPresets, setMcpPresets] = createSignal<McpPresets>(configured.mcpPresets ?? {})
  const [favoriteSkills, setFavoriteSkills] = createSignal(new Set<string>())
  const [favoriteMcpServers, setFavoriteMcpServers] = createSignal(new Set<string>())
  const [favoriteQuickActions, setFavoriteQuickActions] = createSignal(new Set<QuickActionId>())
  const [recentSkills, setRecentSkills] = createSignal<string[]>([])
  const [recentQuickActions, setRecentQuickActions] = createSignal<QuickActionId[]>([])
  const [mcpServerGroups, setMcpServerGroups] = createSignal<McpServerGroups>(configured.mcpServerGroups ?? {})
  const [skillGroups, setSkillGroups] = createSignal<SkillGroups>({})
  const [autoApprovePermissions, setAutoApprovePermissions] = createSignal<boolean | undefined>()
  const [codexAccountBindings, setCodexAccountBindings] = createSignal<Record<string, string>>({})
  const [pendingResetAttempt, setPendingResetAttempt] = createSignal<PendingResetAttempt>()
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
        toggleKey: validKey(result.behavior.toggleKey) ? result.behavior.toggleKey : defaults.toggleKey,
        focusKey: validKey(result.behavior.focusKey) ? result.behavior.focusKey : defaults.focusKey,
        searchKey: validKey(result.behavior.searchKey) ? result.behavior.searchKey : defaults.searchKey,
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

  function selectedLayoutResolved() {
    revision()

    return resolveTarget(selectedTarget())
  }

  function workspaceProfiles() {
    revision()

    return { ...configured.workspaceProfiles, ...document.user.workspaceProfiles }
  }

  function scopeSnapshot(target = selectedTarget()) {
    const scope = target.kind === 'global' ? document.global : document.worktrees[target.key]

    return JSON.stringify({ layout: scope?.layout, mcp: scope?.mcp, behavior: scope?.behavior })
  }

  function update(change: PreferencesUpdate): void
  function update(change: PreferencesUpdate, wait: true): Promise<void>
  function update(change: PreferencesUpdate, wait = false): void | Promise<void> {
    updateRevision++
    document = applyPreferencesUpdate(document, change)
    let request: Promise<void> | undefined

    if (isHydrated) {
      request = store.update(change)
      persist(request)
    } else pendingUpdates.push(change)

    refreshResolved()

    if (wait) return request ?? Promise.resolve()
  }

  function applyDocument(value: PreferencesDocument) {
    document = value
    setSkippedSkills(new Set(value.user.skippedSkillConfirmations))
    setOnboardingCompleted(value.user.onboardingCompleted === true)
    setLayoutPresets({ ...configured.layoutPresets, ...value.user.layoutPresets })
    setMcpPresets({ ...configured.mcpPresets, ...value.user.mcpPresets })
    setFavoriteSkills(new Set(value.user.favoriteSkills))
    setFavoriteMcpServers(new Set(value.user.favoriteMcpServers))
    setFavoriteQuickActions(new Set(value.user.favoriteQuickActions))
    setRecentSkills(value.user.recentSkills ?? [])
    setRecentQuickActions(value.user.recentQuickActions ?? [])
    setMcpServerGroups({ ...configured.mcpServerGroups, ...value.user.mcpServerGroups })
    setSkillGroups(value.user.skillGroups ?? {})
    setAutoApprovePermissions(value.user.autoApprovePermissions)
    setCodexAccountBindings(value.user.codexAccountBindings ?? {})
    setPendingResetAttempt(value.user.pendingResetAttempt)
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

  function setKey(value: string, name: 'toggleKey' | 'focusKey' | 'searchKey') {
    void load()
    const next = value.trim()

    if (!validKey(next)) throw new Error('Enter a valid OpenCode keybinding')

    update({ target: selectedTarget(), behavior: { [name]: next } })
  }

  function setTargetSessionLayout(target: PreferenceTarget, layout: SessionLayout, replace = false) {
    const current = replace ? undefined : sessionLayouts.get(targetKey(target))
    const order = layout.order ?? current?.order

    sessionLayouts.set(targetKey(target), {
      sections: { ...current?.sections, ...layout.sections },
      expanded: { ...current?.expanded, ...layout.expanded },
      ...(order && { order: [...order] }),
    })
    refreshResolved()
  }

  function setSessionLayout(layout: SessionLayout) {
    setTargetSessionLayout(activeTarget(), layout)
  }

  function setSelectedSessionLayout(layout: SessionLayout, replace = false) {
    setTargetSessionLayout(selectedTarget(), layout, replace)
  }

  function currentLayoutPreset(): SectionLayoutDefault {
    const layout = selectedLayoutResolved().layout

    return {
      sections: { ...layout.sections },
      expanded: { ...layout.expanded },
      order: [...layout.order],
    }
  }

  function persistLayoutPresets(
    next: LayoutPresets,
    layoutPreset: NonNullable<PreferencesUpdate['user']>['layoutPreset'],
  ) {
    setLayoutPresets(next)
    update({ user: { layoutPreset } })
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

  function toggleFavoriteSkill(skill: PreferenceSkill) {
    if (!isHydrated) {
      void load()?.then(() => toggleFavoriteSkill(skill))

      return
    }

    const next = new Set(favoriteSkills())
    const key = skillKey(skill)

    if (next.has(key)) next.delete(key)
    else next.add(key)

    setFavoriteSkills(next)
    update({ user: { favoriteSkill: { location: key, favorite: next.has(key) } } })
  }

  function changeSkillGroup(location: string, value?: string) {
    if (!location) return

    if (!isHydrated) {
      void load().then(() => changeSkillGroup(location, value))

      return
    }

    setSkillGroups(assignGroup(skillGroups(), location, value))
    update({ user: { skillGroup: { location, group: value } } })
  }

  function changeAutoApprovePermissions(value: boolean) {
    if (!isHydrated) {
      void load().then(() => changeAutoApprovePermissions(value))

      return
    }

    if (autoApprovePermissions() === value) return

    setAutoApprovePermissions(value)
    update({ user: { autoApprovePermissions: value } })
  }

  function codexBindingUpdate(
    providerID: string,
    connectionID: string | undefined,
    accountID?: string,
  ): PreferencesUpdate {
    setCodexAccountBindings((bindings) => changeCodexBinding(bindings, { providerID, connectionID }, accountID))

    return { user: { codexAccountBinding: { providerID, connectionID, accountID } } }
  }

  function changeCodexConnectionBinding(providerID: string, connectionID: string | undefined, accountID?: string) {
    if (!isHydrated) {
      void load().then(() => changeCodexConnectionBinding(providerID, connectionID, accountID))

      return
    }

    if (!providerID) return

    update(codexBindingUpdate(providerID, connectionID, accountID))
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

  function toggleFavoriteQuickAction(id: QuickActionId) {
    if (!isHydrated) {
      void load().then(() => toggleFavoriteQuickAction(id))

      return
    }

    const next = new Set(favoriteQuickActions())

    if (next.has(id)) next.delete(id)
    else next.add(id)

    setFavoriteQuickActions(next)
    update({ user: { favoriteQuickAction: { id, favorite: next.has(id) } } })
  }

  return {
    setConfiguredDefaults(next: ConfiguredDefaults) {
      batch(() => {
        configured = next
        setLayoutPresets({ ...configured.layoutPresets, ...document.user.layoutPresets })
        setMcpPresets({ ...configured.mcpPresets, ...document.user.mcpPresets })
        setMcpServerGroups({ ...configured.mcpServerGroups, ...document.user.mcpServerGroups })
        refreshResolved()
      })
    },
    sections: () => resolved().layout.sections,
    toolbarPins() {
      revision()

      return document.user.toolbarPins ?? []
    },
    changeToolbarPin(change: ToolbarPinUpdate) {
      requireHydration()

      update({ user: { toolbarPin: change } })
    },
    saveToolbarPin(change: ToolbarPinUpdate) {
      requireHydration()

      return update({ user: { toolbarPin: change } }, true)
    },
    expanded: () => resolved().layout.expanded,
    sectionOrder: () => resolved().layout.order,
    toggleKey: () => resolved().behavior.toggleKey,
    focusKey: () => resolved().behavior.focusKey,
    searchKey: () => resolved().behavior.searchKey,
    persistMcp: () => resolved().behavior.persistMcp,
    limitsRefreshMinutes: () => resolved().behavior.limitsRefreshMinutes,
    showSessionTitle: () => resolved().behavior.showSessionTitle,
    showSessionDate: () => resolved().behavior.showSessionDate,
    startInChatForScope: (scope: string) => {
      revision()

      return resolveTarget(targetForScope(scope), false).behavior.startInChat
    },
    cornerFont: () => resolved().behavior.cornerFont,
    lspIconStyle: () => resolved().behavior.lspIconStyle,
    rowDensity: () => resolved().behavior.rowDensity,
    toolbarOverflow: () => resolved().behavior.toolbarOverflow,
    codeModePlacement: () => resolved().behavior.codeModePlacement,
    selectedCodeModePlacement: () => selectedResolved().behavior.codeModePlacement,
    toggleCodeModePlacement() {
      void load()
      update({
        target: selectedTarget(),
        behavior: { codeModePlacement: selectedResolved().behavior.codeModePlacement === 'mcp' ? 'section' : 'mcp' },
      })
    },
    selectedToolbarOverflow: () => selectedResolved().behavior.toolbarOverflow,
    toggleToolbarOverflow() {
      void load()
      update({
        target: selectedTarget(),
        behavior: { toolbarOverflow: selectedResolved().behavior.toolbarOverflow === 'menu' ? 'wrap' : 'menu' },
      })
    },
    selectedToggleKey: () => selectedResolved().behavior.toggleKey,
    selectedFocusKey: () => selectedResolved().behavior.focusKey,
    selectedSearchKey: () => selectedResolved().behavior.searchKey,
    selectedPersistMcp: () => selectedResolved().behavior.persistMcp,
    selectedLimitsRefreshMinutes: () => selectedResolved().behavior.limitsRefreshMinutes,
    setLimitsRefreshMinutes(value: number) {
      if (parseLimitsRefreshMinutes(value) === undefined)
        throw new Error('Enter whole minutes (at least 1 minute, within the supported timer range)')

      void load()
      update({ target: selectedTarget(), behavior: { limitsRefreshMinutes: value } })
    },
    selectedStartInChat: () => selectedResolved().behavior.startInChat,
    selectedShowSessionTitle: () => selectedResolved().behavior.showSessionTitle,
    selectedShowSessionDate: () => selectedResolved().behavior.showSessionDate,
    selectedCornerFont: () => selectedResolved().behavior.cornerFont,
    selectedLspIconStyle: () => selectedResolved().behavior.lspIconStyle,
    selectedRowDensity: () => selectedResolved().behavior.rowDensity,
    quickActionOrder: () => resolved().behavior.quickActionOrder,
    quickActionVisible: (id: QuickActionId) => resolved().behavior.quickActionVisibility[id] !== false,
    selectedQuickActionOrder: () => selectedResolved().behavior.quickActionOrder,
    selectedQuickActionVisible: (id: QuickActionId) => selectedResolved().behavior.quickActionVisibility[id] !== false,
    toggleQuickAction(id: QuickActionId) {
      void load()
      update({
        target: selectedTarget(),
        behavior: { quickActionVisibility: { [id]: selectedResolved().behavior.quickActionVisibility[id] === false } },
      })
    },
    moveQuickAction(id: QuickActionId, direction: -1 | 1) {
      void load()
      const order = [...selectedResolved().behavior.quickActionOrder]
      const index = order.indexOf(id)
      const destination = index + direction

      if (index === -1 || destination < 0 || destination >= order.length) return

      swap(order, index, destination)
      update({ target: selectedTarget(), behavior: { quickActionOrder: order } })
    },
    reorderQuickAction(from: string, to: string, scope: string) {
      if (scope !== targetKey(selectedTarget())) return

      const order = reorderItems(selectedResolved().behavior.quickActionOrder, from, to, (id) => id)

      update({ target: selectedTarget(), behavior: { quickActionOrder: order } })
    },
    sectionItemLimit: (section: SidebarSection) => resolved().behavior.sectionItemLimits[section] ?? 0,
    selectedSectionItemLimit: (section: SidebarSection) => selectedResolved().behavior.sectionItemLimits[section] ?? 0,
    setSectionItemLimit(section: SidebarSection, value: number) {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error('Enter a non-negative whole number (0 for All)')

      void load()
      update({ target: selectedTarget(), behavior: { sectionItemLimits: { [section]: value } } })
    },
    selectedSections: () => selectedLayoutResolved().layout.sections,
    selectedExpanded: () => selectedLayoutResolved().layout.expanded,
    selectedSectionOrder: () => selectedLayoutResolved().layout.order,
    layoutPresets,
    mcpPresets,
    workspaceProfiles,
    exportPortableSettings() {
      return serializePortableSettings(selectedLayoutResolved().layout, selectedResolved().desiredMcpStates, {
        toolbarOverflow: selectedResolved().behavior.toolbarOverflow,
        codeModePlacement: selectedResolved().behavior.codeModePlacement,
      })
    },
    previewPortableSettings(source: string) {
      requireHydration()
      const parsed = parsePortableSettings(source)
      const target = selectedTarget()
      const current = selectedResolved()
      const scope = target.kind === 'global' ? document.global : (document.worktrees[target.key] ?? {})
      const imported: ScopedPreferences = {
        ...scope,
        ...(parsed.settings.behavior && { behavior: { ...scope.behavior, ...parsed.settings.behavior } }),
        ...(parsed.settings.layout && { layout: parsed.settings.layout }),
        ...(parsed.settings.mcp && { mcp: parsed.settings.mcp }),
      }
      const next = resolvePreferences({
        builtIns,
        pluginOptions: configured,
        global: values(target.kind === 'global' ? imported : document.global),
        worktree: target.kind === 'worktree' ? values(imported) : undefined,
      })
      const layoutChanged = Boolean(
        parsed.settings.layout && JSON.stringify(next.layout) !== JSON.stringify(selectedLayoutResolved().layout),
      )
      const mcpChanged = Boolean(
        parsed.settings.mcp && JSON.stringify(next.desiredMcpStates) !== JSON.stringify(current.desiredMcpStates),
      )

      return {
        ...parsed,
        target: targetKey(target),
        expectedScope: scopeSnapshot(target),
        layoutChanged,
        mcpChanged,
        behaviorChanged: Boolean(
          parsed.settings.behavior && next.behavior.toolbarOverflow !== current.behavior.toolbarOverflow,
        ),
      }
    },
    async applyPortableSettings(preview: { settings: PortableSettings; target: string; expectedScope: string }) {
      await load()
      const target = selectedTarget()

      if (preview.target !== targetKey(target)) throw new Error('Preference scope changed; reopen the import preview')

      const change: PreferencesUpdate = {
        target,
        expectedScope: preview.expectedScope,
        ...(preview.settings.behavior && { behavior: preview.settings.behavior }),
        ...(preview.settings.layout && { layout: preview.settings.layout, clearLayout: true }),
        ...(preview.settings.mcp && { mcp: { states: preview.settings.mcp }, clearMcp: true }),
      }

      updateRevision++
      await store.update(change)
      document = await store.load()
      sessionLayouts.delete(targetKey(target))
      refreshResolved()
    },
    linkWorkspaceProfile(layout: string, mcp?: string) {
      requireHydration()

      if (!layoutPresets()[layout]) throw new Error('Layout preset no longer exists')

      if (mcp && !mcpPresets()[mcp]) throw new Error('MCP preset no longer exists')

      update({ user: { workspaceProfile: { layout, mcp } } })
    },
    favoriteSkills,
    favoriteMcpServers,
    favoriteQuickActions,
    toggleFavoriteMcpServer,
    toggleFavoriteQuickAction,
    recentSkills,
    recentQuickActions,
    mcpServerGroups,
    setMcpServerGroup(name: string, value?: string) {
      setMcpServerGroups(assignMcpGroup(mcpServerGroups(), name, value))
      update({ user: { mcpServerGroup: { name, group: value } } })
    },
    skillGroups,
    setSkillGroup: changeSkillGroup,
    autoApprovePermissions,
    setAutoApprovePermissions: changeAutoApprovePermissions,
    codexAccountForModel: (providerID: string, modelID: string) =>
      codexBindingAccount(codexAccountBindings(), { providerID }, modelID),
    setCodexAccountBinding: (providerID: string, _modelID: string, accountID?: string) =>
      changeCodexConnectionBinding(providerID, undefined, accountID),
    codexAccountForConnection: (providerID: string, connectionID?: string, modelID?: string) =>
      codexBindingAccount(codexAccountBindings(), { providerID, connectionID }, modelID),
    setCodexConnectionBinding: changeCodexConnectionBinding,
    async saveCodexConnectionBinding(providerID: string, connectionID: string | undefined, accountID: string) {
      requireHydration()

      if (!providerID || !accountID) throw new Error('A provider and verified account are required')

      // Do not expose a new binding until its authoritative write succeeds.
      // Other optimistic local preferences remain intact while this write is queued.
      updateRevision++
      const request = store.update({ user: { codexAccountBinding: { providerID, connectionID, accountID } } })

      persist(request)
      await request
      document = applyPreferencesUpdate(document, codexBindingUpdate(providerID, connectionID, accountID))
      refreshResolved()
    },
    pendingResetAttempt,
    async beginResetAttempt(attempt: PendingResetAttempt) {
      await load()
      await store.update({ user: { pendingResetAttempt: attempt } })
      const current = await store.load()

      setPendingResetAttempt(current.user.pendingResetAttempt)
    },
    async finishResetAttempt(idempotencyKey: string) {
      await store.update({ user: { clearPendingResetAttempt: idempotencyKey } })
      setPendingResetAttempt(undefined)
    },
    async recordSkillUse(skill: PreferenceSkill) {
      await load()

      if (!skill.location) return

      setRecentSkills(parseRecentSkills([skill.location, ...recentSkills()]))
      update({ user: { recentSkill: skill.location } })
    },
    async recordQuickActionUse(id: QuickActionId) {
      await load()
      setRecentQuickActions(parseRecentQuickActions([id, ...recentQuickActions()]))
      update({ user: { recentQuickAction: id } })
    },
    ready,
    preferenceScope,
    selectedScopeKey: () => targetKey(selectedTarget()),
    canUseWorktreeScope: () => activeTarget().kind === 'worktree',
    preferenceScopeLabel: () => {
      const target = activeTarget()

      return preferenceScope() === 'worktree' && target.kind === 'worktree' ? target.key : 'Global'
    },
    skippedSkillCount: () => skippedSkills().size,
    trustedSkillLocations: () => [...skippedSkills()].sort(),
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
    async claimMcpDeckUpgrade(version: string) {
      await load()
      const previous = document.user.lastMcpDeckVersion

      if (previous === version) return

      update({ user: { lastMcpDeckVersion: version, ...(previous && { previousMcpDeckVersion: previous }) } })
      await store.flush()

      return previous
    },
    async rememberMcpDeckVersionBeforeUpdate(version: string) {
      await load()
      update({ user: { previousMcpDeckVersion: version } })
      await store.flush()
    },
    toggleSection(name: SidebarSection) {
      void load()
      setSessionLayout({
        sections: { [name]: !resolved().layout.sections[name] },
      })
    },
    toggleSectionExpanded(name: SidebarSection) {
      void load()
      setSessionLayout({
        expanded: { [name]: !resolved().layout.expanded[name] },
      })
    },
    moveSection(name: SidebarSection, direction: -1 | 1) {
      void load()
      const order = [...resolved().layout.order]
      const index = order.indexOf(name)
      const destination = index + direction

      if (index === -1 || destination < 0 || destination >= order.length) return

      swap(order, index, destination)
      setSessionLayout({ order })
    },
    toggleSelectedSection(name: SidebarSection) {
      void load()
      const layout = resolveTarget(selectedTarget()).layout

      setSelectedSessionLayout({ sections: { [name]: !layout.sections[name] } })
    },
    toggleSelectedSectionExpanded(name: SidebarSection) {
      void load()
      const layout = resolveTarget(selectedTarget()).layout

      setSelectedSessionLayout({ expanded: { [name]: !layout.expanded[name] } })
    },
    moveSelectedSection(name: SidebarSection, direction: -1 | 1) {
      void load()
      const layout = resolveTarget(selectedTarget()).layout
      const order = [...layout.order]
      const index = order.indexOf(name)
      const destination = index + direction

      if (index === -1 || destination < 0 || destination >= order.length) return

      swap(order, index, destination)
      setSelectedSessionLayout({ order })
    },
    reorderSelectedSection(from: string, to: string, scope: string) {
      if (scope !== targetKey(selectedTarget())) return

      const layout = resolveTarget(selectedTarget()).layout

      setSelectedSessionLayout({ order: reorderItems(layout.order, from, to, (id) => id) })
    },
    previewLayoutPreset(preset: SectionLayoutDefault) {
      return layoutPresetPreview(selectedLayoutResolved().layout, preset)
    },
    applyLayoutPreset(preset: SectionLayoutDefault) {
      void load()
      setSelectedSessionLayout(layoutPresetPreview(selectedLayoutResolved().layout, preset).next, true)
    },
    ...createPreferencePresetActions({
      load,
      requireHydration,
      layoutPresets,
      mcpPresets,
      currentLayoutPreset,
      persistLayoutPresets,
      persistMcpPresets,
    }),
    async saveLayoutAsDefault() {
      await load()
      const target = selectedTarget()
      const layout = resolveTarget(target).layout

      updateRevision++
      document = applyPreferencesUpdate(document, { target, layout })
      await store.update({ target, layout })
      refreshResolved()
    },
    resetSections() {
      void load()
      const target = selectedTarget()

      sessionLayouts.delete(targetKey(target))
      update({ target, clearLayout: true })
    },
    setToggleKey(value: string) {
      setKey(value, 'toggleKey')
    },
    setFocusKey(value: string) {
      setKey(value, 'focusKey')
    },
    setSearchKey(value: string) {
      setKey(value, 'searchKey')
    },
    toggleMcpPersistence() {
      void load()
      update({ target: selectedTarget(), behavior: { persistMcp: !selectedResolved().behavior.persistMcp } })
    },
    toggleStartInChat() {
      void load()
      update({ target: selectedTarget(), behavior: { startInChat: !selectedResolved().behavior.startInChat } })
    },
    toggleSessionTitleVisibility() {
      void load()
      update({
        target: selectedTarget(),
        behavior: { showSessionTitle: !selectedResolved().behavior.showSessionTitle },
      })
    },
    toggleSessionDateVisibility() {
      void load()
      update({ target: selectedTarget(), behavior: { showSessionDate: !selectedResolved().behavior.showSessionDate } })
    },
    toggleCornerFont() {
      void load()
      update({ target: selectedTarget(), behavior: { cornerFont: !selectedResolved().behavior.cornerFont } })
    },
    toggleLspIconStyle() {
      void load()
      update({
        target: selectedTarget(),
        behavior: { lspIconStyle: selectedResolved().behavior.lspIconStyle === 'nerd' ? 'text' : 'nerd' },
      })
    },
    toggleRowDensity() {
      void load()
      update({
        target: selectedTarget(),
        behavior: { rowDensity: selectedResolved().behavior.rowDensity === 'compact' ? 'comfortable' : 'compact' },
      })
    },
    resetPluginSettings() {
      void load()
      update({ target: selectedTarget(), clearBehavior: true })
    },
    resetMcpStates() {
      void load()
      update({ target: selectedTarget(), clearMcp: true })
    },
    shouldConfirmSkill(skill: PreferenceSkill) {
      void load()

      return !skippedSkills().has(skillKey(skill))
    },
    skipSkillConfirmation(skill: PreferenceSkill) {
      void load()
      const next = new Set([...skippedSkills(), skillKey(skill)])

      setSkippedSkills(next)
      update({ user: { skillConfirmation: { location: skillKey(skill), skipped: true } } })
    },
    revokeSkillConfirmation(location: string) {
      void load()

      if (!location) return

      const next = new Set(skippedSkills())

      next.delete(location)
      setSkippedSkills(next)
      update({ user: { skillConfirmation: { location, skipped: false } } })
    },
    resetSkillConfirmations() {
      void load()
      setSkippedSkills(new Set<string>())
      update({ user: { clearSkillConfirmations: true } })
    },
    isFavoriteSkill(skill: PreferenceSkill) {
      void load()

      return favoriteSkills().has(skillKey(skill))
    },
    toggleFavoriteSkill,
    async claimFirstRun() {
      await load()

      if (onboardingCompleted()) return false

      setOnboardingCompleted(true)
      update({ user: { onboardingCompleted: true } })

      return true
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
