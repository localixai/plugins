#!/usr/bin/env bash
# Fetches the approaches the benchmark compares against, at pinned revisions, into bench/.cache/
# (not in git): Anthropic's official ralph-loop plugin from anthropics/claude-plugins-official.
set -euo pipefail

commit=fd30cee3ecd5a8ee772733c5d20c0f2bae2da2f0
dir="$(cd "$(dirname "$0")" && pwd)/.cache/claude-plugins-official"
if [ -f "$dir/COMMIT" ] && [ "$(cat "$dir/COMMIT")" = "$commit" ]; then
  echo "claude-plugins-official $commit is here"
  exit 0
fi
rm -rf "$dir"
git clone --quiet --filter=blob:none --no-checkout https://github.com/anthropics/claude-plugins-official "$dir"
git -C "$dir" sparse-checkout set plugins/ralph-loop
git -C "$dir" checkout --quiet "$commit"
echo "$commit" > "$dir/COMMIT"
echo "claude-plugins-official $commit: plugins/ralph-loop"
