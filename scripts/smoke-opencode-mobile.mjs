import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

// oxlint-disable-next-line import-x-js/extensions -- Node executes this script directly.
import { smokeHostVersion } from './host-versions.mjs'
// oxlint-disable-next-line import-x-js/extensions -- Node executes this script directly.
import { removeSmokeSession } from './smoke-session.mjs'

const root = process.cwd()
const requestedVariant = process.env.MCP_DECK_VARIANT
const variants = requestedVariant ? [requestedVariant] : ['full', 'no-gui']

for (const variant of variants) assert.ok(['full', 'no-gui'].includes(variant))

const endpoint = process.env.MCP_DECK_HOST_ENDPOINT ?? 'latest'
const hostVersion = smokeHostVersion('v2', endpoint)
const isWindows = process.platform === 'win32'
const windowsTar = join(process.env.SystemRoot ?? String.raw`C:\Windows`, 'System32', 'tar.exe')
const tarBin = isWindows && existsSync(windowsTar) ? windowsTar : 'tar'
// oxlint-disable-next-line sonarjs/publicly-writable-directories -- mkdtemp creates an isolated temporary smoke directory.
const tempRoot = process.env.TMPDIR ?? tmpdir()
const rawArtifacts = await mkdtemp(join(tempRoot, 'mcp-deck-mobile-smoke-'))
const artifacts = await realpath(rawArtifacts)
const keepArtifacts = process.env.MCP_DECK_SMOKE_KEEP_ARTIFACTS === '1'
const mcpFixture = join(root, 'scripts', 'smoke-mcp-server.mjs')
const requireBrowser = process.env.MCP_DECK_REQUIRE_BROWSER === '1' || process.env.CI === 'true'

function parseVersion(output) {
  const token = (output ?? '').trim().split(/\s+/u).at(-1) ?? ''
  const value = token.startsWith('v') ? token.slice(1) : token

  return /^\d+\.\d+\.\d+$/u.test(value) ? value : undefined
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: options.timeout ?? 300_000,
    shell: options.shell ?? (isWindows && (command === 'npm' || command.endsWith('.cmd'))),
    ...options,
  })

  if (result.error) throw result.error

  if (result.status !== 0)
    throw new Error(`${command} exited ${result.status}\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)

  return result.stdout ?? ''
}

function findOnPath(name) {
  const result = spawnSync(isWindows ? 'where' : 'sh', isWindows ? [name] : ['-c', `command -v ${name} || true`], {
    encoding: 'utf8',
  })

  if (result.status !== 0) return ''

  return (
    (result.stdout ?? '')
      .split(/\r?\n/u)
      .find((line) => line.trim())
      ?.trim() ?? ''
  )
}

function resolveBunInvocation() {
  const bunPath = findOnPath('bun')

  if (bunPath) return { command: bunPath, prefixArgs: [], env: {} }

  const opencodePath = findOnPath('opencode')

  if (opencodePath) return { command: opencodePath, prefixArgs: [], env: { BUN_BE_BUN: '1' } }

  throw new Error('Could not resolve bun executable for packing smoke archives')
}

async function resolveBinary() {
  const candidates = [
    process.env.OPENCODE_V2_SMOKE_BIN,
    isWindows ? undefined : '/opt/homebrew/opt/opencode-v2/bin/opencode',
    findOnPath('opencode2'),
    findOnPath('opencode'),
  ].filter(Boolean)

  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['--version'], {
      encoding: 'utf8',
      shell: isWindows && candidate.toLowerCase().endsWith('.cmd'),
    })

    if (result.status === 0 && parseVersion(result.stdout) === hostVersion) return candidate
  }

  const prefix = join(artifacts, 'opencode-cli')

  run('npm', [
    'install',
    '--prefix',
    prefix,
    '--no-package-lock',
    '--no-save',
    '--silent',
    `@opencode/cli@${hostVersion}`,
  ])

  const scopeDir = join(prefix, 'node_modules', '@opencode')
  const binName = isWindows ? 'opencode.exe' : 'opencode'

  if (existsSync(scopeDir)) {
    for (const entry of readdirSync(scopeDir)) {
      if (!entry.startsWith('cli-')) continue

      const candidate = join(scopeDir, entry, 'bin', binName)

      if (existsSync(candidate)) {
        const check = spawnSync(candidate, ['--version'], { encoding: 'utf8' })

        if (check.status === 0 && parseVersion(check.stdout) === hostVersion) return candidate
      }
    }
  }

  return join(prefix, 'node_modules', '.bin', isWindows ? 'opencode2.cmd' : 'opencode2')
}

function resolveBrowserBinary() {
  const explicit = process.env.MCP_DECK_BROWSER_BIN

  if (explicit && existsSync(explicit)) return explicit

  const pathNames = isWindows
    ? ['chrome.exe', 'msedge.exe']
    : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']

  for (const name of pathNames) {
    const found = findOnPath(name)

    if (found && existsSync(found)) return found
  }

  let knownPaths

  if (process.platform === 'darwin') {
    knownPaths = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ]
  } else if (isWindows) {
    knownPaths = [
      String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`,
      String.raw`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
      String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
      String.raw`C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
    ]
  } else {
    knownPaths = [
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe',
      '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ]
  }

  return knownPaths.find((candidate) => existsSync(candidate))
}

