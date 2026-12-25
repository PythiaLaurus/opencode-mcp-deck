#!/usr/bin/env bash

set -Eeuo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="opencode-mcp-deck-screenshots:local"
mode="${1:-generate}"
scenes=(hero sidebar-mcp mcp-error settings-scope mcp-presets mcp-preset-actions mcp-preset-preview text-fallback settings-mcp-groups no-corner-mcp-preview settings-mcp mcp-assignment mcp-clear)

file_for_scene() {
  case "$1" in
    hero) printf '%s\n' 01-hero-sidebar.png ;;
    sidebar-mcp) printf '%s\n' 08-mcp-sidebar.png ;;
    settings-scope) printf '%s\n' 14-settings-scope.png ;;
    mcp-presets) printf '%s\n' 21-mcp-presets.png ;;
    mcp-preset-actions) printf '%s\n' 22-mcp-preset-actions.png ;;
    mcp-preset-preview) printf '%s\n' 23-mcp-preset-preview.png ;;
    text-fallback) printf '%s\n' 28-text-fallback.png ;;
    settings-mcp-groups) printf '%s\n' 31-mcp-groups.png ;;
    mcp-error) printf '%s\n' 32-mcp-error.png ;;
    no-corner-mcp-preview) printf '%s\n' 36-no-corner-font-mcp-preview.png ;;
    settings-mcp) printf '%s\n' 99-mcp-settings.png ;;
    mcp-assignment) printf '%s\n' 100-mcp-assignment.png ;;
    mcp-clear) printf '%s\n' 101-mcp-clear.png ;;
    *) return 1 ;;
  esac
}

if [[ "$mode" != "generate" && "$mode" != "--verify" ]]; then
  printf 'Usage: %s [--verify]\n' "$0" >&2
  exit 2
fi

temporary=
output="$root/screenshots"
if [[ "$mode" == "--verify" ]]; then
  temporary="$(mktemp -d)"
  output="$temporary"
  trap 'rm -rf "$temporary"' EXIT
fi

bun run build
docker build --platform linux/arm64 -f "$root/screenshots/harness/Dockerfile" -t "$image" "$root"

for scene in "${scenes[@]}"; do
  file="$(file_for_scene "$scene")"
  fixture_scene="$scene"
  no_corner_font=false
  case "$scene" in
    no-corner-mcp-preview) fixture_scene=mcp-preset-preview; no_corner_font=true ;;
  esac
  docker run --rm --platform linux/arm64 \
    -e "SCREENSHOT_SCENE=$fixture_scene" \
    -e "SCREENSHOT_NO_CORNER_FONT=$no_corner_font" \
    -e "SCREENSHOT_OUTPUT=$file" \
    -v "$output:/out" \
    "$image"
done

if [[ "$mode" == "--verify" ]]; then
  different=false
  for scene in "${scenes[@]}"; do
    file="$(file_for_scene "$scene")"
    if ! cmp -s "$root/screenshots/$file" "$output/$file"; then
      printf 'Screenshot is not reproducible: screenshots/%s\n' "$file" >&2
      diagnostics="$root/screenshots/verification-failure"
      mkdir -p "$diagnostics"
      cp "$root/screenshots/$file" "$diagnostics/expected-$file"
      cp "$output/$file" "$diagnostics/actual-$file"
      different=true
    fi
  done
  if [[ "$different" == "true" ]]; then exit 1; fi
  printf 'All screenshots match the committed deterministic captures.\n'
fi
