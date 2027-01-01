import { afterEach, beforeEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { NativeMcpConfigRpc } from '../../src/features/native-mcp-config/rpc'
import { setupNativeMcpConfigServer } from '../../src/features/native-mcp-config/server'

import type { Context } from '@opencode/plugin/promise/plugin'

const inherited = process.env.XDG_STATE_HOME
const isolated = { dir: '' }

beforeEach(async () => {
  isolated.dir = await mkdtemp(join(tmpdir(), 'deck-native-state-'))
  process.env.XDG_STATE_HOME = isolated.dir
})
afterEach(async () => {
  if (inherited === undefined) delete process.env.XDG_STATE_HOME
  else process.env.XDG_STATE_HOME = inherited

  await rm(isolated.dir, { recursive: true, force: true })
})

type Handlers = Record<string, (input: unknown, caller: { signal: AbortSignal }) => Promise<unknown>>
const caller = () => ({ signal: new AbortController().signal })

test('native MCP RPC lists safe fields, previews without writing and saves with stale-file protection', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-rpc-'))
  const nativePath = join(root, 'opencode.jsonc')
  const legacyPath = join(root, 'legacy.json')
  const native =
    '{\n  // keep this comment\n  "mcp": {\n    "servers": {\n      "alpha": {\n        "type": "local",\n        "command": ["synthetic"],\n        "environment": { "TOKEN": "secret-value" },\n        "disabled": true,\n        "timeout": { "catalog": 2000 }\n      }\n    }\n  }\n}\n'
  const legacy =
    '{ // legacy comment\n "mcp": { "beta": { "type": "remote", "url": "https://synthetic.invalid", "headers": { "Authorization": "secret-header" } } } }\n'

  await writeFile(nativePath, native)
  await writeFile(legacyPath, legacy)

  let handlers!: Handlers
  let directory = root
  let disposed = false
  let definitionID = ''
  const context = {
    location: { directory: root },
    session: { get: async () => ({ location: { directory } }) },
    rpc: {
      register: async (definition: { id: string }, value: Handlers) => {
        definitionID = definition.id
        handlers = value

        return {
          dispose: async () => {
            disposed = true
          },
        }
      },
    },
  } as unknown as Context
  const cleanup = await setupNativeMcpConfigServer(context)
  const entries = JSON.stringify([
    { path: nativePath, servers: { alpha: { type: 'local', disabled: true, timeout: { catalog: 2000 } } } },
    { path: legacyPath, servers: { beta: { type: 'remote' } } },
    { path: '/synthetic/unreadable.json', servers: { ghost: { type: 'latest' } } },
  ])

  try {
    expect(definitionID).toBe('opencode-mcp-deck.native-config')
    expect(Object.keys(handlers).sort()).toEqual(['preview', 'save', 'state'])

    const state = JSON.parse(await handlers.state({ sessionID: 'session', entries }, caller())) as {
      servers: { name: string; editable: boolean; source?: string; fields: Record<string, unknown>; reason?: string }[]
      warnings: string[]
    }

    expect(state.servers.find((server) => server.name === 'alpha')).toMatchObject({
      type: 'local',
      scope: 'project',
      editable: true,
      source: nativePath,
      fields: { disabled: true, timeout: { catalog: 2000 } },
      explicitFields: { disabled: true, timeout: { catalog: 2000 } },
    })
    expect(state.servers.find((server) => server.name === 'beta')).toMatchObject({
      type: 'remote',
      scope: 'project',
      editable: true,
      source: legacyPath,
      explicitFields: {},
    })
    expect(state.servers.find((server) => server.name === 'ghost')).toMatchObject({ editable: false })
    expect(state.warnings.length).toBeGreaterThan(0)
    expect(JSON.stringify(state)).not.toContain('secret-value')
    expect(JSON.stringify(state)).not.toContain('secret-header')
    expect(JSON.stringify(state)).not.toContain('command')

    const preview = (await handlers.preview(
      {
        sessionID: 'session',
        path: nativePath,
        server: 'alpha',
        changes: JSON.stringify({
          disabled: null,
          codemode: true,
          timeout: { startup: 1500, catalog: null },
        }),
      },
      caller(),
    )) as { token: string; path: string }

    expect(preview.path).toBe(nativePath)
    expect(await readFile(nativePath, 'utf8')).toBe(native)
    expect(JSON.stringify(preview)).not.toContain('secret-value')

    const legacyPreview = (await handlers.preview(
      { sessionID: 'session', path: legacyPath, server: 'beta', changes: JSON.stringify({ pool: false }) },
      caller(),
    )) as { token: string }

    expect(await readFile(legacyPath, 'utf8')).toBe(legacy)

    directory = '/synthetic/stale'
    await Promise.resolve(
      expect(
        handlers.preview(
          { sessionID: 'session', path: nativePath, server: 'alpha', changes: JSON.stringify({ pool: true }) },
          caller(),
        ),
      ).rejects.toThrow('location changed'),
    )
    directory = root

    await expect(handlers.save({ sessionID: 'another-session', token: preview.token }, caller())).rejects.toThrow(
      'expired',
    )
    await handlers.save({ sessionID: 'session', token: preview.token }, caller())
    const saved = await readFile(nativePath, 'utf8')

    expect(saved).toContain('// keep this comment')
    expect(saved).toContain('"TOKEN": "secret-value"')
    expect(saved).not.toContain('"disabled"')
    expect(saved).not.toContain('"catalog"')
    expect(Bun.JSONC.parse(saved)).toMatchObject({
      mcp: {
        servers: {
          alpha: {
            type: 'local',
            command: ['synthetic'],
            environment: { TOKEN: 'secret-value' },
            codemode: true,
            timeout: { startup: 1500 },
          },
        },
      },
    })
    await expect(handlers.save({ sessionID: 'session', token: preview.token }, caller())).rejects.toThrow('expired')

    const refreshedAfterSave = JSON.parse(await handlers.state({ sessionID: 'session', entries }, caller())) as {
      servers: { name: string; fields: Record<string, unknown>; explicitFields: Record<string, unknown> }[]
    }

    expect(refreshedAfterSave.servers.find((server) => server.name === 'alpha')).toMatchObject({
      fields: { codemode: true, timeout: { startup: 1500 } },
      explicitFields: { codemode: true, timeout: { startup: 1500 } },
    })

    // Unrelated edits outside the target MCP server definition are preserved and re-patched safely.
    const unrelatedUpdate =
      '{ // legacy comment\n "theme": "dark",\n "mcp": { "beta": { "type": "remote", "url": "https://synthetic.invalid", "headers": { "Authorization": "secret-header" } } } }\n'

    await writeFile(legacyPath, unrelatedUpdate)
    await handlers.save({ sessionID: 'session', token: legacyPreview.token }, caller())
    expect(Bun.JSONC.parse(await readFile(legacyPath, 'utf8'))).toMatchObject({
      theme: 'dark',
      mcp: { beta: { pool: false } },
    })

    // Conflicting edits to the target MCP server itself are rejected.
    const conflictPreview = (await handlers.preview(
      { sessionID: 'session', path: legacyPath, server: 'beta', changes: JSON.stringify({ codemode: true }) },
      caller(),
    )) as { token: string }
    const modifiedTarget =
      '{ // legacy comment\n "theme": "dark",\n "mcp": { "beta": { "type": "remote", "url": "https://other.invalid", "pool": false } } }\n'

    await writeFile(legacyPath, modifiedTarget)
    await expect(handlers.save({ sessionID: 'session', token: conflictPreview.token }, caller())).rejects.toThrow(
      'changed',
    )
    expect(await readFile(legacyPath, 'utf8')).toBe(modifiedTarget)

    await Promise.resolve(
      expect(
        handlers.preview(
          { sessionID: 'session', path: join(root, 'notes.txt'), server: 'alpha', changes: '{"pool":true}' },
          caller(),
        ),
      ).rejects.toThrow('JSON/JSONC'),
    )
    await Promise.resolve(
      expect(
        handlers.preview(
          { sessionID: 'session', path: nativePath, server: 'alpha', changes: '{"unknown":true}' },
          caller(),
        ),
      ).rejects.toThrow('Unknown'),
    )
    await Promise.resolve(
      expect(
        handlers.preview(
          { sessionID: 'session', path: nativePath, server: 'alpha', changes: '{"codemode":true}' },
          caller(),
        ),
      ).rejects.toThrow('already match'),
    )
  } finally {
    await cleanup()
    expect(disposed).toBe(true)
    await rm(root, { recursive: true, force: true })
  }
})

