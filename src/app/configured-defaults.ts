import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'

import {
  type ConfiguredDefaults,
  configuredDefaultsFromPluginOptions,
  mergeConfiguredDefaults,
  parseConfiguredDefaults,
} from '../entities/preferences'
import { PROJECT_SETTINGS_FILE, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME } from '../shared/config'
import { xdgConfigHome } from '../shared/lib/xdg'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

type ProjectReader = () => Promise<string | undefined>

const PROJECT_READ_RETRIES = 2
const PROJECT_READ_RETRY_BASE_MS = 100

export function readProjectSettings(read: (path: string) => Promise<string | undefined>) {
  return read(PROJECT_SETTINGS_FILE)
}

function isMissing(error: unknown) {
  const value = error as { code?: string; status?: number; statusCode?: number; message?: string }

  return (
    value?.code === 'ENOENT' ||
    value?.status === 404 ||
    value?.statusCode === 404 ||
    /not found|enoent/i.test(value?.message ?? '')
  )
}

async function readSource(
  source: string,
  read: () => Promise<string | undefined>,
  retries = 0,
): Promise<ConfiguredDefaults | undefined> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const content = await read()

      if (!content?.trim()) return

      return parseConfiguredDefaults(JSON.parse(content))
    } catch (error) {
      if (isMissing(error)) return

      const retryable = !(error instanceof SyntaxError) && attempt < retries

      if (retryable) {
        await new Promise((done) => setTimeout(done, PROJECT_READ_RETRY_BASE_MS * 2 ** attempt))
        continue
      }

      throw new Error(`${source}: ${error instanceof Error ? error.message : 'could not be read'}`, { cause: error })
    }
  }

  return undefined
}

function normalizePathForCompare(path: string) {
  const resolved = resolve(path)

  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export async function loadConfiguredDefaults(
  api: TuiPluginApi,
  options: Record<string, unknown> | undefined,
  readProject?: ProjectReader,
) {
  const rawConfigDir = process.env.OPENCODE_CONFIG_DIR
  const envConfigDir = typeof rawConfigDir === 'string' ? rawConfigDir.trim() : ''
  let configRoot: string | undefined

  if (api.state.path.config) {
    configRoot =
      envConfigDir &&
      isAbsolute(envConfigDir) &&
      normalizePathForCompare(api.state.path.config) === normalizePathForCompare(envConfigDir)
        ? xdgConfigHome()
        : dirname(api.state.path.config)
  }

  const safe = async (request: Promise<ConfiguredDefaults | undefined> | undefined) => {
    try {
      return await request
    } catch (error) {
      api.ui.toast({
        variant: 'warning',
        title: 'MCP Deck configuration',
        message: error instanceof Error ? error.message : 'MCP Deck configuration could not be loaded',
        duration: 5000,
      })

      return
    }
  }
  const [user, project] = await Promise.all([
    safe(
      configRoot
        ? (async () => {
            const userPath = join(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME)

            return readSource(userPath, () => readFile(userPath, 'utf8'))
          })()
        : undefined,
    ),
    safe(readProject ? readSource('.opencode/mcp-deck.json', readProject, PROJECT_READ_RETRIES) : undefined),
  ])

  return mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(options), user, project)
}