function extractToolPayload(responseJson) {
  const payload = responseJson?.data ?? responseJson
  const textContent = payload?.content?.find((item) => item?.type === 'text' && typeof item.text === 'string')?.text
  let structured = payload?.structuredContent

  if (!structured && typeof textContent === 'string') {
    try {
      structured = JSON.parse(textContent)
    } catch {
      structured = undefined
    }
  }

  return {
    raw: payload,
    isError: payload?.isError === true,
    text: textContent ?? '',
    structured,
  }
}

async function runBrowserPanelE2E({ browserBin, panelHtml, callAppTool, getMcpStatus }) {
  // Serve a real host page that mounts the ACTUAL ui://deck/panel.html inside an iframe
  // and bridges MCP Apps postMessage calls directly to the real OpenCode server.
  let failNextInventory = false
  const hostServer = createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')

    if (reqUrl.pathname === '/panel.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(panelHtml)

      return
    }

    if (reqUrl.pathname === '/bridge/call' && req.method === 'POST') {
      const chunks = await Array.fromAsync(req)
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))

      if (body.name === 'inventory' && failNextInventory) {
        failNextInventory = false
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ isError: true, content: [{ type: 'text', text: 'transient host timeout' }] }))

        return
      }

      const result = await callAppTool(body.name, body.arguments ?? {})

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result.raw))

      return
    }

    if (reqUrl.pathname === '/bridge/inject-transient-error' && req.method === 'POST') {
      failNextInventory = true
      res.writeHead(204)
      res.end()

      return
    }

    if (reqUrl.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html>
<html>
<body>
<iframe id="deck" src="/panel.html" style="width:420px;height:600px;border:0"></iframe>
<script>
const frame = document.getElementById('deck');
window.addEventListener('message', async (event) => {
  const packet = event.data;
  if (!packet || packet.jsonrpc !== '2.0') return;
  if (packet.method === 'ui/initialize') {
    frame.contentWindow.postMessage({
      jsonrpc: '2.0',
      id: packet.id,
      result: {
        hostContext: { locale: 'zh-CN', platform: 'mobile', containerDimensions: { maxHeight: 480 } },
        hostCapabilities: { serverTools: {} },
      },
    }, '*');
    return;
  }
  if (packet.method === 'tools/call') {
    try {
      const response = await fetch('/bridge/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(packet.params),
      });
      const result = await response.json();
      frame.contentWindow.postMessage({ jsonrpc: '2.0', id: packet.id, result }, '*');
    } catch (err) {
      frame.contentWindow.postMessage({ jsonrpc: '2.0', id: packet.id, error: { code: -32000, message: String(err) } }, '*');
    }
  }
});
</script>
</body>
</html>`)

      return
    }

    res.writeHead(404)
    res.end()
  })

  await new Promise((resolve) => hostServer.listen(0, '127.0.0.1', resolve))
  const hostPort = hostServer.address().port
  const userDataDir = await mkdtemp(join(artifacts, 'chrome-profile-'))
  const isWinExeOnWsl = process.platform === 'linux' && browserBin.toLowerCase().endsWith('.exe')
  const profileArg = isWinExeOnWsl ? undefined : `--user-data-dir=${userDataDir}`
  const chromeArgs = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    ...(profileArg ? [profileArg] : []),
    `http://127.0.0.1:${hostPort}/`,
  ]
  const browser = spawn(browserBin, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] })
  let browserStderr = ''

  try {
    const wsUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Headless browser did not expose DevTools WebSocket\n${browserStderr}`)),
        20_000,
      )
      const onData = (chunk) => {
        browserStderr += chunk.toString()
        const match = /DevTools listening on (ws:\/\/[^\s]+)/u.exec(browserStderr)

        if (match) {
          clearTimeout(timer)
          resolve(match[1])
        }
      }

      browser.stderr.on('data', onData)
      browser.stdout.on('data', onData)
      browser.once('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`Headless browser exited ${code}\n${browserStderr}`))
      })
    })

    // Discover the page target via DevTools JSON endpoint.
    const debugOrigin = new URL(wsUrl).origin.replace(/^ws:/u, 'http:')
    let pageWs

    for (let attempt = 0; attempt < 30; attempt++) {
      const listResponse = await fetch(`${debugOrigin}/json/list`)
      const targets = await listResponse.json()
      const page = targets.find((item) => item.type === 'page' && item.url.includes(`127.0.0.1:${hostPort}`))

      if (page?.webSocketDebuggerUrl) {
        pageWs = page.webSocketDebuggerUrl
        break
      }

      await new Promise((resolve) => setTimeout(resolve, 150))
    }
    assert.ok(pageWs, 'Could not attach to Chromium page target')

    const ws = new WebSocket(pageWs)

    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })

    let seq = 0
    const pending = new Map()

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))

      if (msg.id && pending.has(msg.id)) {
        const entry = pending.get(msg.id)

        pending.delete(msg.id)

        if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)))
        else entry.resolve(msg.result)
      }
    })
    const cdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++seq

        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })

    const evalInPage = async (expression) => {
      const result = await cdp('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      })

      if (result.exceptionDetails) {
        throw new Error(`Browser eval exception: ${JSON.stringify(result.exceptionDetails)}`)
      }

      return result.result?.value
    }

    const waitUntil = async (expression, description, timeoutMs = 15_000) => {
      const deadline = Date.now() + timeoutMs
      let last

      while (Date.now() < deadline) {
        last = await evalInPage(expression)

        if (last) return last

        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      throw new Error(`Timed out waiting for browser condition: ${description} (last=${JSON.stringify(last)})`)
    }

    try {
      // 1. Wait for iframe panel to initialize and render real 'docs' switch (and no #done button, no 'deck').
      const initialState = await waitUntil(
        `(() => {
          const doc = document.getElementById('deck')?.contentDocument;
          if (!doc) return false;
          const sw = [...doc.querySelectorAll('[role="switch"]')];
          const docs = sw.find((el) => (el.getAttribute('aria-label') || el.closest('[data-row]')?.textContent || '').includes('docs'));
          if (!docs) return false;
          return {
            hasDoneButton: Boolean(doc.getElementById('done')),
            hasDeckLeak: sw.some((el) => (el.getAttribute('aria-label') || '') === 'deck'),
            docsChecked: docs.getAttribute('aria-checked'),
          };
        })()`,
        'panel.html rendered docs switch from real OpenCode server',
      )

      assert.equal(initialState.hasDoneButton, false, 'panel.html must not contain a #done ("完成") button')
      assert.equal(initialState.hasDeckLeak, false, 'panel.html must hide internal deck transport')
      assert.equal(initialState.docsChecked, 'true', 'docs switch should initially be enabled')

      for (const [theme, locale, width, color] of [
        ['dark', 'zh-CN', 340, 'rgb(25, 25, 25)'],
        ['light', 'en', 420, 'rgb(255, 255, 255)'],
      ]) {
        const params = {
          theme,
          locale,
          styles: { variables: theme === 'dark' ? { '--color-background-primary': '#191919' } : {} },
        }

        await evalInPage(`(() => {
          const frame=document.getElementById('deck');
          frame.style.width='${width}px';
          frame.contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/host-context-changed',params:${JSON.stringify(params)}},'*')
        })()`)
        await waitUntil(
          `(() => {
          const doc=document.getElementById('deck').contentDocument;
          return [doc.documentElement,doc.body].every(node=>getComputedStyle(node).backgroundColor==='${color}')
        })()`,
          `host background (${theme})`,
        )

        if (keepArtifacts) {
          const shot = await cdp('Page.captureScreenshot', {
            format: 'png',
            clip: { x: 8, y: 8, width, height: 240, scale: 1 },
          })

          await writeFile(join(artifacts, `panel-${theme}.png`), Buffer.from(shot.data, 'base64'))
        }
      }

      // 2. Test live search filtering (immediate results on input, no button click required).
      await evalInPage(`(() => {
        const doc = document.getElementById('deck').contentDocument;
        const input = doc.getElementById('search');
        input.value = 'nonexistent-query-xyz';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`)
      await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          return doc.querySelectorAll('[role="switch"]').length === 0;
        })()`,
        'live search immediately filtered out non-matching rows',
      )
      await evalInPage(`(() => {
        const doc = document.getElementById('deck').contentDocument;
        const input = doc.getElementById('search');
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`)
      await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          return doc.querySelectorAll('[role="switch"]').length > 0;
        })()`,
        'clearing live search restored docs row immediately',
      )

      // 3. Click real 'docs' switch -> verify real OpenCode MCP status becomes disabled, then toggle back ON.
      await evalInPage(`(() => {
        const doc = document.getElementById('deck').contentDocument;
        const sw = [...doc.querySelectorAll('[role="switch"]')].find((el) =>
          (el.getAttribute('aria-label') || el.closest('[data-row]')?.textContent || '').includes('docs'),
        );
        sw.click();
      })()`)
      await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          const sw = [...doc.querySelectorAll('[role="switch"]')].find((el) =>
            (el.getAttribute('aria-label') || el.closest('[data-row]')?.textContent || '').includes('docs'),
          );
          return sw && sw.getAttribute('aria-checked') === 'false' && !sw.disabled;
        })()`,
        'clicking docs switch transitioned switch to disabled via real OpenCode',
      )
      assert.equal(await getMcpStatus('docs'), 'disabled', 'Real OpenCode /api/mcp must reflect disabled docs')

      await evalInPage(`(() => {
        const doc = document.getElementById('deck').contentDocument;
        const sw = [...doc.querySelectorAll('[role="switch"]')].find((el) =>
          (el.getAttribute('aria-label') || el.closest('[data-row]')?.textContent || '').includes('docs'),
        );
        sw.click();
      })()`)
      await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          const sw = [...doc.querySelectorAll('[role="switch"]')].find((el) =>
            (el.getAttribute('aria-label') || el.closest('[data-row]')?.textContent || '').includes('docs'),
          );
          return sw && sw.getAttribute('aria-checked') === 'true' && !sw.disabled;
        })()`,
        'clicking docs switch re-enabled docs via real OpenCode',
      )
      assert.equal(await getMcpStatus('docs'), 'connected', 'Real OpenCode /api/mcp must reflect reconnected docs')

      // 4. Inject 1 transient inventory error -> click refresh (#load) -> verify visible auto-retry banner & recovery!
      await fetch(`http://127.0.0.1:${hostPort}/bridge/inject-transient-error`, { method: 'POST' })
      await evalInPage(`(() => {
        const doc = document.getElementById('deck').contentDocument;
        doc.getElementById('load').click();
      })()`)
      const sawRetry = await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          const msg = doc.getElementById('message');
          return msg && (msg.dataset.key === 'retrying' || /自动重试|Retrying/u.test(msg.textContent || ''));
        })()`,
        'visible auto-retry banner appeared after transient inventory error',
      )

      assert.ok(sawRetry)
      await waitUntil(
        `(() => {
          const doc = document.getElementById('deck').contentDocument;
          const banner = doc.getElementById('banner');
          return banner && banner.dataset.active !== 'true' && doc.querySelectorAll('[role="switch"]').length > 0;
        })()`,
        'panel recovered automatically after visible jittered retry',
      )
    } finally {
      ws.close()
    }
  } finally {
    if (!browser.killed) {
      browser.kill('SIGTERM')
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          browser.kill('SIGKILL')
          resolve()
        }, 3000)

        browser.once('close', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }

    hostServer.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
}

async function runVariant(variant, binary, archive) {
  const baseDir = join(artifacts, `mobile-${variant}`)
  const installed = join(baseDir, 'plugin')
  const workspace = join(baseDir, 'workspace')

  for (const directory of [
    'plugin',
    'bin',
    'cache',
    'config/opencode',
    'data',
    'home',
    'state/opencode',
    join('workspace', '.opencode'),
  ]) {
    await mkdir(join(baseDir, directory), { recursive: true })
  }

  run(tarBin, ['-xzf', archive, '-C', installed, '--strip-components=1'])

  const password = randomBytes(24).toString('base64url')
  const credentials = Buffer.from(`opencode:${password}`).toString('base64')
  const authorization = `Basic ${credentials}`
  const headers = { authorization, 'content-type': 'application/json' }

  await writeFile(
    join(baseDir, 'config', 'opencode', 'opencode.json'),
    `${JSON.stringify(
      {
        $schema: 'https://opencode.ai/config.json',
        plugins: [installed],
        permission: 'allow',
        policies: [{ action: 'provider.use', resource: '*', effect: 'deny' }],
        experimental: { mcp_apps: true },
        mcp: {
          servers: {
            docs: {
              type: 'local',
              command: [process.execPath, mcpFixture],
            },
          },
        },
      },
      null,
      2,
    )}\n`,
  )
  await writeFile(join(baseDir, 'config', 'opencode', 'service.json'), `${JSON.stringify({ password }, null, 2)}\n`)

  const env = {
    ...process.env,
    HOME: join(baseDir, 'home'),
    USERPROFILE: join(baseDir, 'home'),
    XDG_CACHE_HOME: join(baseDir, 'cache'),
    XDG_CONFIG_HOME: join(baseDir, 'config'),
    XDG_DATA_HOME: join(baseDir, 'data'),
    XDG_STATE_HOME: join(baseDir, 'state'),
    OPENCODE_CONFIG_DIR: join(baseDir, 'config', 'opencode'),
    OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_LSP_DOWNLOAD: 'true',
    OPENCODE_DISABLE_MODELS_FETCH: 'true',
    OPENCODE_PASSWORD: password,
    OPENCODE_SERVER_PASSWORD: password,
    NO_PROXY: '127.0.0.1,localhost',
    no_proxy: '127.0.0.1,localhost',
    NO_COLOR: '1',
  }

  for (const key of [
    'OPENCODE_CONFIG',
    'OPENCODE_CONFIG_CONTENT',
    'OPENCODE_TUI_CONFIG',
    'OPENCODE_TUI_CONFIG_CONTENT',
    'OPENCODE_CLI_CONFIG',
  ])
    delete env[key]

  const child = spawn(
    binary,
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0', '--print-logs', '--log-level', 'warn'],
    {
      cwd: workspace,
      env,
      shell: isWindows && binary.toLowerCase().endsWith('.cmd'),
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  )
  let stderr = ''

  child.stderr.on('data', (data) => {
    stderr += data.toString()
  })
  const lines = createInterface({ input: child.stdout })
  let cleanupSession

  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`OpenCode ${hostVersion} did not start\n${stderr}`)), 25_000)

      lines.on('line', (line) => {
        try {
          const value = JSON.parse(line)

          if (value.url) {
            clearTimeout(timer)
            resolve(value.url)
          }
        } catch {
          // Ignore non-JSON log lines.
        }
      })
      child.once('close', (code) => {
        clearTimeout(timer)
        reject(new Error(`OpenCode ${hostVersion} exited ${code}\n${stderr}`))
      })
    })

    // Register the real loopback service state matching OpenCode's background service metadata,
    // so MCP Deck's localApi verifies pid + loopback url + password and enables writable switching.
    await writeFile(
      join(baseDir, 'state', 'opencode', 'service.json'),
      `${JSON.stringify({ pid: child.pid, url, password, version: hostVersion }, null, 2)}\n`,
    )

    const api = async (method, path, body, directory = workspace) => {
      const target = new URL(path, url)

      if (directory) target.searchParams.set('location[directory]', directory)

      const response = await fetch(target, {
        method,
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
      const text = await response.text()
      let json

      try {
        json = text ? JSON.parse(text) : undefined
      } catch {
        json = undefined
      }

      return { ok: response.ok, status: response.status, text, json }
    }

    const getMcpStatus = async (name) => {
      const res = await api('GET', '/api/mcp')

      assert.equal(res.status, 200)

      return (res.json?.data ?? []).find((item) => item.name === name)?.status?.status
    }

    // 1. Wait for BOTH real stdio 'docs' AND eager 'deck' MCP servers to connect on Location boot.
    for (let attempt = 0; attempt < 40; attempt++) {
      const res = await api('GET', '/api/mcp')
      const items = res.json?.data ?? []
      const hasDocs = items.some((item) => item.name === 'docs' && item.status?.status === 'connected')
      const hasDeck = items.some((item) => item.name === 'deck' && item.status?.status === 'connected')

      if (hasDocs && hasDeck) break

      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    assert.equal(await getMcpStatus('docs'), 'connected', `Real 'docs' MCP did not connect\n${stderr}`)
    assert.equal(await getMcpStatus('deck'), 'connected', `Eager 'deck' MCP App transport did not connect\n${stderr}`)

    // 2. Verify /deck slash command registered.
    const commandsRes = await api('GET', '/api/command')

    assert.equal(commandsRes.status, 200)
    assert.ok(
      (commandsRes.json?.data ?? commandsRes.json ?? []).some((item) => item.name === 'deck'),
      `Missing /deck command: ${commandsRes.text}`,
    )

    // 3. Create real session & fetch ui://deck/panel.html through OpenCode's real MCP App resource endpoint.
    const sessionRes = await api('POST', '/api/session', { title: `Mobile MCP App smoke (${variant})` })

    assert.ok(sessionRes.ok, `Session create failed: ${sessionRes.status} ${sessionRes.text}`)
    const sessionID = sessionRes.json?.data?.id ?? sessionRes.json?.id

    assert.ok(sessionID)
    cleanupSession = () => removeSmokeSession(api, sessionID)

    const resourceRes = await api('POST', '/api/experimental/mcp/deck/app/resource', {
      sessionID,
      uri: 'ui://deck/panel.html',
    })

    assert.equal(resourceRes.status, 200, `app/resource failed: ${resourceRes.status} ${resourceRes.text}`)
    const contents = resourceRes.json?.data?.contents ?? resourceRes.json?.contents ?? []
    const panelHtml = contents.find((item) => typeof item?.text === 'string')?.text ?? ''

    assert.ok(panelHtml.includes('<!doctype html>'), 'Fetched ui://deck/panel.html is not valid HTML')
    assert.ok(!panelHtml.includes('id="done"'), 'Fetched panel.html must not contain #done button')

    const callAppTool = async (name, args = {}) => {
      const res = await api('POST', '/api/experimental/mcp/deck/app/call', {
        sessionID,
        name,
        arguments: args,
      })

      assert.equal(res.status, 200, `app/call(${name}) failed: ${res.status} ${res.text}`)

      return extractToolPayload(res.json)
    }

    // 4. 3x concurrent same-session inventory reads: in-order completions succeed cleanly,
    // any reversed out-of-order completion fails closed with 'Refresh required.' and recovers on retry.
    const concurrentReads = await Promise.all([
      callAppTool('inventory'),
      callAppTool('inventory'),
      callAppTool('inventory'),
    ])
    let immediateSuccesses = 0

    for (const [index, read] of concurrentReads.entries()) {
      if (read.isError) {
        assert.equal(
          read.text,
          'Refresh required.',
          `Concurrent inventory #${index + 1} failed with unexpected error: ${read.text}`,
        )
        const retried = await callAppTool('inventory')

        assert.equal(retried.isError, false, `Concurrent inventory #${index + 1} retry failed: ${retried.text}`)
        continue
      }

      immediateSuccesses++
      assert.ok(read.structured?.token, `Concurrent inventory #${index + 1} missing review token`)
      assert.ok(!read.structured?.readOnly, `Expected writable inventory: ${JSON.stringify(read.structured)}`)
      const allServers = JSON.stringify(read.structured)

      assert.ok(allServers.includes('"docs"'), `Inventory missing real 'docs' server: ${allServers}`)
      assert.ok(!allServers.includes('"name":"deck"'), `Inventory leaked internal 'deck' transport: ${allServers}`)
    }
    assert.ok(immediateSuccesses >= 1, 'Expected at least one concurrent inventory read to succeed immediately')

    // 5. Real write via deck_change: disconnect 'docs', verify /api/mcp & preferences.json, reject stale token, reconnect 'docs'.
    const freshInv = await callAppTool('inventory')
    const staleToken = freshInv.structured.token
    const disableRes = await callAppTool('change', {
      token: staleToken,
      name: 'docs',
      action: 'disconnect',
    })

    assert.equal(disableRes.isError, false, `deck_change(disconnect) failed: ${disableRes.text}`)
    assert.equal(await getMcpStatus('docs'), 'disabled', 'Real /api/mcp did not disconnect docs')

    const prefsAfterDisable = JSON.parse(
      await readFile(join(baseDir, 'state', 'opencode', 'opencode-mcp-deck', 'preferences.json'), 'utf8'),
    )
    const persistedJson = JSON.stringify(prefsAfterDisable)

    assert.ok(
      persistedJson.includes('"docs":"disabled"'),
      `preferences.json did not persist disabled docs: ${persistedJson}`,
    )

    // Replay consumed token: MUST fail closed without changing 'docs'.
    const staleRes = await callAppTool('change', {
      token: staleToken,
      name: 'docs',
      action: 'connect',
    })

    assert.equal(staleRes.isError, true, 'Consumed review token must fail closed')
    assert.equal(await getMcpStatus('docs'), 'disabled', 'Stale token must not mutate docs')

    // Re-enable 'docs' with a fresh review token.
    const nextInv = await callAppTool('inventory')
    const enableRes = await callAppTool('change', {
      token: nextInv.structured.token,
      name: 'docs',
      action: 'connect',
    })

    assert.equal(enableRes.isError, false, `deck_change(connect) failed: ${enableRes.text}`)
    assert.equal(await getMcpStatus('docs'), 'connected', 'Real /api/mcp did not reconnect docs')

    // 6. Simulate hourly idle Location eviction and confirm historical /deck card still renders with zero 404!
    const evictRes = await api('DELETE', '/api/debug/location')

    if (evictRes.ok) {
      let recoveredHtml = ''

      for (let attempt = 0; attempt < 25; attempt++) {
        const afterEvict = await api('POST', '/api/experimental/mcp/deck/app/resource', {
          sessionID,
          uri: 'ui://deck/panel.html',
        })

        if (afterEvict.status === 200) {
          const list = afterEvict.json?.data?.contents ?? afterEvict.json?.contents ?? []

          recoveredHtml = list.find((item) => typeof item?.text === 'string')?.text ?? ''
          break
        }

        await new Promise((resolve) => setTimeout(resolve, 250))
      }
      assert.ok(
        recoveredHtml.includes('<!doctype html>'),
        'Historical /deck panel failed to recover after Location eviction (404 regression)',
      )
      const invAfterEvict = await callAppTool('inventory')

      assert.equal(invAfterEvict.isError, false, `Inventory after Location eviction failed: ${invAfterEvict.text}`)
    }

    // 7. Run real headless Chromium browser E2E for the full variant (live search, toggle, visible auto-retry).
    if (variant === 'full') {
      const browserBin = resolveBrowserBinary()

      if (browserBin) {
        await runBrowserPanelE2E({ browserBin, panelHtml, callAppTool, getMcpStatus })
        console.log(`Real Chromium MCP App E2E passed (${browserBin})`)
      } else if (requireBrowser) {
        throw new Error('No headless Chromium/Chrome/Edge binary found in CI environment')
      } else {
        console.log('Skipping headless browser check (no local Chromium/Chrome/Edge binary found)')
      }
    }

    console.log(
      `Mobile MCP App E2E smoke passed (host=${hostVersion}, variant=${variant}, real /deck resource + concurrent inventory + live switch + eviction recovery)`,
    )
  } finally {
    try {
      await cleanupSession?.()
    } finally {
      lines.close()

      if (!child.killed) {
        child.kill('SIGTERM')
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            child.kill('SIGKILL')
            resolve()
          }, 3000)

          child.once('close', () => {
            clearTimeout(timer)
            resolve()
          })
        })
      }
    }
  }
}

let failed = false

try {
  const archives = join(artifacts, 'archives')
  const bunInvocation = resolveBunInvocation()
  const filenames = run(bunInvocation.command, [...bunInvocation.prefixArgs, 'scripts/release/pack.ts', archives], {
    env: { ...process.env, ...bunInvocation.env },
  })
    .trim()
    .split(/\s+/u)

  assert.equal(filenames.length, 2)
  const byVariant = {
    full: join(archives, filenames[0]),
    'no-gui': join(archives, filenames[1]),
  }
  const binary = await resolveBinary()
  const version = parseVersion(
    spawnSync(binary, ['--version'], {
      encoding: 'utf8',
      shell: isWindows && binary.toLowerCase().endsWith('.cmd'),
    }).stdout,
  )

  assert.equal(version, hostVersion, 'Resolved OpenCode V2 executable has the wrong version')

  for (const variant of variants) {
    await runVariant(variant, binary, byVariant[variant])
  }
} catch (error) {
  failed = true
  console.error(`MCP Deck Mobile MCP App smoke failed; artifacts: ${artifacts}`)
  throw error
} finally {
  if (!keepArtifacts && !failed) await rm(artifacts, { recursive: true, force: true })
}