test('native MCP RPC refuses duplicate and ambiguous source definitions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-ambiguous-'))
  const file = join(root, 'opencode.json')
  const source =
    '{"mcp":{"exact":{"type":"local"},"servers":{"exact":{"type":"local"}},"dupe":{"type":"local","pool":true,"pool":false}}}'
  let handlers!: Handlers
  const context = {
    location: { directory: root },
    session: { get: async () => ({ location: { directory: root } }) },
    rpc: {
      register: async (_definition: unknown, value: Handlers) => {
        handlers = value

        return { dispose: async () => {} }
      },
    },
  } as unknown as Context
  const cleanup = await setupNativeMcpConfigServer(context)

  await writeFile(file, source)

  try {
    const entries = JSON.stringify([
      { path: file, servers: { exact: { type: 'local' }, dupe: { type: 'local', pool: true } } },
    ])
    const state = JSON.parse(await handlers.state({ sessionID: 'session', entries }, caller())) as {
      servers: { name: string; editable: boolean; reason?: string }[]
    }

    expect(state.servers.every((server) => !server.editable)).toBe(true)
    await Promise.resolve(
      expect(
        handlers.preview({ sessionID: 'session', path: file, server: 'exact', changes: '{"pool":true}' }, caller()),
      ).rejects.toThrow('ambiguous'),
    )
    await Promise.resolve(
      expect(
        handlers.preview({ sessionID: 'session', path: file, server: 'dupe', changes: '{"codemode":true}' }, caller()),
      ).rejects.toThrow('Duplicate'),
    )
  } finally {
    await cleanup()
    await rm(root, { recursive: true, force: true })
  }
})

