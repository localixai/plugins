// One session's figures from its rows: what each response cost by model and day, which cache rebuilds
// happened and why, the pauses the keepalive replay reads, the tools used, and what Claude Code billed
// beyond the transcript. Pure: rows in, figures out.
import { prefixOf, ttlOf } from './keepalive.mjs'
import { compactedBetween, compactionsOf } from './compaction.mjs'
import { hiddenUsd, ownTotal, rates, usd } from './prices.mjs'
import { add, contextOf, cost, family, localDay, responseId, responses } from './requests.mjs'
import { overlap } from './overlap.mjs'
import { blankTools, tally } from './tooltally.mjs'

const BIG_CONTEXT = 400000

// A cache rebuild: the cached prefix shrank by half or more and a large write followed.
function rebuildCause(prev, cur, compactions) {
  const gap = (new Date(cur.timestamp) - new Date(prev.timestamp)) / 1000
  const u = cur.message.usage
  if (compactedBetween(compactions, prev.timestamp, cur.timestamp)) return 'compaction'
  if (cur.message.model !== prev.message.model) return 'model switch'
  if (cur.version && prev.version && cur.version !== prev.version) return 'Claude Code upgrade'
  const ttl = u.cache_creation?.ephemeral_1h_input_tokens ? 3600 : 300
  if (gap > ttl) return 'idle past the cache TTL'
  return 'other'
}

// The subagents of a session plus the sidechain lines its main file holds itself (older transcripts
// wrote a subagent's lines there). A line a subagent's own file also holds is counted once, there.
export function withInline(rows, subagents) {
  const own = new Set(subagents.flatMap((s) => responses(s.rows).map(responseId)))
  const inline = rows.filter((r) => r.isSidechain && !(r.type === 'assistant' && own.has(responseId(r))))
  return responses(inline).length ? [...subagents, { type: 'sidechain', rows: inline }] : subagents
}

