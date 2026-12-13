// Replays a past session's dispatching against dispatch's ranked search (bench/history.mjs).
//
//   node bench/replay.mjs <session id> [--data <dir>] [--summary | --json]
//
// The index of other transcripts is the plugin's own (`--data`, built if missing).
import { decide, pathsIn } from '../lib/autoroute.mjs'
import { rank } from '../lib/rank.mjs'
import { clip } from '../lib/text.mjs'
import { history } from './history.mjs'

const args = process.argv.slice(2)
const sid = args[0]
const data = args.includes('--data') ? args[args.indexOf('--data') + 1] : '/tmp/dispatch-bench'
const { events, cwd, poolAt } = history(sid, data)

const out = []
for (const ev of events) {
  const pool = poolAt(ev.t)
  const text = ev.kind === 'send' ? ev.text : `${ev.input.description || ''}\n${ev.input.prompt || ''}`
  const query = { text: String(text).slice(0, 4000), files: pathsIn(text), cwd }
  const view = { self: sid, now: ev.t, live: new Map(), busy: new Set() }
  const found = rank(pool, query, view, { limit: 50 })
  const row = { at: new Date(ev.t).toISOString().slice(11, 16), kind: ev.kind, what: clip(ev.what, 60), top: found.slice(0, 3).map((c) => `${c.id.slice(0, 8)} ${clip(c.title, 34)}`) }
  if (ev.kind === 'send') {
    row.to = ev.to.slice(0, 8)
    const pos = found.findIndex((c) => c.id === ev.to)
    row.rank = pos < 0 ? '-' : pos + 1
    const ownOnly = found.filter((c) => c.where === 'sub')
    row.amongOwn = ownOnly.findIndex((c) => c.id === ev.to) + 1 || '-'
  } else {
    const cands = found.map((c) => ({ ...c, card: '' }))
    const d = decide({ input: ev.input, inSubagent: false, state: { passed: [] }, candidates: cands, busy: new Set(), cmd: 'D' })
    const first = found.find((c) => c.id.startsWith((d.reason?.match(/^1\. (\S+)/m) || [])[1] || '-'))
    row.hook = d.decision === 'deny' ? `stop → ${first.id.slice(0, 8)} [tasks: ${first.tasks.join(',')}; ${first.files.join(',')}]` : 'allow'
  }
  out.push(row)
}

const sends = out.filter((r) => r.kind === 'send')
const hit = (k) => sends.filter((r) => r.amongOwn !== '-' && r.amongOwn <= k).length
const summary = `sends ${sends.length}: first among this session's agents ${hit(1)}, in top 2 ${hit(2)}; first overall ${sends.filter((r) => r.rank === 1).length}; spawns stopped ${out.filter((r) => r.kind === 'spawn' && r.hook !== 'allow').length} of ${out.filter((r) => r.kind === 'spawn').length}`
if (args.includes('--summary')) console.log(summary)
else if (args.includes('--json')) console.log(JSON.stringify({ summary, out }, null, 2))
else {
  console.log(summary)
  for (const r of out) console.log([r.at, r.kind, r.kind === 'send' ? `→ ${r.to} rank ${r.rank} (own ${r.amongOwn})` : r.hook, '|', r.what, '|', r.top.join(' ; ')].join(' '))
}
