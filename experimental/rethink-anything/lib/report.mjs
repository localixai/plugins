// The report for the person, also written beside the search's state.

import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { REFS } from './git.mjs'
import { journal } from './store.mjs'
import { listed } from './text.mjs'
import { amount, range, times, unit } from './words.mjs'

// The verdicts in a word or two, for the table.
const RESULT = { 'worse-on': 'worse on one', over: 'over a limit', first: 'opened', unclear: 'unproven', remembers: 'remembers', refused: 'not judged', flaky: 'not judged', 'best-wrong': 'not judged' }

const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${' --- |'.repeat(head.length)}`, ...rows.map((row) => `| ${row.join(' | ')} |`)]

const show = (ref) => `\`git restore --source=${ref} -- .\``

export function report(search) {
  const { config, state, paths, id } = search
  const notes = journal(search)
  const tries = notes.filter((entry) => entry.kind === 'try')
  const learned = notes.filter((entry) => entry.kind === 'learned')
  const lines = [`# ${config.goal}`, '', headline(search)]
  if (state.final) lines.push('', ...barText(search), ...scenarioTable(search), ...fieldTable(search))
  lines.push('', `${tries.length} tries, ${tries.filter((entry) => entry.kept).length} kept. Ended: ${state.reason}.`)
  if (tries.length) lines.push('', ...table(['#', 'Line', 'Result', 'Step', 'Idea'], tries.map((entry) => [entry.n, entry.line, resultOf(entry), entry.summary ? times(entry.summary.total.mean) : '', entry.idea.replaceAll('|', '\\|')])))
  for (const { line, n, why } of notes.filter((entry) => entry.kind === 'fault')) lines.push('', `Version ${n} of line ${line} was kept and fell later: ${why.split('\n')[0]}`)
  if (learned.length) lines.push('', 'Learned:', '', ...learned.map((entry) => `- ${entry.fact}`))
  const others = Object.entries(state.lines).filter(([name, best]) => name !== state.champion && best.n)
  for (const [name, best] of others) lines.push('', `Line ${name} got to about ${times(best.gain)}. To see it: ${show(`${REFS}/${id}/line/${name}`)}`)
  const [{ model } = {}] = cpus()
  lines.push('', `Judged on ${config.scenarios.length === 1 ? 'one scenario' : `${config.scenarios.length} scenarios`}, on ${model?.trim() ?? process.arch} with ${cpus().length} cores (${process.platform}), ${state.endedAt.slice(0, 10)}. Inputs the scenarios never make were not asked.`)
  const text = `${lines.join('\n')}\n`
  writeFileSync(paths.report, text)
  return text
}

const resultOf = (entry) => (entry.kept ? (entry.verdict === 'first' ? 'opened' : 'kept') : RESULT[entry.verdict] ?? entry.verdict)

function headline({ config, state, id }) {
  const { final, unproven } = state
  if (unproven) return `The last race did not confirm a gain: ${times(unproven.summary.total.mean)} (${range(unproven.summary.total)}). The code is as it was. The best version: ${show(`${REFS}/${id}/champion`)}`
  if (!final) return 'No version was proven better. The code is as it was.'
  const { mean } = final.summary.total
  if (final.verdict !== 'better') return `**${final.verdict === 'fits' ? 'Inside the limits, which the original was not' : 'Nearer to the limits than the original'}**, at a score ${times(mean)} the original's (${range(final.summary.total)}).${final.why ? `\nStill outside: ${final.why}` : ''}`
  const how = config.score.name === 'time' ? 'as fast as' : 'better than'
  return `**${times(mean)} ${how} the original** (${range(final.summary.total)}), measured on ${final.summary.rounds} new inputs after the search ended.`
}

function scenarioTable({ config, state: { final } }) {
  const score = config.score.name
  const field = final.field.filter((rival) => !rival.why)
  return table(
    ['Scenario', `Original${unit(score)}`, `Now${unit(score)}`, 'Gain', ...field.map((rival) => rival.name)],
    Object.entries(final.summary.each).map(([name, each]) => [name, amount(score, final.before[name][score]), amount(score, final.now[name][score]), times(each.mean), ...field.map((rival) => amount(score, rival.medians[name][score]))]),
  )
}

