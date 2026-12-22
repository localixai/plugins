// Totals and findings over many sessions: where the cost went, what it says about the compaction
// window, subagents, long sessions, cache rebuilds, re-reads and the keepalive, and one row per day.
// Pure: sessions (lib/analyze.mjs) in, figures out.
import { homedir } from 'node:os'
import { replay as keepaliveReplay } from './keepalive.mjs'
import { REREAD_WINDOW } from './compaction.mjs'
import { add, round2, TOP_FAMILIES } from './requests.mjs'
import { blankOverlap, mergeOverlap } from './overlap.mjs'
import { blankTools, mergeTools } from './tooltally.mjs'

const BIG_CONTEXT = 400000
const LONG_SESSION_TURNS = 500
const DATE = /^\d{4}-\d{2}-\d{2}$/
const IMAGE = /\.(png|jpe?g|gif|webp)$/i

// Pure: sessions in, totals and findings out.
export function summarize(sessions) {
  const t = { sessions: sessions.length, cost: 0, mainCost: 0, hiddenCost: 0, unpriced: 0, assumed: {}, bigContextCost: 0, output: 0, thinking: 0, byModel: {}, agents: {}, rebuilds: {}, compactions: [] }
  const reads = {}
  const tools = { main: blankTools(), subagents: blankTools() }
  const runs = []
  const redone = blankOverlap()
  for (const s of sessions) {
    mergeOverlap(redone, s.overlap)
    if (s.tools) { mergeTools(tools.main, s.tools.main); mergeTools(tools.subagents, s.tools.subagents) }
    runs.push(...(s.runs ?? []))
    t.cost += s.cost
    t.mainCost += s.mainCost
    t.hiddenCost += s.hiddenCost ?? 0
    t.unpriced += s.unpriced ?? 0
    for (const [k, n] of Object.entries(s.assumed ?? {})) add(t.assumed, k, n)
    t.bigContextCost += s.bigContextCost
    t.output += s.output
    t.thinking += s.thinking
    t.compactions.push(...s.compactions)
    for (const [m, c] of Object.entries(s.byModel)) add(t.byModel, m, c)
    for (const [k, e] of Object.entries(s.rebuilds)) {
      const x = (t.rebuilds[k] ??= { n: 0, cost: 0 })
      x.n += e.n
      x.cost += e.cost
    }
    for (const [type, a] of Object.entries(s.agents)) {
      const x = (t.agents[type] ??= { runs: 0, cost: 0, byModel: {} })
      x.runs += a.runs
      x.cost += a.cost
      for (const [m, c] of Object.entries(a.byModel)) add(x.byModel, m, c)
    }
    for (const [p, n] of Object.entries(s.reads)) add(reads, p, n)
  }
  const share = (x) => x / (t.cost || 1)
  const findings = []

  const big = t.bigContextCost / (t.mainCost || 1)
  const preTokens = t.compactions.map((c) => c.preTokens).filter(Boolean)
  const avgPre = preTokens.length ? preTokens.reduce((a, b) => a + b, 0) / preTokens.length : 0
  if (big > 0.3) {
    findings.push({
      id: 'late-compaction', severity: 'warn',
      title: `${Math.round(big * 100)}% of main-thread cost was spent with more than ${BIG_CONTEXT / 1000}K tokens in context`,
      detail:
        (avgPre ? `Compaction ran at about ${Math.round(avgPre / 1000)}K tokens on average. ` : '') +
        'Every turn re-sends the whole context, so turns late in a long conversation cost the most. ' +
        'Claude Code 2.1.334 and later compacts near 400K by itself; past that point were an older version, a larger ' +
        'window saved with /autocompact, a resumed conversation or a scheduled task. `/autocompact` shows your window, ' +
        '`/autocompact auto` returns to the default, a smaller one compacts earlier still; /clear between unrelated tasks starts fresh.',
      doc: 'https://code.claude.com/docs/en/model-config.md#sessions-that-run-past-400k-on-auto',
    })
  }

  const expensive = Object.entries(t.agents)
    .map(([type, a]) => ({ type, ...a, top: TOP_FAMILIES.reduce((n, f) => n + (a.byModel[f] ?? 0), 0) }))
    .filter((a) => share(a.top) > 0.05)
    .sort((a, b) => b.top - a.top)
  if (expensive.length) {
    const forks = expensive.some((a) => a.type === 'fork')
    findings.push({
      id: 'subagents-on-top-model', severity: 'warn',
      title: `Subagents on Opus, Fable or Mythos made ${Math.round(share(expensive.reduce((n, a) => n + a.top, 0)) * 100)}% of all cost`,
      detail:
        expensive.map((a) => `${a.type}: ${a.runs} runs, ${Math.round(share(a.top) * 100)}%`).join('; ') +
        '. CLAUDE_CODE_SUBAGENT_MODEL sets the model for subagents without their own, and an agent ' +
        'named Explore overrides the built-in one (`tokendoctor-audit` covers both).' +
        (forks ? ' Forks always run on the main session\'s model, so they cost what the main thread costs.' : ''),
      doc: 'https://code.claude.com/docs/en/sub-agents.md#choose-a-model',
    })
  }

  const long = sessions.filter((s) => s.turns >= LONG_SESSION_TURNS)
  if (long.length) {
    findings.push({
      id: 'long-sessions', severity: 'info',
      title: `${long.length} session(s) ran ${LONG_SESSION_TURNS}+ turns`,
      detail:
        `They made ${Math.round(share(long.reduce((n, s) => n + s.cost, 0)) * 100)}% of all cost. ` +
        'A long session keeps old work in context; /clear between tasks, or a new session, is cheaper ' +
        'than compacting the same conversation again and again.',
      doc: 'https://code.claude.com/docs/en/costs.md#manage-context-proactively',
    })
  }

  const idle = t.rebuilds['idle past the cache TTL']
  if (idle && share(idle.cost) > 0.01) {
    findings.push({
      id: 'idle-cache-rebuilds', severity: 'info',
      title: `${idle.n} cache rebuild(s) after the prompt cache expired`,
      detail:
        `Coming back after the cache TTL re-writes the whole context (${Math.round(share(idle.cost) * 1000) / 10}% of all cost here). ` +
        '/clear or /compact before a long break makes the next message cheaper.',
      doc: 'https://code.claude.com/docs/en/prompt-caching.md',
    })
  }

  // What a compaction lost, by kind: files read before it and read again right after.
  const kinds = { summary: t.compactions.filter((c) => c.summary), slide: t.compactions.filter((c) => !c.summary) }
  const per = (list) => list.reduce((n, c) => n + (c.rereads ?? 0), 0) / (list.length || 1)
  if (kinds.summary.length >= 3 && per(kinds.summary) >= 1) {
    const slid = kinds.slide.length >= 3 ? ` After the ${kinds.slide.length} slides: ${per(kinds.slide).toFixed(1)}.` : ''
    findings.push({
      id: 'rereads-after-compaction', severity: 'info',
      title: `After a summary, Claude read ${per(kinds.summary).toFixed(1)} files again on average`,
      detail:
        `Files read before each of ${kinds.summary.length} summaries and read again within the next ${REREAD_WINDOW} requests.${slid} ` +
        'A re-read is context the summary lost and the model fetched again, a cost the token counts of the summary do not show. ' +
        'A `# Compact instructions` section in CLAUDE.md can tell the summary which files to keep, and compacting between tasks ' +
        '(`/compact` at a natural break) leaves less half-done work to lose.',
      doc: 'https://code.claude.com/docs/en/costs.md#manage-context-proactively',
    })
  }

  // Text files are re-read after edits as a matter of course; images are the costly repeat.
  const reread = Object.entries(reads).filter(([p, n]) => n >= 3 && IMAGE.test(p)).sort((a, b) => b[1] - a[1])
  if (reread.length) {
    findings.push({
      id: 'images-read-repeatedly', severity: 'info',
      title: `${reread.length} image(s) were read 3 or more times`,
      detail:
        reread.slice(0, 5).map(([p, n]) => `${p.replace(homedir(), '~')} (${n}x)`).join('; ') +
        '. Each read adds the image to context again. Describe what matters in text once, or crop to the part that changed.',
      doc: 'https://code.claude.com/docs/en/costs.md',
    })
  }

  // Keeping the cache warm through pauses (tokendoctor.keepalive): what it would have done here.
  const kept = keepaliveReplay(sessions.flatMap((s) => s.pauses ?? []))
  t.keepalive = { ...kept, savedUsd: round2(kept.savedUsd), pingUsd: round2(kept.pingUsd), netUsd: round2(kept.netUsd) }
  if (kept.kept >= 2 && share(kept.netUsd) > 0.01) {
    findings.push({
      id: 'keepalive-would-save', severity: 'info',
      title: `Keeping the prompt cache warm through pauses would have saved ${Math.round(share(kept.netUsd) * 1000) / 10}% here`,
      detail:
        `Of ${kept.pauses} pauses longer than 54 minutes, ${kept.kept} would have come back to a warm cache: $${round2(kept.savedUsd)} of cache ` +
        `rewrites saved for $${round2(kept.pingUsd)} of pings (${kept.pings}). In ${kept.wasted} the pings ran out first` +
        (kept.early ? `, and in ${kept.early} you came back within the hour, when the cache was warm anyway. ` : '. ') +
        'tokendoctor.keepalive sends a one-word fork of the conversation shortly before its one-hour cache expires, ' +
        'for contexts of 200K and more, and never on a cache that may be cold: `/tokendoctor keepalive on`.',
      doc: 'https://localix.ai/plugins/docs/tokendoctor/keepalive',
    })
  }

  // Delegation that did not save the reading: the files a subagent read, read again by the main conversation.
  if (redone.runs >= 10 && redone.redone / redone.runs >= 0.25) {
    findings.push({
      id: 'subagent-work-redone', severity: 'info',
      title: `After ${redone.redone} of ${redone.runs} subagent runs that read files, the main conversation read the same files again`,
      detail:
        `${redone.files} files, ${Math.round(redone.chars / 1000)}K characters of output read a second time; files the conversation ` +
        'went on to edit are not counted. A subagent returns a summary, so when the conversation needs the files themselves it ' +
        'reads them anyway and pays for both. Delegation pays for independent work run in parallel and for output too large to ' +
        'keep; for a lookup the conversation will need, read in the conversation, or ask the subagent for paths and lines.',
      doc: 'https://code.claude.com/docs/en/sub-agents.md',
    })
  }

  return { totals: t, findings, usage: { ...usage(tools, runs), subagentReadsRedone: redone } }
}

