// Organic search, measured: for each moment of a past session's dispatching (bench/history.mjs),
// a catalog of cards as of that moment, and a model that searches it with only Grep, Read and Glob
// and names the agent that already did the work (or NEW). Compared with what the session did and
// with the ranked search. Sessions are not saved; at most two run at once.
//
//   node bench/organic.mjs <session id> [--data <dir>] [--model haiku] [--out <file>]
import { spawn } from 'node:child_process'
import { linkSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathsIn } from '../lib/autoroute.mjs'
import { cardName, renderCard } from '../lib/card.mjs'
import { rank } from '../lib/rank.mjs'
import { clip } from '../lib/text.mjs'
import { history } from './history.mjs'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const sid = args[0]
const data = opt('--data', '/tmp/dispatch-bench')
const model = opt('--model', 'haiku')
const root = '/tmp/dispatch-organic'
const { events, cwd, poolAt } = history(sid, data)

// The cards of transcripts that had ended before the first event are shared by every moment.
rmSync(root, { recursive: true, force: true })
const shared = join(root, 'shared')
mkdirSync(shared, { recursive: true })
const t0 = events[0].t
const before = poolAt(t0).filter((e) => e.session !== sid && e.d.turns >= 1)
for (const e of before) writeFileSync(join(shared, cardName(e)), renderCard(e))

function catalogAt(i, t) {
  const dir = join(root, `e${String(i).padStart(2, '0')}`)
  mkdirSync(dir, { recursive: true })
  for (const e of before) linkSync(join(shared, cardName(e)), join(dir, cardName(e)))
  for (const e of poolAt(t).filter((x) => x.session === sid)) writeFileSync(join(dir, cardName(e)), renderCard(e))
  return dir
}

const ask = (text) => `You hand out work to agents. The current folder is a catalog: one Markdown card per past agent or session, with its tasks, last report, files written and read, and steps. The task to hand out:
<<<
${text}
>>>
Cards that say "of session ${sid}" are this session's own subagents: alive and the cheapest to reach.
Find the agent that already did this work and remembers it. Search the cards yourself: Grep with several words (in English and in Russian), file and folder names, with output_mode "count" to see which cards match most; then Read the three to five best cards. Prefer the one whose own tasks were this work. Answer on the last line exactly "ID: <the id from its card>", or "ID: NEW" if none of them did this work.`

function run(dir, prompt) {
  return new Promise((resolve) => {
    const p = spawn('claude', ['-p', '--model', model, '--no-session-persistence', '--max-turns', '14', '--allowedTools', 'Grep Read Glob', '--disallowedTools', 'Bash Write Edit Agent WebFetch WebSearch', '--output-format', 'json', prompt], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    p.stdout.on('data', (b) => (out += b))
    p.on('close', () => {
      try {
        const j = JSON.parse(out)
        resolve({ answer: (String(j.result).match(/ID:\s*([\w-]+)/) || [])[1] || '?', cost: j.total_cost_usd, turns: j.num_turns })
      } catch {
        resolve({ answer: '?', cost: 0, turns: 0 })
      }
    })
  })
}

const jobs = events.map((ev, i) => async () => {
  const text = String(ev.kind === 'send' ? ev.text : `${ev.input.description || ''}\n${ev.input.prompt || ''}`).slice(0, 4000)
  const pool = poolAt(ev.t)
  const ranked = rank(pool, { text, files: pathsIn(text), cwd }, { self: sid, now: ev.t, live: new Map(), busy: new Set() }, { limit: 3 })
  const r = await run(catalogAt(i, ev.t), ask(text))
  return { i, at: new Date(ev.t).toISOString().slice(11, 16), kind: ev.kind, what: clip(ev.what, 50), to: ev.to || '', organic: r.answer, ranked: ranked[0]?.id || '', cost: r.cost, turns: r.turns }
})

const results = []
async function worker() {
  while (jobs.length) results.push(await jobs.shift()())
}
await Promise.all([worker(), worker()])
results.sort((a, b) => a.i - b.i)

const same = (a, b) => a && b && (a.startsWith(b.slice(0, 8)) || b.startsWith(a.slice(0, 8)))
const sends = results.filter((r) => r.kind === 'send')
const summary = {
  sends: sends.length,
  organicSameAsSession: sends.filter((r) => same(r.organic, r.to)).length,
  rankedSameAsSession: sends.filter((r) => same(r.ranked, r.to)).length,
  organicNew: sends.filter((r) => r.organic === 'NEW').length,
  cost: Math.round(results.reduce((s, r) => s + (r.cost || 0), 0) * 100) / 100,
}
writeFileSync(opt('--out', join(root, 'results.json')), JSON.stringify({ summary, results }, null, 2))
console.log(JSON.stringify(summary))
for (const r of results) console.log(`${r.at} ${r.kind} ${r.what} | session → ${r.to.slice(0, 8) || '-'} | organic → ${r.organic.slice(0, 8)} | ranked → ${r.ranked.slice(0, 8)} | ${r.turns} turns`)
