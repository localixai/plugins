import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { collect, dashboardTarget, render, writeDashboard } from '../lib/dashboard.mjs'
import { localDayBack } from '../lib/requests.mjs'

function config() {
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-'))
  const project = join(dir, 'projects', '-x-proj')
  mkdirSync(join(project, 's1', 'subagents'), { recursive: true })
  const resp = (id, model, usage, extra = {}) => JSON.stringify({ type: 'assistant', timestamp: '2026-10-01T10:00:00Z', effort: 'high', ...extra, message: { id, model, usage } })
  writeFileSync(join(project, 's1.jsonl'), [
    resp('m1', 'claude-opus-5-5', { input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 20, output_tokens_details: { thinking_tokens: 5 } }),
    resp('m1', 'claude-opus-5-5', { input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 20, output_tokens_details: { thinking_tokens: 5 } }),
    JSON.stringify({ type: 'user', message: { content: 'secret prompt text' } }),
  ].join('\n'))
  writeFileSync(join(project, 's1', 'subagents', 'a.meta.json'), JSON.stringify({ agentType: 'Explore' }))
  writeFileSync(join(project, 's1', 'subagents', 'a.jsonl'), resp('a1', 'claude-haiku-5-5', { input_tokens: 5, cache_creation_input_tokens: 100, output_tokens: 10 }, { effort: 'low' }))
  return dir
}

test('the page says which responses are priced by a guess and which are left out', () => {
  const dir = config()
  const file = join(dir, 'projects', '-x-proj', 's2.jsonl')
  const resp = (id, model) => JSON.stringify({ type: 'assistant', timestamp: '2026-10-01T10:00:00Z', message: { id, model, usage: { input_tokens: 10, output_tokens: 20 } } })
  writeFileSync(file, [resp('n1', 'claude-opus-7-1'), resp('n2', 'claude-opus-3')].join('\n'))
  const d = collect(dir)
  assert.deepEqual(d.assumed, { 'claude-opus-7-1 as opus-5.6': 1 })
  assert.equal(d.unpriced, 1)
  assert.match(d.units, /1 responses are priced by a guess, claude-opus-7-1 as opus-5\.6/)
  assert.match(d.units, /1 responses from models without a known price are left out\./)
  rmSync(dir, { recursive: true })
})

test('collect counts each response once, splits main thread from subagent types, and keeps no text', () => {
  const dir = config()
  const d = collect(dir)
  const rows = d.rows.map((r) => ({ key: r.slice(0, 6), v: r[6] }))
  const main = rows.find((r) => r.key[4] === 'main')
  assert.equal(main.v.requests, 1, 'the repeated message id is one response')
  assert.equal(main.v.cacheRead, 1000)
  assert.equal(main.v.thinking, 5)
  // Opus 5.5: 1,000 cache-read tokens at $0.20 per million, 20 output tokens at $20 per million.
  assert.ok(Math.abs(main.v.usd.cacheRead - 1000 * 0.2e-6) < 1e-12)
  assert.ok(Math.abs(main.v.usd.output - 20 * 20e-6) < 1e-12)
  // Haiku 5.5 under 100K of prompt: a 5-minute write is 1.25 x $0.10.
  const agent = rows.find((r) => r.key[4] === 'agent:Explore')
  assert.ok(Math.abs(agent.v.usd.cacheWrite - 100 * 0.125e-6) < 1e-12)
  assert.equal(d.unpriced, 0)
  assert.deepEqual(rows.find((r) => r.key[4] === 'agent:Explore').key.slice(2, 4), ['haiku', 'low'])
  assert.equal(d.sessions.length, 1)
  assert.equal(d.sessions[0].agents, 1)
  assert.ok(!JSON.stringify(d).includes('secret prompt'))
  rmSync(dir, { recursive: true })
})

test('render puts the data and fonts in, and data cannot close the script', () => {
  const html = render({ rows: [], note: '</script><b>' }, 'a /*__FONT_SANS__*/ b /*__FONT_HEADING__*/ c /*__TOKENDOCTOR_DATA__*/null')
  assert.ok(!html.includes('</script>'))
  assert.ok(html.includes('data:font/woff2;base64,'))
  assert.ok(!html.includes('__FONT_') && !html.includes('__TOKENDOCTOR_DATA__'))
})

