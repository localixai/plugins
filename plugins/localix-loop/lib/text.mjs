// What people and the agent read: the brief for the next iteration, NOTES.md, the final report.
//
// NOTES.md is never written by the agent. The loop renders it from the journal after every
// iteration, so the notes cannot go stale (the course's "keep it current" warning, by design).

import { formatScore } from './score.mjs'

const MARK = { kept: '✓', discarded: '✗', tamper: '⛔', error: '!', nochange: '·', baseline: '◦' }

function direction(config) {
  return config.score.direction === 'higher' ? 'higher is better' : 'lower is better'
}

function scoreLine(state, config) {
  const best = formatScore(state.bestScore, state.scoreMax)
  const target = config.score.target === undefined ? 'no target' : `target ${formatScore(config.score.target)}`
  return `best ${best} → ${target} (${direction(config)})`
}

/** One journal entry as a line: `#7 ✗ 4 — retry on 401 in client`. */
export function entryLine(entry) {
  const score = entry.score === undefined ? '' : ` ${formatScore(entry.score, entry.max)}`
  const why = entry.note ?? entry.reason ?? ''
  return `#${entry.n} ${MARK[entry.kind] ?? '?'} ${entry.kind}${score}${why ? ` — ${why}` : ''}`
}

/** Iterations, newest first, worth showing: every kept one and the latest of the rest. */
function recent(journal, count) {
  return journal.filter((entry) => entry.kind !== 'baseline').slice(-count).reverse()
}

function lastResult(entry, state, config) {
  if (!entry) return 'This is the first iteration.'
  const best = formatScore(state.bestScore, state.scoreMax)
  switch (entry.kind) {
    case 'kept':
      return `Last iteration #${entry.n}: KEPT. Score ${formatScore(entry.score, entry.max)} is the new best; that version is saved.`
    case 'discarded':
      return `Last iteration #${entry.n}: ROLLED BACK. Score ${formatScore(entry.score, entry.max)} did not beat the best ${best}${config.onEqual === 'discard' ? ' (equal does not count)' : ''}. The files are back at the best version.`
    case 'tamper':
      return `Last iteration #${entry.n}: REJECTED and rolled back without scoring: it changed protected paths (${entry.paths.join(', ')}). The scorekeeper is not yours to change.`
    case 'error':
      return `Last iteration #${entry.n}: ROLLED BACK. ${entry.reason}.`
    case 'nochange':
      return `Last iteration #${entry.n}: no file changed. Make one small change toward the goal.`
    default:
      return ''
  }
}

/** The text the agent reads before each iteration (kept well under the 10,000-character cap). */
export function brief({ state, config, journal, paths }) {
  const last = journal.filter((entry) => entry.kind !== 'baseline').at(-1)
  const lines = [
    `[localix-loop] iteration ${state.iteration + 1} of ${config.budget.iterations} · ${scoreLine(state, config)}`,
    '',
    `Goal: ${config.goal}`,
    '',
    lastResult(last, state, config),
  ]
  if (last?.excerpt) lines.push('Scorekeeper output (excerpt):', indent(last.excerpt))
  if (state.holdoutFailing) {
    lines.push('', `The visible target is reached, but hidden checks still fail (${state.holdoutFailing}). Make the solution general; do not special-case the visible tests.`)
  }
  const tried = recent(journal, 6)
  if (tried.length > 1) lines.push('', 'Recent iterations (newest first):', ...tried.map((entry) => `  ${entryLine(entry)}`))
  lines.push(
    '',
    'How this loop works:',
    '- Make ONE small, real change toward the goal, then end your turn. The loop runs the scorekeeper itself, keeps the change only if the score beats the best, and rolls it back otherwise.',
    `- Never touch protected paths${config.protect.length ? ` (${config.protect.join(', ')})` : ''}: such a change is rejected unscored.`,
    '- Do not commit, stash, reset, checkout or clean: the loop saves and restores versions itself.',
    '- No placeholders, no special-casing tests, no skipped work. Hidden checks may run before the loop finishes.',
    '- You may run the scorekeeper yourself to see where you stand: ' + `\`${config.score.run}\`.`,
    '- For a change that is not obviously right, ask the read-only `checker` subagent to review it before you end your turn.',
    ...config.rules.map((rule) => `- ${rule}`),
    '- End your reply with <loop-note>what you changed and why, one line</loop-note>.',
    '- A decision only a person should make: <loop-human>the question</loop-human> (the loop pauses). The goal impossible as stated, for example a test contradicts it: <loop-stuck>why</loop-stuck>.',
    '',
    `Notes (rendered by the loop, read-only): ${paths.notes}`,
  )
  return lines.join('\n')
}

