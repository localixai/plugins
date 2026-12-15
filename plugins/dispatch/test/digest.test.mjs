import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { cleanPrompt, emptyDigest, feed, settle, titleOf } from '../lib/digest.mjs'
import { words } from '../lib/text.mjs'
import { lines, skippable } from '../lib/transcript.mjs'
import { brief, compact, followUp, human, said, title, tmp, toolResult } from './helpers.mjs'

const digestOf = (kind, rows) => rows.reduce((d, r) => feed(d, r), emptyDigest(kind))

test('a main session keeps what a person typed, not what the client sent', () => {
  const d = digestOf('main', [
    title('phone drawer'),
    human('сделай панель на весь экран', 0),
    human('<task-notification>agent finished</task-notification>', 1, { origin: { kind: 'task-notification' } }),
    human('reminder', 2, { isMeta: true }),
  ])
  assert.deepEqual(d.first, ['сделай панель на весь экран'])
  assert.equal(titleOf(d), 'phone drawer')
  assert.ok(d.bag[words('панель')[0]] > 0)
})

test("a subagent keeps its brief and its parent's follow-ups", () => {
  const d = digestOf('sub', [brief('Fix the branch chip'), followUp('Next: the search palette', 5)])
  assert.deepEqual(d.recent, ['Fix the branch chip', 'Next: the search palette'])
})

test('tool calls give files, steps and the report; usage gives the context', () => {
  const d = digestOf('sub', [
    said('Looking', [
      ['Edit', { file_path: '/work/app/src/drawer.tsx' }],
      ['Edit', { file_path: '/work/app/src/drawer.tsx' }],
      ['Read', { file_path: '/work/app/src/swipe.ts' }],
      ['Bash', { description: 'Run the phone e2e', command: 'bun test' }],
      ['SubagentHandback', { message: 'Drawer opens full screen now.' }],
    ], { context: 120000 }),
  ])
  assert.deepEqual(d.writes, { '/work/app/src/drawer.tsx': 2 })
  assert.deepEqual(d.reads, { '/work/app/src/swipe.ts': 1 })
  assert.deepEqual(d.steps, ['Run the phone e2e'])
  assert.equal(d.report, 'Drawer opens full screen now.')
  assert.equal(d.context, 120000)
  assert.equal(d.model, 'claude-opus-5-5')
})

test('a file written from the shell is a write, relative to the folder the agent worked in', () => {
  const d = digestOf('sub', [
    said('Writing', [
      ['Bash', { description: 'Write the limiter', command: "mkdir -p src && cat > src/limiter.ts <<'EOF'\nexport const limit = (n) => n > 0\nEOF" }],
      ['Bash', { description: 'Log the run', command: 'bun test 2>&1 | tee /tmp/run.log' }],
    ]),
  ])
  // said() rows are in /work/app.
  assert.deepEqual(d.writes, { '/work/app/src/limiter.ts': 1, '/tmp/run.log': 1 })
})

test('compactions are counted; a main transcript skips side-chain rows', () => {
  const d = digestOf('main', [human('a', 0), compact(), { ...human('from a subagent', 3), isSidechain: true }])
  assert.equal(d.compactions, 1)
  assert.deepEqual(d.first, ['a'])
})

test('cleanPrompt keeps a skill argument and drops reminders', () => {
  assert.equal(cleanPrompt('<command-name>/loop</command-name> <command-args>clear</command-args><system-reminder>x</system-reminder>'), '/loop clear')
})

test('settle bounds the bag', () => {
  const d = emptyDigest('main')
  for (let i = 0; i < 2000; i++) d.bag[`w${i}x`] = i
  assert.equal(Object.keys(settle(d).bag).length, 600)
})

test('lines read from an offset and leave a line still being written', () => {
  const dir = tmp()
  const f = join(dir, 'a.jsonl')
  writeFileSync(f, '{"a":1}\n{"b":2}\n{"c":')
  const got = [...lines(f, { chunk: 5 })]
  assert.deepEqual(got.map((l) => l.text), ['{"a":1}', '{"b":2}'])
  assert.equal(got[1].end, 16)
  assert.deepEqual([...lines(f, { start: 8 })].map((l) => l.text), ['{"b":2}'])
  assert.deepEqual([...lines(f, { max: 4 })].map((l) => l.text), [null, null])
})

test("words drop the home folder and keep a path's last parts", () => {
  const home = homedir()
  assert.deepEqual(words(`${home}/Documents/lab/flowapi/src/queue.ts`), words('flowapi/src/queue.ts'))
})

test('skippable passes over noise and tool results, never a prompt or a turn', () => {
  assert.equal(skippable('{"type":"api-request-blob","x":1}'), true)
  assert.equal(skippable(JSON.stringify(toolResult())), true)
  assert.equal(skippable(JSON.stringify(human('mentions "tool_use_id" in words'))), false)
  assert.equal(skippable(JSON.stringify(said('hi'))), false)
})
