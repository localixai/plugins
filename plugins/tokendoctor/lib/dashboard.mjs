// Every request in the local transcripts, rolled up for templates/dashboard.html: by day, project,
// model, effort, main thread or subagent type, and (main thread) context size, with the tokens split
// by kind. Reads usage figures, timestamps and agent types; never message text.
import { chmodSync, closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hiddenUsd, ownTotal, PRICES, summaryUsd, usd } from './prices.mjs'
import { family, hasTime, localDay, localDayBack, responseId } from './requests.mjs'
import { sessionFiles, subagentFiles } from './session-files.mjs'
import { lines, readOr, slimRow } from './transcript.mjs'

export const KINDS = ['input', 'cacheWrite', 'cacheRead', 'output']
/** Kinds of cost: the four of tokens, web searches, and the estimated summary requests. */
export const COSTS = ['input', 'cacheWrite', 'cacheRead', 'output', 'search', 'hidden']
const CONTEXT = [[0, '<100K'], [100e3, '100–200K'], [200e3, '200–400K'], [400e3, '400K+']]

// Assistant responses in a transcript, once each (a streamed response repeats its message.id), its
// summary compactions (the compact_boundary entry's preTokens and the summary's length that follows),
// Claude Code's own cost-state lines, and the time of the first line. Read a line at a time
// (lib/transcript.mjs): a long session's transcript does not fit in one string.
function responses(path) {
  const byId = new Map()
  const summaries = []
  const states = []
  let head = ''
  let boundary = null
  for (const line of lines(path)) {
    if (head.length < 4000) head = (head + line.slice(0, 4000) + '\n').slice(0, 4000)
    // Only lines that can hold something counted are parsed: most of a transcript is tool output.
    if (line.length <= 40 || !line.startsWith('{')) continue
    const response = line.includes('"usage"') && line.includes('"assistant"')
    const summary = boundary && line.includes('"isCompactSummary":true')
    if (!response && !summary && !line.includes('"compact_boundary"') && !line.startsWith('{"type":"cost-state"')) continue
    let r
    try {
      r = JSON.parse(line)
    } catch {
      continue
    }
    // A summary first: its text may hold any words, "usage" and "assistant" among them.
    if (r.isCompactSummary && boundary) {
      if (boundary.last) summaries.push({ ...boundary, chars: JSON.stringify(r.message?.content ?? '').length })
      boundary = null
    } else if (r.type === 'assistant') {
      if (r.message?.usage && family(r.message.model)) byId.set(responseId(r), slimRow(r))
    } else if (r.subtype === 'compact_boundary') {
      boundary = { uuid: r.uuid, timestamp: r.timestamp, preTokens: r.compactMetadata?.preTokens ?? 0, last: [...byId.values()].at(-1) }
    } else if (r.type === 'cost-state') {
      states.push(r)
    }
  }
  const firstAt = Date.parse(head.slice(0, 4000).match(/"timestamp":"([^"]+)"/)?.[1] ?? '')
  return { list: [...byId.values()], summaries, states, firstAt }
}

function tokens(u) {
  return {
    input: u.input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    thinking: u.output_tokens_details?.thinking_tokens ?? 0,
    searches: u.server_tool_use?.web_search_requests ?? 0,
  }
}
const blankRow = () => ({ requests: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, thinking: 0, searches: 0, summaries: 0, usd: Object.fromEntries(COSTS.map((k) => [k, 0])) })

const contextBucket = (u) => {
  const n = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
  return CONTEXT.filter(([lo]) => n >= lo).at(-1)[1]
}

/** What the page says of models the price table does not have: priced as an older version, or left out. */
function priceNotes(unpriced, assumed) {
  const guessed = Object.entries(assumed).map(([as, n]) => `${n} responses are priced by a guess, ${as}: this tokendoctor is older than the model.`)
  return [...guessed, unpriced ? `${unpriced} responses from models without a known price are left out.` : ''].filter(Boolean).map((t) => ` ${t}`).join('')
}

/**
 * Rows keyed by day|project|model|effort|thread|context, each with requests, tokens by kind, thinking,
 * web searches, estimated summary requests, and dollars by kind at the model's list price; plus
 * dollars by day and hour, and one line per session. `days` limits by file age. Responses from a model
 * lib/prices.mjs cannot price are counted in `unpriced` and left out of the cost; `assumed` counts the
 * ones priced as an older version of their model.
 */
