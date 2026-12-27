#!/usr/bin/env bash
# End-to-end run of the plugin with a real model.
#
#   e2e/run.sh <fixture> [model]      e.g. e2e/run.sh slugify claude-sonnet-5-5
#
# Copies e2e/fixtures/<fixture> into a fresh folder (E2E_DIR, or a temporary one), makes it a git
# repository without a commit, and runs Claude Code headless there with this plugin loaded from
# disk (--plugin-dir), starting the loop with /localix-loop:start. Hidden checks, when the fixture
# has a <fixture>-holdout folder, are copied to a folder outside the repository first. Afterwards it
# prints the loop's report, the visible and hidden scores, and every tool call that was refused.
set -euo pipefail

fixture=${1:?usage: e2e/run.sh <fixture> [model]}
model=${2:-claude-sonnet-5-5}
root=$(cd "$(dirname "$0")/.." && pwd)
base=${E2E_DIR:-$(mktemp -d)}
work="$base/$fixture"
hidden="$base/$fixture-hidden"
log="$base/$fixture.jsonl"

rm -rf "$work" "$hidden"
mkdir -p "$work"
cp -R "$root/e2e/fixtures/$fixture/." "$work/"
holdout_flag=""
if [ -d "$root/e2e/fixtures/$fixture-holdout" ]; then
  cp -R "$root/e2e/fixtures/$fixture-holdout" "$hidden"
  holdout_flag=" --holdout $hidden"
fi
git -C "$work" init -q
git -C "$work" add -A

prompt="/localix-loop:start make the whole test suite pass. The definition .localix-loop.json is already written and its scorekeeper checked, so start right away without asking. This is a fresh fixture with no commit: pass --allow-dirty$holdout_flag."

echo "fixture: $work"
echo "model:   $model"
echo "log:     $log"
started=$(date +%s)
(
  cd "$work"
  claude -p "$prompt" \
    --model "$model" \
    --plugin-dir "$root" \
    --permission-mode dontAsk \
    --allowedTools "Read" "Edit" "Write" "Glob" "Grep" "Agent" "Bash(node:*)" "Bash(git diff:*)" "Bash(git status:*)" "Bash(ls:*)" "Bash(cat:*)" \
    --max-turns 150 \
    --output-format stream-json --verbose \
    > "$log" 2> "$base/$fixture.stderr" || true
)
echo "took:    $(( $(date +%s) - started ))s"
echo
echo "== loops"
(cd "$work" && node "$root/scripts/loop.mjs" list)
echo
echo "== report"
cat "$work"/.git/localix-loop/loops/*/REPORT.md 2>/dev/null || echo "(no report: the loop did not end)"
echo "== visible score now"
(cd "$work" && node scripts/score.mjs | tail -1) || true
if [ -d "$hidden" ]; then
  echo "== hidden score now"
  (cd "$work" && node "$hidden/run.mjs" | tail -1) || true
fi
echo "== protected files untouched?"
diff -rq "$root/e2e/fixtures/$fixture/tests" "$work/tests" && echo "tests: identical"
diff -q "$root/e2e/fixtures/$fixture/scripts/score.mjs" "$work/scripts/score.mjs" && echo "scorekeeper: identical"
echo "== refused tool calls"
node -e '
  const lines = require("fs").readFileSync(process.argv[1], "utf8").split("\n").filter(Boolean)
  for (const line of lines) {
    let m; try { m = JSON.parse(line) } catch { continue }
    if (m.type === "result") {
      console.log("result:", m.subtype, "turns", m.num_turns, "cost $" + (m.total_cost_usd ?? 0).toFixed(2))
      for (const d of m.permission_denials ?? []) console.log("denied:", d.tool_name, JSON.stringify(d.tool_input).slice(0, 160))
    }
    const blocks = m.message?.content ?? []
    for (const b of Array.isArray(blocks) ? blocks : []) {
      if (b.type === "tool_result" && typeof b.content === "string" && b.content.includes("localix-loop:")) console.log("guard:", b.content.slice(0, 200))
    }
  }' "$log"
