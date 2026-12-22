// What waking is worth: the same second task given to a subagent, with dispatch (it wakes the agent
// that did the first task) and without it (a fresh agent starts from the code). Real Claude Code
// sessions, on a real small project: this repository's awake at a tag, so a run can be repeated.
//
//   1. a session has a subagent add a command, `awake log`; the project is copied as it then is;
//   2. `wake`: a new session with the plugin loaded asks a subagent for two options of that command;
//   3. `fresh`: a session without the plugin gets the same words in the copy.
//
//   node bench/value.mjs [--model claude-haiku-5-5] [--reps 3]
//
// It checks what each left by running the command, and prints cost, time and the subagent's requests
// and tokens. The repetitions run side by side, a session at a time in each; it needs a signed-in
// `claude`, uses none of the person's settings, plugins or MCP servers, and costs about $0.10 a
// repetition on Haiku. The first task's agent answered minutes ago, so its cache is warm, which a day
// later it is not: `cold $` prices what the woken agent read from the cache in its first request as
// written anew.
import { execFile, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { configDir } from '../lib/paths.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PROJECT = 'awake-v0.3.0:plugins/awake'
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback)
const MODEL = arg('--model', 'claude-haiku-5-5')
const REPS = Number(arg('--reps', 3))
const DATA = join(configDir(), 'plugins', 'data', 'dispatch-inline')
// $ per million input tokens, and a cache read's share of it (a 5-minute write is 1.25x), for the cold figure.
const PRICE = { 'claude-haiku-5-5': [0.1, 0.1], 'claude-sonnet-5-6': [2, 0.05], 'claude-opus-5-6': [4, 0.05] }

const run = async (cmd, args, cwd) => (await promisify(execFile)(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 1800e3 })).stdout
const folder = (name) => realpathSync(mkdtempSync(join(tmpdir(), name)))

/** One headless session: its id, cost and seconds. */
async function session(cwd, prompt, plugin) {
  const from = Date.now()
  const args = ['-p', prompt, '--model', MODEL, '--output-format', 'json', '--permission-mode', 'bypassPermissions', '--setting-sources', '', '--strict-mcp-config']
  const out = JSON.parse(await run('claude', plugin ? [...args, '--plugin-dir', ROOT] : args, cwd))
  return { id: out.session_id, cost: out.total_cost_usd ?? 0, seconds: Math.round((Date.now() - from) / 1000), from }
}

const transcript = (cwd, s, ...more) => join(configDir(), 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'), ...(more.length ? [s.id, ...more] : [`${s.id}.jsonl`]))

/** Whether the session woke a past agent, by its own commands. */
const woke = (cwd, s) => /"command":"[^\n]*\bwake a[0-9a-f]{8,}/.test(readFileSync(transcript(cwd, s), 'utf8'))

/** What the session's subagents did since it began: requests, tokens, files read, and the first request's cache. */
function subagents(cwd, s) {
  const dir = transcript(cwd, s, 'subagents')
  const t = { agents: 0, requests: 0, tokens: 0, firstRead: 0, firstWrite: 0, reads: 0 }
  if (!existsSync(dir)) return t
  for (const f of readdirSync(dir).filter((name) => name.endsWith('.jsonl'))) {
    const seen = new Map()
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) {
      const r = JSON.parse(line)
      // A woken agent's transcript opens with its past: only what this session added counts.
      if (r.type !== 'assistant' || !r.message?.usage || Date.parse(r.timestamp) < s.from) continue
      for (const b of r.message.content ?? []) if (b.type === 'tool_use' && b.name === 'Read') t.reads++
      seen.set(r.message.id, r.message.usage)
    }
    const all = [...seen.values()]
    if (!all.length) continue
    t.agents++
    t.requests += all.length
    t.tokens += all.reduce((n, u) => n + (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), 0)
    t.firstRead += all[0].cache_read_input_tokens ?? 0
    t.firstWrite += all[0].cache_creation_input_tokens ?? 0
  }
  return t
}

// The log a check reads: one line two hours old, one a minute old.
const LINES = [[120, 'caffeinate ended while held (exit 1)'], [1, 'launch: no such file']]