export function collect(configDir, { days } = {}) {
  const home = homedir().replace(/[^A-Za-z0-9]/g, '-') + '-'
  const rows = new Map()
  const hours = {}
  const sessions = []
  let runs = 0
  let unpriced = 0
  const assumed = {}
  let own = 0
  const since = days ? localDayBack(days - 1) : ''

  // A row for its key, created empty.
  const row = (key) => {
    let x = rows.get(key)
    if (!x) rows.set(key, (x = blankRow()))
    return x
  }
  const hour = (at, c) => {
    const h = (hours[localDay(at)] ??= Array(24).fill(0))
    h[new Date(at).getHours()] += c
  }
  // One response: its tokens and dollars into its row. Returns where it went, for the hidden part.
  const add = (r, project, thread) => {
    if (!hasTime(r.timestamp)) return null
    const day = localDay(r.timestamp)
    if (day < since) return null
    const u = r.message.usage
    const price = usd(u, r.message.model)
    if (!price) {
      unpriced++
      return null
    }
    if (price.assumed) {
      const as = `${r.message.model} as ${price.assumed}`
      assumed[as] = (assumed[as] ?? 0) + 1
    }
    const t = tokens(u)
    const ctx = thread === 'main' ? contextBucket(u) : ''
    const key = [day, project, family(r.message.model), r.effort ?? 'unknown', thread, ctx].join('|')
    const x = row(key)
    x.requests++
    for (const k of KINDS) x[k] += t[k]
    for (const k of ['input', 'cacheWrite', 'cacheRead', 'output', 'search']) x.usd[k] += price[k]
    x.thinking += t.thinking
    x.searches += t.searches
    hour(r.timestamp, price.total)
    return { key, at: r.timestamp, usd: price.total }
  }
  // A summary compaction: where its estimate would go (estimated in lib/prices.mjs).
  const summaryAt = (s, project) => {
    if (!hasTime(s.timestamp) || localDay(s.timestamp) < since) return null
    const c = summaryUsd(s.preTokens, s.chars, s.last.message.model)
    if (!c) return null
    const key = [localDay(s.timestamp), project, family(s.last.message.model), s.last.effort ?? 'unknown', 'main', contextBucket({ cache_read_input_tokens: s.preTokens })].join('|')
    return { key, at: s.timestamp, usd: c }
  }

  // A forked or resumed session's transcript starts with a copy of the one it came from. Files come
  // oldest first (lib/sessions.mjs); what an earlier file of the project counted is left out, and
  // with it Claude Code's own total, which then covers more than is left (2026-11-19).
  const seenIn = new Map()
  const fresh = (items, id, seen) => {
    const out = items.filter((x) => !id(x) || !seen.has(id(x)))
    for (const x of items) if (id(x)) seen.add(id(x))
    return out
  }

  for (const { file, project: dir } of sessionFiles(configDir, { days })) {
    // A readable name: the folder without the home prefix or a usual parent; scratch and temp folders as one.
    const project = /^-private-|^-tmp-|^-var-folders-/.test(dir) ? 'temporary folders' : dir.replace(home, '').replace(/^(Documents|Desktop|Projects|projects|code|src|dev|work|repos)-/, '') || dir
    const read = readOr(file, responses)
    if (!read) continue
    const seen = seenIn.get(dir) ?? seenIn.set(dir, new Set()).get(dir)
    const main = fresh(read.list, responseId, seen)
    const summaries = fresh(read.summaries, (s) => s.uuid, seen)
    let copied = main.length < read.list.length || summaries.length < read.summaries.length
    const { states, firstAt } = read
    let spent = 0
    let first = ''
    const placed = []
    for (const r of main) {
      const p = add(r, project, r.isSidechain ? 'sidechain' : 'main')
      if (p) {
        spent += p.usd
        if (!r.isSidechain) placed.push(p)
      }
      if (!first || r.timestamp < first) first = r.timestamp
    }
    let agents = 0
    for (const { path, type } of subagentFiles(file)) {
      const all = readOr(path, responses)?.list
      if (!all?.length) continue
      const got = fresh(all, responseId, seen)
      if (got.length < all.length) copied = true
      if (!got.length) continue
      agents++
      for (const r of got) spent += add(r, project, `agent:${type}`)?.usd ?? 0
    }
    // What Claude Code billed beyond these responses: its own total where it holds, else the summaries'
    // estimate; put where the summaries were, or spread over the main thread when there were none. A
    // period that starts mid-session leaves Claude Code's total aside, as it covers the whole session.
    const marks = summaries.map((s) => summaryAt(s, project)).filter(Boolean)
    const estimate = marks.reduce((a, m) => a + m.usd, 0)
    const whole = !copied && (!since || localDay(firstAt || Date.parse(first)) >= since)
    const h = hiddenUsd(whole ? ownTotal(states, firstAt) : null, spent, estimate)
    if (h.from === 'claude code') own++
    const over = marks.length ? marks : placed
    const weight = over.reduce((a, m) => a + m.usd, 0)
    if (h.usd > 0 && weight > 0) {
      for (const m of over) {
        const c = (h.usd * m.usd) / weight
        const x = row(m.key)
        x.usd.hidden += c
        hour(m.at, c)
      }
      for (const m of marks) row(m.key).summaries++
      spent += h.usd
    }
    runs += agents
    if (spent > 0) sessions.push({ id: file.split('/').pop().replace(/\.jsonl$/, '').slice(0, 8), project, day: localDay(first || Date.now()), requests: main.length, agents, usd: spent })
  }

  sessions.sort((a, b) => b.usd - a.usd)
  return {
    generated: new Date().toISOString(),
    days: days ?? null,
    units: `Dollars at the Claude API's list price of each model (${PRICES.source}, read ${PRICES.checked}); on a Pro or Max plan, what the same work would cost on the API, not what it took from the plan's limits. Requests Claude Code makes that its transcripts leave out (a summary compaction's own request, titles, page reads for WebFetch) are taken from its own session total where it holds, else estimated.${priceNotes(unpriced, assumed)}`,
    ownTotals: own,
    prices: PRICES,
    unpriced,
    assumed,
    fields: ['day', 'project', 'model', 'effort', 'thread', 'context'],
    rows: [...rows].map(([k, v]) => [...k.split('|'), v]),
    hours,
    sessions: sessions.slice(0, 400),
    runs,
  }
}

