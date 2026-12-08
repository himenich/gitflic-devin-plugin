#!/usr/bin/env bash
set -euo pipefail

SOURCE="${1:-https://github.com/himenich/gitflic-devin-plugin.git}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v devin >/dev/null 2>&1; then
  echo "Devin CLI was not found. Install Devin or add devin to PATH." >&2
  exit 1
fi

if ! devin auth status >/dev/null 2>&1; then
  echo "Devin CLI is not logged in. Run: devin auth login" >&2
  exit 1
fi

if [[ "$SOURCE" == "--local" ]]; then
  echo "Installing linked local plugin from $ROOT ..."
  devin plugins install --local -y "$ROOT"
else
  echo "Installing GitFlic plugin from $SOURCE ..."
  devin plugins install -y "$SOURCE"
fi

echo
echo "Installed. Start a new Devin session, then configure Customize -> MCPs -> gitflic -> Connect."
echo "Cloud default: https://api.gitflic.ru"
echo "Self-hosted: set GITFLIC_API_URL to your instance URL or /rest-api endpoint."
