// Who already did work like this task: every indexed transcript scored against it, with the reasons.
// Pure: digests, a query and a view of what is alive in, a sorted list out. The score is a shortlist
// for the model, which makes the choice (D3): it reads the reasons and `dispatch show`.
import { titleOf } from './digest.mjs'
import { words } from './text.mjs'

const K1 = 1.2
const B = 0.75
const DAY = 864e5
const HALF_LIFE = 7 // days for a past transcript's weight to halve
const FLOOR = 0.25 // an old transcript that matches well still shows
const MIN_TURNS = 2
const TERMS = 24 // the rarest words of a task that make the query
const TASK_WEIGHT = 3 // each of them found in the transcript's own tasks
const RARE = 0.03 // a task word counts when at most this share of transcripts have it

// At equal relevance: an agent of this session first, then a live session, then the past.
const KIND_WEIGHT = { sub: 1.15, peer: 1.05, 'past-sub': 1, past: 0.95 }

/**
 * Where a transcript stands from this session: `sub` (a subagent of this session), `peer` (another
 * session that is running), `past-sub`, `past`; null for this session itself.
 */
export function whereOf(e, view) {
  if (e.kind === 'main') {
    if (e.session === view.self) return null
    return view.live.has(e.session) ? 'peer' : 'past'
  }
  return e.session === view.self ? 'sub' : 'past-sub'
}

/** Whether a candidate is working now, and where. */
function busyOf(e, where, view) {
  if (where === 'sub') return view.busy.has(e.agent) ? 'busy' : ''
  if (where === 'peer') return view.live.get(e.session)?.status === 'busy' ? 'busy' : ''
  // A subagent of a running session that has not finished is that session's, working now.
  if (where === 'past-sub' && view.live.has(e.session) && e.meta && e.meta.finished !== true) return 'busy elsewhere'
  return ''
}

const pathWords = (p) => words(p.split('/').slice(-3).join(' '))

const matcher = (f) => (f.startsWith('/') ? (p) => p === f : (p) => p === f || p.endsWith(`/${f}`))

/** For each file a task names, how many transcripts wrote it: a file many wrote says little. */
function writersOf(pool, files) {
  const count = new Map(files.map((f) => [f, 0]))
  for (const e of pool) for (const f of files) if (Object.keys(e.d.writes).some(matcher(f))) count.set(f, count.get(f) + 1)
  return count
}

const SPECIFIC = 3 // a file at most this many transcripts wrote is evidence of the same work

function fileScore(d, files, writers) {
  let score = 0
  let strong = false
  const hits = []
  for (const f of files) {
    const match = matcher(f)
    const specific = writers.get(f) <= SPECIFIC
    const w = Object.keys(d.writes).find(match)
    const r = !w && Object.keys(d.reads).find(match)
    if (w) {
      score += specific ? 3 : 0.5
      strong ||= specific
      hits.push(`wrote ${w.split('/').pop()}${specific ? '' : ' (common)'}`)
    } else if (r) {
      score += specific ? 0.5 : 0
      hits.push(`read ${r.split('/').pop()}`)
    } else {
      const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : ''
      const near = dir && Object.keys(d.writes).find((p) => p.startsWith(dir) || p.includes(`/${dir}`))
      if (near) {
        score += 0.5
        hits.push(`wrote in ${dir.split('/').filter(Boolean).pop()}/`)
      }
    }
  }
  return { score, hits, strong }
}

function placeScore(cwd, here) {
  if (!cwd || !here) return 0
  if (cwd === here) return 1
  return cwd.startsWith(`${here}/`) || here.startsWith(`${cwd}/`) ? 0.5 : 0
}

