// @bun
// src/features/sidebar-settings/rpc.ts
var text = { type: "string", minLength: 1, maxLength: 1e6 };
var McpDeckDefaultsRpc = {
  id: "opencode-mcp-deck.defaults",
  methods: {
    defaults: {
      input: { type: "object", properties: { sessionID: text }, additionalProperties: false },
      output: { type: "string", maxLength: 1e6 }
    }
  },
  events: {}
};
var preferenceScope = { type: "string", enum: ["global", "worktree"] };
var preferenceContext = {
  sessionID: text,
  scopeKey: { type: "string", minLength: 1, maxLength: 4096 },
  preferenceScope
};
var preferencesInput = (properties = {}) => ({
  type: "object",
  properties: { ...preferenceContext, ...properties },
  additionalProperties: false
});
var preferencesOutput = { type: "string", maxLength: 1e6 };
var basePreferencesMethods = {
  desktopPresentation: {
    input: {
      type: "object",
      properties: {
        server: { type: "string", minLength: 1, maxLength: 1e6 },
        name: { type: "string", minLength: 1, maxLength: 1e6 },
        language: { type: "string", enum: ["en", "zh"] }
      },
      required: ["server", "name", "language"],
      additionalProperties: false
    },
    output: preferencesOutput
  },
  state: { input: preferencesInput(), output: preferencesOutput },
  groupLayout: {
    input: preferencesInput({ server: text, legacyServer: text, expected: text, layout: text }),
    output: preferencesOutput
  },
  mergeGroups: {
    input: preferencesInput({ server: text, legacyServer: text, base: text, layout: text }),
    output: preferencesOutput
  },
  moveGroup: {
    input: preferencesInput({
      bindings: text,
      group: text,
      destination: text,
      anchor: text,
      afterRow: text,
      after: { type: "boolean" }
    }),
    output: preferencesOutput
  },
  undoGroup: { input: preferencesInput({ token: text }), output: preferencesOutput },
  setGroup: {
    input: preferencesInput({
      bindings: text,
      server: text,
      legacyServer: text,
      order: text,
      afterRow: text,
      group: { type: "string", minLength: 1, maxLength: 1e6 }
    }),
    output: preferencesOutput
  },
  createGroup: {
    input: preferencesInput({ bindings: text, parent: { type: "string", maxLength: 1e6 }, name: text }),
    output: preferencesOutput
  },
  deleteGroup: {
    input: preferencesInput({ bindings: text, group: text }),
    output: preferencesOutput
  },
  setGroupOrder: {
    input: preferencesInput({ bindings: text, parent: { type: "string", maxLength: 1e6 }, order: text }),
    output: preferencesOutput
  },
  setPersistMcp: { input: preferencesInput({ value: { type: "boolean" } }), output: preferencesOutput },
  savePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
  updatePreset: { input: preferencesInput({ name: text, states: text }), output: preferencesOutput },
  renamePreset: { input: preferencesInput({ name: text, next: text }), output: preferencesOutput },
  deletePreset: { input: preferencesInput({ name: text }), output: preferencesOutput },
  clearMcpStates: { input: preferencesInput(), output: preferencesOutput },
  setDesiredMcpState: {
    input: preferencesInput({
      scope: text,
      server: text,
      state: { type: "string", enum: ["enabled", "disabled"] }
    }),
    output: preferencesOutput
  },
  setDesiredMcpStates: {
    input: preferencesInput({ scope: text, states: text }),
    output: preferencesOutput
  }
};
var preferencesEvents = {
  organizationChanged: { schema: { type: "object", properties: {}, additionalProperties: false } },
  groupsChanged: { schema: { type: "object", properties: {}, additionalProperties: false } }
};
var McpDeckBasePreferencesRpc = {
  id: "opencode-mcp-deck.preferences",
  methods: basePreferencesMethods,
  events: preferencesEvents
};
var McpDeckPreferencesRpc = {
  id: "opencode-mcp-deck.preferences",
  methods: {
    ...basePreferencesMethods,
    organization: {
      input: {
        type: "object",
        properties: {
          directory: { type: "string", minLength: 1, maxLength: 4096 },
          scope: { type: "string", enum: ["session"] },
          version: { type: "integer", enum: [1, 2] },
          names: { type: "array", items: { type: "string" } }
        },
        required: ["names"],
        additionalProperties: false
      },
      output: preferencesOutput
    }
  },
  events: preferencesEvents
};
// src/features/native-mcp-config/rpc.ts
var text2 = { type: "string", minLength: 1, maxLength: 1e6 };
var sessionText = { type: "string", maxLength: 1e6 };
var NativeMcpConfigRpc = {
  id: "opencode-mcp-deck.native-config",
  methods: {
    state: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, entries: text2 },
        required: ["entries"],
        additionalProperties: false
      },
      output: text2
    },
    preview: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, path: text2, server: text2, changes: text2 },
        required: ["path", "server", "changes"],
        additionalProperties: false
      },
      output: {
        type: "object",
        properties: { token: text2, path: text2 },
        required: ["token", "path"],
        additionalProperties: false
      }
    },
    save: {
      input: {
        type: "object",
        properties: { sessionID: sessionText, token: text2 },
        required: ["token"],
        additionalProperties: false
      },
      output: {
        type: "object",
        properties: { file: text2 },
        required: ["file"],
        additionalProperties: false
      }
    }
  },
  events: {}
};
export {
  McpDeckDefaultsRpc,
  McpDeckPreferencesRpc,
  NativeMcpConfigRpc
};
