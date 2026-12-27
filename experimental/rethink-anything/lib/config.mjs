// The definition, `.rethink.json`: what is run, what must stay true, what counts as better, when to
// stop. It is read once, at the start; the search keeps its own copy, so a later edit changes nothing.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const CONFIG_FILE = '.rethink.json'

// Measures the judge takes itself. Any other is a line the program prints: `<name>: <number>`.
export const BUILT_IN = ['time', 'memory', 'cpu']

const BOUNDS = ['atMost', 'atLeast', 'atMostTimes', 'atLeastTimes']
export const FIELDS = ['goal', 'build', 'caches', 'share', 'protect', 'scenarios', 'answer', 'score', 'limits', 'rivals', 'target', 'minGain', 'maxLoss', 'rounds', 'timeoutSec', 'buildTimeoutSec', 'budget']

const fail = (message) => {
  throw new Error(`${CONFIG_FILE}: ${message}`)
}

/** Refuses a field nobody reads: a misspelt limit would otherwise be no limit, and nobody would know. */
function known(value, fields, where) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(`${where} must be an object`)
  const odd = Object.keys(value).find((name) => !fields.includes(name))
  if (odd) fail(`${where} has no field ${odd}; there are ${fields.join(', ')}`)
  return value
}

const text = (value, name) => (typeof value === 'string' && value.trim() !== '' ? value : fail(`${name} must be a non-empty string`))
const optional = (value, read, name) => (value === undefined ? undefined : read(value, name))

function number(value, name, fallback, { min = 0, whole = false } = {}) {
  const got = value ?? fallback
  if (typeof got !== 'number' || !Number.isFinite(got) || got < min || (whole && !Number.isInteger(got))) {
    fail(`${name} must be a ${whole ? 'whole ' : ''}number of ${min} or more`)
  }
  return got
}

function list(value, name) {
  if (value !== undefined && !Array.isArray(value)) fail(`${name} must be a list`)
  return value ?? []
}

const paths = (value, name) =>
  list(value, name).map((item) => {
    const path = text(item, `${name}[]`).replace(/\/+$/, '')
    if (path.startsWith('/') || path.split('/').includes('..')) fail(`${name}: ${path} must be a path inside the repository`)
    return path
  })

function unique(items, what) {
  const twice = items.find((item, index) => items.findIndex((other) => other.name === item.name) !== index)
  if (twice) fail(`two ${what} are named ${twice.name}`)
  return items
}

function measureName(value, where) {
  if (!/^[a-z][\w-]*$/i.test(text(value, where))) fail(`${where} must be one word: the program prints \`word: <number>\``)
  return value
}

function scoreOf(value = 'time') {
  if (BUILT_IN.includes(value)) return { name: value, better: 'lower' }
  known(value, ['line', 'better'], 'score')
  const name = measureName(value.line, 'score.line')
  if (BUILT_IN.includes(name)) fail(`score.line: ${name} is measured by the judge itself; write "score": "${name}"`)
  if (!['lower', 'higher'].includes(value.better)) fail('score.better must be "lower" or "higher"')
  return { name, better: value.better }
}

function limitsOf(value = {}) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('limits must be an object')
  return Object.entries(value).map(([name, bounds]) => {
    measureName(name, 'limits')
    const set = Object.keys(known(bounds, BOUNDS, `limits.${name}`))
    if (set.length === 0) fail(`limits.${name} needs one of ${BOUNDS.join(', ')}`)
    return { name, ...Object.fromEntries(set.map((bound) => [bound, number(bounds[bound], `limits.${name}.${bound}`)])) }
  })
}

function answerOf(value = 'exact') {
  if (value === 'exact') return { kind: 'exact' }
  if (typeof value?.numbers === 'number' && value.numbers >= 0) return { kind: 'numbers', tolerance: value.numbers }
  if (typeof value?.check === 'string') return { kind: 'check', run: text(value.check, 'answer.check') }
  return fail('answer must be "exact", { "numbers": <relative tolerance> } or { "check": "<command>" }')
}

