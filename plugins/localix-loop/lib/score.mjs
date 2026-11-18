// The scorekeeper: runs the configured command, reads a number from it, compares two numbers.

import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RUN_GROUP = fileURLToPath(new URL('./run-group.mjs', import.meta.url))

const OUTPUT_LIMIT = 16 * 1024 * 1024
const SCORE_LINE = /score\s*[:=]\s*(-?\d+(?:\.\d+)?)(?:\s*\/\s*(-?\d+(?:\.\d+)?))?/gi
const FAILURE_LINE = /(error|fail|failed|failing|✗|✖|not ok|assert|expected|exception|panic|traceback)/i

/**
 * Runs one shell command with a timeout; returns its exit code and combined output. The command
 * runs in a group of its own (run-group.mjs): it is done when it exits, and whatever it left
 * running is stopped.
 */
export function runCommand(command, { cwd, timeoutSec, env } = {}) {
  const started = Date.now()
  const dir = mkdtempSync(join(tmpdir(), 'localix-loop-run-'))
  const resultPath = join(dir, 'result.json')
  const outputPath = join(dir, 'output.txt')
  const ms = Math.round(timeoutSec * 1000)
  try {
    const run = spawnSync(process.execPath, [RUN_GROUP, resultPath, outputPath, String(ms), command], {
      cwd,
      env: { ...process.env, ...env },
      stdio: 'ignore',
      timeout: ms + 15_000,
      killSignal: 'SIGKILL',
    })
    const result = readJson(resultPath)
    const output = readCapped(outputPath)
    if (!result) {
      // The runner itself failed or was killed: nothing ran to the end.
      const timedOut = run.error?.code === 'ETIMEDOUT' || run.signal === 'SIGKILL'
      return { code: timedOut ? 124 : 1, output, timedOut, error: timedOut ? undefined : run.error?.message ?? 'the command could not run', ms: Date.now() - started }
    }
    return { code: result.timedOut ? 124 : result.code, output, timedOut: result.timedOut, error: result.error, ms: Date.now() - started }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
}

function readCapped(path) {
  try {
    const text = readFileSync(path, 'utf8')
    return text.length > OUTPUT_LIMIT ? text.slice(-OUTPUT_LIMIT) : text
  } catch {
    return ''
  }
}

/**
 * Reads the score from a run. `auto`: the last `score: N` or `score: N / M` line, else the exit
 * code (0 passes as 1, anything else 0). `line`: a score line is required; the loop sets it when
 * the baseline printed one, so a scorekeeper that later fails before printing its score is an
 * error, never a score of 0 (which a lower-is-better loop would take for perfect). `exit`: the
 * exit code alone. `regex:<re>`: the first group of the last match. Returns `{ value, max, form }`
 * or `{ error }`; `form` says whether a line or the exit code gave it.
 */
export function parseScore(run, mode) {
  if (run.timedOut) return { error: 'the scorekeeper timed out' }
  if (run.error) return { error: `the scorekeeper did not start: ${run.error}` }
  if (mode === 'exit') return { value: run.code === 0 ? 1 : 0, max: 1, form: 'exit' }
  if (mode.startsWith('regex:')) {
    const re = new RegExp(mode.slice(6), 'g')
    const found = [...run.output.matchAll(re)].at(-1)
    const value = found ? Number(found[1]) : NaN
    return Number.isFinite(value) ? { value } : { error: `no match for ${mode.slice(6)} in the output` }
  }
  const found = [...run.output.matchAll(SCORE_LINE)].at(-1)
  if (found) {
    const max = found[2] === undefined ? undefined : Number(found[2])
    return { value: Number(found[1]), max, form: 'line' }
  }
  if (mode === 'line') return { error: `no score line in the output (exit code ${run.code}); the scorekeeper failed before it printed its score` }
  return { value: run.code === 0 ? 1 : 0, max: 1, form: 'exit' }
}

/** Runs the scorekeeper `runs` times and takes the median, so one noisy run moves nothing. */
export function measure(scoreConfig, { cwd, env } = {}) {
  const values = []
  let last
  let max
  let form
  for (let i = 0; i < scoreConfig.runs; i++) {
    last = runCommand(scoreConfig.run, { cwd, timeoutSec: scoreConfig.timeoutSec, env })
    const parsed = parseScore(last, scoreConfig.parse)
    if (parsed.error) return { error: parsed.error, output: last.output, ms: last.ms }
    values.push(parsed.value)
    max = parsed.max ?? max
    form = parsed.form
  }
  values.sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  const value = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
  return { value, max, form, output: last.output, ms: last.ms, spread: values.at(-1) - values[0] }
}

/** Whether `candidate` beats `best` by more than `minDelta` in the configured direction. */
export function improves(candidate, best, { direction, minDelta }) {
  return direction === 'higher' ? candidate > best + minDelta : candidate < best - minDelta
}

/** Whether `value` has reached `target` in the configured direction. */
export function reaches(value, target, direction) {
  if (target === undefined) return false
  return direction === 'higher' ? value >= target : value <= target
}

/** The lines of a scorekeeper's output worth showing the agent: failures first, then the tail. */
export function excerpt(output, { lines = 14, chars = 1600 } = {}) {
  const all = output.split('\n').map((line) => line.trimEnd()).filter((line) => line.trim() !== '')
  const failing = all.filter((line) => FAILURE_LINE.test(line))
  const picked = (failing.length > 0 ? failing : all).slice(-lines)
  let text = picked.join('\n')
  if (text.length > chars) text = `…${text.slice(-chars)}`
  return text
}

/** `5`, `5 / 7`, `0.913`: a score as people read it. */
export function formatScore(value, max) {
  if (value === undefined || value === null) return '—'
  const shown = Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, '')
  return max === undefined ? shown : `${shown} / ${max}`
}
