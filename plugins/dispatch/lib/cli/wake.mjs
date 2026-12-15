// `dispatch wake <id>`: make a transcript reachable from this session and say how to hand it the
// task. A subagent of this session needs nothing; a running session is messaged by name; a past
// subagent or session is adopted (copied into this session's subagents) or, with --bg, a past
// session goes on by itself in the background.
import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve as resolvePath } from 'node:path'
import { adoptSession, adoptSubagent } from '../adopt.mjs'
import { titleOf } from '../digest.mjs'
import { whereOf } from '../rank.mjs'
import { updateState } from '../state.mjs'
import { resolve, viewOf } from './context.mjs'

const BIG = 150e3
// With the running sessions unknown, a transcript written to this recently may be running: a copy
// of it would split from it.
const RECENT = 15 * 60e3
// A write lands a moment after the row that asked for it: changes this close to the agent's last
// row are its own.
const SLACK = 5e3
const SHOWN = 8

/**
 * The files the agent wrote or read that changed after it last worked, and those gone since (their
 * folder still there, so the path was not a scratch one): what its memory of the code misses.
 */
export function changedSince(d, stat = statSync) {
  const changed = []
  const gone = []
  for (const f of new Set([...Object.keys(d.writes || {}), ...Object.keys(d.reads || {})])) {
    if (!isAbsolute(f) && !d.cwd) continue
    const p = isAbsolute(f) ? f : resolvePath(d.cwd, f)
    let st = null
    try {
      st = stat(p)
    } catch {
      if (existsSync(dirname(p))) gone.push(p)
      continue
    }
    if (st.mtimeMs > d.last + SLACK) changed.push([p, st.mtimeMs])
  }
  changed.sort((a, b) => b[1] - a[1])
  return { changed: changed.map(([p]) => p), gone }
}

function changedLine(d) {
  const { changed, gone } = changedSince(d)
  if (!changed.length && !gone.length) return []
  const show = (p) => {
    const r = d.cwd ? relative(d.cwd, p) : p
    return r && !r.startsWith('..') ? r : p
  }
  const list = (ps) => ps.slice(0, SHOWN).map(show).join(', ') + (ps.length > SHOWN ? `, +${ps.length - SHOWN} more` : '')
  const parts = [changed.length && `changed since it last worked (${changed.length}): ${list(changed)}`, gone.length && `gone since: ${list(gone)}`]
  return [`${parts.filter(Boolean).join('; ')}. Tell it, so it reads them again before it acts on memory.`]
}

function needOwn(ctx) {
  if (!ctx.sid || !ctx.ownSubs) throw new Error('wake: this session is unknown (no CLAUDE_CODE_SESSION_ID, or its transcript is not written yet); pass --session')
}

function adopted(ctx, src, id) {
  updateState(ctx.data, ctx.sid, (s) => {
    s.adopted[src] = id
  })
}

function sendLine(id, e) {
  const lines = [`next: SendMessage to "${id}" with the task. It remembers its own work; tell it what is new since.`, ...changedLine(e.d)]
  if (e.d.context > BIG) lines.push(`note: its context is ${Math.round(e.d.context / 1000)}k tokens; the first message costs that much to read again.`)
  return lines
}

export function cmdWake(ctx, opts, out, run = execFileSync) {
  const e = resolve(ctx, opts._[0])
  const view = viewOf(ctx)
  const where = whereOf(e, view)
  const title = titleOf(e.d, e.meta)
  if (!where) throw new Error('wake: that is this session')
  if (where === 'sub') return sendLine(e.agent, e).forEach(out)
  if (where === 'peer') {
    const s = view.live.get(e.session)
    out(`"${s.name}" is running (${s.status}). It keeps its own permissions; do not wake a copy.`)
    out(`next: SendMessage to "${s.name}" with the task and "reply with a short report when done"; notify_when_idle: true tells you when it is free.`)
    return
  }
  if (opts.bg !== undefined) {
    if (e.kind !== 'main') throw new Error('wake --bg: only a main session goes on in the background; a subagent is adopted (no --bg)')
    const task = String(opts.bg).trim()
    if (!task) throw new Error('wake --bg "<task>": give the task to start it with')
    // --fork-session: the session goes on under a new id, and its own transcript stays as it was (D1).
    const said = run('claude', ['--bg', '--resume', e.session, '--fork-session', task], { cwd: e.d.home || e.d.cwd, encoding: 'utf8', timeout: 60000 })
    out(String(said).trim())
    out(`A copy of "${title}" goes on in the background in ${e.d.home || e.d.cwd}: \`claude attach\` opens it, \`claude agents\` lists it.`)
    out('next: once it is listed by ListAgents, SendMessage to it with notify_when_idle: true to hear when it is done.')
    return
  }
  needOwn(ctx)
  if (view.live.note && ctx.now - e.d.last < RECENT && !opts.force)
    throw new Error(`wake: ${view.live.note}, and ${e.kind === 'sub' ? e.agent : e.session} was at work ${Math.round((ctx.now - e.d.last) / 60e3)}m ago; if it is still running, a copy would split from it. Check \`claude agents\`, or --force`)
  const had = view.state?.adopted[e.path]
  if (had) return [`already adopted here as ${had}.`, ...sendLine(had, e)].forEach(out)
  if (e.kind === 'sub') {
    if (view.live.has(e.session) && e.meta && e.meta.finished !== true && !opts.force)
      throw new Error(`wake: ${e.agent} is at work in running session "${view.live.get(e.session).name}"; a copy would split from it. Message that session, or --force`)
    const { id } = adoptSubagent(e.path, ctx.ownSubs, { title })
    adopted(ctx, e.path, id)
    out(`adopted subagent ${id} ("${title}") into this session; the original is untouched.`)
    return sendLine(id, e).forEach(out)
  }
  const { id, rows } = adoptSession(e.path, ctx.ownSubs, { title, model: e.d.model, session: e.session })
  adopted(ctx, e.path, id)
  out(`adopted session ${e.session.slice(0, 8)} ("${title}", ${rows} rows) as subagent ${id}; the original is untouched.`)
  sendLine(id, e).forEach(out)
}
