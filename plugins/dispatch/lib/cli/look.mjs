// The commands that look: index, find, show, live. None of them changes a transcript or the queue.
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { cardName, renderCard } from '../card.mjs'
import { liveSessions, ownSubagents } from '../live.mjs'
import { rank, whereOf } from '../rank.mjs'
import { clip } from '../text.mjs'
import { indexed, resolve, viewOf } from './context.mjs'

const mb = (n) => `${(n / 1e6).toFixed(1)} MB`

export function cmdIndex(ctx, _opts, out) {
  const t0 = Date.now()
  try {
    indexed(ctx, { save: true })
  } finally {
    // The hook's mark that a background build runs (hooks.mjs buildIndex).
    rmSync(join(ctx.data, 'index.building'), { force: true })
  }
  out(`indexed ${ctx.entries.length} transcripts of the last ${ctx.days || 'all'} days; read ${ctx.stats.read} (${mb(ctx.stats.bytes)}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  out(`catalog: ${ctx.catalog}`)
}

const kTokens = (n) => `${Math.round(n / 1000)}k ctx`

/** A candidate in two lines: who, then why. */
export function candidateLines(c, i, catalog) {
  const flags = [c.where, c.busy, c.age, kTokens(c.context), c.name && `"${c.name}"`].filter(Boolean).join(' · ')
  const why = [c.terms.length && `matched ${c.terms.join(', ')}`, ...c.files].filter(Boolean).join(' · ')
  const card = join(catalog, cardName({ kind: c.where.endsWith('sub') ? 'sub' : 'main', session: c.session, agent: c.id }))
  return [`${i + 1}. ${c.id}  ${flags}`, `   ${clip(c.title, 90)}`, `   ${why}`, `   card: ${card}`]
}

export function cmdFind(ctx, opts, out) {
  const text = opts._.join(' ')
  const files = opts.files ? opts.files.split(',').map((f) => f.trim()).filter(Boolean) : []
  if (!text && !files.length) throw new Error('find: give the task in words, and --files a,b for the files it touches')
  indexed(ctx)
  const live = liveSessions()
  const view = viewOf(ctx, live)
  const found = rank(ctx.entries, { text, files, cwd: opts.cwd || process.cwd() }, view, { limit: Number(opts.limit) || 5 })
  if (opts.json) return out(JSON.stringify(found, null, 2))
  out(`catalog: ${ctx.catalog} — search it yourself too: Grep the cards in both languages, Read the best`)
  if (live.note) out(live.note)
  if (!found.length) out('no transcript matches; try other words, file names, or --days 0')
  found.forEach((c, i) => {
    for (const l of candidateLines(c, i, ctx.catalog)) out(l)
  })
}

export function cmdShow(ctx, opts, out) {
  const e = resolve(ctx, opts._[0])
  const view = viewOf(ctx)
  out(renderCard(e).trimEnd())
  out('')
  out(`transcript: ${e.path}`)
  out(`from here: ${whereOf(e, view) || 'this session'}${e.kind === 'main' && view.live.has(e.session) ? ` (running as "${view.live.get(e.session).name}")` : ''}`)
}

export function cmdLive(ctx, _opts, out) {
  const live = liveSessions()
  const view = viewOf(ctx, live)
  if (live.note) out(live.note)
  const others = [...live].filter(([id]) => id !== ctx.sid)
  out(`running sessions: ${others.length}`)
  for (const [id, s] of others) out(`- "${s.name}" ${s.kind} ${s.status} · ${id} · ${s.cwd}`)
  const subs = ctx.ownSubs ? ownSubagents(ctx.ownSubs) : []
  out(`this session's subagents: ${subs.length}, at work: ${subs.filter((s) => view.busy.has(s.id)).length}`)
  for (const s of subs) out(`- ${s.id} ${view.busy.has(s.id) ? 'at work' : 'idle'} · ${s.type} · ${clip(s.description, 70)}`)
}
