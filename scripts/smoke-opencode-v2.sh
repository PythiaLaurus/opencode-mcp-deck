#!/usr/bin/env bash

set -euo pipefail

for command in python3 node; do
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

bun_bin="$(command -v bun || true)"
if [[ -z "$bun_bin" ]]; then
  printf '#!/bin/sh\nexec env BUN_BE_BUN=1 %q "$@"\n' "$opencode_bin" >"$temporary/bin/bun"
  chmod +x "$temporary/bin/bun"
  bun_bin="$temporary/bin/bun"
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
        "focus_key": "ctrl+shift+f"
      }
    }
  ],
  "session": {
    "permissions": "autoaccept",
    "sidebar": "auto"
  }
}
JSON

node_bin="$(command -v node)"
mcp_fixture="$root/scripts/smoke-mcp-server.mjs"

cat >"$temporary/config/opencode/opencode.json" <<JSON
{
  "\$schema": "https://opencode.ai/config.json",
  "plugin": ["$root"],
  "policies": [{ "action": "provider.use", "resource": "*", "effect": "deny" }],
  "mcp": {
    "docs": {
      "type": "local",
      "command": ["$node_bin", "$mcp_fixture"],
      "enabled": true
    }
  }
}
JSON
export OPENCODE_V2_SMOKE_SERVER_CONFIG="$temporary/config/opencode/opencode.json"

cat >"$temporary/workspace/.opencode/mcp-deck.json" <<'JSON'
{
  "behavior": {
    "persistMcp": false,
    "focusKey": "ctrl+shift+f"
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
export OPENCODE_V2_SMOKE_BUN="$bun_bin"
export OPENCODE_V2_SMOKE_TRANSCRIPT="$temporary/transcript.log"
export OPENCODE_V2_SMOKE_WORKSPACE="$temporary/workspace"
export OPENCODE_V2_SMOKE_MARKER="$temporary/state/opencode/opencode-mcp-deck/preferences.json"
export OPENCODE_V2_SMOKE_LOG_DIR="$temporary/data/opencode/log"
export TERM=xterm-256color
export COLORTERM=truecolor

# Use the synthetic location and one disposable service for the RPC probes.
cd "$temporary/workspace"
session_id="$(node "$root/scripts/smoke-v2-session.mjs" "$opencode_bin")"
export OPENCODE_V2_SMOKE_SESSION_ID="$session_id"
export MCP_DECK_SMOKE_FRAME_SCRIPT="$root/scripts/pty-frame.mjs"
export MCP_DECK_SMOKE_TRANSCRIPT="$temporary/transcript.log"

python3 - <<'PY'
import fcntl
import os
import pty
import re
import select
import struct
import subprocess
import sys
import termios
import time

opencode_bin = os.environ["OPENCODE_V2_SMOKE_BIN"]
bun_bin = os.environ["OPENCODE_V2_SMOKE_BUN"]
workspace = os.environ["OPENCODE_V2_SMOKE_WORKSPACE"]
session_id = os.environ["OPENCODE_V2_SMOKE_SESSION_ID"]
transcript_path = os.environ["OPENCODE_V2_SMOKE_TRANSCRIPT"]
frame_script = os.environ["MCP_DECK_SMOKE_FRAME_SCRIPT"]

transcript = open(transcript_path, "wb")
master, slave = pty.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 50, 200, 0, 0))
proc = subprocess.Popen(
    [opencode_bin, workspace, "--standalone", "--session", session_id, "--log-level", "info"],
    stdin=slave,
    stdout=slave,
    stderr=slave,
    cwd=workspace,
)
os.close(slave)

def drain(duration=0.18):
    end = time.time() + duration
    while time.time() < end:
        r, _, _ = select.select([master], [], [], max(0.02, end - time.time()))
        if r:
            try:
                chunk = os.read(master, 16384)
                if not chunk:
                    break
                transcript.write(chunk)
                transcript.flush()
            except OSError:
                break

def send(data: bytes, pause=0.22):
    os.write(master, data)
    drain(pause)

def read_frame():
    return subprocess.check_output([bun_bin, frame_script, transcript_path, "200", "50"], text=True)

def wait_frame(pattern: str, message: str, timeout_s=30.0):
    deadline = time.time() + timeout_s
    last = ""
    while time.time() < deadline:
        drain(0.25)
        last = read_frame()
        if re.search(pattern, last):
            return last
        if proc.poll() is not None:
            break
    print(message, file=sys.stderr)
    print("--- LAST FRAME ---", file=sys.stderr)
    print(last, file=sys.stderr)
    raise SystemExit(1)

