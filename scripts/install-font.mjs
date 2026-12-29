#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, mkdir, rename, stat, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'

const filename = 'OpenCodeMCPDeckCorners.ttf'
const execute = promisify(execFile)
const { values } = parseArgs({
  options: {
    help: { type: 'boolean', short: 'h' },
    directory: { type: 'string' },
    source: { type: 'string' },
    uninstall: { type: 'boolean' },
  },
})

function windowsRegPath() {
  return join(process.env.SystemRoot || String.raw`C:\Windows`, 'System32', 'reg.exe')
}

if (values.help) {
  console.log('Usage: opencode-mcp-deck-font [--uninstall] [--directory PATH] [--source FONT.ttf]')
  console.log('Installs the MCP Deck corner font for the current user. Keep your main terminal font unchanged.')
} else {
  const xdgDataHome =
    process.env.XDG_DATA_HOME && isAbsolute(process.env.XDG_DATA_HOME) ? process.env.XDG_DATA_HOME : undefined
  const configRoot = xdgDataHome || join(homedir(), '.local', 'share')
  const directories = {
    darwin: join(homedir(), 'Library', 'Fonts'),
    linux: join(configRoot, 'fonts', 'opencode-mcp-deck'),
    win32: process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'),
  }
  const directory = values.directory || directories[process.platform]

  if (!directory) throw new Error('Specify --directory with your user font directory on this platform.')

  const resolvedDirectory = resolve(directory)
  const destination = resolve(resolvedDirectory, filename)
  const registry = String.raw`HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts`
  const fontName = 'OpenCode MCP Deck Corners (TrueType)'

  if (values.uninstall) {
    await unlink(destination).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })

    if (process.platform === 'win32' && !values.directory) {
      await execute(windowsRegPath(), ['delete', registry, '/v', fontName, '/f']).catch(() => {})
    }

    console.log(`Removed ${destination}`)
  } else {
    const source = values.source
      ? resolve(values.source)
      : fileURLToPath(new URL(`../assets/${filename}`, import.meta.url))

    await mkdir(dirname(destination), { recursive: true })
    const temporary = `${destination}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`

    try {
      await copyFile(source, temporary, constants.COPYFILE_EXCL)
      await rename(temporary, destination)
    } finally {
      await unlink(temporary).catch((error) => {
        if (error.code !== 'ENOENT') throw error
      })
    }

    if (process.platform === 'win32' && !values.directory) {
      await execute(windowsRegPath(), ['add', registry, '/v', fontName, '/t', 'REG_SZ', '/d', destination, '/f'])
    }

    console.log(`Installed ${destination}`)
  }

  if (process.platform === 'linux' && !values.directory) {
    const exists = await stat(resolvedDirectory)
      .then((info) => info.isDirectory())
      .catch(() => false)

    if (exists) {
      await execute('fc-cache', ['-f', '--', resolvedDirectory]).catch((error) => {
        if (error?.code === 'ENOENT') {
          console.warn('Warning: fc-cache not found; refresh your font cache manually if needed.')

          return
        }

        throw error
      })
    }
  }

  console.log('Fully restart your terminal application, then restart OpenCode.')
}
