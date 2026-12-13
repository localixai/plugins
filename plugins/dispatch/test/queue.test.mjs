import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overlaps, plan, priorityOf } from '../lib/queue.mjs'

let seq = 0
const task = (priority, extra = {}) => ({ id: `t${++seq}`, text: 'x', priority, files: [], route: '', state: 'queued', worker: '', seq, ...extra })

test('higher priority first, then the oldest, up to max', () => {
  const tasks = [task(2), task(1), task(0), task(1)]
  const p = plan({ tasks, max: 2 })
  assert.deepEqual(p.go.map((g) => g.task.priority), [0, 1])
  assert.equal(p.go[1].task, tasks[1])
  assert.equal(p.wait.length, 2)
  assert.match(p.wait[0].why, /no free place/)
})

test('busy workers and running tasks take places', () => {
  const tasks = [task(1, { state: 'running', worker: 'a1' }), task(1)]
  assert.equal(plan({ tasks, busy: new Set(['a2']), max: 2 }).go.length, 0)
  assert.equal(plan({ tasks, max: 2 }).go.length, 1)
})

test('a task waits for its warm worker; a P0 goes to a fresh one', () => {
  const busy = new Set(['a1'])
  const p1 = plan({ tasks: [task(1, { route: 'a1' })], busy, max: 2 })
  assert.match(p1.wait[0].why, /waits for its worker a1/)
  const p0 = plan({ tasks: [task(0, { route: 'a1' })], busy, max: 2 })
  assert.equal(p0.go[0].worker, 'new')
})

test('files a running task holds are never handed to a second worker', () => {
  const tasks = [task(2, { state: 'running', worker: 'a1', files: ['/w/src/ui'] }), task(0, { files: ['/w/src/ui/bar.tsx'] })]
  const p = plan({ tasks, max: 3 })
  assert.equal(p.go.length, 0)
  assert.match(p.wait[0].why, /held by a1/)
})

test('one worker takes one task at a time', () => {
  const p = plan({ tasks: [task(1, { route: 'a1' }), task(1, { route: 'a1' })], max: 2 })
  assert.equal(p.go.length, 1)
  assert.match(p.wait[0].why, /waits for its worker a1/)
})

test('priorities and overlaps', () => {
  assert.equal(priorityOf('P0'), 0)
  assert.equal(priorityOf(undefined), 2)
  assert.throws(() => priorityOf('P7'))
  assert.equal(overlaps('/a/b', '/a/b/c.ts'), true)
  assert.equal(overlaps('/a/bc', '/a/b'), false)
})

// Random queues: whatever the mix, the rules hold.
function random(seed) {
  let s = seed
  const r = (n) => ((s = (s * 1103515245 + 12345) % 2 ** 31) % n)
  const workers = ['a1', 'a2', 'a3', 'a4']
  const files = ['/w/a', '/w/a/x.ts', '/w/b.ts', '/w/c.ts']
  const tasks = []
  for (let i = 0; i < 2 + r(10); i++) {
    const running = r(4) === 0
    tasks.push(task(r(4), { state: running ? 'running' : 'queued', worker: running ? workers[r(4)] : '', route: r(2) ? workers[r(4)] : '', files: r(2) ? [files[r(4)]] : [] }))
  }
  return { tasks, busy: new Set(workers.filter(() => r(5) === 0)), max: 1 + r(3) }
}

test('property: never over max, no file twice, no worker twice, no one skipped for nothing', () => {
  for (let seed = 1; seed <= 3000; seed++) {
    const input = random(seed)
    const p = plan(input)
    const running = input.tasks.filter((t) => t.state === 'running')
    const active = new Set([...input.busy, ...running.map((t) => t.worker)])
    assert.ok(active.size + p.go.length <= Math.max(input.max, active.size), `seed ${seed}: over max`)
    // A task handed out shares no file with a running one or with another handed out.
    const goes = p.go.map((g) => g.task.files)
    const held = running.map((t) => t.files)
    goes.forEach((fs, i) => {
      for (const other of [...held, ...goes.slice(i + 1)])
        assert.ok(!fs.some((f) => other.some((g) => overlaps(f, g))), `seed ${seed}: a file twice`)
    })
    const named = p.go.map((g) => g.worker).filter((w) => w !== 'new')
    assert.equal(new Set(named).size, named.length, `seed ${seed}: a worker twice`)
    for (const w of named) assert.ok(!active.has(w), `seed ${seed}: a busy worker given work`)
    // A task left for want of room never has higher priority than one that went.
    const room = p.wait.filter((x) => /no free place/.test(x.why)).map((x) => x.task.priority)
    for (const g of p.go) for (const pr of room) assert.ok(pr >= g.task.priority, `seed ${seed}: P${pr} waited for room while P${g.task.priority} went`)
  }
})
