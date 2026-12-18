import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { LEGACY_SNAPSHOT_DIRECTORIES, PLUGIN_ID } from '../shared/config'
import { isSameMajorVersion } from '../shared/lib/version'

import { advanceCliPin } from './cli-pin'
import { advanceServerPin, exactMcpDeckPin } from './plugin-pin'
import { runSnapshotUpdate } from './snapshot-update-process'

import type { UpdateProgress } from '../entities/mcp-deck-release/model'
import type { VersionUpdater } from '../features/version-footer'
import type { TuiPluginApi, TuiPluginMeta } from '@opencode-ai/plugin/tui'
import type { Plugin } from '@opencode/plugin/tui'

type Run = (command: readonly string[], progress?: (value: UpdateProgress) => void) => Promise<void>
type ReadConfig = (path: string) => Promise<unknown>

async function upgradeHost(current: string, target: string, execute: Run) {
  if (!isSameMajorVersion(current, target)) throw new Error('OpenCode updates must stay on the current major version')

  await execute([process.execPath, 'upgrade', target])
}

const run: Run = async (command, progress) => {
  if (progress && command[1]?.endsWith('/update-local-snapshot.mjs')) return runSnapshotUpdate(command, progress)

  const child = Bun.spawn([...command], { stdout: 'ignore', stderr: 'pipe' })
  const error = new Response(child.stderr).text()

  const exitCode = await child.exited

  if (exitCode === 0) return

  const message = await error

  throw new Error(message.trim() || `Command failed with exit code ${child.exitCode}`)
}

const readConfig: ReadConfig = async (path) => {
  const file = Bun.file(path)

  return (await file.exists()) ? Bun.JSONC.parse(await file.text()) : undefined
}

function pinnedUpdate(wrapper: string, target: string, execute: Run, progress?: (value: UpdateProgress) => void) {
  if (
    basename(wrapper) !== 'tui.js' ||
    ![PLUGIN_ID, ...LEGACY_SNAPSHOT_DIRECTORIES].includes(basename(dirname(wrapper)))
  )
    throw new Error('Unrecognized local MCP Deck source')

  const installer = fileURLToPath(new URL('../scripts/update-local-snapshot.mjs', import.meta.url))

  const command = ['node', installer, wrapper, target]

  if (progress) return execute([...command, '--progress-json'], progress)

  return execute(command)
}

function configHasPlugin(value: unknown, spec: string) {
  if (!value || typeof value !== 'object') return false

  const plugins = (value as { plugin?: unknown }).plugin

  return (
    Array.isArray(plugins) &&
    plugins.some((item) => {
      let configured = item

      if (Array.isArray(item)) configured = item[0]
      else if (item && typeof item === 'object') configured = (item as { package?: unknown }).package

      return configured === spec
    })
  )
}

async function v1Global(api: TuiPluginApi, spec: string, read: ReadConfig) {
  const configRoot =
    process.env.OPENCODE_CONFIG_DIR ?? join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'opencode')
  const global = join(configRoot, 'tui.json')
  const configured = api.state.path.config.endsWith('.json')
    ? api.state.path.config
    : join(api.state.path.config, 'tui.json')
  const local = new Set([configured, join(api.state.path.worktree, '.opencode', 'tui.json')])

  local.delete(global)
  for (const path of local) if (configHasPlugin(await read(path), spec)) return false

  return configHasPlugin(await read(global), spec)
}

export function createOpenCodeV1VersionUpdater(
  api: TuiPluginApi,
  meta: TuiPluginMeta,
  execute: Run = run,
  read: ReadConfig = readConfig,
): VersionUpdater {
  return {
    openCode: (target) => upgradeHost(api.app.version, target, execute),
    async mcpDeck(target, progress) {
      if (meta.source === 'file') {
        const wrapper = meta.spec.startsWith('file://') ? fileURLToPath(meta.spec) : meta.spec

        return pinnedUpdate(wrapper, target, execute, progress)
      }

      if (meta.source !== 'npm') throw new Error('Unrecognized local MCP Deck source')

      const result = await api.plugins.install(`opencode-mcp-deck@${target}`, {
        global: await v1Global(api, meta.spec, read),
      })

      if (!result.ok) throw new Error(result.message)
    },
  }
}

export function createOpenCodeV2VersionUpdater(context: Plugin.Context, execute: Run = run): VersionUpdater {
  return {
    openCode: (target) => upgradeHost(context.app.version, target, execute),
    async mcpDeck(target, progress) {
      progress?.({ phase: 'preparing' })
      const client = context.client
      const location = JSON.stringify(context.location)
      const response = await client.plugin.list(context.location ? { location: context.location } : {})
      const item = response.data.find(
        (plugin) => plugin.id === 'opencode-mcp-deck.todo-server' || plugin.id === PLUGIN_ID,
      )

      if (!item) throw new Error('MCP Deck is not in the active plugin list')

      if (item.source.type === 'local')
        return pinnedUpdate(
          basename(item.source.path) === 'tui.js' ? item.source.path : join(item.source.path, 'tui.js'),
          target,
          execute,
          progress,
        )

      if (item.source.type !== 'package') throw new Error('Unrecognized local MCP Deck source')

      if (isAbsolute(item.source.target))
        return pinnedUpdate(join(item.source.target, 'tui.js'), target, execute, progress)

      if (item.source.target.startsWith('file://'))
        return pinnedUpdate(join(fileURLToPath(item.source.target), 'tui.js'), target, execute, progress)

      if (item.source.target.startsWith('.')) throw new Error('Unrecognized local MCP Deck source')

      if (exactMcpDeckPin(item.source.target)) {
        if (context.client !== client || JSON.stringify(context.location) !== location)
          throw new Error('MCP Deck installation changed; check again')

        const loadedPin =
          typeof __MCP_DECK_VERSION__ === 'string' ? `opencode-mcp-deck@${__MCP_DECK_VERSION__}` : item.source.target

        if (
          exactMcpDeckPin(loadedPin) !== target &&
          (await advanceCliPin(
            loadedPin,
            target,
            undefined,
            () => context.client === client && JSON.stringify(context.location) === location,
          ))
        ) {
          progress?.({ phase: 'verifying' })

          return
        }

        if (exactMcpDeckPin(item.source.target) !== target)
          await advanceServerPin(
            client,
            { location: response.location },
            item.source.target,
            target,
            AbortSignal.timeout(120_000),
            () => context.client === client && JSON.stringify(context.location) === location,
          )

        progress?.({ phase: 'verifying' })

        return
      }

      progress?.({ phase: 'installing' })
      await context.client.plugin.update({ location: response.location, targets: [item.source.target] })
    },
  }
}