// Pure: one session's rows plus its subagents' rows ([{ type, rows }]) in, figures out. `id` names the
// session where its rows do not.
export function analyzeSession(rows, subagents = [], id = null) {
  const main = responses(rows).filter((r) => !r.isSidechain)
  const s = {
    turns: main.length, start: main[0]?.timestamp ?? null, end: main.at(-1)?.timestamp ?? null,
    cost: 0, mainCost: 0, hiddenCost: 0, hiddenFrom: null, unpriced: 0, assumed: {}, maxContext: 0, bigContextCost: 0, output: 0, thinking: 0,
    byModel: {}, agents: {}, rebuilds: {}, compactions: [], reads: {}, days: {}, pauses: [],
    tools: { main: blankTools(), subagents: blankTools() }, runs: [],
  }
  // A response the price table cannot price, or prices as an older version of its model (lib/prices.mjs).
  const noted = (r) => {
    const p = usd(r.message.usage, r.message.model)
    if (!p) s.unpriced++
    else if (p.assumed) add(s.assumed, `${r.message.model} as ${p.assumed}`, 1)
  }
  const day = (r) => (s.days[localDay(r.timestamp)] ??= { cost: 0, mainCost: 0, bigContextCost: 0, turns: 0, sessions: 1, byModel: {} })
  const { list, marks, times: compactions } = compactionsOf(rows, main)
  s.compactions = list
  let prev = null
  // The lifetime of the main thread's last cache write, for the keepalive replay (lib/keepalive.mjs).
  let ttl = null
  const sessionId = rows.find((x) => x.sessionId)?.sessionId ?? id
  const pause = (a, b) => {
    const rt = rates(a.message.usage, a.message.model)
    if (!rt || (b && compactedBetween(compactions, a.timestamp, b.timestamp))) return
    const prefix = prefixOf(a.message.usage)
    const at = Date.parse(a.timestamp)
    s.pauses.push({
      at, session: sessionId, prefix, ttl1h: ttl === '1h', gap: b ? Date.parse(b.timestamp) - at : null,
      rewritten: b ? Math.min(b.message.usage.cache_creation_input_tokens ?? 0, prefix) : prefix,
      rates: { read: rt.read, w1: rt.w1, output: rt.output },
    })
  }
  for (const r of main) {
    const u = r.message.usage
    const c = cost(u, r.message.model)
    noted(r)
    const ctx = contextOf(u)
    s.mainCost += c
    add(s.byModel, family(r.message.model), c)
    const d = day(r)
    d.cost += c
    d.mainCost += c
    d.turns++
    add(d.byModel, family(r.message.model), c)
    if (ctx > BIG_CONTEXT) { d.bigContextCost += c; s.bigContextCost += c }
    s.maxContext = Math.max(s.maxContext, ctx)
    s.output += u.output_tokens ?? 0
    s.thinking += u.output_tokens_details?.thinking_tokens ?? 0
    if (prev) {
      const before = prev.message.usage.cache_read_input_tokens ?? 0
      const write = u.cache_creation_input_tokens ?? 0
      if (before > 20000 && (u.cache_read_input_tokens ?? 0) < before / 2 && write > 20000) {
        const e = (s.rebuilds[rebuildCause(prev, r, compactions)] ??= { n: 0, cost: 0 })
        e.n++
        const rate = rates(u, r.message.model)
        if (rate) e.cost += write * (u.cache_creation?.ephemeral_1h_input_tokens ? rate.w1 : rate.w5)
      }
      pause(prev, r)
    }
    ttl = ttlOf({ ...u, ...u.cache_creation }, ttl)
    prev = r
  }
  if (prev) pause(prev, null)
  tally(rows.filter((r) => !r.isSidechain), s.tools.main)
  for (const { type, rows: subRows } of withInline(rows, subagents)) {
    const a = (s.agents[type] ??= { runs: 0, cost: 0, byModel: {} })
    a.runs++
    tally(subRows, s.tools.subagents)
    const run = { type, model: null, requests: 0, maxContext: 0, cost: 0 }
    s.runs.push(run)
    for (const r of responses(subRows)) {
      const c = cost(r.message.usage, r.message.model)
      noted(r)
      run.requests++
      run.cost += c
      run.model = family(r.message.model)
      run.maxContext = Math.max(run.maxContext, contextOf(r.message.usage))
      a.cost += c
      add(a.byModel, family(r.message.model), c)
      const d = day(r)
      d.cost += c
      add(d.byModel, family(r.message.model), c)
    }
  }
  // What the main conversation read again of what its subagents had read (lib/overlap.mjs).
  s.overlap = overlap(rows.filter((r) => !r.isSidechain), withInline(rows, subagents))
  // Reads by path, to spot the same image read again and again.
  const uses = {}
  for (const r of rows) if (r.type === 'assistant') for (const c of r.message?.content ?? []) if (c.type === 'tool_use' && c.name === 'Read') uses[c.id] = c.input?.file_path
  for (const r of rows) {
    if (r.type !== 'user' || !Array.isArray(r.message?.content)) continue
    for (const c of r.message.content) {
      const path = c.type === 'tool_result' && uses[c.tool_use_id]
      if (!path) continue
      add(s.reads, path, 1)
      // Once: a slide writes the results it keeps into the transcript again.
      delete uses[c.tool_use_id]
    }
  }
  // What Claude Code billed beyond these responses (lib/prices.mjs): its own total where it holds,
  // else the summaries' estimate; counted with the main thread, where the summaries were, or spread
  // over the main thread's days when there were none.
  const responsesCost = s.mainCost + Object.values(s.agents).reduce((n, a) => n + a.cost, 0)
  const firstAt = Date.parse(rows.find((r) => r.timestamp)?.timestamp ?? '')
  const h = hiddenUsd(ownTotal(rows.filter((r) => r.type === 'cost-state'), firstAt), responsesCost, marks.reduce((n, m) => n + m.usd, 0))
  s.hiddenFrom = h.from
  const over = marks.length ? marks : main.map((r) => ({ at: r, model: r.message.model, usd: cost(r.message.usage, r.message.model) }))
  const weight = over.reduce((n, m) => n + m.usd, 0)
  if (h.usd > 0 && weight > 0) {
    for (const m of over) {
      const c = (h.usd * m.usd) / weight
      s.hiddenCost += c
      s.mainCost += c
      add(s.byModel, family(m.model), c)
      const d = day(m.at)
      d.cost += c
      d.mainCost += c
      add(d.byModel, family(m.model), c)
    }
  }
  s.cost = s.mainCost + Object.values(s.agents).reduce((n, a) => n + a.cost, 0)
  return s
}
