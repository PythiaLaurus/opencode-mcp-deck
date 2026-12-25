import type { Rpc } from '@opencode/schema/rpc'

const text = { type: 'string', minLength: 1, maxLength: 1_000_000 } as const

export type ProjectProfilePreview = { token: string; after: string; file: string }

export const McpDeckProfilesRpc = {
  id: 'opencode-mcp-deck.profiles',
  methods: {
    defaults: {
      input: { type: 'object', properties: { sessionID: text }, additionalProperties: false },
      output: { type: 'string', maxLength: 1_000_000 },
    },
    preview: {
      input: {
        type: 'object',
        properties: { sessionID: text, name: text, source: text, replace: { type: 'boolean' } },
        required: ['sessionID', 'name', 'source'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { token: text, after: text, file: text },
        required: ['token', 'after', 'file'],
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
      output: { type: 'object', properties: { file: text }, required: ['file'], additionalProperties: false },
    },
  },
  events: {},
} as const satisfies Rpc.PortableDefinition

// The MCP-only client needs read-only configured defaults, not profile writes.
export const McpDeckDefaultsRpc = {
  id: McpDeckProfilesRpc.id,
  methods: { defaults: McpDeckProfilesRpc.methods.defaults },
  events: {},
} as const satisfies Rpc.PortableDefinition

const preferenceScope = { type: 'string', enum: ['global', 'worktree'] } as const
const preferenceContext = {
  sessionID: text,
  scopeKey: { type: 'string', minLength: 1, maxLength: 4096 },
  preferenceScope,
} as const
const preferencesInput = (properties: Record<string, unknown> = {}) =>
  ({
    type: 'object',
    properties: { ...preferenceContext, ...properties },
    additionalProperties: false,
  }) as const
const preferencesOutput = { type: 'string', maxLength: 1_000_000 } as const

export const McpDeckPreferencesRpc = {
  id: 'opencode-mcp-deck.preferences',
  methods: {
    state: { input: preferencesInput(), output: preferencesOutput },
    groupLayout: {
      input: preferencesInput({ server: text, expected: text, layout: text }),
      output: preferencesOutput,
    },
    mergeGroups: {
      input: preferencesInput({ server: text, base: text, layout: text }),
      output: preferencesOutput,
    },
    toggleFavorite: { input: preferencesInput({ server: text }), output: preferencesOutput },
    moveGroup: {
      input: preferencesInput({
        group: text,
        destination: text,
        anchor: text,
        afterRow: text,
        after: { type: 'boolean' },
      }),
      output: preferencesOutput,
    },
    undoGroup: { input: preferencesInput({ token: text }), output: preferencesOutput },
    setGroup: {
      input: preferencesInput({
        server: text,
        order: text,
        afterRow: text,
        group: { type: 'string', minLength: 1, maxLength: 1024 },
      }),
      output: preferencesOutput,
    },
    createGroup: {
      input: preferencesInput({ parent: { type: 'string', maxLength: 1024 }, name: text }),
      output: preferencesOutput,
    },
    deleteGroup: {
      input: preferencesInput({ group: text }),
      output: preferencesOutput,
    },
    setGroupOrder: {
      input: preferencesInput({ parent: { type: 'string', maxLength: 1024 }, order: text }),
      output: preferencesOutput,
    },
    setPersistMcp: { input: preferencesInput({ value: { type: 'boolean' } }), output: preferencesOutput },
    savePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
    updatePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
    renamePreset: { input: preferencesInput({ name: text, next: text }), output: preferencesOutput },
    deletePreset: { input: preferencesInput({ name: text }), output: preferencesOutput },
    clearMcpStates: { input: preferencesInput(), output: preferencesOutput },
    setDesiredMcpState: {
      input: preferencesInput({
        scope: text,
        server: text,
        state: { type: 'string', enum: ['enabled', 'disabled'] },
      }),
      output: preferencesOutput,
    },
    setDesiredMcpStates: {
      input: preferencesInput({ scope: text, states: text }),
      output: preferencesOutput,
    },
  },
  events: { groupsChanged: { schema: { type: 'object', properties: {}, additionalProperties: false } } },
} as const satisfies Rpc.PortableDefinition
