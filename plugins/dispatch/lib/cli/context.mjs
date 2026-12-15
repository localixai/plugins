// What every command needs: the folders, this session, the index brought up to date, what is live,
// and an id given by a person or a model resolved to one transcript.
import { syncCatalog } from '../card.mjs'
import { refresh } from '../index.mjs'
import { liveSessions, ownSubagents } from '../live.mjs'
import { configDir, dataDir, sessionFile, subagentsDir } from '../paths.mjs'
import { loadSettings } from '../settings.mjs'
import { busyOf, pruneSessions, readState } from '../state.mjs'

const DAY = 864e5

/** Options from argv: `--name value` and `-p value` pairs, the rest as words. */
export function parseArgs(argv) {
  const opts = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json' || a === '--force') opts[a.slice(2)] = true
    else if (a.startsWith('--')) opts[a.slice(2)] = argv[++i] ?? ''
    else if (a === '-p') opts.priority = argv[++i]
    else opts._.push(a)
  }
  return opts
}

/** The command's context. `session` comes from --session or Claude Code's CLAUDE_CODE_SESSION_ID. */
export function contextOf(opts, env = process.env) {
  const cfg = configDir(env)
  const sid = opts.session || env.CLAUDE_CODE_SESSION_ID || ''
  const own = sid ? sessionFile(cfg, sid) : null
  const settings = loadSettings(env, cfg)
  return {
    cfg,
    sid,
    settings,
    data: dataDir(opts.data, env),
    days: opts.days === undefined ? settings.values.days : Number(opts.days),
    ownFile: own,
    ownSubs: own ? subagentsDir(own) : null,
    now: Date.now(),
  }
}

/**
 * The index and the catalog brought up to date; `ctx.entries`, `ctx.catalog`, `ctx.stats`. With
 * `maxBytes`, nothing is read when more than that waits, and `ctx.entries` stays null; `save`
 * writes the index whatever was read (lib/index.mjs refresh).
 */
export function indexed(ctx, { maxBytes, save } = {}) {
  if (ctx.entries) return ctx
  const stats = {}
  const since = ctx.days > 0 ? ctx.now - ctx.days * DAY : 0
  ctx.entries = refresh(ctx.cfg, ctx.data, { since, stats, maxBytes, save })
  ctx.stats = stats
  if (!ctx.entries) return ctx
  ctx.catalog = syncCatalog(ctx.data, ctx.entries, stats.fresh)
  pruneSessions(ctx.data)
  return ctx
}

/** The view rank.mjs takes: this session, the live sessions, this session's busy workers. */
export function viewOf(ctx, live = liveSessions()) {
  const state = ctx.sid ? readState(ctx.data, ctx.sid) : null
  const busy = busyOf(state, ctx.ownSubs ? ownSubagents(ctx.ownSubs) : null)
  return { self: ctx.sid, now: ctx.now, live, busy, state }
}

/** The one index entry an id names: a subagent id or a session id, or a unique prefix of one. */
export function resolve(ctx, id) {
  indexed(ctx)
  const want = String(id || '').trim()
  if (!want) throw new Error('give an id: a subagent id (a…) or a session id, as find prints them')
  const idOf = (e) => (e.kind === 'sub' ? e.agent : e.session)
  const exact = ctx.entries.filter((e) => idOf(e) === want)
  const found = exact.length ? exact : ctx.entries.filter((e) => idOf(e).startsWith(want))
  // A subagent copied into other sessions has the same id there: this session's copy wins, then
  // the one written to last.
  found.sort((a, b) => (b.session === ctx.sid) - (a.session === ctx.sid) || b.d.last - a.d.last)
  const ids = new Set(found.map(idOf))
  if (!found.length) throw new Error(`no transcript with id ${want} in the last ${ctx.days || 'all'} days (--days 0 for all)`)
  if (ids.size > 1) throw new Error(`${want} names ${ids.size} transcripts: ${[...ids].slice(0, 5).join(', ')}; give more of it`)
  return found[0]
}
