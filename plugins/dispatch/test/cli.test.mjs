import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { brief, human, said, title, tmp, writeSession, writeSub } from './helpers.mjs'

const CLI = fileURLToPath(new URL('../scripts/dispatch.mjs', import.meta.url))

function world(live = []) {
  const cfg = tmp()
  const data = tmp()
  writeSession(cfg, '-w', 'me', [human('lead the work'), said('ok')])
  writeSession(cfg, '-w', 'old', [title('phone work'), human('сделай панель на весь экран'), said('ok', [['Edit', { file_path: '/w/src/drawer.tsx' }]]), said('done', [], { min: 3 })])
  writeSub(cfg, '-w', 'old', 'a9', [brief('Build the phone drawer'), said('ok', [['Write', { file_path: '/w/src/drawer.tsx' }]]), said('done')])
  const run = (...args) => {
    const r = spawnSync('node', [CLI, ...args, '--data', data, '--session', 'me', '--days', '0'], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CONFIG_DIR: cfg, DISPATCH_LIVE: JSON.stringify(live), CLAUDE_CODE_SESSION_ID: '' },
    })
    return { code: r.status, out: r.stdout, err: r.stderr }
  }
  return { cfg, data, run, subs: join(cfg, 'projects', '-w', 'me', 'subagents') }
}

test('find lists who did the work, with the card to read', () => {
  const { run } = world()
  const { code, out } = run('find', 'phone drawer', '--files', 'src/drawer.tsx')
  assert.equal(code, 0)
  assert.match(out, /^catalog: /)
  assert.match(out, /1\. (a9|old)/)
  assert.match(out, /wrote drawer\.tsx/)
  assert.match(out, /card: .*\.md/)
})

test('show prints the card and where it stands', () => {
  const { run } = world()
  const { out } = run('show', 'a9')
  assert.match(out, /^# agent a9/)
  assert.match(out, /from here: past-sub/)
})

test('wake adopts a past subagent and a past session into this session', () => {
  const { run, subs } = world()
  const sub = run('wake', 'a9')
  assert.equal(sub.code, 0, sub.err)
  assert.match(sub.out, /adopted subagent a9/)
  assert.ok(existsSync(join(subs, 'agent-a9.jsonl')))
  // Once here, the id names this session's copy: nothing to adopt again.
  assert.match(run('wake', 'a9').out, /^next: SendMessage to "a9"/)
  const main = run('wake', 'old')
  assert.match(main.out, /adopted session old .* as subagent (a[0-9a-f]{16})/)
  assert.equal(readdirSync(subs).filter((f) => f.endsWith('.jsonl')).length, 2)
})

test('wake names the files that changed or went away since the agent last worked', () => {
  const { run, cfg } = world()
  const dir = tmp()
  const [fresh, stale, gone] = ['limiter.ts', 'routes.ts', 'old.ts'].map((f) => join(dir, f))
  writeFileSync(fresh, 'x')
  writeFileSync(stale, 'x')
  // The agent's rows are at 2026-12-01 10:0x UTC: one file changed a day later, one before it.
  utimesSync(fresh, new Date(Date.UTC(2026, 11, 2)), new Date(Date.UTC(2026, 11, 2)))
  utimesSync(stale, new Date(Date.UTC(2026, 10, 30)), new Date(Date.UTC(2026, 10, 30)))
  writeSub(cfg, '-w', 'old', 'b1', [brief('Build the limiter'), said('ok', [['Write', { file_path: fresh }], ['Edit', { file_path: stale }], ['Read', { file_path: gone }]]), said('done', [], { min: 3 })])
  const r = run('wake', 'b1')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /changed since it last worked \(1\): \S*limiter\.ts; gone since: \S*old\.ts\. Tell it/)
  assert.doesNotMatch(r.out, /routes\.ts/)
  // Paths in folders that are gone (scratch, another machine) say nothing.
  assert.doesNotMatch(run('wake', 'a9').out, /changed since|gone since/)
})

test('a running session is messaged, not copied; a subagent at work there is not adopted', () => {
  const { run, cfg } = world([{ sessionId: 'old', name: 'phone', status: 'busy', kind: 'background' }])
  assert.match(run('wake', 'old').out, /SendMessage to "phone"/)
  writeSub(cfg, '-w', 'old', 'a7', [brief('Busy one'), said('working'), said('still')], { agentType: 'general-purpose', description: 'Busy one' })
  const r = run('wake', 'a7')
  assert.equal(r.code, 1)
  assert.match(r.err, /at work in running session "phone"/)
})

test('the queue: add, next, start, done, by priority and place', () => {
  const { run } = world()
  assert.match(run('add', 'polish the drawer', '-p', 'P2', '--to', 'a9').out, /queued t1 P2 queued \(for a9\)/)
  run('add', 'fix the crash', '-p', 'P0')
  run('add', 'write docs', '-p', 'P3')
  const next = run('next').out
  assert.match(next, /go: t2 P0 → a new subagent/)
  assert.match(next, /go: t1 P2 → a9/)
  assert.match(next, /wait: t3 P3 — no free place: 2 of 2/)
  run('start', 't2', 'a5')
  run('start', 't1', 'a9')
  assert.match(run('done', 't2').out, /go: t3 P3/)
  assert.equal(run('start', 't2', 'a5').code, 1)
})

test('help, unknown commands and missing arguments', () => {
  const { run } = world()
  assert.equal(run('help').code, 0)
  assert.equal(run('nope').code, 2)
  assert.match(run('find').err, /give the task/)
  assert.match(run('show', 'zzz').err, /no transcript with id zzz/)
})
