import { randomUUID } from 'node:crypto'
import { link, lstat, mkdir, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { PLUGIN_ID } from '../../../shared/config'

import { applyPreferencesUpdate } from './reducer'
import { type PreferencesDocument, emptyPreferencesDocument, parsePreferencesDocument } from './schema'

import type { PreferencesStore, PreferencesUpdate } from './updates'

export { applyPreferencesUpdate } from './reducer'
export type { PreferenceTarget, PreferencesStore, PreferencesUpdate } from './updates'

type LockOwner = {
  token: string
  pid: number
}

type LockReadResult = { kind: 'missing' } | { kind: 'valid'; owner: LockOwner } | { kind: 'corrupt'; mtimeMs: number }

const LOCK_TIMEOUT_MS = 3000
const CORRUPT_LOCK_GRACE_MS = 250
const ORPHAN_CLEANUP_AGE_MS = 10_000
const BACKOFF_MS = [10, 15, 25, 40, 50] as const
const WINDOWS_TRANSIENT_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const WINDOWS_RETRY_DELAYS_MS = [5, 10, 20, 40] as const

export type ExtendedPreferencesStore = PreferencesStore & {
  snapshot(): Promise<PreferencesDocument>
  readOnlySnapshot(): Promise<PreferencesDocument>
  transform(change: (current: PreferencesDocument) => PreferencesDocument): Promise<PreferencesDocument>
}

const sharedStores = new Map<string, ExtendedPreferencesStore>()

function errno(error: unknown, code: string) {
  return error instanceof Error && 'code' in error && error.code === code
}

function isWindowsTransientError(error: unknown) {
  return (
    process.platform === 'win32' &&
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string' &&
    WINDOWS_TRANSIENT_CODES.has(error.code)
  )
}

function delay(milliseconds: number) {
  return new Promise<void>((resolveDelay) => setTimeout(resolveDelay, milliseconds))
}

async function retryWindowsTransient<Value>(operation: () => Promise<Value>): Promise<Value> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      if (!isWindowsTransientError(error) || attempt >= WINDOWS_RETRY_DELAYS_MS.length) throw error

      await delay(WINDOWS_RETRY_DELAYS_MS[attempt])
    }
  }
}

async function unlinkIfPresent(path: string, ignoreWindowsContention = false) {
  try {
    await retryWindowsTransient(() => unlink(path))
  } catch (error) {
    if (errno(error, 'ENOENT')) return

    if (ignoreWindowsContention && isWindowsTransientError(error)) return

    throw error
  }
}

function isValidPid(pid: unknown): pid is number {
  return typeof pid === 'number' && Number.isSafeInteger(pid) && pid > 0
}

