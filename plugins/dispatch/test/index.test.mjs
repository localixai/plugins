import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync, truncateSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { syncCatalog } from '../lib/card.mjs'
import { refresh } from '../lib/index.mjs'
import { append, human, noise, said, tmp, writeSession, writeSub } from './helpers.mjs'

test('the index reads a transcript once, then only what was appended', () => {
  const cfg = tmp()
  const data = tmp()
  const path = writeSession(cfg, '-work-app', 's1', [human('first task'), noise(), said('ok')])
  const s1 = {}
  let [e] = refresh(cfg, data, { stats: s1 })
  assert.equal(s1.read, 1)
  assert.equal(e.d.turns, 1)

  const s2 = {}
  refresh(cfg, data, { stats: s2 })
  assert.equal(s2.read, 0, 'an unchanged file is not read again')

  const before = statSync(path).size
  append(path, [human('second task', 5)])
  const s3 = {}
  ;[e] = refresh(cfg, data, { stats: s3 })
  assert.equal(s3.bytes, statSync(path).size - before, 'only the new bytes are read')
  assert.deepEqual(e.d.first, ['first task', 'second task'])
  assert.equal(e.d.turns, 1)
})

test('a file that shrank is read again from the start', () => {
  const cfg = tmp()
  const data = tmp()
  const path = writeSession(cfg, '-work-app', 's1', [human('one'), human('two', 1)])
  refresh(cfg, data)
  truncateSync(path, readFileSync(path, 'utf8').indexOf('\n') + 1)
  const [e] = refresh(cfg, data)
  assert.deepEqual(e.d.first, ['one'])
})

test('a transcript outside the period keeps its entry but is not returned', () => {
  const cfg = tmp()
  const data = tmp()
  const old = writeSession(cfg, '-work-app', 'old', [human('old task')])
  writeSession(cfg, '-work-app', 'new', [human('new task')])
  const past = new Date(Date.UTC(2020, 0, 1))
  utimesSync(old, past, past)
  const got = refresh(cfg, data, { since: Date.UTC(2025, 0, 1) })
  assert.deepEqual(got.map((e) => e.session), ['new'])
  assert.equal(refresh(cfg, data).length, 2)
})

test('subagents are indexed with their meta; the catalog has a card each and drops stale ones', () => {
  const cfg = tmp()
  const data = tmp()
  writeSession(cfg, '-work-app', 's1', [human('lead'), said('spawning')])
  writeSub(cfg, '-work-app', 's1', 'a1', [{ ...human('Fix the drawer'), origin: undefined }, said('done', [['Write', { file_path: '/work/app/drawer.tsx' }]])])
  const stats = {}
  const entries = refresh(cfg, data, { stats })
  const sub = entries.find((e) => e.kind === 'sub')
  assert.equal(sub.agent, 'a1')
  assert.equal(sub.session, 's1')
  assert.equal(sub.meta.description, 'agent a1')
  const dir = syncCatalog(data, entries, stats.fresh)
  assert.deepEqual(readdirSync(dir).sort(), ['s1--a1.md', 's1.md'])
  const card = readFileSync(join(dir, 's1--a1.md'), 'utf8')
  assert.match(card, /^# agent a1/)
  assert.match(card, /- \/work\/app\/drawer.tsx/)
  syncCatalog(data, entries.filter((e) => e.kind === 'main'), new Set())
  assert.equal(existsSync(join(dir, 's1--a1.md')), false)
})

test('a few appended lines are read again rather than the index written; a new transcript or `save` writes it', () => {
  const cfg = tmp()
  const data = tmp()
  const file = join(data, 'index.json')
  const path = writeSession(cfg, '-work-app', 's1', [human('first task')])
  refresh(cfg, data)
  const saved = readFileSync(file, 'utf8')
  append(path, [human('second task', 5)])
  const s1 = {}
  let [e] = refresh(cfg, data, { stats: s1 })
  assert.deepEqual(e.d.first, ['first task', 'second task'], 'the entry is up to date')
  assert.equal(readFileSync(file, 'utf8'), saved, 'the index is not written for a small append')
  const s2 = {}
  ;[e] = refresh(cfg, data, { stats: s2 })
  assert.equal(s2.bytes, s1.bytes, 'the same lines are read again')
  assert.deepEqual(e.d.first, ['first task', 'second task'], 'and counted once')

  refresh(cfg, data, { save: true })
  const s3 = {}
  refresh(cfg, data, { stats: s3 })
  assert.equal(s3.read, 0, 'once saved, nothing is read again')

  writeSession(cfg, '-work-app', 's2', [human('other task')])
  refresh(cfg, data)
  assert.equal(Object.keys(JSON.parse(readFileSync(file, 'utf8')).files).length, 2, 'a new transcript is saved')
})
