// What counts as a request, in every report: the model families, lines with a time, a summary's own
// compaction, files that are gone, and sessions and the dashboard agreeing on one set of transcripts.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { collect } from '../lib/dashboard.mjs'
import { analyzeSession, cost, daily, loadSessions, loadUsage, sessionFiles, summarize } from '../lib/sessions.mjs'

let n = 0
const turn = (minute, usage, { model = 'claude-opus-5-5', id } = {}) => ({
  type: 'assistant',
  timestamp: new Date(Date.UTC(2026, 9, 1, 0, minute)).toISOString(),
  message: { id: id ?? `c${n++}`, model, usage, content: [] },
})
const u = (read, write, out = 100) => ({ input_tokens: 10, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: out })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} vs ${b}`)

test('Mythos responses are counted with the sessions, not dropped as an unknown family', () => {
  const s = analyzeSession([turn(0, u(1000, 0), { model: 'claude-mythos-5-2' }), turn(1, u(1000, 0))])
  assert.equal(s.turns, 2)
  assert.deepEqual(Object.keys(s.byModel).sort(), ['mythos', 'opus'])
  assert.equal(s.unpriced, 0)
  // And as a top model, like Opus and Fable, in the subagent finding.
  const agent = analyzeSession([turn(0, u(1000, 0), { model: 'claude-sonnet-5-5' })], [{ type: 'Explore', rows: [turn(1, u(5_000_000, 0), { model: 'claude-mythos-5-2' })] }])
  assert.ok(summarize([agent]).findings.some((f) => f.id === 'subagents-on-top-model'))
})

test('a line without a valid time makes no day: it is left out, not shown as NaN-NaN-NaN', () => {
  const bad = { ...turn(0, u(1000, 0)), timestamp: undefined }
  const worse = { ...turn(1, u(1000, 0)), timestamp: 'not a time' }
  const s = analyzeSession([bad, worse, turn(2, u(1000, 0))])
  assert.equal(s.turns, 1)
  assert.deepEqual(Object.keys(s.days), ['2026-10-01'])
  // A row written elsewhere with such a day is not shown either.
  assert.deepEqual(daily([{ days: { 'NaN-NaN-NaN': { cost: 1, mainCost: 1, bigContextCost: 0, turns: 1, sessions: 1, byModel: {} } } }]), [])
})

test('a summary belongs to the compaction it follows, not to the slide before it', () => {
  const t = (m) => new Date(Date.UTC(2026, 9, 1, 0, m)).toISOString()
  const mark = (m) => ({ type: 'system', subtype: 'compact_boundary', timestamp: t(m), compactMetadata: { trigger: 'auto', preTokens: 100_000 } })
  const rows = [turn(0, u(1000, 0)), mark(1), mark(2), { type: 'user', isCompactSummary: true, timestamp: t(2), message: { content: 'summary' } }, turn(3, u(1000, 0))]
  assert.deepEqual(analyzeSession(rows).compactions.map((c) => c.summary), [false, true])
})

test('a broken link or a folder removed mid-scan does not stop the report', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokendoctor-gone-'))
  try {
    const proj = join(dir, 'projects', '-p')
    mkdirSync(proj, { recursive: true })
    writeFileSync(join(proj, 's.jsonl'), JSON.stringify(turn(0, u(1000, 0))))
    symlinkSync(join(dir, 'nowhere'), join(dir, 'projects', '-gone'))
    symlinkSync(join(dir, 'nowhere.jsonl'), join(proj, 'dangling.jsonl'))
    assert.deepEqual(sessionFiles(dir).map((f) => f.project), ['-p'])
    assert.equal(loadSessions(dir).length, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sessions and the dashboard count the same requests, once each', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokendoctor-agree-'))
  try {
    const proj = join(dir, 'projects', '-p')
    mkdirSync(join(proj, 'a', 'subagents'), { recursive: true })
    const row = (id, minute, extra = {}, usage = u(1000, 100), model = 'claude-opus-5-5') =>
      JSON.stringify({ ...turn(minute, usage, { id, model }), uuid: `${id}-${minute}`, ...extra })
    const old = Date.UTC(2026, 9, 1) / 1000
    // The original: a streamed response (two lines), a Mythos one, and lines of a subagent written
    // into the main file (isSidechain), one of them also in the subagent's own file.
    writeFileSync(join(proj, 'a.jsonl'), [
      row('m1', 0), row('m1', 0, { uuid: 'again' }), row('m2', 1, {}, u(2000, 0), 'claude-mythos-5-2'),
      row('side', 2, { isSidechain: true }, u(3000, 0), 'claude-haiku-5-5'), row('both', 3, { isSidechain: true }, u(500, 0), 'claude-haiku-5-5'),
    ].join('\n'))
    writeFileSync(join(proj, 'a', 'subagents', 'agent-1.jsonl'), [row('both', 3, { isSidechain: true }, u(500, 0), 'claude-haiku-5-5'), row('own', 4, { isSidechain: true }, u(700, 0), 'claude-haiku-5-5')].join('\n'))
    writeFileSync(join(proj, 'a', 'subagents', 'agent-1.meta.json'), JSON.stringify({ agentType: 'Explore' }))
    utimesSync(join(proj, 'a.jsonl'), old, old)
    // A resumed copy: the same lines under new uuids (message ids as they were), and one of its own.
    writeFileSync(join(proj, 'b.jsonl'), [row('m1', 0, { uuid: 'fresh-1' }), row('m2', 1, { uuid: 'fresh-2' }, u(2000, 0), 'claude-mythos-5-2'), row('m3', 5)].join('\n'))
    const total = loadSessions(dir).reduce((n, s) => n + s.cost, 0)
    const d = collect(dir)
    const shown = d.rows.reduce((n, r) => n + Object.values(r.at(-1).usd).reduce((a, b) => a + b, 0), 0)
    const requests = d.rows.reduce((n, r) => n + r.at(-1).requests, 0)
    // m1, m2, m3 (main), side and both (sidechain), own (subagent).
    assert.equal(requests, 6)
    near(total, shown)
    assert.equal(loadSessions(dir).reduce((n, s) => n + s.turns + s.runs.reduce((a, r) => a + r.requests, 0), 0), 6)
    near(loadUsage(dir).reduce((n, s) => n + s.agents + s.usage.reduce((a, x) => a + cost(x.usage, x.model), 0), 0), total)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