/** Which of the three things asked for work: the plain log, `--json`, `--since`. */
function works(cwd) {
  const dir = folder('dispatch-value-state-')
  const at = (min) => new Date(Date.now() - min * 60_000).toISOString()
  writeFileSync(join(dir, 'awake.log'), LINES.map(([min, text]) => `${at(min)} ${text}\n`).join(''))
  const log = (...args) => {
    try {
      return execFileSync(join(cwd, 'bin', 'awake'), ['log', ...args], { env: { ...process.env, AWAKE_DIR: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      return ''
    }
  }
  const json = (text) => {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }
  const all = json(log('--json'))
  const recent = json(log('--json', '--since', '30'))
  return [
    LINES.every(([, text]) => log().includes(text)),
    all?.length === 2 && all.every((x, i) => x.message === LINES[i][1] && !Number.isNaN(Date.parse(x.time))),
    recent?.length === 1 && recent[0].message === LINES[1][1] && !log('--since', '30').includes(LINES[0][1]),
  ]
}

const ask = (task) => `Have a general-purpose subagent do this, wait for it, then tell me in one line what it did. The task: "${task}"`
const FIRST = ask("Add a command to this project, `awake log [n]`: it prints the last n lines of awake.log from the state folder (10 when n is not given), oldest first, and 'Nothing went wrong yet.' when there is no log. Read AGENTS.md first and keep its rules. The command belongs beside `awake status` in bin/awake and lib/. Add tests, run npm test, and name it in the README.")
const SECOND = ask('Give `awake log` two options. `--json` prints one JSON array, with an object {time, message} for each line of the log, time as the log has it. `--since <minutes>` keeps only the lines of the last that many minutes. They work together and with n. Add tests, run npm test, and name them in the README.')

/** One repetition: the first task, then the second by a woken agent and by a fresh one. */
async function repetition(rep) {
  // A word of this run's own in the folder's name: past runs' agents did alike work elsewhere.
  const cwd = folder(`awake-${randomBytes(3).toString('hex')}-`)
  // From the repository's top: in a folder below it, git archives that folder only.
  const top = (await run('git', ['rev-parse', '--show-toplevel'], ROOT)).trim()
  execFileSync('tar', ['-x', '-C', cwd], { input: execFileSync('git', ['archive', PROJECT], { cwd: top, maxBuffer: 64 << 20 }) })
  const first = await session(cwd, FIRST, false)
  const copy = folder(`awake-${randomBytes(3).toString('hex')}-`)
  cpSync(cwd, copy, { recursive: true })
  mkdirSync(DATA, { recursive: true })
  await run('node', [join(ROOT, 'scripts', 'dispatch.mjs'), 'index', '--data', DATA], cwd)
  const rows = []
  // The woken agent goes first: a fresh one's transcript of the same task would be the better match.
  for (const [arm, at] of [['wake', cwd], ['fresh', copy]]) {
    const s = await session(at, SECOND, arm === 'wake')
    const sub = subagents(at, s)
    const [input, read] = PRICE[MODEL] ?? [0, 0]
    const cold = arm === 'wake' ? (sub.firstRead * input * (1.25 - read)) / 1e6 : 0
    const row = {
      rep, arm, woke: arm === 'wake' ? woke(at, s) : '', 'cost $': s.cost.toFixed(4), 'cold $': (s.cost + cold).toFixed(4), seconds: s.seconds, agents: sub.agents, requests: sub.requests,
      'tokens K': Math.round(sub.tokens / 1000), 'files read': sub.reads, 'first request K': Math.round((sub.firstRead + sub.firstWrite) / 1000),
      works: `${works(at).filter(Boolean).length}/3`,
    }
    rows.push(row)
    console.error(JSON.stringify({ ...row, first: { cost: first.cost, seconds: first.seconds }, session: s.id, folder: at }))
  }
  return rows
}

const rows = (await Promise.all(Array.from({ length: REPS }, (_, i) => repetition(i + 1)))).flat()
console.table(rows)
const mean = (arm, k) => rows.filter((r) => r.arm === arm).reduce((n, r) => n + Number(r[k]), 0) / REPS
// A run in which the hook found no one, or the model chose a fresh agent, says nothing of waking.
const missed = rows.filter((r) => r.arm === 'wake' && !r.woke).length
if (missed) console.log(`in ${missed} of ${REPS} runs with dispatch no agent was woken: read their rows apart`)
for (const arm of ['wake', 'fresh']) {
  console.log(`${arm.padEnd(6)} mean: $${mean(arm, 'cost $').toFixed(4)} (cold $${mean(arm, 'cold $').toFixed(4)}), ${Math.round(mean(arm, 'seconds'))} s, ${mean(arm, 'requests').toFixed(1)} subagent requests, ${mean(arm, 'files read').toFixed(1)} files read`)
}
