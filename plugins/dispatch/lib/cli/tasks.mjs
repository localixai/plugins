// The queue's commands: add, queue, next, start, done, drop, max. The order and the waiting come from
// queue.mjs's plan alone (D3); these only record what the dispatcher did.
import { PRIORITIES, plan, priorityOf } from '../queue.mjs'
import { maxOf } from '../settings.mjs'
import { ownSubagents } from '../live.mjs'
import { busyOf, readState, updateState } from '../state.mjs'
import { clip } from '../text.mjs'

function need(ctx) {
  if (!ctx.sid) throw new Error('the queue belongs to a session: no CLAUDE_CODE_SESSION_ID here; pass --session')
}

const label = (t) => `${t.id} ${PRIORITIES[t.priority]} ${t.state}${t.worker ? ` → ${t.worker}` : t.route ? ` (for ${t.route})` : ''} · ${clip(t.text, 80)}`

function find(state, id) {
  const t = state.tasks.find((x) => x.id === id)
  if (!t) throw new Error(`no task ${id}; \`dispatch queue\` lists them`)
  return t
}

function printPlan(ctx, state, out) {
  const p = plan({ tasks: state.tasks, busy: busyOf(state, ctx.ownSubs ? ownSubagents(ctx.ownSubs) : null), max: maxOf(state, ctx.settings) })
  out(`at work: ${p.before} of ${p.max}${p.go.length ? `; ${p.go.length} can go now` : ''}`)
  for (const { task, worker } of p.go) {
    const how = worker === 'new' ? 'a new subagent (brief it from the cards you read)' : `${worker} (dispatch wake ${worker} first unless it is this session's)`
    out(`go: ${task.id} ${PRIORITIES[task.priority]} → ${how}; then dispatch start ${task.id} <agent id>`)
  }
  for (const { task, why } of p.wait) out(`wait: ${task.id} ${PRIORITIES[task.priority]} — ${why}`)
  const reported = state.tasks.filter((t) => t.state === 'reported')
  for (const t of reported) out(`check: ${t.id} ${PRIORITIES[t.priority]} reported by ${t.worker}: check its work, then dispatch done ${t.id}, or send it back to ${t.worker}`)
  if (!p.go.length && !p.wait.length && !reported.length) out('the queue is empty')
}

export function cmdAdd(ctx, opts, out) {
  need(ctx)
  const text = opts._.join(' ').trim()
  if (!text) throw new Error('add: give the task')
  const priority = priorityOf(opts.priority)
  const files = opts.files ? opts.files.split(',').map((f) => f.trim()).filter(Boolean) : []
  const state = updateState(ctx.data, ctx.sid, (s) => {
    s.seq++
    s.tasks.push({ id: `t${s.seq}`, text, priority, files, route: opts.to || '', state: 'queued', worker: '', seq: s.seq, added: ctx.now })
    return s
  })
  out(`queued ${label(state.tasks.at(-1))}`)
  printPlan(ctx, state, out)
}

export function cmdQueue(ctx, _opts, out) {
  need(ctx)
  const state = readState(ctx.data, ctx.sid)
  const open = state.tasks.filter((t) => t.state !== 'done' && t.state !== 'dropped')
  out(`tasks: ${open.length} open, ${state.tasks.length - open.length} closed`)
  for (const t of open) out(`- ${label(t)}`)
  printPlan(ctx, state, out)
}

export function cmdNext(ctx, _opts, out) {
  need(ctx)
  printPlan(ctx, readState(ctx.data, ctx.sid), out)
}

/** start <task> <worker>: the task is with that worker now. */
export function cmdStart(ctx, opts, out) {
  need(ctx)
  const [id, worker] = opts._
  if (!worker) throw new Error('start <task> <agent id or session name>')
  const state = updateState(ctx.data, ctx.sid, (s) => {
    const t = find(s, id)
    if (t.state !== 'queued') throw new Error(`${id} is ${t.state}, not queued`)
    // A foreground agent has started and stopped before its Agent call returns, so before this
    // runs: a stop after a start that came after the task was queued means it is reported. A worker
    // woken by SendMessage may not have started again yet; its stop from before is not this task's.
    const w = s.workers[worker]
    const stopped = w && !w.busy && w.started >= t.added && w.stopped >= w.started
    Object.assign(t, { state: stopped ? 'reported' : 'running', worker, started: ctx.now, ...(stopped ? { ended: w.since } : {}) })
    if (!t.route) t.route = worker
    return s
  })
  out(`started ${label(find(state, id))}`)
}

function close(to) {
  return (ctx, opts, out) => {
    need(ctx)
    const id = opts._[0]
    const state = updateState(ctx.data, ctx.sid, (s) => {
      const t = find(s, id)
      Object.assign(t, { state: to, ended: ctx.now })
      return s
    })
    out(`${to}: ${label(find(state, id))}`)
    printPlan(ctx, state, out)
  }
}

export const cmdDone = close('done')
export const cmdDrop = close('dropped')

/** max <n> sets this session's own limit; `max default` returns it to the max_agents setting. */
export function cmdMax(ctx, opts, out) {
  need(ctx)
  const arg = opts._[0]
  const n = arg === 'default' ? 0 : Number(arg)
  if (!Number.isInteger(n) || n < 0 || n > 8) throw new Error('max: give a number from 1 to 8, or "default" for the max_agents setting')
  const state = updateState(ctx.data, ctx.sid, (s) => {
    s.max = n
    return s
  })
  out(n ? `this session: at most ${n} at work at once` : `this session follows the max_agents setting: ${maxOf(state, ctx.settings)}`)
}