test('native MCP RPC allows sessionless global reads and edits', async () => {
  expect(NativeMcpConfigRpc.methods.state.input.required).toEqual(['entries'])
  expect(NativeMcpConfigRpc.methods.preview.input.required).not.toContain('sessionID')
  expect(NativeMcpConfigRpc.methods.save.input.required).not.toContain('sessionID')

  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-sessionless-'))
  const file = join(root, 'opencode.json')
  const source = '{"mcp":{"servers":{"alpha":{"type":"local","disabled":true}}}}\n'
  let handlers!: Handlers
  const context = {
    location: { directory: root },
    session: {
      get: async () => {
        throw new Error('session lookup should not run without a sessionID')
      },
    },
    rpc: {
      register: async (_definition: unknown, value: Handlers) => {
        handlers = value

        return { dispose: async () => {} }
      },
    },
  } as unknown as Context
  const cleanup = await setupNativeMcpConfigServer(context)

  await writeFile(file, source)

  try {
    const entries = JSON.stringify([{ path: file, servers: { alpha: { type: 'local', disabled: true } } }])
    const state = JSON.parse(await handlers.state({ entries }, caller())) as {
      servers: { name: string; editable: boolean; fields: Record<string, unknown> }[]
    }

    expect(state.servers[0]).toMatchObject({ name: 'alpha', editable: true, fields: { disabled: true } })
    const preview = (await handlers.preview(
      { path: file, server: 'alpha', changes: JSON.stringify({ disabled: false }) },
      caller(),
    )) as { token: string }

    await handlers.save({ token: preview.token }, caller())
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      mcp: { servers: { alpha: { type: 'local', disabled: false } } },
    })
  } finally {
    await cleanup()
    await rm(root, { recursive: true, force: true })
  }
})