const ageText = (ms) => {
  const m = Math.max(0, ms) / 60000
  if (m < 60) return `${Math.round(m)}m ago`
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

/** Keeps one of each set of transcripts that share a first row (a copy and its original). */
function distinct(entries) {
  const best = new Map()
  for (const e of entries) {
    const key = e.d.head || e.path
    const had = best.get(key)
    if (!had || (e.where === 'sub' && had.where !== 'sub') || (had.where !== 'sub' && e.d.last > had.d.last)) best.set(key, e)
  }
  return [...best.values()]
}

/**
 * The candidates for `query` ({ text, files, cwd }) among index entries, best first. `view` is
 * { self, now, live: Map(sessionId → { name, status }), busy: Set(agentId) }.
 */
export function rank(entries, query, view, { limit = 5 } = {}) {
  const pool = distinct(
    entries
      .filter((e) => e.d.turns >= MIN_TURNS)
      .map((e) => ({ ...e, where: whereOf(e, view) }))
      .filter((e) => e.where),
  )
  // A long brief shares common words with every session; the words it repeats that few sessions
  // have name its work. The query is the TERMS heaviest by that weight (log of the brief's count
  // times the rarity), among words some transcript has. Measured with bench/replay.mjs.
  const said = [...words(query.text), ...(query.files || []).flatMap(pathWords)]
  const qtf = new Map()
  for (const w of said) qtf.set(w, (qtf.get(w) || 0) + 1)
  const all = [...qtf.keys()]
  const df = new Map(all.map((w) => [w, 0]))
  let total = 0
  for (const e of pool) {
    let len = 0
    for (const v of Object.values(e.d.bag)) len += v
    e.len = len
    total += len
    for (const w of all) if (e.d.bag[w]) df.set(w, df.get(w) + 1)
  }
  const n = pool.length
  const idf = (w) => Math.log(1 + (n - df.get(w) + 0.5) / (df.get(w) + 0.5))
  const weight = (w) => Math.log(1 + qtf.get(w)) * idf(w)
  const qWords = all.filter((w) => df.get(w) > 0).sort((a, b) => weight(b) - weight(a)).slice(0, TERMS)
  const avg = total / (n || 1) || 1
  const writers = writersOf(pool, query.files || [])
  const out = []
  for (const e of pool) {
    const terms = []
    let text = 0
    for (const w of qWords) {
      const tf = e.d.bag[w]
      if (!tf) continue
      const s = (idf(w) * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * e.len) / avg))
      text += s
      terms.push([w, s])
    }
    // The task words: what it was asked and reported, and the name it was given. Only rare ones
    // count: a word in many sessions' tasks ("queue", "json") says nothing about this one.
    const asked = new Set([...Object.keys(e.d.tbag || {}), ...words(e.meta?.description)])
    const tasks = qWords.filter((w) => asked.has(w) && df.get(w) <= Math.max(1, RARE * n))
    const files = fileScore(e.d, query.files || [], writers)
    const place = placeScore(e.d.cwd, query.cwd)
    if (text === 0 && files.score === 0) continue
    const busy = busyOf(e, e.where, view)
    const live = e.where === 'sub' || e.where === 'peer'
    const age = view.now - e.d.last
    const recency = live ? 1 : Math.max(FLOOR, 0.5 ** (age / DAY / HALF_LIFE))
    const cost = e.d.context > 300e3 ? 0.7 : e.d.context > 150e3 ? 0.85 : 1
    const score = (text + 2 * files.score + place + TASK_WEIGHT * tasks.length) * recency * cost * KIND_WEIGHT[e.where]
    terms.sort((a, b) => b[1] - a[1])
    out.push({
      id: e.kind === 'sub' ? e.agent : e.session,
      kind: e.kind,
      agentType: e.meta?.agentType || '',
      where: e.where,
      busy,
      name: view.live.get(e.session)?.name || '',
      title: titleOf(e.d, e.meta),
      score: Math.round(score * 100) / 100,
      terms: terms.slice(0, 5).map(([w]) => w),
      tasks, // the brief's rare words found in what it was asked or reported
      files: files.hits.slice(0, 4),
      fileStrong: files.strong, // it wrote a file the brief names that few others wrote
      age: ageText(age),
      context: e.d.context,
      compactions: e.d.compactions,
      cwd: e.d.cwd,
      session: e.session,
      path: e.path,
    })
  }
  out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
  return out.slice(0, limit)
}
