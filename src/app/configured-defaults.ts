import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import {
  type ConfiguredDefaults,
  configuredDefaultsFromPluginOptions,
  mergeConfiguredDefaults,
  parseConfiguredDefaults,
} from '../entities/preferences'
import { migrateProjectSettingsFile, migrateUserSettingsFile } from '../entities/preferences/server'
import { LEGACY_PROJECT_SETTINGS_FILES, PROJECT_SETTINGS_FILE } from '../shared/config'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

type ProjectReader = () => Promise<string | undefined>

export async function readProjectSettings(
  root: string | undefined,
  read: (path: string) => Promise<string | undefined>,
): Promise<string | undefined> {
  if (root) await migrateProjectSettingsFile(root).catch(() => {})

  const current = await read(PROJECT_SETTINGS_FILE)

  if (current !== undefined) return current

  for (const legacy of LEGACY_PROJECT_SETTINGS_FILES) {
    const source = await read(legacy)

    if (source !== undefined) return source
  }

  return await Promise.resolve(void 0)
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
): Promise<ConfiguredDefaults | undefined> {
  try {
    const content = await read()

    if (!content?.trim()) return

    return parseConfiguredDefaults(JSON.parse(content))
  } catch (error) {
    if (isMissing(error)) return

    throw new Error(`${source}: ${error instanceof Error ? error.message : 'could not be read'}`, { cause: error })
  }
}

export async function loadConfiguredDefaults(
  api: TuiPluginApi,
  options: Record<string, unknown> | undefined,
  readProject?: ProjectReader,
) {
  const configRoot = api.state.path.config ? dirname(api.state.path.config) : undefined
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
            const userPath = await migrateUserSettingsFile(configRoot)

            return readSource(userPath, () => readFile(userPath, 'utf8'))
          })()
        : undefined,
    ),
    safe(readProject ? readSource('.opencode/mcp-deck.json', readProject) : undefined),
  ])

  return mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(options), user, project)
}