export function createPreferencesStore(stateDirectory: string): ExtendedPreferencesStore {
  const directory = join(stateDirectory, PLUGIN_ID)
  const file = join(directory, 'preferences.json')
  const lock = join(directory, 'preferences.lock')
  let writes = Promise.resolve()
  let pendingWrites = 0

  async function inspectLock(): Promise<LockReadResult> {
    const info = await retryWindowsTransient(() => lstat(lock)).catch((error) => {
      if (errno(error, 'ENOENT')) return

      throw error
    })

    if (!info) return { kind: 'missing' }

    if (!info.isFile()) return { kind: 'corrupt', mtimeMs: info.mtimeMs }

    const source = await retryWindowsTransient(() => readFile(lock, 'utf8')).catch((error) => {
      if (errno(error, 'ENOENT')) return

      if (errno(error, 'EISDIR')) return null

      throw error
    })

    if (source === undefined) return { kind: 'missing' }

    if (source === null) return { kind: 'corrupt', mtimeMs: info.mtimeMs }

    try {
      const value = JSON.parse(source) as Record<string, unknown>

      if (typeof value?.token !== 'string' || !value.token || !isValidPid(value.pid))
        return { kind: 'corrupt', mtimeMs: info.mtimeMs }

      return { kind: 'valid', owner: { token: value.token, pid: value.pid } }
    } catch {
      return { kind: 'corrupt', mtimeMs: info.mtimeMs }
    }
  }

  async function readLockOwner(): Promise<LockOwner | undefined> {
    const inspected = await inspectLock()

    return inspected.kind === 'valid' ? inspected.owner : undefined
  }

  function processIsAlive(pid: number) {
    if (!isValidPid(pid)) return false

    try {
      process.kill(pid, 0)

      return true
    } catch (error) {
      return !errno(error, 'ESRCH')
    }
  }

  async function moveLockToTombstone(suffix: string) {
    const tombstone = `${lock}.${suffix}.${randomUUID()}`

    try {
      await retryWindowsTransient(() => rename(lock, tombstone))
    } catch (error) {
      if (errno(error, 'ENOENT')) return false

      throw error
    }
    await retryWindowsTransient(() => rm(tombstone, { recursive: true, force: true })).catch((error) => {
      if (!isWindowsTransientError(error)) throw error
    })

    return true
  }

  async function liveRecoveryMarkers(prefix = 'preferences.lock.recover.') {
    const entries = await readdir(directory)
    const markers: string[] = []
    const now = Date.now()

    for (const entry of entries) {
      if (
        entry.startsWith('preferences.lock.') &&
        (entry.endsWith('.candidate') ||
          entry.startsWith('preferences.lock.stale.') ||
          entry.startsWith('preferences.lock.released.') ||
          entry.startsWith('preferences.lock.corrupt.'))
      ) {
        const path = join(directory, entry)
        const info = await lstat(path).catch(() => {})

        if (info && now - info.mtimeMs > ORPHAN_CLEANUP_AGE_MS)
          await rm(path, { recursive: true, force: true }).catch(() => {})

        continue
      }

      if (!entry.startsWith(prefix) || entry.endsWith('.candidate')) continue

      const path = join(directory, entry)
      const markerOwner = await readFile(path, 'utf8')
        .then((source) => JSON.parse(source) as Partial<LockOwner>)
        .catch(() => {})

      if (isValidPid(markerOwner?.pid) && processIsAlive(markerOwner.pid)) markers.push(path)
      else await unlinkIfPresent(path, true)
    }

    return markers.sort()
  }

  async function reapStaleLock(owner: LockOwner) {
    const token = Buffer.from(owner.token).toString('base64url')
    const prefix = `preferences.lock.recover.${token}.`
    const recovery = join(
      directory,
      `${prefix}${Date.now().toString().padStart(13, '0')}.${process.pid}.${randomUUID()}`,
    )
    const markers = await liveRecoveryMarkers(prefix)

    if (markers.length > 0) return false

    const candidate = `${recovery}.candidate`

    await writeFile(candidate, JSON.stringify({ token: owner.token, pid: process.pid }), { flag: 'wx', mode: 0o600 })
    try {
      await retryWindowsTransient(() => rename(candidate, recovery))
      await delay(10)

      const liveMarkers = await liveRecoveryMarkers(prefix)

      if (liveMarkers[0] !== recovery) return false

      const current = await readLockOwner()

      if (current?.token !== owner.token || processIsAlive(current.pid)) return false

      return moveLockToTombstone('stale')
    } finally {
      await unlinkIfPresent(candidate, true)
      await unlinkIfPresent(recovery, true)
    }
  }

  async function reapCorruptLock(mtimeMs: number) {
    if (Date.now() - mtimeMs < CORRUPT_LOCK_GRACE_MS) return false

    const prefix = 'preferences.lock.recover.corrupt.'
    const recovery = join(
      directory,
      `${prefix}${Date.now().toString().padStart(13, '0')}.${process.pid}.${randomUUID()}`,
    )
    const markers = await liveRecoveryMarkers(prefix)

    if (markers.length > 0) return false

    const candidate = `${recovery}.candidate`

    await writeFile(candidate, JSON.stringify({ token: 'corrupt', pid: process.pid }), { flag: 'wx', mode: 0o600 })
    try {
      await retryWindowsTransient(() => rename(candidate, recovery))
      await delay(10)

      const liveMarkers = await liveRecoveryMarkers(prefix)

      if (liveMarkers[0] !== recovery) return false

      const current = await inspectLock()

      if (current.kind !== 'corrupt' || Date.now() - current.mtimeMs < CORRUPT_LOCK_GRACE_MS) return false

      return moveLockToTombstone('corrupt')
    } finally {
      await unlinkIfPresent(candidate, true)
      await unlinkIfPresent(recovery, true)
    }
  }

  async function tryAcquireLock(token: string, candidate: string, deadline: number) {
    let acquired = false
    let handedOff = false

    try {
      try {
        await link(candidate, lock)
        acquired = true
      } catch (error) {
        if (!errno(error, 'EEXIST')) throw error

        const inspected = await inspectLock()

        if (inspected.kind === 'missing') return

        if (inspected.kind === 'corrupt') {
          await reapCorruptLock(inspected.mtimeMs)

          return
        }

        if (processIsAlive(inspected.owner.pid)) return

        await reapStaleLock(inspected.owner)

        return
      }

      while (true) {
        const markers = await liveRecoveryMarkers()

        if (markers.length === 0) break

        if (Date.now() >= deadline) return

        await delay(10)
      }
      const currentOwner = await readLockOwner()

      if (currentOwner?.token !== token) return

      handedOff = true

      return async () => {
        const current = await readLockOwner()

        if (current?.token !== token) throw new Error('Refusing to release a preferences lock owned by another process')

        await moveLockToTombstone('released')
      }
    } finally {
      if (acquired && !handedOff) {
        const current = await readLockOwner()

        if (current?.token === token) await moveLockToTombstone('released')
      }
    }
  }

  async function acquireLock() {
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const token = randomUUID()
    const candidate = `${lock}.${token}.candidate`
    const deadline = Date.now() + LOCK_TIMEOUT_MS

    await writeFile(candidate, JSON.stringify({ token, pid: process.pid }), { flag: 'wx', mode: 0o600 })

    try {
      let attempt = 0

      while (true) {
        const release = await tryAcquireLock(token, candidate, deadline)

        if (release) return release

        if (Date.now() >= deadline) throw new Error(`Timed out waiting for preferences lock: ${lock}`)

        const base = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]
        // oxlint-disable-next-line sonarjs/pseudo-random -- bounded lock contention jitter only
        const jitter = Math.floor(Math.random() * 10)
        const remaining = Math.max(1, deadline - Date.now())

        attempt += 1
        await delay(Math.min(base + jitter, remaining))
      }
    } finally {
      await unlinkIfPresent(candidate, true)
    }
  }

  async function withLock<Value>(operation: () => Promise<Value>) {
    const release = await acquireLock()

    try {
      return await operation()
    } finally {
      await release()
    }
  }

  async function readSource(path: string) {
    return retryWindowsTransient(() => readFile(path, 'utf8')).catch((error) => {
      if (errno(error, 'ENOENT')) return

      throw error
    })
  }

  function parseSource(source: string, path: string) {
    try {
      return parsePreferencesDocument(JSON.parse(source))
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error(`Malformed preferences JSON: ${path}`, { cause: error })

      throw error
    }
  }

  async function read(): Promise<PreferencesDocument | undefined> {
    const source = await readSource(file)

    if (source === undefined) return

    return parseSource(source, file)
  }

  async function readSnapshot(): Promise<PreferencesDocument | undefined> {
    const source = await readSource(file)

    if (source === undefined) return

    try {
      return parseSource(source, file)
    } catch {
      return
    }
  }

  async function write(value: PreferencesDocument) {
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`

    try {
      await writeFile(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600 })
      await retryWindowsTransient(() => rename(temporary, file))
    } finally {
      await unlinkIfPresent(temporary, true)
    }
  }

  function enqueue<Value>(operation: () => Promise<Value>): Promise<Value> {
    pendingWrites += 1
    const result = writes.then(operation).finally(() => {
      pendingWrites -= 1
    })

    writes = result.then(() => {}).catch(() => {})

    return result
  }

  async function drainWrites() {
    while (pendingWrites > 0) await writes
  }

  function lockedLoad() {
    return withLock(async () => (await read()) ?? emptyPreferencesDocument())
  }

  // Preference writes publish complete files via temp-file atomic rename.
  // Reading an existing valid snapshot avoids lock contention across readers,
  // while missing or incomplete/malformed files fall back to the lock path.
  async function snapshot() {
    await drainWrites()

    return (await readSnapshot()) ?? lockedLoad()
  }

  // Strictly read-only path: missing preferences return an empty document without
  // creating directories or lock files, while malformed files still verify via lock.
  async function readOnlySnapshot() {
    await drainWrites()

    const source = await readSource(file)

    if (source === undefined) return emptyPreferencesDocument()

    try {
      return parseSource(source, file)
    } catch {
      return lockedLoad()
    }
  }

  return {
    snapshot,
    readOnlySnapshot,
    transform(change) {
      return enqueue(() =>
        withLock(async () => {
          const current = (await read()) ?? emptyPreferencesDocument()
          const next = change(current)

          if (next !== current) await write(next)

          return next
        }),
      )
    },
    load: snapshot,
    update(update: PreferencesUpdate) {
      return enqueue(() =>
        withLock(async () => {
          const current = (await read()) ?? emptyPreferencesDocument()

          await write(applyPreferencesUpdate(current, update))
        }),
      )
    },
    async flush() {
      await drainWrites()
    },
  }
}

export function sharedPreferencesStore(stateDirectory: string): ExtendedPreferencesStore {
  const key = resolve(stateDirectory)
  let store = sharedStores.get(key)

  if (!store) {
    store = createPreferencesStore(key)
    sharedStores.set(key, store)
  }

  return store
}

export type { PluginSettings, SectionLayoutDefault } from './schema'