export const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'dashboard.html')

const font = (name) => {
  const file = join(dirname(TEMPLATE), 'fonts', name)
  return existsSync(file) ? `url(data:font/woff2;base64,${readFileSync(file).toString('base64')}) format('woff2')` : 'local("none")'
}

/**
 * The template with the data and its two fonts in place, so the page needs no network. `</` in the
 * data is escaped so it cannot close the script.
 */
export function render(data, template = readFileSync(TEMPLATE, 'utf8')) {
  return template
    .replace('/*__FONT_SANS__*/', font('inter.woff2'))
    .replace('/*__FONT_HEADING__*/', font('dm-sans.woff2'))
    .replace('/*__TOKENDOCTOR_DATA__*/null', JSON.stringify(data).replace(/</g, '\\u003c'))
}

/** The folder the dashboard is written to: tokendoctor's own, under the config folder. */
export const dashboardDir = (configDir) => join(configDir, 'tokendoctor')

/**
 * The file the dashboard may be written to. The page holds project names and session ids, and the
 * command runs on a model's say-so, so `out` is only a `.html` file inside tokendoctor's folder, and
 * neither the file nor a folder on its way may be a link to somewhere else. The folder is made 0700.
 * Throws a message to show the person where it is refused.
 */
export function dashboardTarget(configDir, out) {
  const dir = resolve(dashboardDir(configDir))
  const target = resolve(out ?? join(dir, 'dashboard.html'))
  const within = relative(dir, target)
  if (!within || within.startsWith('..') || resolve(dir, within) !== target || !target.endsWith('.html')) {
    throw new Error(`--out takes a .html file inside ${dir}`)
  }
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
  if (relative(realpathSync(dir), realpathSync(dirname(target))).startsWith('..')) throw new Error(`--out may not leave ${dir} through a link`)
  const old = lstatSync(target, { throwIfNoEntry: false })
  if (old && !old.isFile()) throw new Error(`--out ${target} is not a plain file (a link or a folder)`)
  return target
}

/** Writes the page to `dashboardTarget`, readable by this user alone; returns the path. */
export function writeDashboard(configDir, out, html) {
  const target = dashboardTarget(configDir, out)
  // O_NOFOLLOW: a link put there since the check is not followed.
  const fd = openSync(target, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | (constants.O_NOFOLLOW ?? 0), 0o600)
  try {
    writeFileSync(fd, html)
  } finally {
    closeSync(fd)
  }
  chmodSync(target, 0o600)
  return target
}
