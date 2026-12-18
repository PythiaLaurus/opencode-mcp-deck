import { createSignal } from 'solid-js'

import type { ChangelogEntry, McpDeckUpdateCheck } from '../../../entities/mcp-deck-release'
import type { UpdateProgress } from '../../../entities/mcp-deck-release/model'
import type { DialogNavigation } from '../../../shared/ui'
import type { BugReportTransport } from './github-bug-report'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { Accessor } from 'solid-js'

export type McpDeckAboutServices = {
  mcpDeckVersion: string
  openCodeVersion: string
  checkState: Accessor<McpDeckUpdateCheck>
  checking: Accessor<boolean>
  updating: Accessor<boolean>
  installed?: Accessor<string | undefined>
  installation?: { mcpDeckProgress(): UpdateProgress | undefined; mcpDeckError(): string | undefined }
  check(): Promise<unknown>
  update(dialogs: DialogNavigation): void
  changelog(): Promise<ChangelogEntry[]>
  bugReportTransport?: BugReportTransport
}

const services = new WeakMap<TuiPluginApi, ReturnType<typeof createSlot>>()

function createSlot() {
  const [read, write] = createSignal<McpDeckAboutServices>()

  return { read, write }
}

function slot(api: TuiPluginApi) {
  let entry = services.get(api)

  if (!entry) {
    entry = createSlot()
    services.set(api, entry)
  }

  return entry
}

export function registerMcpDeckAboutServices(api: TuiPluginApi, value: McpDeckAboutServices) {
  const entry = slot(api)

  entry.write(value)

  return () => {
    if (entry.read() === value) entry.write(undefined)
  }
}

export function getMcpDeckAboutServices(api: TuiPluginApi) {
  return slot(api).read()
}
