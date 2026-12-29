import { expect, test } from 'bun:test'

import {
  inspectNativeMcpServer,
  parseNativeMcpPatch,
  patchNativeMcpConfig,
  sanitizeNativeMcpFields,
} from '../src/features/native-mcp-config/model'

test('native MCP JSONC edits preserve comments, BOM, CRLF, formatting, credentials and unrelated fields', () => {
  const source =
    '\u{FEFF}// keep this comment\r\n{\r\n  "mcp": {\r\n    "servers": {\r\n      "alpha": {\r\n        "type": "local",\r\n        "command": ["synthetic", "--flag"],\r\n        "environment": { "TOKEN": "secret-value" },\r\n        "disabled": true,\r\n        "timeout": { "catalog": 2000 }\r\n      },\r\n      "other": { "type": "remote", "url": "https://synthetic.invalid" }\r\n    }\r\n  }\r\n}\r\n'
  const updated = patchNativeMcpConfig(source, 'alpha', {
    disabled: null,
    codemode: true,
    protocol: 'auto',
    timeout: { startup: 1500, catalog: null },
  })

  expect(updated).toStartWith('\u{FEFF}// keep this comment\r\n')
  expect(updated).toContain('"TOKEN": "secret-value"')
  expect(updated).toContain('"other": { "type": "remote", "url": "https://synthetic.invalid" }')
  expect(updated).not.toContain('"disabled"')
  expect(updated).not.toContain('"catalog"')
  expect(Bun.JSONC.parse(updated.slice(1))).toEqual({
    mcp: {
      servers: {
        alpha: {
          type: 'local',
          command: ['synthetic', '--flag'],
          environment: { TOKEN: 'secret-value' },
          codemode: true,
          protocol: 'auto',
          timeout: { startup: 1500 },
        },
        other: { type: 'remote', url: 'https://synthetic.invalid' },
      },
    },
  })
})

test('native MCP edits preserve legacy definitions and partial overrides without copying inherited fields', () => {
  const legacy =
    '{ // preserved\n "mcp": { "exact": { "type": "remote", "url": "https://synthetic.invalid", "headers": { "Authorization": "unchanged" }, "enabled": true } } }'
  const result = patchNativeMcpConfig(legacy, 'exact', { codemode: false })
  const parsed = JSON.parse(result.replace('// preserved', ''))

  expect(parsed.mcp.exact.codemode).toBe(false)
  expect(parsed.mcp.exact.headers.Authorization).toBe('unchanged')
  expect(parsed.mcp.exact.enabled).toBe(true)
  expect(parsed.mcp.servers).toBeUndefined()

  const partial = '{"mcp":{"servers":{"exact":{"pool":true}}}}'

  expect(JSON.parse(patchNativeMcpConfig(partial, 'exact', { pool: null }))).toEqual({
    mcp: { servers: { exact: {} } },
  })
  expect(
    JSON.parse(
      patchNativeMcpConfig('{"mcp":{"servers":{"exact":{"type":"local"}}}}', 'exact', { timeout: { startup: 500 } }),
    ),
  ).toEqual({ mcp: { servers: { exact: { type: 'local', timeout: { startup: 500 } } } } })
})

test('native MCP edits refuse ambiguous, duplicate, invalid and no-op inputs', () => {
  expect(() =>
    patchNativeMcpConfig('{"mcp":{"exact":{"type":"local"},"servers":{"exact":{"type":"local"}}}}', 'exact', {
      codemode: true,
    }),
  ).toThrow('ambiguous')
  expect(() =>
    patchNativeMcpConfig('{"mcp":{"servers":{"exact":{"type":"local","codemode":true,"codemode":false}}}}', 'exact', {
      pool: true,
    }),
  ).toThrow('Duplicate')
  expect(() =>
    patchNativeMcpConfig('{"mcp":{"servers":{"exact":{"type":"local"}}}}', 'absent', { pool: true }),
  ).toThrow('absent')
  expect(() => patchNativeMcpConfig('[]', 'exact', { pool: true })).toThrow('valid JSONC')
  expect(() => parseNativeMcpPatch({})).toThrow('at least one')
  expect(() => parseNativeMcpPatch({ timeout: { startup: 0 } })).toThrow('positive integer')
  expect(() => parseNativeMcpPatch({ protocol: 'old' })).toThrow('protocol')
  expect(() => parseNativeMcpPatch({ unknown: true })).toThrow('Unknown')
  expect(parseNativeMcpPatch({ codemode: null, timeout: { catalog: 100 } })).toEqual({
    codemode: null,
    timeout: { catalog: 100 },
  })

  expect(() =>
    patchNativeMcpConfig('{"mcp":{"servers":{"exact":{"codemode":true}}}}', 'exact', { pool: null }),
  ).toThrow('not set in this source file')
  expect(() =>
    patchNativeMcpConfig('{"mcp":{"servers":{"exact":{"type":"local"}}}}', 'exact', {
      timeout: { startup: null },
    }),
  ).toThrow('not set in this source file')

  const source = '{"mcp":{"servers":{"exact":{"type":"local","timeout":{"startup":100}}}}}'

  expect(patchNativeMcpConfig(source, 'exact', { timeout: { startup: 100 } })).toBe(source)
  expect(inspectNativeMcpServer(source, 'exact')).toMatchObject({
    type: 'local',
    fields: { timeout: { startup: 100 } },
  })
  expect(
    sanitizeNativeMcpFields({ type: 'local', codemode: true, pool: 'yes', timeout: { startup: 10, catalog: -1 } }),
  ).toEqual({
    codemode: true,
    timeout: { startup: 10 },
  })
})

test('native MCP edits handle a server literally named "servers" without touching the container', () => {
  const withoutServer = '{"mcp":{"servers":{"alpha":{"type":"local"}}}}'

  expect(() => patchNativeMcpConfig(withoutServer, 'servers', { disabled: true })).toThrow('not defined')

  const withServer = '{"mcp":{"servers":{"servers":{"type":"local","disabled":false}}}}'
  const patched = patchNativeMcpConfig(withServer, 'servers', { disabled: true })

  expect(JSON.parse(patched)).toEqual({
    mcp: { servers: { servers: { type: 'local', disabled: true } } },
  })
})
