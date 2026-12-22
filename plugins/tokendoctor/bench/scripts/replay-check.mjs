// How far to trust `tokendoctor-replay`: its estimate for a window, made on runs that never compacted,
// against runs of the same task really made at that window.
//
//   node bench/scripts/replay-check.mjs <window> <run>/<arm> <run>/<arm> [--results <dir>]
//   node bench/scripts/replay-check.mjs 100000 2026-12-22_0442-workday/factory 2026-12-22_0348-workday/factory
//
// The first names the runs that never compacted, the second those at the window, both under
// bench/results. It reads their transcripts, which stay on the machine that ran them (no model call).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { optionValue } from '../../lib/options.mjs'
import { replayAll } from '../../lib/replay.mjs'
import { analyzeSession, usageOf } from '../../lib/sessions.mjs'

const args = process.argv.slice(2)
const [window, wide, narrow] = args
if (!(Number(window) > 0) || !wide || !narrow) {
  console.error('usage: node bench/scripts/replay-check.mjs <window> <run>/<arm> <run>/<arm> [--results <dir>]')
  process.exit(2)
}
const results = optionValue(args, '--results') ?? fileURLToPath(new URL('../results/', import.meta.url))

/** The transcript's rows of every repetition of an arm. */
function runs(name) {
  const [run, arm] = name.split('/')
  return readdirSync(join(results, run))
    .filter((dir) => dir.replace(/-\d+$/, '') === arm)
    .map((dir) => gunzipSync(readFileSync(join(results, run, dir, 'transcript.jsonl.gz'))).toString('utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)))
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const percent = (x) => `${Math.round(x * 100)}%`

const estimates = runs(wide).map((rows) => replayAll([{ ...usageOf(rows), agents: 0 }], [Number(window)])[0])
// The summaries' own requests are counted on both sides.
const live = runs(narrow).map((rows) => analyzeSession(rows)).map((s) => s.cost + s.hiddenCost)
const before = mean(estimates.map((r) => r.real))
const after = mean(estimates.map((r) => r.replayed))
const [said, saved] = [1 - after / before, 1 - mean(live) / before]
const size = `${Number(window) / 1000}K`
console.log(`never compacted: $${before.toFixed(3)} (${estimates.length} runs)`)
console.log(`the replay at ${size}: $${after.toFixed(3)}, ${percent(said)} saved`)
console.log(`live runs at ${size}: $${mean(live).toFixed(3)} (${live.length} runs), ${percent(saved)} saved, ${percent(saved / said)} of what the replay said`)