test('edge cases: no sessions, broken lines, responses without usage or a timestamp', () => {
  const empty = mkdtempSync(join(tmpdir(), 'td-dash-empty-'))
  const e = collect(empty)
  assert.equal(e.rows.length, 0)
  assert.equal(e.sessions.length, 0)
  assert.ok(render(e).includes('"rows":[]'))
  rmSync(empty, { recursive: true })

  const dir = mkdtempSync(join(tmpdir(), 'td-dash-odd-'))
  const project = join(dir, 'projects', '-x-odd')
  mkdirSync(project, { recursive: true })
  writeFileSync(join(project, 's.jsonl'), [
    '{not json',
    JSON.stringify({ type: 'assistant', message: { id: 'n1', model: 'claude-sonnet-5-5' } }),
    JSON.stringify({ type: 'assistant', timestamp: '2026-10-02T09:00:00Z', message: { id: 'n2', model: 'claude-sonnet-5-5', usage: { input_tokens: 3, output_tokens: 4 } } }),
    JSON.stringify({ type: 'assistant', timestamp: 'not a date', message: { id: 'n3', model: 'claude-sonnet-5-5', usage: { input_tokens: 9, output_tokens: 9 } } }),
    '',
  ].join('\n'))
  const d = collect(dir)
  assert.equal(d.rows.length, 1, 'only the response with usage and a date counts; one without a date has no day to go in')
  assert.equal(d.rows[0][6].output, 4)
  rmSync(dir, { recursive: true })
})

test('the CLI writes all of a large --json to a pipe and refuses a bad --days', async () => {
  const { spawnSync } = await import('node:child_process')
  const bin = new URL('../bin/tokendoctor-dashboard', import.meta.url).pathname
  const dir = config()
  const ok = spawnSync('node', [bin, '--json'], { env: { ...process.env, CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8' })
  assert.equal(ok.status, 0)
  assert.ok(JSON.parse(ok.stdout).rows.length > 0)
  for (const bad of ['abc', '0', '-3', '1.5']) {
    const r = spawnSync('node', [bin, '--days', bad, '--json'], { env: { ...process.env, CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8' })
    assert.equal(r.status, 2, `--days ${bad}`)
  }
  rmSync(dir, { recursive: true })
})

test("collect counts a forked transcript's copied responses once, and leaves aside the copied own total", () => {
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-fork-'))
  const project = join(dir, 'projects', '-x-proj')
  const start = Date.UTC(2026, 9, 1, 10, 0)
  const resp = (id, minute, read = 1000) => JSON.stringify({ type: 'assistant', uuid: `u-${id}`, timestamp: new Date(start + minute * 60e3).toISOString(), message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, cache_read_input_tokens: read, output_tokens: 20 } } })
  // Two responses of 10M cached tokens, $2 apiece; Claude Code's own total is 50 cents over them.
  const state = JSON.stringify({ type: 'cost-state', totalCostUSD: 2 * (10 * 4e-6 + 10_000_000 * 0.2e-6 + 20 * 20e-6) + 0.5, startTime: start, hasUnknownModelCost: false })
  const shared = [resp('m1', 0, 10_000_000), resp('m2', 1, 10_000_000), state]
  // The original is the older file; its name sorts after the fork's, so age decides, not the name.
  for (const [name, own] of [['b-original', []], ['a-fork', [resp('m3', 2)]]]) {
    mkdirSync(join(project, name, 'subagents'), { recursive: true })
    writeFileSync(join(project, `${name}.jsonl`), [...shared, ...own].join('\n'))
    writeFileSync(join(project, name, 'subagents', 'a.meta.json'), JSON.stringify({ agentType: 'Explore' }))
    writeFileSync(join(project, name, 'subagents', 'a.jsonl'), resp('a1', 1))
    if (name === 'b-original') utimesSync(join(project, `${name}.jsonl`), start / 1000, start / 1000)
  }
  const d = collect(dir)
  const requests = (thread) => d.rows.filter((r) => r[4] === thread).reduce((n, r) => n + r[6].requests, 0)
  assert.equal(requests('main'), 3, 'm1 and m2 once, and the fork\'s own m3')
  assert.equal(requests('agent:Explore'), 1)
  assert.equal(d.runs, 1)
  assert.equal(d.ownTotals, 1, "the fork's copy of Claude Code's total is not its own")
  assert.deepEqual(d.sessions.map((s) => s.requests).sort(), [1, 2])
  rmSync(dir, { recursive: true })
})

test('a compaction summary line that also carries "usage" and "assistant" fields still counts as a summary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-sum-'))
  try {
    const project = join(dir, 'projects', '-x-proj')
    mkdirSync(project, { recursive: true })
    const at = (m) => new Date(Date.UTC(2026, 9, 1, 10, m)).toISOString()
    const resp = (id, m) => JSON.stringify({ type: 'assistant', uuid: id, timestamp: at(m), message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, cache_read_input_tokens: 300_000, output_tokens: 20 } } })
    writeFileSync(join(project, 's.jsonl'), [
      resp('m1', 0),
      JSON.stringify({ type: 'system', subtype: 'compact_boundary', uuid: 'b1', timestamp: at(1), compactMetadata: { trigger: 'auto', preTokens: 300_000 } }),
      // What the line carries beyond the summary is not for the reader to guess: any such key sent it down the response path.
      JSON.stringify({ type: 'user', isCompactSummary: true, uuid: 's1', timestamp: at(1), relayed: { usage: {}, role: 'assistant' }, message: { content: 'x'.repeat(3000) } }),
      resp('m2', 2),
    ].join('\n'))
    const rows = collect(dir).rows
    assert.equal(rows.reduce((n, r) => n + r.at(-1).summaries, 0), 1)
    assert.ok(rows.reduce((n, r) => n + r.at(-1).usd.hidden, 0) > 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a period of n days starts n-1 calendar days back, also across a clock change', () => {
  const zone = process.env.TZ
  const now = Date.now
  process.env.TZ = 'America/New_York'
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-dst-'))
  try {
    // 00:30 on March 9, the morning after the clocks went forward: 29 days of 24 hours back is still February 7.
    const clock = Date.parse('2026-03-09T04:30:00Z')
    assert.equal(localDayBack(29, clock), '2026-02-08')
    const project = join(dir, 'projects', '-x-proj')
    mkdirSync(project, { recursive: true })
    const resp = (id, ts) => JSON.stringify({ type: 'assistant', timestamp: ts, message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 20 } } })
    writeFileSync(join(project, 's.jsonl'), [resp('a', '2026-02-07T17:00:00Z'), resp('b', '2026-02-08T17:00:00Z')].join('\n'))
    Date.now = () => clock
    assert.deepEqual([...new Set(collect(dir, { days: 30 }).rows.map((r) => r[0]))], ['2026-02-08'])
  } finally {
    Date.now = now
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the dashboard names Mythos beside the other models', () => {
  const page = readFileSync(new URL('../templates/dashboard.html', import.meta.url), 'utf8')
  assert.match(page, /MODEL_ORDER = \[[^\]]*'mythos'/)
  assert.match(page, /mythos: 'Mythos'/)
})

