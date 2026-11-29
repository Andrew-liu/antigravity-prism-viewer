#!/bin/sh
# Antigravity Prism Viewer — macOS / Linux / WSL2 One-Click Installer (Zero External Deps)
# Local:  sh ./install.sh
# Remote: curl -fsSL https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.sh | sh
set -eu

REPO_TAR_URL="https://github.com/Andrew-liu/antigravity-prism-viewer/archive/refs/heads/main.tar.gz"
HAS_ACTION=0
for arg in "$@"; do
  case "$arg" in
    --install|--uninstall|--status|--help|-h) HAS_ACTION=1 ;;
  esac
done

find_node_runtime() {
  if command -v node >/dev/null 2>&1; then
    if [ "$(node -p "Number(process.versions.node.split('.')[0])>22||(Number(process.versions.node.split('.')[0])===22&&Number(process.versions.node.split('.')[1])>=13)" 2>/dev/null || true)" = "true" ]; then
      command -v node
      return 0
    fi
  fi
  case "$(uname -s)" in
    Darwin) embedded="${ANTIGRAVITY_USER_DATA_DIR:-$HOME/Library/Application Support/Antigravity}/bin/agy-node" ;;
    *) embedded="${ANTIGRAVITY_USER_DATA_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/Antigravity}/bin/agy-node" ;;
  esac
  if [ -x "$embedded" ]; then
    if [ "$("$embedded" -p "Number(process.versions.node.split('.')[0])>22||(Number(process.versions.node.split('.')[0])===22&&Number(process.versions.node.split('.')[1])>=13)" 2>/dev/null || true)" = "true" ]; then
      printf '%s\n' "$embedded"
      return 0
    fi
  fi
  return 1
}

RUNTIME=$(find_node_runtime || true)
if [ -z "$RUNTIME" ]; then
  printf '%s\n' "Node.js >= 22.13 or Antigravity bundled agy-node not found. Install Node.js 22.13+ or launch Antigravity first." >&2
  exit 1
fi

SCRIPT_DIR=""
if [ -n "${0-}" ] && [ -f "$0" ]; then
  SCRIPT_DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
fi

TMP_DIR=""
cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

SOURCE_ROOT="$SCRIPT_DIR"
if [ -z "$SOURCE_ROOT" ] || [ ! -f "$SOURCE_ROOT/tools/install-plugin.cjs" ]; then
  TMP_DIR=$(mktemp -d)
  printf '%s\n' "[Antigravity Prism Viewer] Downloading latest archive from GitHub..."
  curl -fsSL "$REPO_TAR_URL" | tar -xz -C "$TMP_DIR"
  SOURCE_ROOT=$(find "$TMP_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)
  if [ -z "$SOURCE_ROOT" ] || [ ! -f "$SOURCE_ROOT/tools/install-plugin.cjs" ]; then
    printf '%s\n' "Failed to extract repository archive." >&2
    exit 1
  fi
fi

if [ "$HAS_ACTION" -eq 1 ]; then
  "$RUNTIME" "$SOURCE_ROOT/tools/install-plugin.cjs" "$@"
else
  "$RUNTIME" "$SOURCE_ROOT/tools/install-plugin.cjs" --install "$@"
fi
