#!/usr/bin/env bash
# Type-checks the mod (hooks/ui.tsx) against the running Claude Code's plugin API.
#
# The API's declarations are written by the engine: beside the mod as .claude-plugin/types/ once a
# session has loaded it from this folder, or by the plugin-authoring skill into its own folder.
# Pass that file as $1 when .claude-plugin/types/ does not exist yet.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
api=${1:-$root/.claude-plugin/types/claude-code/index.d.ts}
if [ ! -f "$api" ]; then
  echo "no API declarations at $api: load the plugin in a session once, or pass the file" >&2
  exit 2
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/tsconfig.json" <<EOF
{
  "compilerOptions": {
    "target": "es2023", "lib": ["es2023"], "types": [],
    "module": "esnext", "moduleResolution": "bundler",
    "strict": true, "noUncheckedIndexedAccess": true,
    "noEmit": true, "skipLibCheck": true,
    "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment"
  },
  "files": ["$api", "$root/hooks/ui.tsx", "$root/types/index.d.ts"]
}
EOF
npx --yes -p typescript@5.9.3 tsc -p "$tmp/tsconfig.json"
echo "the mod type-checks"
