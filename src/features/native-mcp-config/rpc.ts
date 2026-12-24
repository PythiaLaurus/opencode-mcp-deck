import type { Rpc } from '@opencode/schema/rpc'

const text = { type: 'string', minLength: 1, maxLength: 1_000_000 } as const

export const NativeMcpConfigRpc = {
  id: 'opencode-mcp-deck.native-config',
  methods: {
    state: {
      input: {
        type: 'object',
        properties: { sessionID: text, entries: text },
        required: ['sessionID', 'entries'],
        additionalProperties: false,
      },
      output: text,
    },
    preview: {
      input: {
        type: 'object',
        properties: { sessionID: text, path: text, server: text, changes: text },
        required: ['sessionID', 'path', 'server', 'changes'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { token: text, path: text },
        required: ['token', 'path'],
        additionalProperties: false,
      },
    },
    save: {
      input: {
        type: 'object',
        properties: { sessionID: text, token: text },
        required: ['sessionID', 'token'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { file: text },
        required: ['file'],
        additionalProperties: false,
      },
    },
  },
  events: {},
} as const satisfies Rpc.PortableDefinition
