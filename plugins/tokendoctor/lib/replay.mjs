// What a session would have cost with a smaller compaction window, replayed request by request from
// its transcript. Pure; costs in dollars at each request's model list price (lib/prices.mjs).
//
// The main conversation's requests are taken as they were, but the context each one carried is
// recomputed: it grows by what the real one grew, and where it passes the window's compaction point
// (the window less Claude Code's ~33K reserve) it is compacted to the size real summaries left
// behind. A compaction costs what one does: a request that reads the whole context and writes a
// summary, and the cache written again for the request after it. A real compaction in the session
// compacts the replayed one too. A request with a smaller context is priced anew: what it would not
// have carried was read from the cache, or written again where the cache had gone cold, and a prompt
// that is no longer long pays the short prompt's prices. What this cannot know: the work a model does
// again after a summary it would not have needed (the re-reads), which the live benchmark (bench/)
// measures.

import { summaryUsd, usd } from './prices.mjs'
import { contextOf } from './requests.mjs'

/** What Claude Code keeps free below the window: the answer's and the summary's room. */
export const RESERVE = 33_000
/** A summary's length in characters, for the ones that were never written: some 6K tokens. */
const SUMMARY_CHARS = 21_000
/** What a summary adds to a fresh session's first request: itself and the files Claude Code puts back. */
const SUMMARY_LEAVES = 20_000
/** The system prompt and the tools: what the request after a summary still reads from the cache. */
const STILL_CACHED = 15_000
// The three above are medians over 100 summaries in real sessions (2026-12-22): 20 to 22 thousand
// characters, 21 thousand tokens over the first request, 14 to 18 thousand tokens read from the cache.

/**
 * What the request would have cost with a context of `context` tokens, `read` of it from the cache.
 * Priced whole, not by the token: a model may charge more for every token of a long prompt. The rest
 * of the context is written to the cache for as long as this request's own writes were (5 minutes
 * where it made none). A model lib/prices.mjs does not have costs nothing.
 */
function costWith({ usage, model }, context, read) {
  const wrote = usage.cache_creation_input_tokens ?? 0
  const hour = wrote ? (usage.cache_creation?.ephemeral_1h_input_tokens ?? 0) / wrote : 0
  const input = Math.min(usage.input_tokens ?? 0, context - read)
  const write = context - read - input
  return usd({
    ...usage,
    input_tokens: input,
    cache_read_input_tokens: read,
    cache_creation_input_tokens: write,
    cache_creation: { ephemeral_5m_input_tokens: write * (1 - hour), ephemeral_1h_input_tokens: write * hour },
  }, model)?.total ?? 0
}

/**
 * The session's requests (`{ usage, model }`, in order) replayed with compaction at `window`. `after`
 * is the context a compaction leaves (leftBy). It is taken as half the way to the next one at most: a
 * compaction that left more would come again at once, which Claude Code does not do.
 */
export function replay(requests, window, after) {
  const point = window - RESERVE
  const left = Math.min(after, point / 2)
  let real = 0
  let replayed = 0
  let context = 0
  let previous = 0
  let compactions = 0
  let peak = 0
  for (const r of requests) {
    const carried = contextOf(r.usage)
    const cost = usd(r.usage, r.model)?.total ?? 0
    real += cost
    const grew = carried - previous
    // The real session compacted (or its cache rebuilt smaller): the replayed one is no larger.
    context = grew >= 0 ? context + grew : Math.min(context, carried)
    previous = carried
    if (context > point) {
      // A compaction here: the summary request reads what there is, and this one writes what is left.
      compactions++
      replayed += summaryUsd(context, SUMMARY_CHARS, r.model)
      context = left
      replayed += costWith(r, context, Math.min(STILL_CACHED, context))
    } else if (context < carried) {
      // What is not there was the oldest: read from the cache as far as the cache reached.
      replayed += costWith(r, context, Math.max(0, (r.usage.cache_read_input_tokens ?? 0) - (carried - context)))
    } else replayed += cost
    peak = Math.max(peak, context)
  }
  return { real, replayed, compactions, peak }
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

/**
 * The context a compaction leaves in each session (`{ usage, left }`: its requests, and what each of
 * its own summaries left): the session's own median, else the usual one here, else the usual first
 * request with a summary on top. Never a session's own first request: one that was resumed or forked
 * starts with a whole conversation, and a summary does not leave that.
 */
export function leftBy(sessions) {
  const own = sessions.map((s) => median(s.left))
  const known = own.filter((n) => n !== undefined)
  const usual = known.length ? median(known) : (median(sessions.map((s) => (s.usage[0] ? contextOf(s.usage[0].usage) : 0))) ?? 0) + SUMMARY_LEAVES
  return own.map((n) => n ?? usual)
}

/**
 * Every session replayed at each window. `sessions` are what lib/sessions.mjs `loadUsage` reads: the
 * main conversation's usage, what its summaries left, and its subagents' cost, which a window in the
 * main conversation leaves as it was. `saved` is a share of all the cost, the subagents' included.
 */
export function replayAll(sessions, windows) {
  const left = leftBy(sessions)
  const agents = sessions.reduce((n, s) => n + s.agents, 0)
  return windows.map((window) => {
    const t = { window, sessions: sessions.length, touched: 0, compactions: 0, real: 0, replayed: 0, agents }
    for (const [i, { usage }] of sessions.entries()) {
      const r = replay(usage, window, left[i])
      t.real += r.real
      t.replayed += r.replayed
      t.compactions += r.compactions
      if (r.compactions) t.touched++
    }
    // Nothing to compare where there is no cost at all.
    t.saved = t.real + agents > 0 ? (t.real - t.replayed) / (t.real + agents) : 0
    return t
  })
}