function roundsOf(value = [5, 10, 20]) {
  const rounds = list(value, 'rounds').map((item) => number(item, 'rounds[]', undefined, { min: 2, whole: true }))
  if (rounds.length === 0 || rounds.some((item, index) => index > 0 && item <= rounds[index - 1])) fail('rounds must be a growing list, such as [5, 10, 20]')
  return rounds
}

const scenarioOf = (raw, index) => {
  known(raw, ['name', 'run', 'prepare', 'weight'], `scenarios[${index}]`)
  const name = text(raw.name, `scenarios[${index}].name`)
  return {
    name,
    run: text(raw.run, `scenario ${name}: run`),
    prepare: optional(raw.prepare, text, `scenario ${name}: prepare`),
    weight: number(raw.weight, `scenario ${name}: weight`, 1, { min: 0.001 }),
  }
}

/** Checks a parsed definition and fills in the defaults; throws with what is wrong. */
export function normalize(raw) {
  known(raw, FIELDS, 'the definition')
  const scenarios = unique(list(raw.scenarios, 'scenarios').map(scenarioOf), 'scenarios')
  if (scenarios.length === 0) fail('scenarios must list at least one')
  const budget = known(raw.budget ?? {}, ['tries', 'minutes', 'dry'], 'budget')
  return {
    goal: text(raw.goal, 'goal'),
    build: optional(raw.build, text, 'build'),
    caches: paths(raw.caches, 'caches'),
    share: paths(raw.share, 'share'),
    protect: paths(raw.protect, 'protect'),
    scenarios,
    answer: answerOf(raw.answer),
    score: scoreOf(raw.score),
    limits: limitsOf(raw.limits),
    rivals: unique(list(raw.rivals, 'rivals').map((item, index) => {
      known(item, ['name', 'run'], `rivals[${index}]`)
      return { name: text(item.name, `rivals[${index}].name`), run: text(item.run, `rivals[${index}].run`) }
    }), 'rivals'),
    target: raw.target === undefined ? undefined : number(raw.target, 'target', undefined, { min: 1 }),
    // Left open: the start sets it by whether the measure has any noise.
    minGain: raw.minGain === undefined ? undefined : number(raw.minGain, 'minGain'),
    maxLoss: Math.min(number(raw.maxLoss, 'maxLoss', 0.05), 0.99),
    rounds: roundsOf(raw.rounds),
    timeoutSec: number(raw.timeoutSec, 'timeoutSec', 120, { min: 0.1 }),
    buildTimeoutSec: number(raw.buildTimeoutSec, 'buildTimeoutSec', 1200, { min: 1 }),
    budget: {
      tries: number(budget.tries, 'budget.tries', 40, { min: 1, whole: true }),
      minutes: number(budget.minutes, 'budget.minutes', 240, { min: 1 }),
      dry: number(budget.dry, 'budget.dry', 12, { min: 1, whole: true }),
    },
  }
}

export function loadConfig(top) {
  let source
  try {
    source = readFileSync(join(top, CONFIG_FILE), 'utf8')
  } catch {
    fail(`not found in ${top}`)
  }
  let raw
  try {
    raw = JSON.parse(source)
  } catch (error) {
    fail(`is not valid JSON: ${error.message}`)
  }
  return normalize(raw)
}

/** Whether `path` may not change: the definition itself, or under a protected path. */
export function isProtected(config, path) {
  return path === CONFIG_FILE || config.protect.some((item) => path === item || path.startsWith(`${item}/`))
}

/** The measures the program has to print. */
export const printed = (config) => [...new Set([config.score.name, ...config.limits.map((limit) => limit.name)])].filter((name) => !BUILT_IN.includes(name))

/** Whether the definition cannot be judged without memory or processor time. */
export const needsCosts = (config) => [config.score, ...config.limits].some(({ name }) => ['memory', 'cpu'].includes(name))
