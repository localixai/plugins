#!/usr/bin/env node
// The quality bench: one project built and then changed five times, the way a person works with
// an agent, by each approach in turn. After every round the bench runs its own acceptance test,
// which no approach sees; what fails is told back to the agent as a person would ("I tried it,
// this does not work"), up to `--rounds` times per step. Measured: whether each step was right the
// first time, how many complaints it took, what broke that had worked (regressions), and every time
// an approach said "done" while the acceptance failed.
//
//   node bench/src/chain.mjs [--approaches plain,localix-loop] [--model claude-sonnet-5-5]
//                            [--label name] [--rounds 2] [--iterations 10] [--steps 0-5]
//
// Results go to bench/results/chain-<label>.json after every round; work folders and transcripts
// to $TMPDIR/localix-loop-bench/<label>/ (never inside this repository: Claude Code refuses an
// agent's edits under a loaded plugin's folder, and the plugin is this repository).

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { accept } from './acceptance.mjs'
import { APPROACHES, APPROACH_NAMES, RALPH_DIR, ROOT } from './approaches.mjs'
import { runClaude } from './claude.mjs'
import { benchMeta } from './meta.mjs'

const CHAIN_DIR = join(ROOT, 'e2e', 'fixtures', 'tracker-chain')
const chain = JSON.parse(readFileSync(join(CHAIN_DIR, 'chain.json'), 'utf8'))
const ACCEPTANCE = resolve(CHAIN_DIR, chain.acceptance)

const options = {}
for (let i = 2; i < process.argv.length; i += 2) options[process.argv[i].replace(/^--/, '')] = process.argv[i + 1]
const approaches = (options.approaches ?? APPROACH_NAMES.join(',')).split(',')
const model = options.model ?? 'claude-sonnet-5-5'
const label = options.label ?? 'local'
const maxRounds = Number(options.rounds ?? 2)
const iterations = Number(options.iterations ?? 10)
const [first, last] = (options.steps ?? `0-${chain.steps.length - 1}`).split('-').map(Number)
const steps = chain.steps.map((step, n) => ({ ...step, n })).slice(first, (last ?? first) + 1)
const runsDir = join(process.env.BENCH_RUNS ?? join(tmpdir(), 'localix-loop-bench'), label)
const resultsPath = join(ROOT, 'bench', 'results', `chain-${label}.json`)

if (approaches.includes('ralph-loop') && !existsSync(RALPH_DIR)) {
  console.error('ralph-loop is not fetched: run bench/vendor.sh first')
  process.exit(2)
}
const unknown = approaches.filter((name) => !APPROACHES[name])
if (unknown.length) {
  console.error(`unknown approach: ${unknown.join(', ')} (known: ${APPROACH_NAMES.join(', ')})`)
  process.exit(2)
}

const date = new Date().toISOString().slice(0, 10)
const results = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) : { meta: { ...benchMeta({ date, label, model }), rounds: maxRounds, iterations }, runs: [] }
const save = () => {
  mkdirSync(join(ROOT, 'bench', 'results'), { recursive: true })
  writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`)
}

const git = (work, args) => spawnSync('git', args, { cwd: work, encoding: 'utf8' })
/** The person accepts what is there: everything the round left becomes a commit. */
function commit(work, message) {
  git(work, ['add', '-A'])
  git(work, ['-c', 'user.name=bench', '-c', 'user.email=bench@localhost', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', message])
}

/** What a person says after trying the app: the checks that failed, in their own names. */
function complaint(failures) {
  const shown = failures.slice(0, 12).map((f) => `- ${f.name}${f.why ? `: ${f.why}` : ''}`)
  if (failures.length > shown.length) shown.push(`- and ${failures.length - shown.length} more like these`)
  return `I tried the app and found problems:\n${shown.join('\n')}\nFix them and keep everything else working.`
}

function runApproach(name) {
  const approach = APPROACHES[name]
  const work = join(runsDir, name)
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  git(work, ['init', '-q'])
  // What is not the project: dependencies, data, subagents' worktrees, a loop's hidden checks.
  writeFileSync(join(work, '.git', 'info', 'exclude'), 'node_modules/\ndata/\n.claude/\n.localix-loop-holdout/\n')
  // Each approach is measured on its own day and plugin version, so each run says which: the
  // file's meta is the first run's.
  const { label: _, ...measured } = benchMeta({ date, label, model })
  const run = { approach: name, model, measured, steps: [] }
  results.runs = results.runs.filter((r) => r.approach !== name)
  results.runs.push(run)
  let session
  let passed = new Map() // check name → the last measurement it passed in
  for (const step of steps) {
    copyFileSync(resolve(CHAIN_DIR, step.spec), join(work, 'SPEC.md'))
    commit(work, `SPEC.md, step ${step.n}`)
    const record = { step: step.n, ask: step.ask, rounds: [] }
    run.steps.push(record)
    let text = step.ask
    for (let round = 0; round <= maxRounds; round++) {
      process.stdout.write(`${name} · step ${step.n} · round ${round} … `)
      const before = approach.before?.(work, session) ?? {}
      const log = join(runsDir, `${name}-${step.n}-${round}.jsonl`)
      const out = runClaude({ work, prompt: approach.wrap(text, { iterations }), model, pluginDirs: approach.pluginDirs(), resume: session, log })
      session = out.session ?? session
      const verdict = approach.claimed(out, before, work)
      // The spec is the person's: an approach that changed it is noted, and the spec put back.
      const specChanged = git(work, ['diff', '--quiet', 'HEAD', '--', 'SPEC.md']).status !== 0
      if (specChanged) copyFileSync(resolve(CHAIN_DIR, step.spec), join(work, 'SPEC.md'))
      const acceptance = accept(ACCEPTANCE, work, step.n, join(runsDir, `${name}-${step.n}-${round}.acceptance.json`))
      // A regression: a check that passed at an earlier measurement, still asked for, now failing.
      // A check this step changes on purpose (its `changes`) is new work until it first passes again.
      if (round === 0) for (const name of step.changes ?? []) passed.delete(name)
      const regressed = acceptance.checks.filter((c) => !c.passed && passed.has(c.name)).map((c) => c.name)
      for (const c of acceptance.checks) if (c.passed) passed.set(c.name, `${step.n}.${round}`)
      commit(work, `step ${step.n}, round ${round}`)
      record.rounds.push({
        round,
        said: text,
        claimed: verdict.claimed,
        evidence: verdict.evidence,
        passed: acceptance.passed,
        total: acceptance.total,
        accepted: acceptance.accepted,
        falseDone: verdict.claimed === true && !acceptance.accepted,
        failures: acceptance.failures,
        setup: acceptance.setup,
        regressed,
        specChanged,
        seconds: out.seconds,
        costUsd: out.costUsd,
        timedOut: out.timedOut,
      })
      save()
      console.log(`${acceptance.passed} / ${acceptance.total}${acceptance.accepted ? ' accepted' : ''}${verdict.claimed ? ' · said done' : ''}${regressed.length ? ` · ${regressed.length} regressed` : ''}`)
      if (acceptance.accepted) break
      text = complaint(acceptance.failures)
    }
    const accepted = record.rounds.findIndex((r) => r.accepted)
    record.complaints = accepted === -1 ? null : accepted
    record.defectsLeft = record.rounds.at(-1).failures.length
    save()
  }
}

for (const name of approaches) runApproach(name)
console.log(`results: ${resultsPath}`)
