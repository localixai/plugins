// How good the hook's holds are, on the person's own history: every task a session sent to one of its
// subagents (SendMessage), taken as if it had been a new Agent call of that agent's type. The agent it
// really went to is the right answer. For new agents, where no answer is known, it counts how many
// would be held. Each moment sees only what was there then (bench/history.mjs). No model, no network.
//
//   node bench/holds.mjs [--sessions 5] [--data <dir>] [--list]
//
// The sessions are those of the last 30 days with the most hand-offs, at most 22 hand-offs and 14 new
// agents of each; about 12 s a session. `--list` prints what was asked and whom the hook would name.
import { readFileSync } from 'node:fs'
import { decide, pathsIn } from '../lib/autoroute.mjs'
import { refresh } from '../lib/index.mjs'
import { configDir } from '../lib/paths.mjs'
import { rank } from '../lib/rank.mjs'
import { clip } from '../lib/text.mjs'
import { history } from './history.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
const SESSIONS = Number(option('--sessions', 5))
const DATA = option('--data', '/tmp/dispatch-bench')
const HAND_OFFS = 22
const NEW = 14
const every = (list, most) => list.filter((_, i) => i % Math.max(1, Math.ceil(list.length / most)) === 0)

// A session's hand-offs are counted by the text of its transcript: no row is decoded for it.
const sessions = refresh(configDir(), DATA, { since: Date.now() - 30 * 864e5 })
  .filter((e) => e.kind === 'main' && e.size < 400e6)
  .map((e) => ({ id: e.session, sent: readFileSync(e.path, 'latin1').split('"name":"SendMessage"').length - 1 }))
  .filter((s) => s.sent > 1)
  .sort((a, b) => b.sent - a.sent)
  .slice(0, SESSIONS)

const sent = { all: 0, held: 0, first: 0, named: 0, far: 0, farFirst: 0 }
const fresh = { all: 0, held: 0, far: 0 }
for (const { id } of sessions) {
  const { events, cwd, poolAt } = history(id, DATA)
  const long = events.filter((e) => e.kind === 'spawn' || String(e.text ?? '').length > 80)
  const state = { passed: [] } // what this session has been told, as the hook keeps it
  for (const ev of [...every(long.filter((e) => e.kind === 'send'), HAND_OFFS), ...every(long.filter((e) => e.kind === 'spawn'), NEW)]) {
    const pool = poolAt(ev.t)
    const type = ev.kind === 'send' ? pool.find((e) => e.agent === ev.to)?.meta?.agentType || 'general-purpose' : ev.input.subagent_type || ''
    const input = ev.kind === 'send' ? { subagent_type: type, description: ev.what, prompt: ev.text } : ev.input
    const text = `${input.description || ''}\n${String(input.prompt || '').slice(0, 4000)}`
    const view = { self: id, now: ev.t, live: new Map(), busy: new Set() }
    const candidates = rank(pool, { text, files: pathsIn(text), cwd }, view, { limit: 12 })
    const { decision, reason, notes = [] } = decide({ input, inSubagent: false, state, candidates, busy: new Set(), cmd: 'D' })
    state.passed.push(...notes)
    const far = notes.some((note) => note.startsWith('offered ')) // named for standing far ahead alone
    const names = decision === 'deny' ? [...reason.matchAll(/^\d\. ([^\s:]+):/gm)].map((m) => m[1]) : []
    const count = ev.kind === 'send' ? sent : fresh
    count.all++
    if (names.length) count.held++
    if (far) count.far++
    if (ev.kind === 'send' && names[0] === ev.to) sent.first++
    if (far && ev.kind === 'send' && names[0] === ev.to) sent.farFirst++
    if (ev.kind === 'send' && names.includes(ev.to)) sent.named++
    if (args.includes('--list') && names.length) console.log(`${ev.kind === 'send' ? (names[0] === ev.to ? 'right' : 'WRONG') : 'new  '} ${clip(ev.what || '', 60)} → ${clip(candidates.find((c) => c.id === names[0]).title, 60)}`)
  }
}
const share = (n, of) => `${n} of ${of} (${Math.round((100 * n) / (of || 1))}%)`
console.log(`${sessions.length} sessions. Hand-offs: held ${share(sent.held, sent.all)}; of those the right agent is named first in ${share(sent.first, sent.held)}, at all in ${share(sent.named, sent.held)}. New agents held: ${share(fresh.held, fresh.all)}.`)
console.log(`For standing far ahead alone: ${sent.far} hand-offs held, the right agent first in ${sent.farFirst}; ${fresh.far} new agents.`)
