#!/usr/bin/env bash

set -euo pipefail

for command in expect; do
  if ! command -v "$command" >/dev/null 2>&1; then
    printf 'Missing required command: %s\n' "$command" >&2
    exit 1
  fi
done

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
plugin="${OPENCODE_SMOKE_PLUGIN_FILE:-$root/dist/tui.js}"
if [[ ! -f "$plugin" ]]; then
  printf 'Missing built plugin: %s\n' "$plugin" >&2
  exit 1
fi

temporary="$(mktemp -d)"
cleanup() {
  if [[ "${OPENCODE_SMOKE_KEEP_ARTIFACTS:-0}" == "1" ]]; then
    printf 'OpenCode smoke artifacts: %s\n' "$temporary"
  else
    rm -rf "$temporary"
  fi
}
trap cleanup EXIT
mkdir -p "$temporary/bin" "$temporary/cache" "$temporary/config" "$temporary/data" "$temporary/home" "$temporary/state" "$temporary/workspace/.opencode"
export PATH="$temporary/bin:$PATH"

host_version="$(node "$root/scripts/host-versions.mjs" v1 "${MCP_DECK_HOST_ENDPOINT:-latest}")"
printf 'OpenCode V1 smoke host: %s\n' "$host_version"
opencode_bin="${OPENCODE_SMOKE_BIN:-$(command -v opencode || true)}"
opencode_version="$("$opencode_bin" --version 2>/dev/null || true)"
if [[ "$opencode_version" == "$host_version" ]]; then
  ln -s "$opencode_bin" "$temporary/bin/opencode"
else
  if [[ -n "${OPENCODE_SMOKE_BIN:-}" ]]; then
    printf 'Expected OpenCode %s, got %s from the explicit smoke executable.\n' "$host_version" "$opencode_version" >&2
    exit 1
  fi

  if ! command -v npm >/dev/null 2>&1; then
    printf 'OpenCode 1.x is required for this compatibility smoke. Set OPENCODE_SMOKE_BIN explicitly.\n' >&2
    exit 1
  fi

  npm install --prefix "$temporary/opencode-v1" --no-package-lock --no-save --silent "opencode-ai@$host_version"
  ln -s "$temporary/opencode-v1/node_modules/.bin/opencode" "$temporary/bin/opencode"
fi

if [[ "$(opencode --version 2>/dev/null || true)" != "$host_version" ]]; then
  printf 'OpenCode 1.x compatibility smoke could not resolve OpenCode %s.\n' "$host_version" >&2
  exit 1
fi

plugin_url="file://$plugin"
config="$temporary/tui.json"
transcript="$temporary/transcript.log"
plain_transcript="$temporary/transcript.txt"
marker="$temporary/state/opencode/opencode-mcp-deck/preferences.json"
session_file="$temporary/session-id"

cat >"$config" <<JSON
{
  "\$schema": "https://opencode.ai/tui.json",
  "plugin": [
    [
      "$plugin_url",
      {
        "persist_mcp": false,
        "start_in_chat": true,
        "focus_key": "ctrl+shift+f",
        "search_key": "alt+y",
        "toggle_key": "ctrl+shift+b",
        "mcpServerGroups": { "docs": "Documentation" },
        "mcpPresets": { "Work": { "docs": "enabled" } }
      }
    ]
  ],
  "plugin_enabled": {
    "internal:sidebar-context": false,
    "internal:sidebar-mcp": false,
    "internal:sidebar-lsp": false,
    "internal:sidebar-todo": false
  }
}
JSON

cat >"$temporary/workspace/.opencode/mcp-deck.json" <<'JSON'
{
  "behavior": {
    "persistMcp": false,
    "focusKey": "ctrl+shift+f",
    "searchKey": "alt+y",
    "toggleKey": "ctrl+shift+b"
  },
  "mcpServerGroups": { "docs": "Documentation" },
  "mcpPresets": { "Work": { "docs": "enabled" } }
}
JSON

# Never inherit a developer's alternate client/server configuration.
unset OPENCODE_CONFIG OPENCODE_CONFIG_CONTENT OPENCODE_CLI_CONFIG OPENCODE_CLI_CONFIG_CONTENT OPENCODE_TUI_CONFIG_CONTENT
export OPENCODE_DISABLE_PROJECT_CONFIG=true
export OPENCODE_DISABLE_EXTERNAL_SKILLS=true
export OPENCODE_DISABLE_CLAUDE_CODE_SKILLS=true
export HOME="$temporary/home"
export XDG_CACHE_HOME="$temporary/cache"
export XDG_CONFIG_HOME="$temporary/config"
export XDG_DATA_HOME="$temporary/data"
export XDG_STATE_HOME="$temporary/state"
export OPENCODE_CONFIG_DIR="$temporary/config"
export OPENCODE_TUI_CONFIG="$config"
export OPENCODE_DISABLE_AUTOUPDATE=true
export OPENCODE_DISABLE_LSP_DOWNLOAD=true
export OPENCODE_DISABLE_MODELS_FETCH=true
export OPENCODE_DISABLE_TERMINAL_TITLE=true
export OPENCODE_SMOKE_TRANSCRIPT="$transcript"
export OPENCODE_SMOKE_WORKSPACE="$temporary/workspace"
export OPENCODE_SMOKE_MARKER="$marker"
export OPENCODE_SMOKE_SESSION_FILE="$session_file"
export TERM=xterm-256color
export COLORTERM=truecolor

