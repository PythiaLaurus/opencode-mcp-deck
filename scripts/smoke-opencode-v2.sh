#!/usr/bin/env bash

set -euo pipefail

for command in expect; do
  if ! command -v "$command" >/dev/null 2>&1; then
    printf 'Missing required command: %s\n' "$command" >&2
    exit 1
  fi
done

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
plugin="$root/dist/tui.js"
plugin_package="${OPENCODE_V2_SMOKE_PLUGIN_PACKAGE:-$root/dist}"
if [[ ! -f "$plugin" ]]; then
  printf 'Missing built plugin: %s\n' "$plugin" >&2
  exit 1
fi

temporary="$(mktemp -d)"
cleanup() {
  if [[ "${OPENCODE_SMOKE_KEEP_ARTIFACTS:-0}" == "1" ]]; then
    printf 'OpenCode 2 smoke artifacts: %s\n' "$temporary"
  else
    rm -rf "$temporary"
  fi
}
trap cleanup EXIT
mkdir -p "$temporary/bin" "$temporary/cache" "$temporary/config/opencode" "$temporary/data" \
  "$temporary/home" "$temporary/state" "$temporary/workspace/.opencode"
export PATH="$temporary/bin:$PATH"

host_version="$(node "$root/scripts/host-versions.mjs" v2 "${MCP_DECK_HOST_ENDPOINT:-latest}")"
printf 'OpenCode V2 smoke host: %s\n' "$host_version"
opencode_bin="${OPENCODE_V2_SMOKE_BIN:-$(command -v opencode2 || command -v opencode || true)}"
if [[ -z "${OPENCODE_V2_SMOKE_BIN:-}" && -x /opt/homebrew/opt/opencode-v2/bin/opencode ]]; then
  # The interactive wrapper may load a user-specific server config; the smoke uses only its isolated fixture.
  opencode_bin=/opt/homebrew/opt/opencode-v2/bin/opencode
fi
opencode_version="$("$opencode_bin" --version 2>/dev/null | sed -nE 's/^(opencode )?v?([0-9]+\.[0-9]+\.[0-9]+)$/\2/p' || true)"
if [[ "$opencode_version" != "$host_version" ]]; then
  if [[ -n "${OPENCODE_V2_SMOKE_BIN:-}" ]]; then
    printf 'Expected OpenCode %s, got %s from the explicit smoke executable.\n' "$host_version" "$opencode_version" >&2
    exit 1
  fi

  if ! command -v npm >/dev/null 2>&1; then
    printf 'OpenCode 2.x is required. Set OPENCODE_V2_SMOKE_BIN explicitly.\n' >&2
    exit 1
  fi

  npm install --prefix "$temporary/opencode-v2" --no-package-lock --no-save --silent "@opencode/cli@$host_version"
  opencode_bin="$temporary/opencode-v2/node_modules/.bin/opencode2"
fi

resolved_version="$("$opencode_bin" --version 2>/dev/null | sed -nE 's/^(opencode )?v?([0-9]+\.[0-9]+\.[0-9]+)$/\2/p' || true)"
if [[ "$resolved_version" != "$host_version" ]]; then
  printf 'OpenCode compatibility smoke could not resolve the supported %s executable.\n' "$host_version" >&2
  exit 1
fi

cli_config="$temporary/config/opencode/cli.json"
export OPENCODE_V2_SMOKE_CONFIG="$cli_config"
cat >"$cli_config" <<JSON
{
  "\$schema": "https://opencode.ai/v2/cli.json",
  "animations": false,
  "plugins": [
    {
      "package": "$plugin_package",
      "options": {
        "persist_mcp": false,
        "focus_key": "ctrl+shift+f",
        "search_key": "alt+y",
        "toggle_key": "ctrl+shift+b"
      }
    }
  ],
  "session": {
    "permissions": "autoaccept",
    "sidebar": "auto"
  }
}
JSON

