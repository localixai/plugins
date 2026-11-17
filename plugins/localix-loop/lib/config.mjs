// The loop's definition: the goal, the scorekeeper, what is protected, and the budget.
//
// The file is read once, when the loop starts, and a copy is kept in the loop's state. Every
// later decision reads that copy, so editing the file during the run changes nothing.

import { readFileSync } from 'node:fs'

export const CONFIG_FILE = '.localix-loop.json'

export const DEFAULTS = Object.freeze({
  score: {
    parse: 'auto',
    direction: 'higher',
    runs: 1,
    minDelta: 0,
    timeoutSec: 600,
  },
  protect: [],
  onEqual: 'discard',
  budget: { iterations: 30, minutes: 240, plateau: 8 },
  rules: [],
})

const DIRECTIONS = ['higher', 'lower']

function fail(message) {
  throw new Error(`${CONFIG_FILE}: ${message}`)
}

function positive(value, name, { integer = false, zero = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${name} must be a number`)
  if (integer && !Number.isInteger(value)) fail(`${name} must be a whole number`)
  if (zero ? value < 0 : value <= 0) fail(`${name} must be ${zero ? '0 or more' : 'above 0'}`)
  return value
}

function strings(value, name) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item === '')) {
    fail(`${name} must be a list of non-empty strings`)
  }
  return value
}

/** Checks a parsed definition and fills in the defaults; throws with what is wrong. */
export function normalize(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) fail('must be a JSON object')
  if (typeof raw.goal !== 'string' || raw.goal.trim() === '') fail('"goal" is required: what "done" looks like')
  const score = raw.score
  if (score === null || typeof score !== 'object') fail('"score" is required: { "run": "<command>" }')
  if (typeof score.run !== 'string' || score.run.trim() === '') fail('"score.run" must be the scorekeeper command')

  const parse = score.parse ?? DEFAULTS.score.parse
  if (!['auto', 'exit', 'line'].includes(parse) && !String(parse).startsWith('regex:')) {
    fail('"score.parse" must be "auto", "exit" or "regex:<pattern with one group>"')
  }
  if (String(parse).startsWith('regex:')) {
    try {
      new RegExp(parse.slice(6))
    } catch (error) {
      fail(`"score.parse" regex does not compile: ${error.message}`)
    }
  }
  const direction = score.direction ?? DEFAULTS.score.direction
  if (!DIRECTIONS.includes(direction)) fail('"score.direction" must be "higher" or "lower"')
  if (score.target !== undefined && (typeof score.target !== 'number' || !Number.isFinite(score.target))) {
    fail('"score.target" must be a number')
  }

  const holdout = raw.holdout
  if (holdout !== undefined) {
    if (holdout === null || typeof holdout !== 'object') fail('"holdout" must be { "run": "<command>" }')
    if (typeof holdout.run !== 'string' || holdout.run.trim() === '') fail('"holdout.run" must be a command')
  }

  const onEqual = raw.onEqual ?? DEFAULTS.onEqual
  if (!['discard', 'keep'].includes(onEqual)) fail('"onEqual" must be "discard" or "keep"')

  const budget = { ...DEFAULTS.budget, ...(raw.budget ?? {}) }
  positive(budget.iterations, 'budget.iterations', { integer: true })
  positive(budget.minutes, 'budget.minutes')
  positive(budget.plateau, 'budget.plateau', { integer: true })

  return {
    goal: raw.goal.trim(),
    score: {
      run: score.run,
      parse,
      direction,
      target: score.target,
      runs: positive(score.runs ?? DEFAULTS.score.runs, 'score.runs', { integer: true }),
      minDelta: positive(score.minDelta ?? DEFAULTS.score.minDelta, 'score.minDelta', { zero: true }),
      timeoutSec: positive(score.timeoutSec ?? DEFAULTS.score.timeoutSec, 'score.timeoutSec'),
    },
    holdout: holdout
      ? { run: holdout.run, timeoutSec: positive(holdout.timeoutSec ?? DEFAULTS.score.timeoutSec, 'holdout.timeoutSec') }
      : undefined,
    protect: strings(raw.protect, '"protect"'),
    onEqual,
    budget,
    rules: strings(raw.rules, '"rules"'),
  }
}

/** Reads and checks a definition file. */
export function loadConfig(path) {
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    fail(`not found at ${path}`)
  }
  let raw
  try {
    raw = JSON.parse(text)
  } catch (error) {
    fail(`is not valid JSON: ${error.message}`)
  }
  return normalize(raw)
}
