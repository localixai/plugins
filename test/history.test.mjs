import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { cleanupDays, historyPath, readHistory, recordable, recordHistory, trend } from '../lib/history.mjs'
import { analyzeSession, daily, localDay } from '../lib/sessions.mjs'

let dir
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tokendoctor-history-'))
  mkdirSync(join(dir, 'projects', '-p'), { recursive: true })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const at = (daysAgo, hour = 12) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 0, 0, 0)
  return d
}
let n = 0
const turn = (when, model = 'claude-opus-5-5') => ({
  type: 'assistant',
  timestamp: when.toISOString(),
  message: { id: `m${n++}`, model, usage: { input_tokens: 1000, output_tokens: 0 } },
})
const session = (name, rows) => writeFileSync(join(dir, 'projects', '-p', `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n'))

test('a session that crosses midnight is split by local day', () => {
  const rows = daily([analyzeSession([turn(at(2, 23)), turn(at(1, 1)), turn(at(1, 2), 'claude-sonnet-5-5')])])
  // 1,000 input tokens: $0.004 on Opus 5.5, $0.002 on Sonnet 5.5.
  assert.deepEqual(rows.map((r) => [r.turns, r.unit, Math.round(r.cost * 1e6)]), [[1, 'usd', 4000], [2, 'usd', 6000]])
  assert.equal(Math.round(rows[1].byModel.sonnet * 1e6), 2000)
})

test('rows written before 0.5.1 are measured again in dollars where transcripts remain', () => {
  session('a', [turn(at(2)), turn(at(1))])
  mkdirSync(dirname(historyPath(dir)), { recursive: true })
  const old = (daysAgo) => JSON.stringify({ date: daily([analyzeSession([turn(at(daysAgo))])])[0].date, cost: 1000, mainCost: 1000, bigContextCost: 0, turns: 1, sessions: 1, byModel: { opus: 1000 } })
  writeFileSync(historyPath(dir), [old(40), old(2)].join('\n') + '\n')
  recordHistory(dir)
  const rows = readHistory(dir)
  assert.deepEqual(rows.map((r) => r.unit), ['ie', 'usd', 'usd'])
  assert.equal(Math.round(rows[1].cost * 1e6), 4000)
  assert.ok(readFileSync(`${historyPath(dir)}.before-0.5.1`, 'utf8').includes('"cost":1000'))
})

test('recording writes finished days once, never today', () => {
  session('a', [turn(at(2)), turn(at(1)), turn(at(0))])
  assert.equal(recordHistory(dir).length, 2)
  assert.deepEqual(recordHistory(dir), [])
  assert.equal(readHistory(dir).length, 2)
})

test('recorded days survive transcript cleanup and show in the trend', () => {
  session('a', [turn(at(3)), turn(at(0))])
  recordHistory(dir)
  rmSync(join(dir, 'projects', '-p', 'a.jsonl'))
  session('b', [turn(at(0))])
  const rows = trend(dir, 30)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].turns, 1)
})

test('a date written twice keeps the last row', () => {
  mkdirSync(dirname(historyPath(dir)), { recursive: true })
  writeFileSync(historyPath(dir), '{"date":"2026-01-01","cost":1}\n{"date":"2026-01-01","cost":2}\nnot json\n')
  assert.deepEqual(readHistory(dir), [{ date: '2026-01-01', cost: 2 }])
})

test('the hook script prints nothing and the hook is async on startup only', () => {
  session('a', [turn(at(1))])
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const r = spawnSync(process.execPath, [join(root, 'bin', 'tokendoctor-record')], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, CLAUDE_CONFIG_DIR: dir } })
  assert.equal(r.status, 0)
  assert.equal(r.stdout + r.stderr, '')
  assert.equal(readHistory(dir).length, 1)
  const hook = JSON.parse(readFileSync(join(root, 'hooks', 'hooks.json'), 'utf8')).hooks.SessionStart[0]
  assert.equal(hook.matcher, 'startup')
  assert.equal(hook.hooks[0].async, true)
})

test("a trend's first day is whole: what happened before the hour it starts counts too", () => {
  // Midnight five days ago is before now less five days, but on the trend's first day.
  session('s', [turn(at(5, 0)), turn(at(1))])
  const rows = trend(dir, 5)
  assert.equal(rows[0]?.date, localDay(at(5, 0)))
  assert.equal(rows[0].turns, 1)
})

// A day as recorded when all of its sessions were still on disk: five turns.
const recorded = (daysAgo, extra = {}) => ({ date: localDay(at(daysAgo)), unit: 'usd', cost: 5, mainCost: 5, bigContextCost: 0, turns: 5, sessions: 1, byModel: { opus: 5 }, ...extra })
const writeRecorded = (...rows) => {
  mkdirSync(dirname(historyPath(dir)), { recursive: true })
  writeFileSync(historyPath(dir), rows.map((r) => JSON.stringify(r) + '\n').join(''))
}

test("a day Claude Code's cleanup may have eaten into keeps its recorded total; a day well inside it takes the transcripts'", () => {
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ cleanupPeriodDays: 10 }))
  assert.equal(cleanupDays(dir), 10)
  // One turn of each day is left on disk; the records say five.
  session('s', [turn(at(12)), turn(at(3))])
  writeRecorded(recorded(12), recorded(3))
  const turns = Object.fromEntries(trend(dir, 30).map((r) => [r.date, r.turns]))
  assert.equal(turns[localDay(at(12))], 5, 'past the cleanup period: the recorded whole day')
  assert.equal(turns[localDay(at(3))], 1, 'inside it: the transcripts')
})

test('a recorded day from before 0.5.1 has no dollars, so the transcripts win even past the edge', () => {
  session('s', [turn(at(20))])
  writeRecorded(recorded(20, { unit: 'ie', cost: 99 }))
  const [row] = trend(dir, 30).filter((r) => r.date === localDay(at(20)))
  assert.equal(row.unit, 'usd')
  assert.equal(row.turns, 1)
})

test('the cleanup period is 30 days unless the settings say a whole number of days', () => {
  assert.equal(cleanupDays(dir), 30)
  for (const bad of [0, -1, 1.5, 'x', null]) {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ cleanupPeriodDays: bad }))
    assert.equal(cleanupDays(dir), 30)
  }
  writeFileSync(join(dir, 'settings.json'), '{not json')
  assert.equal(cleanupDays(dir), 30)
})

test('a day is recorded only when all of it, by local time, is within 30 days; one the cleanup period cuts is not', () => {
  const zone = process.env.TZ
  // 14 hours ahead of UTC: a day's UTC midnight is 14:00 on its own local day.
  process.env.TZ = 'Pacific/Kiritimati'
  try {
    const now = new Date('2026-11-30T20:00:00Z')
    // 2026-11-01 began at 10:00Z on October 31, 30 days and 10 hours before now.
    assert.equal(recordable('2026-11-01', now), false)
    assert.equal(recordable('2026-11-02', now), true)
    assert.equal(recordable('2026-11-02', now, 7), false, 'a 7-day cleanup period has taken the older sessions')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('a short cleanup period limits how far back a day is recorded', () => {
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ cleanupPeriodDays: 5 }))
  session('s', [turn(at(9)), turn(at(3)), turn(at(1))])
  assert.deepEqual(recordHistory(dir).sort(), [localDay(at(3)), localDay(at(1))].sort())
})
