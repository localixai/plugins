// The requests of a transcript as every report counts them (sessions, replay, the dashboard): which
// model family a response belongs to, which lines are one response, what a response cost, and the
// local day it fell on. One definition, so the reports cannot disagree on what a request is.
import { usd } from './prices.mjs'

/** The model families the reports name. A model of none of them is not counted. */
export const family = (m = '') =>
  /fable/.test(m) ? 'fable'
    : /mythos/.test(m) ? 'mythos'
      : /opus/.test(m) ? 'opus'
        : /sonnet/.test(m) ? 'sonnet'
          : /haiku/.test(m) ? 'haiku'
            : null

/** Models that cost the most per token: what the "top model" findings count. */
export const TOP_FAMILIES = ['opus', 'fable', 'mythos']

/** A timestamp that parses; a line without one has no day to go in. */
export const hasTime = (ts) => typeof ts === 'string' && !Number.isNaN(Date.parse(ts))

/** The id of the API response a line belongs to: streamed responses repeat one message.id over several lines. */
export const responseId = (r) => r.message?.id ?? r.uuid

/** Whether a row is a response that counts: usage, a known family and a time. */
export const isResponse = (r) => r.type === 'assistant' && Boolean(r.message?.usage) && Boolean(family(r.message.model)) && hasTime(r.timestamp)

/** One entry per API response, oldest first. */
export function responses(rows) {
  const byId = new Map()
  for (const r of rows) if (isResponse(r)) byId.set(responseId(r), r)
  return [...byId.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
}

/** One response's cost in dollars at its model's list price; 0 for a model lib/prices.mjs does not have. */
export function cost(u, model) {
  return usd(u, model)?.total ?? 0
}

export const contextOf = (u) => (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
export const add = (o, k, v) => (o[k] = (o[k] ?? 0) + v)
export const round2 = (x) => Math.round(x * 100) / 100

// YYYY-MM-DD in the machine's time zone, so a day matches the user's calendar.
export function localDay(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The local day `n` calendar days before `now`: calendar arithmetic, so a clock change does not shift it. */
export function localDayBack(n, now = Date.now()) {
  const d = new Date(now)
  d.setDate(d.getDate() - n)
  return localDay(d)
}

/** The first instant of a local day (YYYY-MM-DD), in ms. */
export const startOfDay = (day) => new Date(`${day}T00:00:00`).getTime()

/** Index of the first item whose key is greater than `value`, in items sorted by key. */
export function after(items, value, key = (x) => x) {
  let lo = 0
  let hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (key(items[mid]) > value) hi = mid
    else lo = mid + 1
  }
  return lo
}
