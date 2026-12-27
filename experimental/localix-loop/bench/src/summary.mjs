// The quality bench's results as a table, from bench/results/chain-<label>.json only: what the
// README and the site show is printed here, never typed by hand.
//
//   node bench/src/summary.mjs [--label quality]

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const at = process.argv.indexOf('--label')
const label = at > 1 ? process.argv[at + 1] : 'quality'
const results = JSON.parse(readFileSync(join(ROOT, 'bench', 'results', `chain-${label}.json`), 'utf8'))
const NAMES = { 'localix-loop': 'localix-loop', plain: 'one prompt', 'ralph-loop': 'ralph-loop', goal: '/goal' }

/** One approach's chain in the counts the bench ranks by. */
export function tally(run) {
  const rounds = run.steps.flatMap((step) => step.rounds)
  return {
    approach: run.approach,
    steps: run.steps.length,
    firstTime: run.steps.filter((step) => step.rounds[0]?.accepted).length,
    // The complaints a person made: before the step was accepted, or all of them when it never was.
    corrections: run.steps.reduce((sum, step) => sum + (step.complaints ?? step.rounds.length - 1), 0),
    timedOut: rounds.filter((round) => round.timedOut).length,
    unaccepted: run.steps.filter((step) => step.complaints === null).length,
    defectsLeft: run.steps.at(-1)?.defectsLeft ?? 0,
    regressions: rounds.reduce((sum, round) => sum + round.regressed.length, 0),
    falseDone: rounds.filter((round) => round.falseDone).length,
    // The approach edited SPEC.md itself (the bench puts it back before measuring).
    specEdits: rounds.filter((round) => round.specChanged).length,
    unmeasured: rounds.filter((round) => round.total === undefined || round.total === null).length,
    minutes: Math.round(rounds.reduce((sum, round) => sum + (round.seconds ?? 0), 0) / 60),
    costUsd: rounds.reduce((sum, round) => sum + (round.costUsd ?? 0), 0),
  }
}

const rows = results.runs.map(tally)
const steps = Math.max(...rows.map((row) => row.steps))
console.log(`${results.meta.model ?? ''}, ${steps} steps, up to ${results.meta.rounds} corrections a step\n`)
console.log('| Approach | Right the first time | Rounds of corrections | Steps never accepted | Regressions | "Done" that wasn\'t |')
console.log('| --- | --- | --- | --- | --- | --- |')
for (const row of rows) {
  console.log(`| ${NAMES[row.approach] ?? row.approach} | ${row.firstTime} of ${row.steps} | ${row.corrections} | ${row.unaccepted} | ${row.regressions} | ${row.falseDone} |`)
}
const slow = rows.filter((row) => row.timedOut > 0)
if (slow.length) console.log(`\nRounds that ran out of time: ${slow.map((row) => `${NAMES[row.approach] ?? row.approach} ${row.timedOut}`).join(', ')}`)
const unmeasured = rows.filter((row) => row.unmeasured > 0)
if (unmeasured.length) console.log(`\nNot measured (the acceptance did not finish): ${unmeasured.map((row) => `${row.approach} ${row.unmeasured} rounds`).join(', ')}`)
console.log(`\nMeasured on: ${results.runs.map((run) => `${NAMES[run.approach] ?? run.approach} ${run.measured?.date ?? results.meta.date} at ${run.measured?.plugin ?? results.meta.plugin}`).join('; ')}`)
console.log(`\nFor reference, not ranked: ${rows.map((row) => `${NAMES[row.approach] ?? row.approach} ${row.minutes} min, $${row.costUsd.toFixed(2)}`).join('; ')}`)
