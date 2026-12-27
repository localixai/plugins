// A session's compactions, read from its rows: what each was (summary or slide), what it cost where
// the transcript leaves its own request out, and which files the conversation read again after it.
// Looked up by position in time-sorted lists, so a long session with many compactions stays linear.
import { summaryUsd } from './prices.mjs'
import { after, hasTime } from './requests.mjs'
import { summaryChars } from './transcript.mjs'

/** Requests after a compaction in which reading a file again counts as having lost it. */
export const REREAD_WINDOW = 10

/** Whether a compaction fell after `a` and up to `b` (ISO times); `times` holds the compactions' times, sorted. */
export function compactedBetween(times, a, b) {
  const i = after(times, a)
  return i < times.length && times[i] <= b
}

/** The main thread's Read calls in time order: { at, path }. A call counts once: a slide writes the calls it keeps again. */
function mainReads(rows) {
  const out = []
  const seen = new Set()
  for (const r of rows) {
    if (r.type !== 'assistant' || r.isSidechain || !hasTime(r.timestamp)) continue
    for (const c of r.message?.content ?? []) {
      if (c.type !== 'tool_use' || c.name !== 'Read' || typeof c.input?.file_path !== 'string') continue
      if (c.id && seen.has(c.id)) continue
      seen.add(c.id)
      out.push({ at: r.timestamp, path: c.input.file_path })
    }
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
}

// A summary compaction is followed by the summary within a few rows, before any other compaction.
function summaryAfter(rows, i) {
  for (let j = i + 1; j < rows.length && j <= i + 3; j++) {
    if (rows[j].subtype === 'compact_boundary') return undefined
    if (rows[j].isCompactSummary) return rows[j]
  }
  return undefined
}

/** The times of the summary compactions in `rows`, sorted. */
export function summaryTimes(rows) {
  return rows.flatMap((r, i) => (r.subtype === 'compact_boundary' && hasTime(r.timestamp) && summaryAfter(rows, i) ? [r.timestamp] : [])).sort()
}

/**
 * The compactions in `rows` (compact_boundary lines), given the main thread's responses `main`, oldest
 * first. Returns `list` (one { trigger, preTokens, summary, rereads } each), `marks` (the estimated
 * request of each summary compaction: { at, model, usd }) and `times`, the sorted times of the ones
 * that have one. `rereads` counts files read before the compaction and read again within the next
 * REREAD_WINDOW main-thread requests: what the conversation lost and had to fetch again. A summary
 * keeps a gist of the files; a slide keeps a pointer to each. Neither replay nor a cost figure shows
 * this, the transcript does.
 */
export function compactionsOf(rows, main) {
  const events = []
  for (const [i, r] of rows.entries()) if (r.subtype === 'compact_boundary') events.push({ r, summary: summaryAfter(rows, i) })
  const timed = events.filter((e) => hasTime(e.r.timestamp)).sort((a, b) => (a.r.timestamp < b.r.timestamp ? -1 : a.r.timestamp > b.r.timestamp ? 1 : 0))
  const reads = mainReads(rows)
  const read = new Set()
  let next = 0
  const rereads = new Map()
  for (const { r } of timed) {
    while (next < reads.length && reads[next].at <= r.timestamp) read.add(reads[next++].path)
    const until = main[after(main, r.timestamp, (m) => m.timestamp) + REREAD_WINDOW - 1]?.timestamp ?? '￿'
    const again = new Set()
    for (let j = next; read.size && j < reads.length && reads[j].at <= until; j++) if (read.has(reads[j].path)) again.add(reads[j].path)
    rereads.set(r, again.size)
  }
  const list = []
  const marks = []
  for (const { r, summary } of events) {
    const preTokens = r.compactMetadata?.preTokens ?? 0
    list.push({ trigger: r.compactMetadata?.trigger ?? null, preTokens, summary: Boolean(summary), rereads: rereads.get(r) ?? 0 })
    const before = summary && hasTime(r.timestamp) ? main[after(main, r.timestamp, (m) => m.timestamp) - 1] : undefined
    if (before) marks.push({ at: r, model: before.message.model, usd: summaryUsd(preTokens, summaryChars(summary.message), before.message.model) })
  }
  return { list, marks, times: timed.map((e) => e.r.timestamp) }
}