cat >"$temporary/config/opencode/opencode.json" <<JSON
// Synthetic configuration comment preserved by native Todo setup.
{
  "\$schema": "https://opencode.ai/config.json",
  "plugin": ["$root"],
  "policies": [{ "action": "provider.use", "resource": "*", "effect": "deny" }],
  "experimental": { "todo": false, "schedules": false }
}
JSON
export OPENCODE_V2_SMOKE_SERVER_CONFIG="$temporary/config/opencode/opencode.json"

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
unset OPENCODE_CONFIG OPENCODE_CONFIG_CONTENT OPENCODE_TUI_CONFIG OPENCODE_TUI_CONFIG_CONTENT OPENCODE_CLI_CONFIG
export OPENCODE_DISABLE_PROJECT_CONFIG=true
export OPENCODE_DISABLE_EXTERNAL_SKILLS=true
export OPENCODE_DISABLE_CLAUDE_CODE_SKILLS=true
export HOME="$temporary/home"
export XDG_CACHE_HOME="$temporary/cache"
export XDG_CONFIG_HOME="$temporary/config"
export XDG_DATA_HOME="$temporary/data"
export XDG_STATE_HOME="$temporary/state"
export OPENCODE_CONFIG_DIR="$temporary/config/opencode"
export OPENCODE_CLI_CONFIG_CONTENT="$(<"$cli_config")"
export OPENCODE_DISABLE_AUTOUPDATE=true
export OPENCODE_DISABLE_LSP_DOWNLOAD=true
export OPENCODE_DISABLE_MODELS_FETCH=true
export OPENCODE_DISABLE_TERMINAL_TITLE=true
export OPENCODE_V2_SMOKE_BIN="$opencode_bin"
export OPENCODE_V2_SMOKE_TRANSCRIPT="$temporary/transcript.log"
export OPENCODE_V2_SMOKE_WORKSPACE="$temporary/workspace"
export OPENCODE_V2_SMOKE_MARKER="$temporary/state/opencode/opencode-mcp-deck/preferences.json"
export TERM=xterm-256color
export COLORTERM=truecolor

# Use the synthetic location and one disposable service for the RPC probes.
cd "$temporary/workspace"
session_id="$(node "$root/scripts/smoke-v2-session.mjs" "$opencode_bin")"
export OPENCODE_V2_SMOKE_SESSION_ID="$session_id"
export MCP_DECK_SMOKE_FRAME_SCRIPT="$root/scripts/pty-frame.mjs"
export MCP_DECK_SMOKE_TRANSCRIPT="$temporary/transcript.log"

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
  log_file -a -noappend $env(OPENCODE_V2_SMOKE_TRANSCRIPT)
  set timeout 30
  set stty_init "rows 50 columns 200"
  spawn -noecho $env(OPENCODE_V2_SMOKE_BIN) $env(OPENCODE_V2_SMOKE_WORKSPACE) --standalone --session $env(OPENCODE_V2_SMOKE_SESSION_ID) --print-logs --log-level error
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
  wait_smoke_frame {MCP Deck} "MCP Deck did not render in OpenCode 2"
  wait_smoke_frame {No MCP servers} "The MCP section did not finish loading in OpenCode 2"

  after 200
  send -- "\033\[27u"
  after 200
  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not open in OpenCode 2"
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
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen in OpenCode 2"
  after 200
  send -- "\033\[B"
  after 150
  send -- "\033\[B"
  after 150
  send -- "\r"
  wait_smoke_frame {Preferences scope} "The preferences scope picker did not open in OpenCode 2"
  wait_smoke_frame {This folder} "The preferences scope picker did not show This folder"
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  wait_smoke_frame {No MCP servers} "MCP Deck did not return to the sidebar after closing the scope picker"

  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen for presets in OpenCode 2"
  after 200
  send -- "\033\[B"
  after 150
  send -- "\r"
  wait_smoke_frame {Save current} "MCP presets did not open in OpenCode 2"
  wait_smoke_frame {Work} "The configured MCP preset did not appear"
  send -- "\033\[27u"
  after 300
  send -- "\033\[27u"
  wait_smoke_frame {No MCP servers} "MCP Deck did not return to the sidebar after closing presets"

  send -- "\033\[44;5u"
  wait_smoke_frame {MCP settings} "MCP Deck Settings did not reopen for behavior in OpenCode 2"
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

if [[ ! -f "$OPENCODE_V2_SMOKE_MARKER" ]]; then
  printf 'OpenCode 2 wrote no MCP Deck preferences file.\n' >&2
  exit 1
fi

bun --eval 'const doc = await Bun.file(process.env.OPENCODE_V2_SMOKE_MARKER).json(); if (doc.user?.mcpServerGroups?.docs !== "Documentation") throw new Error("The MCP group assignment was not saved in OpenCode 2"); if (doc.global?.behavior?.persistMcp !== true) throw new Error("Remember MCP states did not persist in OpenCode 2")'
plain_transcript="$temporary/transcript.txt"
perl -pe 's/\e\[[0-?]*[ -\/]*[@-~]//g; s/\e\][^\a]*(?:\a|\e\\)//g' "$OPENCODE_V2_SMOKE_TRANSCRIPT" >"$plain_transcript"

if grep -Eqi 'failed to load.*opencode-mcp-deck|error.*dist/tui\.js|PluginModule\.LoadError' "$plain_transcript"; then
  printf 'OpenCode 2 reported a MCP Deck load error.\n' >&2
  printf 'Transcript: %s\n' "$plain_transcript" >&2
  exit 1
fi

printf 'OpenCode 2 PTY smoke test passed.\n'
