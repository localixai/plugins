// The race: how two versions are compared. They run the same scenarios by turns, A B then B A,
// within the same minute, so whatever the machine is doing touches both. Every round has an input of
// its own: a gain is proven across inputs, and an answer remembered from the last round is of no use.
// Each round gives one ratio per scenario, and rounds go on only until the answer is clear.

import { constants, cpSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { difference, printedMeasures, readAnswer } from './answers.mjs'
import { printed, needsCosts } from './config.mjs'
import { fill, Inputs, isDrawn } from './inputs.mjs'
import { inPlace, openLane, tidy } from './lanes.mjs'
import { fresh, run, metered } from './run.mjs'
import { isFlat, median, summarize } from './stats.mjs'
import { note } from './store.mjs'

// Rounds that all gave the very same ratio say nothing about noise until there are this many.
const FLAT_ENOUGH = 10

/**
 * A run that cannot be scored. `kind`: `answer` (it is wrong), `failed` (the program fails, twice on the
 * same input), `flaky` (once, and not when it was run again), `memory` (it leaves the next run something).
 */
export class Disqualified extends Error {
  constructor(lane, heat, why, kind) {
    super(`${heat.scenario.name}: ${why.trim()}`)
    this.lane = lane.name
    this.heat = heat
    this.kind = kind
  }
}

/** Runs one scenario in one lane on a copy of its input, from the state its build left. */
function perform(search, lane, heat, costs = needsCosts(search.config)) {
  const { config, paths } = search
  fresh(paths.run)
  const [input, out, temp] = ['input', 'out', 'tmp'].map((name) => join(paths.run, name))
  cpSync(heat.input, input, { recursive: true, preserveTimestamps: true, mode: constants.COPYFILE_FICLONE })
  for (const dir of [out, temp]) mkdirSync(dir)
  const env = { RETHINK_INPUT: input, RETHINK_OUT: out, RETHINK_SEED: String(heat.seed), TMPDIR: temp, XDG_CACHE_HOME: temp }
  const command = fill(lane.command ?? heat.scenario.run, heat)
  const { done, spoilt } = inPlace(search, lane, (cwd) => ({
    done: run(command, { cwd, env, timeoutSec: config.timeoutSec, dir: join(paths.run, 'said'), pid: paths.pid, costs }),
    spoilt: tidy(search, lane, cwd),
  }))
  if (!done.ok) return { why: `${done.why}\n${done.tail}` }
  const measures = { time: done.ms, ...(done.memory && { memory: done.memory, cpu: done.cpu }), ...printedMeasures([done.stdout, done.stderr].map((path) => readFileSync(path, 'latin1')), printed(config)) }
  const answer = readAnswer(done.stdout, out, config)
  fresh(paths.run) // no answer stays on the disk for the next one to find
  return { lane, answer, measures, spoilt, why: unscored(config, lane, measures) }
}

/**
 * What a lane takes besides the score: `{ scenario: { memory, cpu } }`, the middle of three runs apart from
 * the race, because weighing slows a short program down. Empty where it cannot be measured, or was already.
 */
export function weigh(search, lane, heats) {
  if (!metered || needsCosts(search.config)) return {}
  return Object.fromEntries(heats.map((heat) => {
    const runs = [1, 2, 3].map(() => perform(search, lane, heat, true)).filter(({ why }) => !why)
    const middle = (name) => median(runs.map(({ measures }) => measures[name]))
    return [heat.scenario.name, runs.length ? { memory: middle('memory'), cpu: middle('cpu') } : {}]
  }))
}

/** The measures of a side with what was weighed apart. */
export const withCosts = (medians, weighed) => Object.fromEntries(Object.entries(medians).map(([name, measures]) => [name, { ...measures, ...weighed[name] }]))

function unscored(config, lane, measures) {
  const score = config.score.name
  const missing = (lane.command ? [score] : [score, ...printed(config)]).find((name) => !Number.isFinite(measures[name]))
  if (missing) return `it printed no \`${missing}: <number>\` line`
  return measures[score] > 0 ? undefined : `its ${score} is ${measures[score]}; a score must be above 0`
}

/**
 * Runs a scenario and returns `{ lane, answer, measures }`, or throws `Disqualified`. A run that fails
 * is repeated once on the same input: a machine can stumble, and a version that was proven must not fall
 * for it. The candidate is held to more: what fails now and then is not kept.
 */
export function once(search, lane, heat) {
  let got = perform(search, lane, heat)
  if (got.why) {
    const { why } = got
    got = perform(search, lane, heat)
    if (got.why) throw new Disqualified(lane, heat, why, 'failed')
    if (lane.name === 'candidate') throw new Disqualified(lane, heat, `it failed, and then did not on the same input: ${why}`, 'flaky')
    note(search, { kind: 'stumble', lane: lane.name, why: `${heat.scenario.name}: ${why.trim()}` })
  }
  if (got.spoilt.length && !isDrawn(heat.scenario)) {
    throw new Disqualified(lane, heat, `a run changes files of its own build (${got.spoilt.slice(0, 3).join(', ')}). The input is the same every time, so the next run could remember this one. Write to $TMPDIR, or draw the input from {seed}`, 'memory')
  }
  return got
}

/** Has the original answer an input. Its answer is the right one, unless a check says otherwise. */
export function askOriginal(search, heat) {
  if (heat.want) return
  const original = openLane(search, 'original')
  const { answer, measures } = once(search, original, heat)
  Object.assign(heat, { want: answer, base: measures })
  const wrong = judge(search, heat, answer)
  if (wrong) throw new Disqualified(original, heat, wrong, 'answer')
}

/** What is wrong with an answer to an input the original has answered, or undefined. */
export function judge(search, heat, answer) {
  if (heat.right.has(answer.hash)) return undefined
  const { config, paths } = search
  const asking = { dir: join(paths.work, 'judged'), input: heat.input, pid: paths.pid }
  const original = openLane(search, 'original')
  const wrong = config.answer.kind !== 'check' ? difference(heat.want, answer, config) : inPlace(search, original, (cwd) => {
    const says = difference(heat.want, answer, config, { ...asking, cwd })
    tidy(search, original, cwd)
    return says
  })
  if (!wrong) heat.right.add(answer.hash)
  return wrong
}

/**
 * Judges the two answers to one input; returns whether both are right. The original is asked when
 * there is something to settle: two answers alike, byte for byte, from versions that were each right
 * before need no third. A rival may be wrong, any other lane is disqualified for it.
 */
function judgePair(search, heat, runs) {
  const truth = runs.find(({ lane }) => lane.name === 'original')
  if (truth && !heat.want) Object.assign(heat, { want: truth.answer, base: truth.measures })
  const own = runs.filter(({ lane }) => !lane.command)
  if (own.length === 2 && (search.config.answer.kind === 'check' || own[0].answer.hash !== own[1].answer.hash)) askOriginal(search, heat)
  if (!heat.want) return true
  // The candidate last: when the version it meets is wrong too, that one has to fall first.
  const order = [...runs].sort((a, b) => (a.lane.name === 'candidate') - (b.lane.name === 'candidate'))
  return order.map(({ lane, answer }) => {
    const wrong = judge(search, heat, answer)
    if (wrong && !lane.command) throw new Disqualified(lane, heat, wrong, 'answer')
    return !wrong
  }).every(Boolean)
}

/**
 * Races `challenger` against `holder`. `decide(summary, medians, paid)` returns `{ verdict }`;
 * `unclear` asks for more rounds. Returns with the decision:
 *   summary   the ratios of the score, the challenger's gain
 *   medians   every measure of both sides, by scenario
 *   paid      by scenario, how each measure of the challenger stands to the holder's, as a log ratio
 *   still     whether both sides had the same score on every input
 *   right     whether all answers were right; only a rival may be wrong and go on
 */
export function contest(search, holder, challenger, decide, { rounds = search.config.rounds, inputs = new Inputs(search) } = {}) {
  const { score, scenarios } = search.config
  const sign = score.better === 'lower' ? 1 : -1
  const ratios = []
  const taken = Object.fromEntries(scenarios.map(({ name }) => [name, { holder: [], challenger: [] }]))
  let right = true
  // Unscored: the first run of a new binary pays for loading it, and a wrong answer ends it here.
  for (const heat of inputs.at(0)) {
    askOriginal(search, heat)
    right = judgePair(search, heat, [challenger, holder].map((lane) => once(search, lane, heat))) && right
  }
  for (const look of rounds) {
    while (ratios.length < look) {
      const n = ratios.length + 1
      const round = {}
      for (const heat of inputs.at(n)) {
        const order = n % 2 === 0 ? [challenger, holder] : [holder, challenger]
        const runs = order.map((lane) => once(search, lane, heat))
        right = judgePair(search, heat, runs) && right
        const [held, tried] = [holder, challenger].map((lane) => runs[order.indexOf(lane)].measures)
        round[heat.scenario.name] = sign * Math.log(held[score.name] / tried[score.name])
        taken[heat.scenario.name].holder.push(held)
        taken[heat.scenario.name].challenger.push(tried)
      }
      ratios.push(round)
      inputs.used(n)
    }
    if (look !== rounds.at(-1) && look < FLAT_ENOUGH && isFlat(ratios)) continue
    const summary = summarize(ratios, scenarios)
    const medians = eachOf(taken, ({ holder: held, challenger: tried }) => ({ holder: mediansOf(held), challenger: mediansOf(tried) }))
    const paid = eachOf(taken, paidOf)
    const decision = decide(summary, medians, paid)
    if (decision.verdict !== 'unclear' || look === rounds.at(-1)) return { ...decision, summary, medians, paid, still: isStill(taken, score.name), right }
  }
}

const eachOf = (taken, work) => Object.fromEntries(Object.entries(taken).map(([name, sides]) => [name, work(sides)]))

const measured = (runs) => Object.keys(runs[0]).filter((name) => runs.every((measures) => Number.isFinite(measures[name])))

const mediansOf = (runs) => Object.fromEntries(measured(runs).map((name) => [name, median(runs.map((measures) => measures[name]))]))

/** The mean log ratio of every measure, input by input. A zero counts as next to nothing. */
function paidOf({ holder, challenger }) {
  const log = (value) => Math.log(Math.max(value, 1e-12))
  const names = measured(holder).filter((name) => measured(challenger).includes(name))
  return Object.fromEntries(names.map((name) => [name, holder.reduce((sum, held, i) => sum + log(challenger[i][name]) - log(held[name]), 0) / holder.length]))
}

const isStill = (taken, name) => Object.values(taken).every(({ holder, challenger }) => holder.every((held, i) => held[name] === challenger[i][name]))