function indent(text) {
  return text
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n')
}

/** NOTES.md: the loop's memory, in the course's five parts. */
export function notes({ id, state, config, journal }) {
  const tried = journal.filter((entry) => entry.kind !== 'baseline' && entry.kind !== 'kept')
  const kept = journal.filter((entry) => entry.kind === 'kept')
  const lines = [
    `# localix-loop ${id}`,
    '',
    '## Goal',
    '',
    config.goal,
    '',
    '## Last score',
    '',
    `${scoreLine(state, config)} · baseline ${formatScore(state.baselineScore, state.scoreMax)} · iteration ${state.iteration} of ${config.budget.iterations} · ${state.status}`,
    '',
    '## Kept versions',
    '',
    ...(kept.length ? kept.slice(-10).map((entry) => `- ${entryLine(entry)}`) : ['(none yet)']),
    '',
    '## What was tried and did not stay',
    '',
    ...(tried.length ? tried.slice(-12).map((entry) => `- ${entryLine(entry)}`) : ['(nothing yet)']),
  ]
  if (tried.length > 12) lines.push(`- … ${tried.length - 12} older attempts in journal.jsonl`)
  lines.push('', '## Waiting for a human', '')
  lines.push(...(state.human.length ? state.human.map((q) => `- #${q.n}: ${q.question}`) : ['(nothing)']))
  lines.push('', '## What comes next', '', next(state, config), '')
  return lines.join('\n')
}

function next(state, config) {
  if (state.status === 'done') return 'Done: the target is reached. A person reviews `git diff` and commits.'
  if (state.status === 'paused') return 'Paused for a person: answer the question above, then /localix-loop:resume.'
  if (state.status !== 'active') return `Stopped (${state.stopReason}). Review \`git diff\`; /localix-loop:resume to go on.`
  return `One small change toward: ${config.goal}`
}

/** REPORT.md, written when the loop ends. */
export function report({ id, state, config, journal }) {
  const counts = {}
  for (const entry of journal) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1
  const minutes = Math.round((Date.parse(state.endedAt ?? new Date().toISOString()) - Date.parse(state.startedAt)) / 60000)
  return [
    `# localix-loop report: ${id}`,
    '',
    `- Goal: ${config.goal}`,
    `- Result: **${state.status}**${state.stopReason ? ` (${state.stopReason})` : ''}`,
    `- Score: ${formatScore(state.baselineScore, state.scoreMax)} → ${formatScore(state.bestScore, state.scoreMax)} (${direction(config)})`,
    `- Iterations: ${state.iteration} in ${minutes} min · kept ${counts.kept ?? 0} · rolled back ${counts.discarded ?? 0} · rejected ${counts.tamper ?? 0} · errors ${counts.error ?? 0} · no change ${counts.nochange ?? 0}`,
    state.holdoutResult ? `- Hidden checks: ${state.holdoutResult}` : '- Hidden checks: none configured',
    '',
    'The working tree holds the best version. Review it with `git diff` (and `git status` for new files), then commit it yourself.',
    `Each kept version is a tree under \`refs/localix-loop/${id}/\`; \`git diff refs/localix-loop/${id}/base\` shows the whole change.`,
    '',
    '## Iterations',
    '',
    ...journal.map((entry) => `- ${entryLine(entry)}`),
    '',
  ].join('\n')
}
