import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import {
  type ConfiguredDefaults,
  configuredDefaultsFromPluginOptions,
  mergeConfiguredDefaults,
  parseConfiguredDefaults,
} from '../entities/preferences'
import { PROJECT_SETTINGS_FILE, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME } from '../shared/config'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

type ProjectReader = () => Promise<string | undefined>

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
            const userPath = join(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME)

            return readSource(userPath, () => readFile(userPath, 'utf8'))
          })()
        : undefined,
    ),
    safe(readProject ? readSource('.opencode/mcp-deck.json', readProject) : undefined),
  ])

  return mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(options), user, project)
}
