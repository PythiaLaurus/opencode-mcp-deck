import type { Rpc } from '@opencode/schema/rpc'

const text = { type: 'string', minLength: 1, maxLength: 1_000_000 } as const

export const McpDeckDefaultsRpc = {
  id: 'opencode-mcp-deck.defaults',
  methods: {
    defaults: {
      input: { type: 'object', properties: { sessionID: text }, additionalProperties: false },
      output: { type: 'string', maxLength: 1_000_000 },
    },
  },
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

const basePreferencesMethods = {
  desktopPresentation: {
    input: {
      type: 'object',
      properties: {
        server: { type: 'string', minLength: 1, maxLength: 1_000_000 },
        name: { type: 'string', minLength: 1, maxLength: 1_000_000 },
        language: { type: 'string', enum: ['en', 'zh'] },
      },
      required: ['server', 'name', 'language'],
      additionalProperties: false,
    },
    output: preferencesOutput,
  },
  state: { input: preferencesInput(), output: preferencesOutput },
  groupLayout: {
    input: preferencesInput({ server: text, legacyServer: text, expected: text, layout: text }),
    output: preferencesOutput,
  },
  mergeGroups: {
    input: preferencesInput({ server: text, legacyServer: text, base: text, layout: text }),
    output: preferencesOutput,
  },
  moveGroup: {
    input: preferencesInput({
      bindings: text,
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
      bindings: text,
      server: text,
      legacyServer: text,
      order: text,
      afterRow: text,
      group: { type: 'string', minLength: 1, maxLength: 1_000_000 },
    }),
    output: preferencesOutput,
  },
  createGroup: {
    input: preferencesInput({ bindings: text, parent: { type: 'string', maxLength: 1_000_000 }, name: text }),
    output: preferencesOutput,
  },
  deleteGroup: {
    input: preferencesInput({ bindings: text, group: text }),
    output: preferencesOutput,
  },
  setGroupOrder: {
    input: preferencesInput({ bindings: text, parent: { type: 'string', maxLength: 1_000_000 }, order: text }),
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
} as const

const preferencesEvents = {
  organizationChanged: { schema: { type: 'object', properties: {}, additionalProperties: false } },
  groupsChanged: { schema: { type: 'object', properties: {}, additionalProperties: false } },
} as const

export const McpDeckBasePreferencesRpc = {
  id: 'opencode-mcp-deck.preferences',
  methods: basePreferencesMethods,
  events: preferencesEvents,
} as const satisfies Rpc.PortableDefinition

export const McpDeckPreferencesRpc = {
  id: 'opencode-mcp-deck.preferences',
  methods: {
    ...basePreferencesMethods,
    organization: {
      input: {
        type: 'object',
        properties: {
          directory: { type: 'string', minLength: 1, maxLength: 4096 },
          scope: { type: 'string', enum: ['session'] },
          version: { type: 'integer', enum: [1, 2] },
          names: { type: 'array', items: { type: 'string' } },
        },
        required: ['names'],
        additionalProperties: false,
      },
      output: preferencesOutput,
    },
  },
  events: preferencesEvents,
} as const satisfies Rpc.PortableDefinition
