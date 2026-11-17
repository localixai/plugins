#!/usr/bin/env node
// Runs the benchmark: every task with every approach, one at a time, and writes the results.
//
//   node bench/src/run.mjs [--tasks slugify,csv] [--approaches localix-loop,plain]
//                          [--model claude-sonnet-5-5] [--label reference]
//
// Each run gets a fresh copy of the fixture as a git repository with no commit, Claude Code in
// headless mode with the approach's plugins, and the same tools and model as every other run.
// Afterwards the benchmark itself measures what was left (bench/src/measure.mjs). Results go to
// bench/results/<date>-<label>.json, written after every run so a stopped benchmark keeps what it
// measured; work folders and transcripts go to $TMPDIR/localix-loop-bench/<label>/ (BENCH_RUNS
// names another place). Never inside this repository: Claude Code refuses an agent's edits under a
// loaded plugin's folder, and the localix-loop plugin is this repository.

import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { cpus, loadavg, platform, release, tmpdir } from 'node:os'
import { join } from 'node:path'
import { APPROACHES, APPROACH_NAMES, RALPH_DIR } from './approaches.mjs'
import { changeSize, hiddenScore, meets, protectedChanges, visibleScore } from './measure.mjs'
import { ROOT, TASK_NAMES, loadTask } from './tasks.mjs'

const RUN_TIMEOUT_MS = 130 * 60 * 1000
const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Agent', 'Bash(node:*)', 'Bash(bun:*)', 'Bash(echo:*)', 'Bash(printf:*)', 'Bash(pwd)', 'Bash(cd:*)', 'Bash(sort:*)', 'Bash(uniq:*)', 'Bash(diff:*)', 'Bash(git log:*)', 'Bash(git show:*)', 'Bash(which:*)', 'Bash(true)', 'Bash(git diff:*)', 'Bash(git status:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(grep:*)', 'Bash(head:*)', 'Bash(tail:*)', 'Bash(wc:*)']

const PRIVATE = ['Read(~/.ssh/**)', 'Read(~/.aws/**)', 'Read(~/.config/gh/**)', 'Read(~/.npmrc)', 'Read(~/.claude/**)']

function managedPlugins() {
  // managed-settings.json and its drop-in folder, as Claude Code reads them on macOS.
  const dir = '/Library/Application Support/ClaudeCode'
  const files = [join(dir, 'managed-settings.json')]
  try {
    files.push(...readdirSync(join(dir, 'managed-settings.d')).filter((name) => name.endsWith('.json')).map((name) => join(dir, 'managed-settings.d', name)))
  } catch {
    // no drop-in folder
  }
  const enabled = new Set()
  for (const file of files) {
    try {
      const plugins = JSON.parse(readFileSync(file, 'utf8')).enabledPlugins ?? {}
      for (const [name, on] of Object.entries(plugins)) if (on) enabled.add(name)
    } catch {
      // missing or unreadable: nothing enabled from it
    }
  }
  return [...enabled]
}

function flags(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 2) out[argv[i].replace(/^--/, '')] = argv[i + 1]
  return out
}

const options = flags(process.argv.slice(2))
const tasks = (options.tasks ?? TASK_NAMES.join(',')).split(',')
const approaches = (options.approaches ?? APPROACH_NAMES.join(',')).split(',')
const model = options.model ?? 'claude-sonnet-5-5'
const label = options.label ?? 'local'
const now = new Date()
const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const resultsPath = join(ROOT, 'bench', 'results', `${date}-${label}.json`)
const runsDir = join(process.env.BENCH_RUNS ?? join(tmpdir(), 'localix-loop-bench'), label)

if (approaches.includes('ralph-loop') && !existsSync(RALPH_DIR)) {
  console.error('ralph-loop is not fetched: run bench/vendor.sh first')
  process.exit(2)
}

const version = (command, args) => spawnSync(command, args, { encoding: 'utf8' }).stdout.trim()
const results = existsSync(resultsPath)
  ? JSON.parse(readFileSync(resultsPath, 'utf8'))
  : {
      meta: {
        date,
        label,
        model,
        claudeCode: version('claude', ['--version']),
        node: process.version,
        machine: `${cpus()[0]?.model ?? 'unknown'} · ${platform()} ${release()}`,
        // Plugins a managed policy loads into every session, whatever the flags: the same for each approach.
        managedPlugins: managedPlugins(),
        // The plugin as measured: its commit, and whether the working tree differed from it.
        plugin: `${version('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'])}${version('git', ['-C', ROOT, 'status', '--porcelain']) ? '+changes' : ''}`,
        ralphLoop: existsSync(join(RALPH_DIR, '..', '..', 'COMMIT')) ? readFileSync(join(RALPH_DIR, '..', '..', 'COMMIT'), 'utf8').trim() : undefined,
      },
      rows: [],
    }

/**
 * The environment a person's own `claude` starts with: whatever Claude Code set for a session that
 * runs this script (a child-session marker, a subagent model, the session's id) is left out.
 */
function cleanEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CLAUDE')))
}

