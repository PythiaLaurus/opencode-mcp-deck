import type { Rpc } from '@opencode/schema/rpc'

const text = { type: 'string', minLength: 1, maxLength: 1_000_000 } as const
const sessionText = { type: 'string', maxLength: 1_000_000 } as const

export const NativeMcpConfigRpc = {
  id: 'opencode-mcp-deck.native-config',
  methods: {
    state: {
      input: {
        type: 'object',
        properties: { sessionID: sessionText, entries: text },
        required: ['entries'],
        additionalProperties: false,
      },
      output: text,
    },
    preview: {
      input: {
        type: 'object',
        properties: { sessionID: sessionText, path: text, server: text, changes: text },
        required: ['path', 'server', 'changes'],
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
        properties: { sessionID: sessionText, token: text },
        required: ['token'],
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
