// The hidden checks: a second scorekeeper the agent never sees. They run when the loop starts and
// on every candidate for a new best, and a candidate that passes fewer of them than the best did is
// not kept: it fits the visible checks only. "Done" needs the target and every hidden check.

import { cpSync, existsSync, readdirSync } from 'node:fs'
import { runCommand } from './score.mjs'
import { listLoops } from './state.mjs'

const COUNTS = /score\s*[:=]\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/gi

/** Runs the hidden checks once. `undefined` without any, else `{ passed, pass, summary }`. */
export function runHidden(holdout, { cwd, env }) {
  if (!holdout) return undefined
  const run = runCommand(holdout.run, { cwd, timeoutSec: holdout.timeoutSec, env })
  if (run.timedOut) return { passed: false, pass: 0, summary: 'they timed out' }
  const found = [...run.output.matchAll(COUNTS)].at(-1)
  const passed = run.code === 0
  if (found) return { passed, pass: Number(found[1]), summary: `${found[1]} / ${found[2]} pass` }
  return { passed, pass: passed ? 1 : 0, summary: passed ? 'passed' : `exit code ${run.code}` }
}

/**
 * Whether the files now may become the best as far as the hidden checks go: `{ ok, hidden }`.
 * `ok` with no hidden checks at all; otherwise the files must pass at least as many as the best.
 */
export function hiddenGate(loop, { cwd, env }) {
  const hidden = runHidden(loop.config.holdout, { cwd, env })
  if (!hidden) return { ok: true }
  return { ok: hidden.pass >= (loop.state.bestHidden ?? 0), hidden }
}

/**
 * At the best's own score, whether the files pass more hidden checks than the best: `{ ok, hidden }`.
 * A general fix for what only the hidden checks see may score no higher on the visible ones, so
 * without this a loop at its visible target with hidden checks failing could never be done. Run
 * only while the best fails some hidden checks: otherwise there is nothing to gain.
 */
export function hiddenUp(loop, { cwd, env }) {
  const { config, state } = loop
  if (!config.holdout || state.bestHiddenPassed) return { ok: false }
  const hidden = runHidden(config.holdout, { cwd, env })
  return { ok: hidden.pass > (state.bestHidden ?? 0) || (hidden.passed && !state.bestHiddenPassed), hidden }
}

/** Records the hidden checks of a new best. */
export function acceptHidden(state, hidden) {
  if (!hidden) return
  state.bestHidden = hidden.pass
  state.bestHiddenPassed = hidden.passed
  state.holdoutResult = hidden.summary
}

/** The words the agent reads for a candidate the hidden checks turned down. */
export function overfitText(loop, hidden) {
  return `the hidden checks dropped from ${loop.state.holdoutResult ?? `${loop.state.bestHidden ?? 0} passing`} to ${hidden.summary}. The change fits the visible checks only (for example, it learned from the scored files themselves); make it work in general.`
}

/**
 * The newest hidden checks an earlier loop of this repository kept: their folder, or undefined.
 * A next goal in the same project keeps them, as it keeps the visible tests.
 */
export function lastHoldout(top) {
  for (const loop of listLoops(top)) {
    if (existsSync(loop.paths.holdout) && readdirSync(loop.paths.holdout).length > 0) return { id: loop.id, dir: loop.paths.holdout }
  }
  return undefined
}

/** Copies the newest hidden checks to `to`, for the examiner to bring up to a new goal. */
export function exportHoldout(top, to) {
  const last = lastHoldout(top)
  if (!last) throw new Error('no earlier loop here kept hidden checks')
  if (existsSync(to) && readdirSync(to).length > 0) throw new Error(`${to} is not empty`)
  cpSync(last.dir, to, { recursive: true })
  return { id: last.id, files: readdirSync(to, { recursive: true }).length }
}