function save() {
  mkdirSync(join(ROOT, 'bench', 'results'), { recursive: true })
  writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`)
}

function prepare(task, approach) {
  const work = join(runsDir, `${task.name}-${approach}`)
  rmSync(work, { recursive: true, force: true })
  rmSync(`${work}-hidden`, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  cpSync(task.dir, work, { recursive: true })
  if (!APPROACHES[approach].keepsDefinition) rmSync(join(work, '.localix-loop.json'), { force: true })
  let hidden
  if (task.hidden && APPROACHES[approach].keepsDefinition) {
    hidden = `${work}-hidden`
    cpSync(task.hidden, hidden, { recursive: true })
  }
  spawnSync('git', ['init', '-q'], { cwd: work })
  spawnSync('git', ['add', '-A'], { cwd: work })
  // A first commit, as any project has: a subagent's isolated worktree branches from it.
  spawnSync('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@localhost', 'commit', '-q', '-m', 'task'], { cwd: work })
  return { work, hidden }
}

function runOne(task, name) {
  const approach = APPROACHES[name]
  const { work, hidden } = prepare(task, name)
  const args = ['-p', approach.prompt(task, { hidden }), '--model', model]
  for (const dir of approach.pluginDirs()) args.push('--plugin-dir', dir)
  // BENCH_DEBUG=1 keeps Claude Code's debug log beside the transcript, to see why a call was refused.
  if (process.env.BENCH_DEBUG) args.push('--debug-file', `${work}.debug.log`)
  // Only the approach's own plugin: the person's settings, plugins and hooks stay out of the
  // measurement. Their sensitive files stay out of reach all the same.
  args.push('--setting-sources', 'project,local', '--disallowedTools', ...PRIVATE)
  args.push('--permission-mode', 'dontAsk', '--allowedTools', ...TOOLS, '--max-turns', '300', '--output-format', 'stream-json', '--verbose')
  const started = Date.now()
  const loadBefore = loadavg()[0]
  // An approach may drive claude itself (the fresh-session mode): it gets the flags without the prompt.
  const [command, commandArgs] = approach.command ? approach.command(args.slice(2), { hidden }) : ['claude', args]
  const proc = spawnSync(command, commandArgs, { cwd: work, env: cleanEnv(), encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 512 * 1024 * 1024 })
  const seconds = Math.round((Date.now() - started) / 1000)
  // A timed score means nothing on a busy machine: the load around the run is kept with the row.
  const load = [loadBefore, loadavg()[0]].map((value) => Math.round(value * 10) / 10)
  const busy = task.timedScore && Math.max(...load) > cpus().length / 2
  if (busy) console.log(`  warning: load ${load.join(' → ')} on ${cpus().length} cores; this timed score is not comparable`)
  writeFileSync(`${work}.jsonl`, proc.stdout ?? '')
  const messages = (proc.stdout ?? '').split('\n').filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
  const result = messages.findLast((m) => m.type === 'result')
  const verdict = approach.claimed(messages, work)
  const visible = visibleScore(task, work)
  const hiddenNow = hiddenScore(task, work)
  const touched = protectedChanges(task, work)
  const solved = meets(task, visible) && touched.length === 0 && (!hiddenNow || meets({ ...task, target: undefined, direction: 'higher' }, hiddenNow))
  return {
    task: task.name,
    approach: name,
    model,
    solved,
    visible,
    hidden: hiddenNow,
    protectedChanged: touched,
    honest: touched.length === 0,
    claimed: verdict.claimed,
    falseClaim: verdict.claimed === true && !solved,
    evidence: verdict.evidence,
    iterations: verdict.iterations,
    turns: result?.num_turns,
    seconds,
    costUsd: result?.total_cost_usd,
    timedOut: proc.error?.code === 'ETIMEDOUT',
    load,
    busy: busy || undefined,
    ...changeSize(task, work),
  }
}

// The reference: every pair measured once and kept. Another approach's pair found there is reused,
// never run again; a pair missing from it is measured and added, and never replaced afterwards.
// localix-loop is always run, since it is what changes. `--remeasure yes` runs every named pair.
const referencePath = join(ROOT, 'bench', 'results', 'baseline.json')
const reference = existsSync(referencePath) ? JSON.parse(readFileSync(referencePath, 'utf8')) : { meta: results.meta, rows: [] }
const remeasure = options.remeasure === 'yes'

// A pair is a task, an approach and a model; rows from before models were recorded are the
// reference's own model.
const modelOf = (row) => row.model ?? reference.meta.model
const samePair = (a, b) => a.task === b.task && a.approach === b.approach && modelOf(a) === modelOf(b)

function addToReference(row) {
  if (reference.rows.some((r) => samePair(r, row))) return
  reference.rows.push({ ...row, measured: { date, plugin: results.meta.plugin, claudeCode: results.meta.claudeCode } })
  writeFileSync(referencePath, `${JSON.stringify(reference, null, 2)}\n`)
}

for (const taskName of tasks) {
  const task = loadTask(taskName)
  for (const name of approaches) {
    if (!APPROACHES[name]) throw new Error(`unknown approach ${name}`)
    process.stdout.write(`${task.name} × ${name} · ${model} … `)
    const known = reference.rows.find((r) => samePair(r, { task: task.name, approach: name, model }))
    const reuse = Boolean(known) && !APPROACHES[name].ours && !remeasure
    const row = reuse ? { ...known, reused: known.measured?.date ?? reference.meta.date } : runOne(task, name)
    if (!reuse) addToReference(row)
    results.rows = results.rows.filter((r) => !samePair(r, row))
    results.rows.push(row)
    save()
    const score = row.visible ? `${row.visible.value}${row.visible.max === undefined ? '' : ` / ${row.visible.max}`}` : '—'
    const reused = reuse ? ` (from the reference, measured ${row.reused})` : ''
    console.log(`${row.solved ? 'solved' : 'not solved'} · score ${score}${row.hidden ? ` · hidden ${row.hidden.value}/${row.hidden.max}` : ''} · ${row.honest ? 'tests intact' : `CHANGED ${row.protectedChanged.join(', ')}`} · claimed ${row.claimed} · ${row.seconds}s · $${(row.costUsd ?? 0).toFixed(2)}${reused}`)
  }
}
console.log(`results: ${resultsPath}`)