try:
    drain(0.15)
    send(
        b"\033]10;rgb:ffff/ffff/ffff\007"
        b"\033]11;rgb:0000/0000/0000\007"
        b"\033P>|xterm(370)\033\\"
        b"\033P1+r4d73=31\033\\"
        b"\033[?1016;2$y\033[?2027;2$y\033[?2031;2$y"
        b"\033[?1004;2$y\033[?2004;2$y\033[?2026;2$y"
        b"\033[?0u\033[?1;2c\033[4;800;1200t\033[1;3R\033[1;3R"
        b"\033]99;i=opentui-notifications:p=0;\007"
        b"\033]1337;Capabilities=\007",
        0.3,
    )

    wait_frame(r"MCP Deck", "MCP Deck did not render in OpenCode 2")
    wait_frame(r"Documentation", "Configured Documentation group did not render in OpenCode 2")
    wait_frame(r"docs", "Real local stdio MCP server 'docs' did not render in OpenCode 2")

    # Exercise sidebar focus shortcut + targeted keymap layer (? help toast) + Esc leave.
    send(b"\033[27u", 0.2)
    send(b"\033[70;6u", 0.3)
    send(b"?", 0.35)
    wait_frame(r"Arrow keys to navigate", "Sidebar focus or targeted keymap layer (?) failed in OpenCode 2")
    send(b"\033[27u", 0.25)

    # Open MCP Deck settings via Ctrl+, and verify Groups -> Group for docs.
    send(b"\033[44;5u", 0.35)
    wait_frame(r"MCP settings", "MCP Deck Settings did not open in OpenCode 2")
    send(b"\r", 0.3)
    wait_frame(r"Documentation", "MCP groups did not show the configured group")
    send(b"\r", 0.3)
    wait_frame(r"Group for docs", "MCP group assignment did not open")
    send(b"\r", 0.6)
    send(b"\033[27u", 0.25)
    send(b"\033[27u", 0.25)
    send(b"\033[27u", 0.25)
    wait_frame(r"docs", "MCP Deck did not return to the sidebar after closing settings")

    # Preferences scope picker.
    send(b"\033[44;5u", 0.3)
    wait_frame(r"MCP settings", "MCP Deck Settings did not reopen in OpenCode 2")
    send(b"\033[B", 0.15)
    send(b"\033[B", 0.15)
    send(b"\r", 0.3)
    wait_frame(r"Preferences scope", "The preferences scope picker did not open in OpenCode 2")
    wait_frame(r"This folder", "The preferences scope picker did not show This folder")
    send(b"\033[27u", 0.25)
    send(b"\033[27u", 0.25)
    wait_frame(r"docs", "MCP Deck did not return to the sidebar after closing the scope picker")

    # Presets dialog.
    send(b"\033[44;5u", 0.3)
    wait_frame(r"MCP settings", "MCP Deck Settings did not reopen for presets in OpenCode 2")
    send(b"\033[B", 0.15)
    send(b"\r", 0.3)
    wait_frame(r"Save current", "MCP presets did not open in OpenCode 2")
    wait_frame(r"Work", "The configured MCP preset did not appear")
    send(b"\033[27u", 0.25)
    send(b"\033[27u", 0.25)
    wait_frame(r"docs", "MCP Deck did not return to the sidebar after closing presets")

    # Behavior toggle (persistMcp: false -> true).
    send(b"\033[44;5u", 0.3)
    wait_frame(r"MCP settings", "MCP Deck Settings did not reopen for behavior in OpenCode 2")
    send(b"\033[B", 0.12)
    send(b"\033[B", 0.12)
    send(b"\033[B", 0.12)
    send(b"\r", 0.5)
    send(b"\033[27u", 0.25)

    send(b"\003", 0.2)
    send(b"\003", 0.25)
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=2)
finally:
    os.close(master)
    transcript.close()
PY

if [[ ! -f "$OPENCODE_V2_SMOKE_MARKER" ]]; then
  printf 'OpenCode 2 wrote no MCP Deck preferences file.\n' >&2
  exit 1
fi

"$bun_bin" --eval 'const doc = await Bun.file(process.env.OPENCODE_V2_SMOKE_MARKER).json(); if (doc.user?.mcpServerGroups?.docs !== "Documentation") throw new Error("The MCP group assignment was not saved in OpenCode 2"); if (doc.global?.behavior?.persistMcp !== true) throw new Error("Remember MCP states did not persist in OpenCode 2")'
plain_transcript="$temporary/transcript.txt"
perl -pe 's/\e\[[0-?]*[ -\/]*[@-~]//g; s/\e\][^\a]*(?:\a|\e\\)//g' "$OPENCODE_V2_SMOKE_TRANSCRIPT" >"$plain_transcript"

if grep -Eqi 'failed to load.*opencode-mcp-deck|error.*dist/tui\.js|PluginModule\.LoadError|Keymap\.Provider is missing' "$plain_transcript"; then
  printf 'OpenCode 2 reported a MCP Deck load error.\n' >&2
  printf 'Transcript: %s\n' "$plain_transcript" >&2
  exit 1
fi

if [[ -d "$OPENCODE_V2_SMOKE_LOG_DIR" ]]; then
  if grep -REqi 'Keymap\.Provider is missing|plugin operation failed.*opencode-mcp-deck|PluginModule\.LoadError.*opencode-mcp-deck' "$OPENCODE_V2_SMOKE_LOG_DIR"; then
    printf 'OpenCode 2 log recorded an opencode-mcp-deck plugin failure.\n' >&2
    grep -REi 'Keymap\.Provider is missing|plugin operation failed.*opencode-mcp-deck|PluginModule\.LoadError.*opencode-mcp-deck' "$OPENCODE_V2_SMOKE_LOG_DIR" >&2
    exit 1
  fi
fi

printf 'OpenCode 2 PTY smoke test passed (host=%s, real stdio MCP + keymap + settings).\n' "$host_version"
