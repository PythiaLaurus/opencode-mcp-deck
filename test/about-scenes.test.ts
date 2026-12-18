import { expect, test } from 'bun:test'

import { getMcpDeckAboutServices, registerMcpDeckAboutServices } from '../src/features/sidebar-settings'

import { aboutServicesFixture } from './fixtures/about-services'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

test('release About/report scenes use synthetic services and public editor operations, never authenticated processes', async () => {
  const module = (await import(new URL('../screenshots/harness/about-scenes.mjs', import.meta.url).href)) as {
    configureAboutFixture(
      api: TuiPluginApi,
      scene: string,
      now: number,
      registry: {
        getMcpDeckAboutServices: typeof getMcpDeckAboutServices
        registerMcpDeckAboutServices: typeof registerMcpDeckAboutServices
      },
    ): void
    openAboutScene(
      api: TuiPluginApi,
      scene: string,
      dispatch: (name: string) => void | Promise<void>,
      schedule: (function_: () => void | Promise<void>, ms: number) => void,
    ): void
  }
  const cleanups: (() => void)[] = []
  const title = { value: '' }
  let text = ''
  const body = {
    cursorOffset: 0,
    showCursor: true,
    setText(value: string) {
      text = value
    },
  }
  const renderer = { currentFocusedRenderable: title as unknown }
  const api = {
    renderer,
    lifecycle: { onDispose: (dispose: () => void) => cleanups.push(dispose) },
  } as unknown as TuiPluginApi
  const info = aboutServicesFixture(api)

  try {
    module.configureAboutFixture(api, 'bug-report-browser', 1000, {
      getMcpDeckAboutServices,
      registerMcpDeckAboutServices,
    })
    const service = getMcpDeckAboutServices(api)!

    expect((await service.bugReportTransport!.probe()).status).toBe('missing')
    expect((await service.changelog())[0].version).toBe(info.service.mcpDeckVersion)
    const scheduled: { fn: () => void | Promise<void>; ms: number }[] = []
    const commands: string[] = []

    module.openAboutScene(
      api,
      'bug-report-confirmation',
      async (name) => {
        await Promise.resolve()
        commands.push(name)

        if (name === 'opencode-mcp-deck.bug-report.next') renderer.currentFocusedRenderable = body
      },
      (function_, ms) => {
        scheduled.push({ fn: function_, ms })
      },
    )
    const tasks = scheduled.sort((a, b) => a.ms - b.ms)

    for (const task of tasks) await task.fn()
    expect(title.value).toContain('Synthetic')
    expect(text).toContain('Fully synthetic screenshot fixture')
    expect(commands).toContain('opencode-mcp-deck.bug-report.send')
    expect(commands).not.toContain('opencode-mcp-deck.bug-report.confirm.activate')
    expect(body.showCursor).toBe(false)
  } finally {
    for (const dispose of cleanups) dispose()
    info.dispose()
  }
})