bun --eval '
  import { createOpencode } from "@opencode-ai/sdk/v2"
  const { client, server } = await createOpencode({ port: 0, timeout: 15_000 })
  try {
    const result = await client.session.create({
      directory: process.env.OPENCODE_SMOKE_WORKSPACE,
      title: "OpenCode MCP Deck PTY smoke",
    })
    if (!result.data?.id) throw new Error("OpenCode did not create a smoke session")
    await Bun.write(process.env.OPENCODE_SMOKE_SESSION_FILE, result.data.id)
  } finally {
    server.close()
  }
'
export OPENCODE_SMOKE_SESSION_ID="$(<"$session_file")"
export MCP_DECK_SMOKE_FRAME_SCRIPT="$root/scripts/pty-frame.mjs"
export MCP_DECK_SMOKE_TRANSCRIPT="$temporary/transcript.log"

cd "$temporary/workspace"
expect <<'EXPECT'
  proc wait_smoke_frame {pattern message} {
    global env
    set deadline [expr {[clock milliseconds] + 30000}]
    while {[clock milliseconds] < $deadline} {
      expect -timeout 1 {
        -re {.+} {}
        timeout {}
        eof { puts stderr $message; exit 1 }
      }
      log_file
      set frame [exec bun $env(MCP_DECK_SMOKE_FRAME_SCRIPT) $env(MCP_DECK_SMOKE_TRANSCRIPT) 200 50]
      log_file -a $env(MCP_DECK_SMOKE_TRANSCRIPT)
      if {[regexp -- $pattern $frame]} { return }
    }
    puts stderr $message
    exit 1
  }

  log_user 0
  log_file -a -noappend $env(OPENCODE_SMOKE_TRANSCRIPT)
  set timeout 20
  set stty_init "rows 50 columns 200"
  spawn -noecho opencode $env(OPENCODE_SMOKE_WORKSPACE) --session $env(OPENCODE_SMOKE_SESSION_ID) --print-logs --log-level DEBUG
  after 100
  send -- "\033]10;rgb:ffff/ffff/ffff\007"
  send -- "\033]11;rgb:0000/0000/0000\007"
  send -- "\033P>|xterm(370)\033\\"
  send -- "\033P1+r4d73=31\033\\"
  send -- "\033\[?1016;2\044y\033\[?2027;2\044y\033\[?2031;2\044y"
  send -- "\033\[?1004;2\044y\033\[?2004;2\044y\033\[?2026;2\044y"
  send -- "\033\[?0u\033\[?1;2c\033\[4;800;1200t\033\[1;3R\033\[1;3R"
  send -- "\033]99;i=opentui-notifications:p=0;\007"
  send -- "\033]1337;Capabilities=\007"
  wait_smoke_frame {MCP Deck} "MCP Deck did not render in OpenCode 1"
  wait_smoke_frame {No MCP servers} "The MCP section did not finish loading in OpenCode 1"

  after 200
  send -- "\033\[27u"
  after 200
  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not open in OpenCode 1"
  after 300
  send -- "\r"
  wait_smoke_frame {Documentation} "MCP groups did not show the configured group"
  send -- "\r"
  wait_smoke_frame {Group for docs} "MCP group assignment did not open"
  send -- "\r"
  after 600
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  wait_smoke_frame {No MCP servers} "MCP Deck did not return to the sidebar after closing settings"

  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen in OpenCode 1"
  after 200
  send -- "\033\[B"
  after 150
  send -- "\033\[B"
  after 150
  send -- "\r"
  wait_smoke_frame {Preferences scope} "The preferences scope picker did not open in OpenCode 1"
  wait_smoke_frame {This folder} "The preferences scope picker did not show This folder"
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  wait_smoke_frame {No MCP servers} "MCP Deck did not return to the sidebar after closing the scope picker"

  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen for presets in OpenCode 1"
  after 200
  send -- "\033\[B"
  after 150
  send -- "\r"
  wait_smoke_frame {Save current} "MCP presets did not open in OpenCode 1"
  wait_smoke_frame {Work} "The configured MCP preset did not appear"
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  wait_smoke_frame {No MCP servers} "MCP Deck did not return to the sidebar after closing presets"

  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen for behavior in OpenCode 1"
  after 200
  send -- "\033\[B"
  after 120
  send -- "\033\[B"
  after 120
  send -- "\033\[B"
  after 120
  send -- "\r"
  after 400
  send -- "\033\[27u"
  after 300
  send -- "\003"
  after 200
  send -- "\003"
  set timeout 5
  expect {
    eof { wait }
    timeout { close; wait }
  }
EXPECT

if [[ ! -f "$OPENCODE_SMOKE_MARKER" ]]; then
  printf 'OpenCode 1 wrote no MCP Deck preferences file.\n' >&2
  exit 1
fi

bun --eval 'const doc = await Bun.file(process.env.OPENCODE_SMOKE_MARKER).json(); if (doc.user?.mcpServerGroups?.docs !== "Documentation") throw new Error("The MCP group assignment was not saved in OpenCode 1"); if (doc.global?.behavior?.persistMcp !== true) throw new Error("Remember MCP states did not persist in OpenCode 1")'
perl -pe 's/\e\[[0-?]*[ -\/]*[@-~]//g; s/\e\][^\a]*(?:\a|\e\\)//g' "$transcript" >"$plain_transcript"

if grep -Eqi 'failed to load.*opencode-mcp-deck|error.*dist/tui\.js|PluginModule\.LoadError' "$plain_transcript"; then
  printf 'OpenCode reported a sidebar plugin load error.\n' >&2
  printf 'Transcript: %s\n' "$plain_transcript" >&2
  exit 1
fi

printf 'OpenCode PTY smoke test passed.\n'