// Raw figures for the model reading the report to draw its own conclusions from: the tools each side
// used and how much they printed, the Bash calls that only printed a file or waited in a loop, the
// files read most often, and how large the subagent runs grew.
function usage(tools, runs) {
  const side = (t) => ({
    tools: Object.fromEntries(Object.entries(t.byTool).sort((a, b) => b[1].chars - a[1].chars).slice(0, 12)),
    bash: t.bash,
  })
  const files = {}
  mergeTools({ byTool: {}, bash: blankTools().bash, files }, tools.main)
  mergeTools({ byTool: {}, bash: blankTools().bash, files }, tools.subagents)
  const sizes = runs.map((r) => r.requests).sort((a, b) => a - b)
  const at = (q) => sizes[Math.min(sizes.length - 1, Math.floor(q * sizes.length))] ?? 0
  return {
    main: side(tools.main),
    subagents: side(tools.subagents),
    filesReadMost: Object.entries(files).sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([path, times]) => ({ path: path.replace(homedir(), '~'), times })),
    subagentRuns: {
      runs: runs.length,
      requests: { median: at(0.5), p90: at(0.9), max: sizes.at(-1) ?? 0 },
      over200KContext: runs.filter((r) => r.maxContext > 200_000).length,
      largest: [...runs].sort((a, b) => b.cost - a.cost).slice(0, 5)
        .map((r) => ({ type: r.type, model: r.model, requests: r.requests, maxContext: r.maxContext })),
    },
  }
}

// Pure: sessions in, one row per local day (sessions counts the sessions active that day). Costs are
// dollars at API list prices; `unit: 'usd'` tells them from rows written before 0.5.1, which were in
// input-token equivalents.
export function daily(sessions) {
  const out = {}
  for (const s of sessions) {
    for (const [date, d] of Object.entries(s.days ?? {})) {
      // A day key that is no date (a row without a valid time) is left out.
      if (!DATE.test(date)) continue
      const x = (out[date] ??= { date, unit: 'usd', cost: 0, mainCost: 0, bigContextCost: 0, turns: 0, sessions: 0, byModel: {} })
      x.cost += d.cost
      x.mainCost += d.mainCost
      x.bigContextCost += d.bigContextCost
      x.turns += d.turns
      x.sessions += d.sessions
      for (const [m, c] of Object.entries(d.byModel)) add(x.byModel, m, c)
    }
  }
  return Object.values(out).sort((a, b) => (a.date < b.date ? -1 : 1))
}