test('native MCP RPC rejects arbitrary external paths and cross-scope symlinks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-boundary-'))
  const outside = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-outside-'))
  const opencodeNamedParent = join(outside, 'opencode')
  const projectUnderOpencode = join(opencodeNamedParent, 'app')
  const secretFile = join(outside, 'other.json')
  const ancestorPackageJson = join(opencodeNamedParent, 'package.json')
  const linkInProject = join(root, 'opencode.json')
  const linkDirInProject = join(root, '.opencode')
  let handlers!: Handlers
  const location = { directory: root }
  const context = {
    location,
    session: { get: async () => ({ location }) },
    rpc: {
      register: async (_definition: unknown, value: Handlers) => {
        handlers = value

        return { dispose: async () => {} }
      },
    },
  } as unknown as Context
  const cleanup = await setupNativeMcpConfigServer(context)

  await mkdir(projectUnderOpencode, { recursive: true })
  await writeFile(secretFile, '{"mcp":{"servers":{"alpha":{"type":"local","disabled":true}}}}')
  await writeFile(join(outside, 'opencode.json'), '{"mcp":{"servers":{"alpha":{"type":"local","disabled":true}}}}')
  await writeFile(ancestorPackageJson, '{"mcp":{"servers":{"alpha":{"type":"local","disabled":true}}}}')
  await symlink(secretFile, linkInProject)
  await symlink(outside, linkDirInProject)

  try {
    await expect(
      handlers.preview({ path: secretFile, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('outside the allowed')
    await expect(
      handlers.preview({ path: linkInProject, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('cross-scope symlink')
    await expect(
      handlers.preview(
        { path: join(linkDirInProject, 'opencode.json'), server: 'alpha', changes: '{"disabled":false}' },
        caller(),
      ),
    ).rejects.toThrow('cross-scope symlink')

    // Arbitrary JSON files in an ancestor directory named "opencode" must not be treated as OpenCode config.
    location.directory = projectUnderOpencode
    await expect(
      handlers.preview(
        { sessionID: 'ses_ancestor', path: ancestorPackageJson, server: 'alpha', changes: '{"disabled":false}' },
        caller(),
      ),
    ).rejects.toThrow('outside the allowed')
  } finally {
    await cleanup()
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  }
})

test('native MCP RPC supports OPENCODE_CONFIG discovery, dotfiles global symlinks, Home symlinks and project-to-ancestor symlinks', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'mcp-deck-native-config-symlinks-'))
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    OPENCODE_CONFIG_DIR: process.env.OPENCODE_CONFIG_DIR,
  }
  const home = join(sandbox, 'home')
  const configHome = join(home, '.config')
  const globalDir = join(configHome, 'opencode')
  const dotfiles = join(sandbox, 'dotfiles')
  const dotfilesOpencode = join(dotfiles, 'opencode')
  const externalConfigDir = join(sandbox, 'custom-config')
  const externalOpencodeConfig = join(externalConfigDir, 'opencode.json')
  const externalOtherJson = join(externalConfigDir, 'other.json')
  const repo = join(sandbox, 'repo')
  const nestedApp = join(repo, 'packages', 'app')
  const repoAncestorConfig = join(repo, 'opencode.json')
  const repoAncestorOther = join(repo, 'other.json')
  const appSymlinkToAncestor = join(nestedApp, 'opencode.json')
  const appSymlinkToOther = join(nestedApp, 'bad-ancestor.json')
  const appSymlinkToGlobal = join(nestedApp, 'global-link.json')
  const dotfilesGlobalTarget = join(dotfilesOpencode, 'opencode.json')
  const globalSymlink = join(globalDir, 'opencode.json')
  const globalBadSymlink = join(globalDir, 'evil.json')
  const sample = '{"mcp":{"servers":{"alpha":{"type":"local","disabled":true}}}}\n'

  await Promise.all([
    mkdir(globalDir, { recursive: true }),
    mkdir(dotfilesOpencode, { recursive: true }),
    mkdir(externalConfigDir, { recursive: true }),
    mkdir(nestedApp, { recursive: true }),
  ])
  await Promise.all([
    writeFile(dotfilesGlobalTarget, sample),
    writeFile(externalOpencodeConfig, sample),
    writeFile(externalOtherJson, sample),
    writeFile(repoAncestorConfig, sample),
    writeFile(repoAncestorOther, sample),
  ])
  await Promise.all([
    symlink(dotfilesGlobalTarget, globalSymlink),
    symlink(externalOtherJson, globalBadSymlink),
    symlink(repoAncestorConfig, appSymlinkToAncestor),
    symlink(repoAncestorOther, appSymlinkToOther),
    symlink(globalSymlink, appSymlinkToGlobal),
  ])

  process.env.HOME = home
  process.env.XDG_CONFIG_HOME = configHome
  delete process.env.OPENCODE_CONFIG_DIR

  let handlers!: Handlers
  const location = { directory: nestedApp }
  const context = {
    location,
    session: { get: async () => ({ location }) },
    rpc: {
      register: async (_definition: unknown, value: Handlers) => {
        handlers = value

        return { dispose: async () => {} }
      },
    },
  } as unknown as Context
  const cleanup = await setupNativeMcpConfigServer(context)

  try {
    // 1. External OPENCODE_CONFIG path is rejected before state discovery, allowed once discovered by state.
    await expect(
      handlers.preview({ path: externalOpencodeConfig, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('outside the allowed')

    const discoveredState = JSON.parse(
      await handlers.state(
        {
          entries: JSON.stringify([
            { path: externalOpencodeConfig, servers: { alpha: { type: 'local', disabled: true } } },
            { path: externalOtherJson, servers: { beta: { type: 'local', disabled: true } } },
          ]),
        },
        caller(),
      ),
    ) as { servers: { name: string; editable: boolean; scope?: string; reason?: string }[] }

    expect(discoveredState.servers.find((item) => item.name === 'alpha')).toMatchObject({
      editable: true,
      scope: 'shared',
    })
    expect(discoveredState.servers.find((item) => item.name === 'beta')).toMatchObject({
      editable: false,
    })

    const externalPreview = (await handlers.preview(
      { path: externalOpencodeConfig, server: 'alpha', changes: '{"disabled":false}' },
      caller(),
    )) as { token: string }

    await handlers.save({ token: externalPreview.token }, caller())
    expect(JSON.parse(await readFile(externalOpencodeConfig, 'utf8')).mcp.servers.alpha.disabled).toBe(false)

    // Non-OpenCode external files remain rejected even after appearing in state.
    await expect(
      handlers.preview({ path: externalOtherJson, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('outside the allowed')

    // 2. Dotfiles-symlinked global config works directly in preview, save and state (scope: global), while arbitrary global symlinks are rejected.
    const globalPreview = (await handlers.preview(
      { path: globalSymlink, server: 'alpha', changes: '{"disabled":false}' },
      caller(),
    )) as { token: string }

    await handlers.save({ token: globalPreview.token }, caller())
    expect(JSON.parse(await readFile(dotfilesGlobalTarget, 'utf8')).mcp.servers.alpha.disabled).toBe(false)

    const globalState = JSON.parse(
      await handlers.state(
        { entries: JSON.stringify([{ path: globalSymlink, servers: { alpha: { type: 'local', disabled: false } } }]) },
        caller(),
      ),
    ) as { servers: { name: string; editable: boolean; scope?: string }[] }

    expect(globalState.servers[0]).toMatchObject({ editable: true, scope: 'global' })

    await expect(
      handlers.preview({ path: globalBadSymlink, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('cross-scope symlink')

    // 3. Project-to-ancestor opencode.json symlink works, while project symlinks to non-OpenCode ancestor or global config are rejected.
    const ancestorState = JSON.parse(
      await handlers.state(
        {
          entries: JSON.stringify([
            { path: appSymlinkToAncestor, servers: { alpha: { type: 'local', disabled: true } } },
            { path: appSymlinkToGlobal, servers: { cross: { type: 'local', disabled: true } } },
          ]),
        },
        caller(),
      ),
    ) as { servers: { name: string; editable: boolean; scope?: string; reason?: string }[] }

    expect(ancestorState.servers.find((item) => item.name === 'alpha')).toMatchObject({
      editable: true,
      scope: 'shared',
    })
    expect(ancestorState.servers.find((item) => item.name === 'cross')).toMatchObject({
      editable: false,
      reason: 'This configuration source cannot be edited through a cross-scope symlink.',
    })

    const ancestorPreview = (await handlers.preview(
      { path: appSymlinkToAncestor, server: 'alpha', changes: '{"disabled":false}' },
      caller(),
    )) as { token: string }

    await handlers.save({ token: ancestorPreview.token }, caller())
    expect(JSON.parse(await readFile(repoAncestorConfig, 'utf8')).mcp.servers.alpha.disabled).toBe(false)

    await expect(
      handlers.preview({ path: appSymlinkToOther, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('cross-scope symlink')
    await expect(
      handlers.preview({ path: appSymlinkToGlobal, server: 'alpha', changes: '{"disabled":false}' }, caller()),
    ).rejects.toThrow('cross-scope symlink')

    // 4. Desktop Home (hostDirectory === $HOME) editing symlinked ~/.config/opencode is allowed as global scope.
    await rm(globalDir, { recursive: true, force: true })
    await symlink(dotfilesOpencode, globalDir)
    location.directory = home

    const homeGlobalState = JSON.parse(
      await handlers.state(
        { entries: JSON.stringify([{ path: globalSymlink, servers: { alpha: { type: 'local', disabled: false } } }]) },
        caller(),
      ),
    ) as { servers: { name: string; editable: boolean; scope?: string }[] }

    expect(homeGlobalState.servers[0]).toMatchObject({ editable: true, scope: 'global' })

    const homeGlobalPreview = (await handlers.preview(
      { path: globalSymlink, server: 'alpha', changes: '{"disabled":true}' },
      caller(),
    )) as { token: string }

    await handlers.save({ token: homeGlobalPreview.token }, caller())
    expect(JSON.parse(await readFile(dotfilesGlobalTarget, 'utf8')).mcp.servers.alpha.disabled).toBe(true)
  } finally {
    await cleanup()

    if (previous.HOME === undefined) delete process.env.HOME
    else process.env.HOME = previous.HOME

    if (previous.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = previous.XDG_CONFIG_HOME

    if (previous.OPENCODE_CONFIG_DIR === undefined) delete process.env.OPENCODE_CONFIG_DIR
    else process.env.OPENCODE_CONFIG_DIR = previous.OPENCODE_CONFIG_DIR

    await rm(sandbox, { recursive: true, force: true })
  }
})
