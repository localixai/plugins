import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { adoptSession, adoptSubagent } from '../lib/adopt.mjs'
import { compact, human, noise, said, title, tmp, writeSession, writeSub } from './helpers.mjs'

const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const rowsOf = (f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))

test('a past subagent is copied under its own id, marked not running; the original is untouched', () => {
  const cfg = tmp()
  const src = writeSub(cfg, 'p', 'old', 'a1', [human('Fix it'), said('done')], { agentType: 'Explore', description: 'Fix it' })
  const before = hash(src)
  const dest = join(tmp(), 'subagents')
  assert.deepEqual(adoptSubagent(src, dest), { id: 'a1', reused: false })
  assert.equal(hash(src), before)
  assert.equal(hash(join(dest, 'agent-a1.jsonl')), before)
  const meta = JSON.parse(readFileSync(join(dest, 'agent-a1.meta.json'), 'utf8'))
  assert.deepEqual(meta, { agentType: 'Explore', description: 'Fix it', finished: true })
  assert.deepEqual(adoptSubagent(src, dest), { id: 'a1', reused: true })
})

test('a main session becomes a side chain: conversation rows kept, compactions included, noise dropped', () => {
  const cfg = tmp()
  const src = writeSession(cfg, 'p', 'sess1234', [title('web'), human('one'), noise(), said('a'), compact(), human('two', 3), { ...said('side'), isSidechain: true }])
  const before = hash(src)
  const dest = join(tmp(), 'subagents')
  const { id, rows } = adoptSession(src, dest, { title: 'web', model: 'claude-opus-5-5', session: 'sess1234' })
  assert.match(id, /^a[0-9a-f]{16}$/)
  assert.equal(rows, 4)
  const got = rowsOf(join(dest, `agent-${id}.jsonl`))
  assert.deepEqual(got.map((r) => r.type), ['user', 'assistant', 'system', 'user'])
  assert.ok(got.every((r) => r.isSidechain === true && r.agentId === id))
  assert.equal(got[2].subtype, 'compact_boundary')
  const meta = JSON.parse(readFileSync(join(dest, `agent-${id}.meta.json`), 'utf8'))
  assert.deepEqual(meta, { agentType: 'general-purpose', description: 'web (session sess1234)', model: 'claude-opus-5-5', finished: true })
  assert.equal(hash(src), before)
})
