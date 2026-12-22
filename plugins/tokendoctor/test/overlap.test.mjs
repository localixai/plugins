import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overlap, readsOf } from '../lib/overlap.mjs'
import { summarize } from '../lib/summary.mjs'

let n = 0
const at = (s) => `2026-12-09T10:00:${String(s).padStart(2, '0')}Z`
// A tool call at second `s` and its result a second later, as transcript rows.
function call(s, name, input, chars = 1000) {
  const id = `t${n++}`
  return [
    { type: 'assistant', timestamp: at(s), message: { content: [{ type: 'tool_use', id, name, input }] } },
    { type: 'user', timestamp: at(s + 1), message: { content: [{ type: 'tool_result', tool_use_id: id, chars }] } },
  ]
}
const read = (s, file, chars) => call(s, 'Read', { file_path: file }, chars)

test('reads are taken from Read and from Bash commands that only print files', () => {
  const rows = [...read(1, '/a.ts'), ...call(3, 'Bash', { command: 'cat /b.ts' }), ...call(5, 'Bash', { command: 'ls' })]
  assert.deepEqual(readsOf(rows).map((x) => x.files), [['/a.ts'], ['/b.ts']])
})

test('a file the main conversation reads after the subagent returned counts once', () => {
  const sub = { rows: [...read(1, '/a.ts'), ...read(3, '/b.ts')] }
  const main = [...read(10, '/a.ts', 500), ...read(12, '/c.ts')]
  assert.deepEqual(overlap(main, [sub]), { runs: 1, redone: 1, files: 1, chars: 500 })
})

test('reads before the subagent ended, and files later edited, are not counted', () => {
  const sub = { rows: [...read(5, '/a.ts'), ...read(7, '/b.ts')] }
  const main = [...read(1, '/a.ts'), ...read(20, '/b.ts'), ...call(22, 'Edit', { file_path: '/b.ts' })]
  assert.deepEqual(overlap(main, [sub]), { runs: 1, redone: 0, files: 0, chars: 0 })
})

test('a run that read nothing is not a run that read files', () => {
  const sub = { rows: call(1, 'Grep', {}) }
  assert.deepEqual(overlap(read(10, '/a.ts'), [sub]), { runs: 0, redone: 0, files: 0, chars: 0 })
})

test('one main read shared by two subagents counts its size once', () => {
  const a = { rows: read(1, '/a.ts') }
  const b = { rows: read(3, '/a.ts') }
  assert.equal(overlap(read(10, '/a.ts', 700), [a, b]).chars, 700)
})

test('the summary reports the figures and warns only past the threshold', () => {
  const base = { cost: 1, mainCost: 1, bigContextCost: 0, output: 0, thinking: 0, byModel: {}, agents: {}, rebuilds: {}, compactions: [], reads: {} }
  const few = summarize([{ ...base, overlap: { runs: 4, redone: 4, files: 9, chars: 9000 } }])
  assert.equal(few.usage.subagentReadsRedone.redone, 4)
  assert.ok(!few.findings.some((f) => f.id === 'subagent-work-redone'))
  const many = summarize([{ ...base, overlap: { runs: 20, redone: 8, files: 30, chars: 120000 } }])
  assert.match(many.findings.find((f) => f.id === 'subagent-work-redone').title, /8 of 20/)
})