test('the page is written only as a .html file inside tokendoctor\'s folder, to a file and folder only this user reads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-out-'))
  const outside = join(dir, 'outside')
  try {
    mkdirSync(outside)
    writeFileSync(join(outside, 'zshrc'), 'precious')
    const folder = join(dir, 'tokendoctor')
    mkdirSync(folder)
    // Refused: outside the folder, not .html, the folder itself, and links in the way.
    for (const out of [join(outside, 'zshrc'), join(outside, 'x.html'), join(folder, '..', 'x.html'), join(folder, 'dashboard.txt'), folder, join(folder, '.html', '..')]) {
      assert.throws(() => dashboardTarget(dir, out), /--out/, out)
    }
    symlinkSync(join(outside, 'zshrc'), join(folder, 'link.html'))
    assert.throws(() => writeDashboard(dir, join(folder, 'link.html'), 'x'), /not a plain file/)
    symlinkSync(outside, join(folder, 'sub'))
    assert.throws(() => writeDashboard(dir, join(folder, 'sub', 'x.html'), 'x'), /link/)
    assert.equal(readFileSync(join(outside, 'zshrc'), 'utf8'), 'precious')
    assert.deepEqual(readdirSync(outside), ['zshrc'])
    // Allowed: the default, and a name in the folder; an older, wider file is narrowed.
    const target = writeDashboard(dir, undefined, '<html>')
    assert.equal(target, join(folder, 'dashboard.html'))
    assert.equal(statSync(target).mode & 0o777, 0o600)
    assert.equal(statSync(folder).mode & 0o777, 0o700)
    writeFileSync(join(folder, 'wide.html'), 'old')
    chmodSync(join(folder, 'wide.html'), 0o644)
    writeDashboard(dir, join(folder, 'wide.html'), 'new')
    assert.equal(readFileSync(join(folder, 'wide.html'), 'utf8'), 'new')
    assert.equal(statSync(join(folder, 'wide.html')).mode & 0o777, 0o600)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the CLI refuses an --out outside the folder and leaves that file as it was', async () => {
  const { spawnSync } = await import('node:child_process')
  const dir = mkdtempSync(join(tmpdir(), 'td-dash-cli-'))
  try {
    writeFileSync(join(dir, 'zshrc'), 'precious')
    const r = spawnSync('node', [new URL('../bin/tokendoctor-dashboard', import.meta.url).pathname, '--out', join(dir, 'zshrc')], { env: { ...process.env, CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8' })
    assert.equal(r.status, 2)
    assert.match(r.stderr, /--out takes a .html file inside/)
    assert.equal(readFileSync(join(dir, 'zshrc'), 'utf8'), 'precious')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
