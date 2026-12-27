// lib/row-cache.mjs: what is kept of a transcript gives the same answer, only while the transcript is as it was.
import assert from 'node:assert/strict'
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { rowReader, rowsFolder } from '../lib/row-cache.mjs'
import { loadSessions } from '../lib/sessions.mjs'
import { readRows } from '../lib/transcript.mjs'

const line = (o) => JSON.stringify({ timestamp: '2026-12-01T10:00:00.000Z', sessionId: 's', ...o }) + '\n'
const response = (n) => line({ type: 'assistant', uuid: `u${n}`, message: { id: `m${n}`, model: 'claude-opus-5-6', usage: { input_tokens: n, output_tokens: 5 }, content: [
  { type: 'text', text: 'a private answer' },
  { type: 'tool_use', id: `t${n}`, name: 'Bash', input: { command: 'cat notes.txt' } },
  { type: 'tool_use', id: `w${n}`, name: 'Bash', input: { command: 'sleep 5; echo private words' } },
] } })
const compacted = line({ type: 'system', subtype: 'compact_boundary', uuid: 'c', compactMetadata: { trigger: 'manual', preTokens: 9, userContext: 'private wish' } })
  + line({ type: 'user', uuid: 'cs', isCompactSummary: true, message: { content: 'a private summary' } })
const filler = line({ type: 'user', uuid: 'long', message: { content: 'private filler '.repeat(20_000) } })

function history(t) {
  const config = mkdtempSync(join(tmpdir(), 'td-rows-'))
  t.after(() => { chmodSync(config, 0o700); rmSync(config, { recursive: true, force: true }) })
  mkdirSync(join(config, 'projects', '-w'), { recursive: true })
  const file = join(config, 'projects', '-w', 's.jsonl')
  writeFileSync(file, filler + response(1) + compacted + response(2))
  return { config, file, kept: join(rowsFolder(config), '-w', 's.jsonl.gz') }
}

test('what is kept gives the rows the transcript gives, and a changed transcript is read again', (t) => {
  const { config, file, kept } = history(t)
  const same = () => assert.deepEqual(JSON.stringify(rowReader(config)(file)), JSON.stringify(readRows(file)))
  same()
  const first = readFileSync(kept)
  same()
  assert.deepEqual(readFileSync(kept), first, 'the second reading kept nothing new')
  appendFileSync(file, response(3))
  same()
  assert.equal(rowReader(config)(file).length, 6)
})

test('the reports say the same with and without what is kept', (t) => {
  const { config } = history(t)
  const before = loadSessions(config)
  assert.equal(before[0].turns, 2)
  assert.deepEqual(loadSessions(config), before)
})

test('no message text and no command is kept, and only the person may read it', (t) => {
  const { config, file, kept } = history(t)
  rowReader(config)(file)
  const text = gunzipSync(readFileSync(kept)).toString()
  assert.match(text, /notes\.txt/)
  assert.doesNotMatch(text, /private|sleep/)
  assert.equal(statSync(kept).mode & 0o777, 0o600)
  assert.equal(statSync(rowsFolder(config)).mode & 0o777, 0o700)
})

test('it goes when the transcript goes, and so does a draft that was left', (t) => {
  const { config, file, kept } = history(t)
  rowReader(config)(file)
  writeFileSync(`${kept}.999999999`, 'half')
  rowReader(config)
  assert.deepEqual(readdirSync(join(rowsFolder(config), '-w')), ['s.jsonl.gz'])
  rmSync(file)
  rowReader(config)
  assert.equal(existsSync(rowsFolder(config)), false)
})

test('one that is broken is made again, a link at its place is not followed, and nothing kept is no error', (t) => {
  const { config, file, kept } = history(t)
  const rows = JSON.stringify(readRows(file))
  rowReader(config)(file)
  writeFileSync(kept, 'not gzip')
  assert.equal(JSON.stringify(rowReader(config)(file)), rows)
  const other = join(config, 'other')
  writeFileSync(other, 'mine')
  rmSync(kept)
  symlinkSync(other, kept)
  rowReader(config)(file)
  assert.equal(readFileSync(other, 'utf8'), 'mine')
  rmSync(join(config, 'tokendoctor'), { recursive: true })
  chmodSync(config, 0o500)
  assert.equal(JSON.stringify(rowReader(config)(file)), rows)
})
