// When each task goes, and to whom: the queue's one decision, a pure function (D3). The model picks
// a task's worker (its `route`); this decides the order, the limit and the waiting, the same way
// every time, so a dispatcher after a compaction does what it would have done before.

export const PRIORITIES = ['P0', 'P1', 'P2', 'P3']
export const OPEN = new Set(['queued', 'running'])

/** A priority given as P0–P3 or 0–3, as a number; P2 when none is given. */
export function priorityOf(p) {
  if (p === undefined || p === null || p === '') return 2
  const n = Number(String(p).replace(/^p/i, ''))
  if (!Number.isInteger(n) || n < 0 || n > 3) throw new Error(`priority ${p}: give P0, P1, P2 or P3`)
  return n
}

/** Whether two paths touch: the same file, or one inside the other. */
export function overlaps(a, b) {
  const x = a.replace(/\/+$/, '')
  const y = b.replace(/\/+$/, '')
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)
}

const byTurn = (a, b) => a.priority - b.priority || a.seq - b.seq

/**
 * The plan for now: `go` — tasks to hand out, each with its worker (`new` for a fresh subagent) —
 * and `wait`, each with why; `before` workers are at work already, `used` once `go` has gone.
 * `busy` holds the workers working now (hooks see subagents start and stop); `max` is how many may
 * work at once.
 *
 * - The highest priority goes first; within one, the oldest.
 * - At most `max` workers work at once, counting every busy worker and every running task's.
 * - A task whose files a running task holds waits, for that task's worker: two agents never edit
 *   one file at once.
 * - A task routed to a busy worker waits for it: that worker knows the work. A P0 task does not
 *   wait; it goes to a fresh worker when there is room.
 * - One worker takes one task at a time.
 */
export function plan({ tasks, busy = new Set(), max = 2 }) {
  const active = new Set(busy)
  const claims = [] // [file, worker]
  for (const t of tasks) {
    if (t.state !== 'running') continue
    if (t.worker) active.add(t.worker)
    for (const f of t.files || []) claims.push([f, t.worker || t.id])
  }
  const before = active.size
  let used = before
  const go = []
  const wait = []
  for (const t of tasks.filter((x) => x.state === 'queued').sort(byTurn)) {
    const held = claims.find(([f]) => (t.files || []).some((g) => overlaps(f, g)))
    if (held) {
      wait.push({ task: t, why: `its files are held by ${held[1]} (${held[0]})` })
      continue
    }
    let worker = t.route || 'new'
    if (worker !== 'new' && active.has(worker)) {
      if (t.priority !== 0 || used >= max) {
        wait.push({ task: t, why: `waits for its worker ${worker}, busy now` })
        continue
      }
      worker = 'new'
    }
    if (used >= max) {
      wait.push({ task: t, why: `no free place: ${used} of ${max} at work` })
      continue
    }
    go.push({ task: t, worker })
    used++
    const holder = worker === 'new' ? `new worker for ${t.id}` : worker
    if (worker !== 'new') active.add(worker)
    for (const f of t.files || []) claims.push([f, holder])
  }
  return { go, wait, used, max, before }
}
