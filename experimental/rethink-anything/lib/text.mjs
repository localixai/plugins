// What the agent reads: after the start, after every try, at the end of a turn.

import { existsSync } from 'node:fs'
import { busy } from './judge.mjs'
import { LEVELS } from './levels.mjs'
import { championOf, currentLine, MAIN } from './lines.mjs'
import { journal, studyPath } from './store.mjs'
import { amount, range, times, unit } from './words.mjs'

const RECENT = 8
const DEAD_ENDS = 15
const LEARNED = 12
const DRY_HINT = 3
// Below this a wall-clock time is mostly the start of a process, which no idea can change.
const TOO_SHORT_MS = 50

const SAID = {
  better: 'KEPT: proven better.',
  fits: 'KEPT: it is inside the limits, and the version before it was not.',
  nearer: 'KEPT: it is nearer to the limits than the version before it.',
  'as-good': 'KEPT: shorter and no worse.',
  first: 'KEPT: the first version of this line.',
  same: 'NOT KEPT: proven not better by enough.',
  worse: 'NOT KEPT: proven worse.',
  unclear: 'NOT KEPT: the gain, if any, is too small to tell from noise here. Combine it with the next idea or drop it.',
  'worse-on': 'NOT KEPT: a scenario became worse than the search allows.',
  over: 'NOT KEPT: it breaks a limit.',
  wrong: 'NOT KEPT: its answer is wrong. This input is a trap from now on: every later version meets it first.',
  remembers: 'NOT KEPT: one run could help the next.',
  broken: 'NOT KEPT: it does not build.',
  flaky: 'NOT JUDGED: a run failed and then did not. Find out why before you try it again: a version that fails now and then is wrong.',
  refused: 'NOT JUDGED.',
  'best-wrong': 'NOT JUDGED: on this new input the version it had to beat answers wrong itself. That one lost its place and an older one stands in. Try yours again.',
}