/** Where the version stands to the best that is known: said first, and plainly when it is not above it. */
function barText({ config, state: { final } }) {
  const met = final.field.filter((rival) => !rival.why && rival.right)
  if (!met.length) return ['No best known solution was there to compare with: this says how much better than before, not how good.', '']
  const said = (rival) => `${rival.name} (${times(rival.summary.total.mean)}, ${range(rival.summary.total)})`
  const [ahead, open] = [met.filter(({ summary }) => summary.total.high < 0), met.filter(({ summary: { total } }) => total.high >= 0 && total.low <= 0)]
  if (ahead.length) return [`**Below the best known:** ${ahead.map(said).join(', ')}. Take that one, or a part of it, unless this is better in a way that was not measured.`, '']
  if (open.length) return [`**Not proven above the best known:** ${open.map(said).join(', ')}.`, '']
  const next = met.reduce((best, rival) => (rival.summary.total.mean < best.summary.total.mean ? rival : best))
  const dearer = Object.keys(Object.values(final.now)[0]).filter((name) => name !== config.score.name)
    .map((name) => [name, logOf(name, next.medians, final.now)]).filter(([, log]) => log > 0.05).map(([name, log]) => `${times(log)} its ${name}`)
  return [`**Above every rival that ran:** ${met.map(said).join(', ')}.${dearer.length ? ` Next to ${next.name} it takes ${dearer.join(', ')}.` : ''}`, '']
}

/** The version beside its rivals: the score, and what it is paid with. */
function fieldTable({ config, state: { final } }) {
  const field = final.field.filter((rival) => !rival.why)
  const absent = final.field.filter((rival) => rival.why).flatMap((rival) => ['', `${rival.name} did not run here: ${rival.why.split('\n')[0]}`])
  const costs = Object.keys(Object.values(final.now)[0]).filter((measure) => measure !== config.score.name)
  const spent = costs.map((measure) => `${ratioOf(measure, final.before, final.now)} its ${measure}`)
  if (field.length === 0) return spent.length ? ['', `Against the original it takes ${spent.join(' and ')}.`, ...absent] : absent
  const mean = final.summary.total.mean
  const row = (name, gain, medians) => [name, times(gain), ...costs.map((measure) => ratioOf(measure, final.before, medians))]
  const rows = [row('**this version**', mean, final.now), ...field.map((rival) => row(`${rival.name}${rival.right ? '' : ' (answers differ)'}`, mean - rival.summary.total.mean, rival.medians))]
  const paid = costs.length ? `, and how many times its ${costs.join(' and ')} each takes` : ''
  return ['', `All scenarios together: how many times better than the original${paid}.`, '', ...table(['', 'Gain', ...costs.map((measure) => `${measure[0].toUpperCase()}${measure.slice(1)}`)], rows), ...absent]
}

/** How a measure stands to the original's, as the geometric mean over scenarios. */
const ratioOf = (measure, before, now) => {
  const log = logOf(measure, before, now)
  return Number.isFinite(log) ? times(log) : '–'
}

function logOf(measure, before, now) {
  const logs = Object.keys(before).map((name) => Math.log(now[name][measure] / before[name][measure]))
  return logs.reduce((sum, log) => sum + log, 0) / logs.length
}

/** What the working tree holds now, and what was left alone or put aside. */
export function handedText({ state }) {
  const { unjudged, ref, others } = state.handed
  return [
    state.final ? 'The working tree holds the champion, uncommitted.' : 'The working tree holds the original again.',
    others.length && `Changed since the start by no version, and left as they are: ${listed(others)}.`,
    unjudged.length && `Edits that nobody had judged were replaced in ${listed(unjudged)}. They are kept: \`git restore --source=${ref} -- <path>\`.`,
  ].filter(Boolean).join('\n')
}

