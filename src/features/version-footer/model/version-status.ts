import { createSignal } from 'solid-js'

import { isNewerVersion, isSameMajorVersion } from '../../../shared/lib/version'

import type { McpDeckUpdateCheck } from '../../../entities/mcp-deck-release'
import type { UpdateProgress } from '../../../entities/mcp-deck-release/model'
import type { TuiPluginApi } from '@opencode-ai/plugin/tui'
import type { Accessor } from 'solid-js'

const MCP_DECK_PACKAGE_URL = 'https://registry.npmjs.org/opencode-mcp-deck/latest'
const REQUEST_TIMEOUT_MS = 5000

export type VersionStatus = {
  openCodeUpdate: Accessor<string | undefined>
  mcpDeckUpdate: Accessor<string | undefined>
  refreshMcpDeck?: () => Promise<'update' | 'current' | 'unavailable'>
  mcpDeckCheckState?: Accessor<McpDeckUpdateCheck>
}

export type VersionUpdater = {
  openCode: (target: string, progress?: (value: UpdateProgress) => void) => Promise<void>
  mcpDeck: (target: string, progress?: (value: UpdateProgress) => void) => Promise<void>
}

export { isNewerVersion } from '../../../shared/lib/version'

async function readMcpDeckVersion(request: typeof fetch, signal: AbortSignal) {
  const response = await request(MCP_DECK_PACKAGE_URL, { headers: { accept: 'application/json' }, signal })

  if (!response.ok) throw new Error('Update source unavailable')

  const metadata = (await response.json()) as { version?: unknown }

  if (typeof metadata.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(metadata.version))
    throw new Error('Invalid update version')

  return metadata.version
}

export function createVersionStatus(
  api: TuiPluginApi,
  mcpDeckVersion: string,
  request: typeof fetch = fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
): VersionStatus {
  const [openCodeUpdate, setOpenCodeUpdate] = createSignal<string>()
  const [mcpDeckUpdate, setMcpDeckUpdate] = createSignal<string>()
  const [mcpDeckCheckState, setMcpDeckCheckState] = createSignal<McpDeckUpdateCheck>({ status: 'idle' })
  let controller: AbortController | undefined
  let pending: ReturnType<NonNullable<VersionStatus['refreshMcpDeck']>> | undefined
  let disposed = false
  const unsubscribe = api.event.on('installation.update-available', (event) => {
    const version = event.properties.version

    setOpenCodeUpdate(
      isSameMajorVersion(version, api.app.version) && isNewerVersion(version, api.app.version) ? version : undefined,
    )
  })

  api.lifecycle.onDispose(() => {
    disposed = true
    controller?.abort()
    unsubscribe()
  })

  function refreshMcpDeck(): ReturnType<NonNullable<VersionStatus['refreshMcpDeck']>> {
    if (disposed) return Promise.resolve('unavailable')

    if (pending) return pending

    setMcpDeckCheckState((previous) => ({ ...previous, status: 'checking' }))

    const active = new AbortController()

    controller = active
    const timeout = setTimeout(() => active.abort(), timeoutMs)
    let abort!: () => void
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(new Error('Update check interrupted'))
      active.signal.addEventListener('abort', abort, { once: true })
    })
    const reading = Promise.race([readMcpDeckVersion(request, active.signal), cancelled])
      .then((version) => {
        if (disposed || active.signal.aborted) return 'unavailable' as const

        const newer = isNewerVersion(version, mcpDeckVersion)

        setMcpDeckUpdate(newer ? version : undefined)
        setMcpDeckCheckState({ status: newer ? 'available' : 'current', latest: version, checkedAt: Date.now() })

        return newer ? ('update' as const) : ('current' as const)
      })
      .catch(() => {
        if (!disposed) setMcpDeckCheckState((previous) => ({ ...previous, status: 'error', checkedAt: Date.now() }))

        return 'unavailable' as const
      })
      .finally(() => {
        clearTimeout(timeout)
        active.signal.removeEventListener('abort', abort)

        if (controller === active) controller = undefined

        if (pending === reading) pending = undefined
      })

    pending = reading

    return reading
  }

  void refreshMcpDeck()

  return { openCodeUpdate, mcpDeckUpdate, refreshMcpDeck, mcpDeckCheckState }
}