const seconds = (ms) => (ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`)

/** One try as a line: `#7 kept 1.34× — algorithm: hash join`. */
export function entryLine(entry) {
  const gain = entry.summary ? ` ${times(entry.summary.total.mean)}` : ''
  const where = entry.scenario ? ` (${entry.scenario})` : ''
  return `#${entry.n} ${entry.kept ? 'kept' : entry.verdict}${where}${gain} — ${entry.idea}${entry.line === MAIN ? '' : ` [${entry.line}]`}`
}

function standing({ state, config }) {
  const champion = championOf(state)
  const outside = champion.excess ? ', still outside the limits' : ''
  return `Champion: about ${times(champion.gain)} the original${outside} (line ${state.champion}, ${champion.n ? `version ${champion.n}` : 'the original itself'})${config.target ? `, target ${config.target}×` : ''}. ${state.tries} of ${config.budget.tries} tries, ${state.dry} in a row without a gain.`
}

function said(entry, { maxLoss }) {
  if (entry.fix && entry.verdict === 'as-good') return 'KEPT: right, and no real loss is proven.'
  if (entry.verdict !== 'unclear') return SAID[entry.verdict]
  if (entry.scenario) return `NOT KEPT: ${entry.scenario} may have become worse than the search allows, and noise hides whether it did.`
  if (entry.simpler) return `NOT KEPT: it is ${-entry.grew} lines shorter, but noise does not let the judge rule out a loss of ${maxLoss * 100}%.`
  return SAID.unclear
}

/** What the agent reads after a try. */
export function verdictText({ search, entry }) {
  const { config } = search
  const score = config.score.name
  const lines = [`#${entry.n} ${said(entry, config)}${entry.leads ? ' It is the new champion.' : ''}`]
  if (entry.why) lines.push(entry.kept ? `Still outside the limits: ${entry.why}` : entry.why)
  if (entry.summary) {
    const met = entry.against === 'champion' ? 'the champion' : `the best of line ${entry.line}`
    lines.push(`Against ${met}: ${times(entry.summary.total.mean)} (${range(entry.summary.total)}, ${entry.summary.rounds} rounds, a new input each)`)
    for (const [name, each] of Object.entries(entry.summary.each)) {
      const { holder, challenger } = entry.medians[name]
      const costs = Object.keys(challenger).filter((measure) => measure !== score && config.limits.some((limit) => limit.name === measure))
      const paid = costs.map((measure) => `; ${measure} ${amount(measure, holder[measure])} → ${amount(measure, challenger[measure])}`).join('')
      lines.push(`  ${name}${unit(score)}: ${amount(score, holder[score])} → ${amount(score, challenger[score])}, ${times(each.mean)}${paid}`)
    }
  }
  if (entry.lead) lines.push(`Against the champion: ${times(entry.lead.mean)} (${range(entry.lead)})`)
  if (entry.kept && !entry.leads) lines.push(`Line ${entry.line} stands at about ${times(entry.version.gain)} the original; the champion leads.`)
  lines.push(standing(search))
  const worn = entry.kept && score === 'time' ? Object.entries(entry.medians).filter(([, sides]) => sides.challenger.time < TOO_SHORT_MS) : []
  if (worn.length) lines.push(`${worn.map(([name]) => name).join(', ')} now takes under ${TOO_SHORT_MS} ms, much of it the start of a process, so further gains hardly show. To go on from here, finish this search, make the scenarios bigger and start another: it begins with the code you have now.`)
  if (!entry.kept) lines.push('Your files are as you left them: go on from here, or `back` to return to the best version.')
  return lines.join('\n')
}

/** What the start prints. */
export function startText({ search, warnings, tryMs }) {
  const { config, state, id } = search
  const score = config.score.name
  const lines = [`Search ${id} is open. The original is frozen.`]
  for (const [name, measures] of Object.entries(state.base)) lines.push(`  ${name}: ${Object.entries(measures).map(([measure, value]) => `${measure} ${amount(measure, value)}`).join(', ')}`)
  lines.push(state.still
    ? `The score, ${score}, has no noise: gains from ${(config.minGain * 100).toFixed(1)}% count.`
    : `Raced against itself just now, the original is within ${((Math.exp(state.noise) - 1) * 100).toFixed(1)}% of itself. Smaller gains need more rounds or stay unproven.`)
  for (const rival of state.field) lines.push(rival.why ? `Rival ${rival.name} did not run and is left out: ${rival.why}` : `Rival ${rival.name}: ${times(-rival.summary.total.mean)} the original${rival.right ? '' : ' (its answers differ from the original’s)'}`)
  lines.push(...warnings)
  const short = score === 'time' ? Object.entries(state.base).filter(([, measures]) => measures.time < TOO_SHORT_MS) : []
  if (short.length) lines.push(`Too short to time well (under ${TOO_SHORT_MS} ms, mostly process start): ${short.map(([name]) => name).join(', ')}. Give them more work before you trust this search.`)
  if (!state.still && busy()) lines.push(`Other work takes ${busy()}% of this machine. Both sides of a race suffer alike, so verdicts stay fair, but they need more rounds: stop what can be stopped.`)
  lines.push(`A try takes about ${seconds(tryMs[0])}, up to ${seconds(tryMs[1])} when it is close.`)
  return lines.join('\n')
}

/** The standing of a search: what the agent needs to go on, also in a session that remembers nothing. */
export function brief(search) {
  const { config, state, top } = search
  const notes = journal(search)
  const tries = notes.filter((entry) => entry.kind === 'try')
  const lines = [`[rethink-anything] ${config.goal}`, standing(search)]
  const here = currentLine(search)
  if (Object.keys(state.lines).length > 1 || here !== state.champion) {
    lines.push(`Lines: ${Object.entries(state.lines).map(([name, best]) => `${name} ${times(best.gain)}${best.excess ? ' (outside the limits)' : ''}`).join(' · ')}. This working tree is on line ${here}${state.lines[here] ? '' : ', which has no version yet'}.`)
  }
  const field = state.field.filter((rival) => !rival.why)
  if (field.length) lines.push(`The field, against the original: ${field.map((rival) => `${rival.name} ${times(-rival.summary.total.mean)}`).join(' · ')}.`)
  const each = Object.entries(championOf(state).each).sort((a, b) => a[1] - b[1])
  if (each.length > 1 && state.tries) lines.push(`Gained least so far: ${each[0][0]} (${times(each[0][1])}).`)
  if (tries.length) lines.push('', 'Latest tries:', ...tries.slice(-RECENT).reverse().map((entry) => `  ${entryLine(entry)}`))
  const dead = tries.slice(0, -RECENT).filter((entry) => !entry.kept)
  if (dead.length) lines.push('', 'Earlier dead ends, not to be repeated as they were:', ...dead.slice(-DEAD_ENDS).map((entry) => `  ${entryLine(entry)}`))
  const learned = notes.filter((entry) => entry.kind === 'learned')
  if (learned.length) lines.push('', 'Learned:', ...learned.slice(-LEARNED).map((entry) => `  ${entry.fact}`))
  const unseen = Object.keys(LEVELS).filter((level) => !tries.some((entry) => entry.level === level))
  if (unseen.length) lines.push('', 'Levels never tried:', ...unseen.map((level) => `  ${level}: ${LEVELS[level]}`))
  if (existsSync(studyPath(top))) lines.push('', `The study of this system: ${studyPath(top)}`)
  if (state.dry >= DRY_HINT) {
    lines.push('', `${state.dry} tries without a gain: polishing this design is over. Measure again what limits the champion. Then open two or three lines whose core ideas differ from it and from each other, one \`builder\` subagent each, in one message.`)
  }
  return lines.join('\n')
}

/** What a turn's end says while the search goes on. */
export function goOn(search) {
  return `${brief(search)}\n\nThe search is still open. Go on with the next idea, or run \`finish\` when you are truly out of them.`
}

/** What a change of the working tree says: how much, and where unjudged edits went. */
export function broughtText({ paths, unjudged, ref, champion }) {
  const best = champion ? ` The champion is on another line: \`line ${champion}\` brings it.` : ''
  if (paths.length === 0) return `The files already were that version.${best}`
  const kept = unjudged.length ? ` Edits that nobody had judged were replaced in ${listed(unjudged)}. They are kept: \`git restore --source=${ref} -- <path>\`.` : ''
  return `Restored ${paths.length} file(s): read them again before you edit them.${kept}${best}`
}

export const listed = (paths) => (paths.length > 6 ? `${paths.slice(0, 6).join(', ')} and ${paths.length - 6} more` : paths.join(', '))
