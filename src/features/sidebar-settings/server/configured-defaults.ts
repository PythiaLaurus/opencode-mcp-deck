import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  configuredDefaultsFromPluginOptions,
  mergeConfiguredDefaults,
  parseConfiguredDefaults,
} from '../../../entities/preferences/configuration'
import { PROJECT_SETTINGS_FILE, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME } from '../../../shared/config'

import type { Context } from '@opencode/plugin/promise/plugin'

export async function readServerConfiguredDefaults(host: Context, project: boolean) {
  const warnings: string[] = []

  async function read(path: string, label: string) {
    try {
      const source = await readFile(path, 'utf8')

      if (source.length > 1_000_000) throw new Error('Configuration is too large')

      return parseConfiguredDefaults(JSON.parse(source))
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'ENOENT')
        warnings.push(`${label} could not be loaded. Check its JSON and permissions, then reload MCP Deck preferences.`)

      return
    }
  }

  const configRoot = process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config')
  const projectRoot = project && !host.location.workspaceID ? host.location.directory : undefined
  const [user, local] = await Promise.all([
    read(join(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME), 'User MCP Deck defaults'),
    projectRoot ? read(join(projectRoot, PROJECT_SETTINGS_FILE), 'Project MCP Deck defaults') : undefined,
  ])

  return {
    defaults: mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(host.options), user, local),
    warnings,
  }
}

export async function configuredDefaultsRequest(host: Context, input: { sessionID?: string }, signal: AbortSignal) {
  signal.throwIfAborted()

  if (input.sessionID) {
    const session = await host.session.get({ sessionID: input.sessionID })

    if (session.location.directory !== host.location.directory)
      throw new Error('Configuration session location changed.')
  }

  signal.throwIfAborted()
  const result = await readServerConfiguredDefaults(host, Boolean(input.sessionID))

  signal.throwIfAborted()

  return JSON.stringify(result)
}
