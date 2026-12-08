#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${1:-$ROOT/dist}"
PYTHON="$(command -v python3 || command -v python || true)"

if [[ -z "$PYTHON" ]]; then
  echo "python3 or python is required to build the ZIP package" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
ROOT="$ROOT" OUT_DIR="$OUT_DIR" "$PYTHON" - <<'PY'
import json
import os
import zipfile

root = os.environ["ROOT"]
out_dir = os.environ["OUT_DIR"]
with open(os.path.join(root, ".devin-plugin", "plugin.json"), encoding="utf-8") as f:
    version = json.load(f).get("version", "unversioned")

out = os.path.join(out_dir, f"gitflic-devin-plugin-v{version}.zip")
include = []
for base, dirs, files in os.walk(root):
    dirs[:] = [d for d in dirs if d not in {".git", "node_modules", "dist", "coverage", "__pycache__"}]
    for name in files:
        if name.endswith(".log") or name.endswith(".zip"):
            continue
        path = os.path.join(base, name)
        rel = os.path.relpath(path, root).replace(os.sep, "/")
        include.append((path, rel))

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for path, rel in sorted(include, key=lambda item: item[1]):
        zf.write(path, rel)

print(f"Created {out}")
PY
