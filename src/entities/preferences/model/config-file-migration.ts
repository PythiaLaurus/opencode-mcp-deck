import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import {
  LEGACY_PROJECT_SETTINGS_FILES,
  LEGACY_USER_SETTINGS_DIRECTORIES,
  PROJECT_SETTINGS_FILE,
  USER_SETTINGS_DIRECTORY,
  USER_SETTINGS_FILENAME,
} from '../../../shared/config'

function errno(error: unknown, code: string) {
  return error instanceof Error && 'code' in error && error.code === code
}

async function exists(path: string) {
  try {
    await lstat(path)

    return true
  } catch (error) {
    if (errno(error, 'ENOENT')) return false

    throw error
  }
}

async function migrateFile(legacy: string, target: string) {
  if (await exists(target)) return

  const info = await lstat(legacy).catch((error) => {
    if (errno(error, 'ENOENT')) return

    throw error
  })

  if (!info) return

  if (info.isSymbolicLink() || !info.isFile()) throw new Error(`Legacy settings must be a regular file: ${legacy}`)

  const source = await readFile(legacy, 'utf8')
  const directory = dirname(target)

  await mkdir(directory, { recursive: true, mode: 0o700 })
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`

  try {
    await writeFile(temporary, source, { flag: 'wx', mode: 0o600 })
    await rename(temporary, target)
  } finally {
    await unlink(temporary).catch((error) => {
      if (!errno(error, 'ENOENT')) throw error
    })
  }

  await unlink(legacy)
  await rmdir(dirname(legacy)).catch((error) => {
    if (!errno(error, 'ENOENT') && !errno(error, 'ENOTEMPTY') && !errno(error, 'EEXIST')) throw error
  })
}

export function userSettingsPath(configRoot: string) {
  return join(configRoot, USER_SETTINGS_DIRECTORY, USER_SETTINGS_FILENAME)
}

export async function migrateUserSettingsFile(configRoot: string) {
  const target = userSettingsPath(configRoot)

  for (const directory of LEGACY_USER_SETTINGS_DIRECTORIES) {
    await migrateFile(join(configRoot, directory, USER_SETTINGS_FILENAME), target)
  }

  return target
}

export function projectSettingsPath(root: string) {
  return join(root, PROJECT_SETTINGS_FILE)
}

export async function migrateProjectSettingsFile(root: string) {
  const target = projectSettingsPath(root)

  for (const file of LEGACY_PROJECT_SETTINGS_FILES) {
    await migrateFile(join(root, file), target)
  }

  return target
}
