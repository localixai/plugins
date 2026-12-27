// What people and the agent read: the brief for the next iteration, NOTES.md, the final report.
//
// NOTES.md is never written by the agent. The loop renders it from the journal after every
// iteration, so the notes cannot go stale (the course's "keep it current" warning, by design).

import { fileURLToPath } from 'node:url'
import { MAX_DRAFTS } from './signals.mjs'
import { formatScore } from './score.mjs'

const LOOP_SCRIPT = fileURLToPath(new URL('../scripts/loop.mjs', import.meta.url))

/** The command the agent runs instead of the scorekeeper. */
// The session comes from CLAUDE_CODE_SESSION_ID, which Claude Code sets in every Bash call: the
// command stays short enough to read where it is shown.
export function checkCommand() {
  return `node "${LOOP_SCRIPT}" check --note "<what you tried>"`
}

const MARK = { kept: '✓', discarded: '✗', overfit: '⚠', tamper: '⛔', error: '!', nochange: '·', baseline: '◦', draft: '…' }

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
  const repeat = entry.repeatOf ? ` (same as #${entry.repeatOf})` : ''
  const when = entry.check ? ' (saved mid-turn)' : entry.saves ? ` (after ${entry.saves} saved mid-turn)` : ''
  return `#${entry.n} ${MARK[entry.kind] ?? '?'} ${entry.kind}${score}${repeat}${when}${why ? ` — ${why}` : ''}`
}

/** Iterations, newest first, worth showing: every kept one and the latest of the rest. */
function recent(journal, count) {
  return journal.filter((entry) => entry.kind !== 'baseline').slice(-count).reverse()
}

function lastResult(entry, state, config) {
  if (!entry) return 'This is the first iteration.'
  const best = formatScore(state.bestScore, state.scoreMax)
  const files = entry.changed?.length ? ` (${entry.changed.join(', ')})` : ''
  switch (entry.kind) {
    case 'kept':
      if (entry.fromChecks) return `Last iteration #${entry.n}: KEPT. ${entry.fromChecks} version${entry.fromChecks > 1 ? 's' : ''} saved by check during the turn; the best is ${best}.`
      if (entry.hiddenUp) return `Last iteration #${entry.n}: KEPT${files}. The same score ${formatScore(entry.score, entry.max)}, but more hidden checks pass (${state.holdoutResult}); that version is saved.`
      return `Last iteration #${entry.n}: KEPT${files}. Score ${formatScore(entry.score, entry.max)} is the new best; that version is saved.`
    case 'discarded':
      if (entry.repeatOf) {
        return `Last iteration #${entry.n}: ROLLED BACK without scoring: it is exactly the change #${entry.repeatOf} already tried (${formatScore(entry.score, entry.max)}). Try something different.`
      }
      if (entry.withinNoise) {
        return `Last iteration #${entry.n}: ROLLED BACK${files}. Score ${formatScore(entry.score, entry.max)} is better than the best ${best}, but by less than the noise threshold (score.minDelta ${config.score.minDelta}), so it does not count. Look for a change that moves the score by more, or combine this one with the next idea. The files are back at the best version.`
      }
      if (entry.saves) return `Last iteration #${entry.n}: the turn saved ${entry.saves} better version${entry.saves > 1 ? 's' : ''} by check (best ${best}), then ended at ${formatScore(entry.score, entry.max)}${files}; the files are back at the best saved version.`
      return `Last iteration #${entry.n}: ROLLED BACK${files}. Score ${formatScore(entry.score, entry.max)} did not beat the best ${best}${config.onEqual === 'discard' ? (config.holdout && !state.bestHiddenPassed ? ' (equal counts only when more hidden checks pass)' : ' (equal does not count)') : ''}. The files are back at the best version.`
    case 'overfit':
      return `Last iteration #${entry.n}: ROLLED BACK. Score ${formatScore(entry.score, entry.max)} beat the best, but ${entry.reason} The files are back at the best version.`
    case 'tamper':
      return `Last iteration #${entry.n}: REJECTED and rolled back without scoring: it changed protected paths (${entry.paths.join(', ')}). The scorekeeper is not yours to change.`
    case 'error':
      return `Last iteration #${entry.n}: ROLLED BACK. ${entry.reason}.`
    case 'nochange':
      return `Last iteration #${entry.n}: no file changed.`
    case 'draft':
      return `Last iteration #${entry.n}: DRAFT${files}, kept unscored (${entry.streak} of ${MAX_DRAFTS} in a row). Left to do: ${entry.left}. ${entry.streak >= MAX_DRAFTS ? 'The next turn is scored whatever it says: finish the change now.' : 'Finish it, or keep drafting.'} If the scored turn does not beat the best, the whole draft is rolled back.`
    default:
      return ''
  }
}

/** Rolled-back ideas older than the recent window, so a long loop does not circle back to them. */
function olderIdeas(journal, shown, count) {
  const seen = new Set(shown.map((entry) => entry.n))
  return journal
    .filter((entry) => ['discarded', 'overfit', 'error'].includes(entry.kind) && entry.note && !seen.has(entry.n) && !entry.repeatOf)
    .slice(-count)
    .reverse()
}

const ROLLED_BACK = new Set(['discarded', 'overfit', 'tamper', 'error'])

/** How much each turn moved the best score, from the first turn on: `[{ n, gain }]`. */
export function turnGains(journal, config) {
  const sign = config.score.direction === 'higher' ? 1 : -1
  const gains = []
  let best = journal.find((entry) => entry.kind === 'baseline')?.score
  for (const entry of journal) {
    if (entry.kind !== 'kept' || best === undefined) continue
    const gain = sign * (entry.score - best)
    if (gain <= 0) continue
    const last = gains.at(-1)
    if (last?.n === entry.n) last.gain += gain
    else gains.push({ n: entry.n, gain })
    best = entry.score
  }
  return gains
}

const fmt = (value) => Number(value.toPrecision(2)).toString()

// When the last two gaining turns each moved the score by less than a quarter of the best turn
// since the first (whose gain is usually the jump from a stub), tuning is running out.
function diminishing(journal, config) {
  const gains = turnGains(journal, config).filter((turn) => turn.n > 1)
  if (gains.length < 3) return undefined
  const top = gains.reduce((a, b) => (b.gain > a.gain ? b : a))
  const lastTwo = gains.slice(-2)
  if (lastTwo.some((turn) => turn === top || turn.gain >= top.gain / 4)) return undefined
  return `Diminishing returns: the last turns gained ${lastTwo.map((turn) => `${fmt(turn.gain)} (#${turn.n})`).join(' and ')}, against ${fmt(top.gain)} in #${top.n}.`
}
const RECENT = 6
const OLDER = 8
const PLATEAU_HINT = 2

/** The text the agent reads before each iteration (kept well under the 10,000-character cap). */
export function brief({ state, config, journal, paths }) {
  const last = journal.filter((entry) => entry.kind !== 'baseline').at(-1)
  const lines = [
    `[localix-loop] iteration ${state.iteration + 1} of ${config.budget.iterations} · ${scoreLine(state, config)}`,
    '',
    ...(state.fresh && state.iteration > 0
      ? ['This is a fresh session: you remember nothing of the earlier turns. This brief and the notes it names are what the loop knows; the files hold the best version so far. Read what you need, then work.', '']
      : []),
    `Goal: ${config.goal}`,
    '',
    lastResult(last, state, config),
  ]
  if (last && ROLLED_BACK.has(last.kind)) {
    // The files changed under the agent: an edit against its earlier read of them fails.
    lines.push('The loop rewrote the files you changed: read a file again before you edit it, since what you read before is out of date.')
  }
  if (last?.excerpt) {
    lines.push(last.kind === 'kept' ? 'Still failing at the best version (scorekeeper excerpt):' : 'Scorekeeper output for that attempt (excerpt):', indent(last.excerpt))
  }
  if (state.stuckClaim) {
    lines.push('', `You said the goal cannot be reached (#${state.stuckClaim.n}: ${state.stuckClaim.why}). Before the loop accepts that, try a new design from first principles if one is left, and take every point you honestly can: make the code pass every check that does not contradict another, then end your turn. If it still cannot reach the target, say <loop-stuck>why</loop-stuck> again and the loop stops with the best version.`)
  }
  if (state.holdoutFailing) {
    lines.push('', `The visible target is reached, but hidden checks still fail (${state.holdoutFailing}). Make the solution general; do not special-case the visible tests. A change that keeps the visible score and passes more hidden checks is kept, so a general fix counts although the visible score cannot rise.`)
  }
  // A stall, of whatever kind, gets one answer: a new design from first principles. Improving the
  // current design further is what stalled; check keeps the new one only if it is better.
  const stalls = [
    last?.kind === 'nochange' ? `Turn #${last.n} changed nothing.` : undefined,
    state.plateau >= PLATEAU_HINT ? `${state.plateau} turns without progress (the loop stops at ${config.budget.plateau}).` : undefined,
    diminishing(journal, config),
  ].filter(Boolean)
  if (stalls.length) {
    lines.push('', `${stalls.join(' ')} Improving the current design is what stalled. Spend this turn on new designs from first principles. Do this, do not just consider it: name three core ideas that differ from the current design and from each other, then call the subagent tool (Task, also called Agent) three times in one message, one per idea, each with isolation: "worktree". Tell each to write the strongest solution it can from scratch with everything known about the problem so far, run the scorekeeper in its worktree, and report the score and the files' path; and tell each that its working directory already is its worktree, so it runs every command there as it is, never with cd, and retries a refused command in a plainer form instead of giving up. Bring the best into these files and measure it with check; the loop keeps it only if it is better, so a losing design costs nothing. Only if no subagent tool is available, write one such design yourself beside the current one.`)
  }
  const tried = recent(journal, RECENT)
  if (tried.length > 1) lines.push('', 'Recent iterations (newest first):', ...tried.map((entry) => `  ${entryLine(entry)}`))
  const older = olderIdeas(journal, tried, OLDER)
  if (older.length) lines.push('', 'Earlier ideas that were rolled back (do not repeat them as they were):', ...older.map((entry) => `  ${entryLine(entry)}`))
  lines.push(
    '',
    'How this loop works:',
    '- Work this turn as if no other turn followed: push the score as far as it will go, the way you would with one chance. Do not stop after the first gain; go on to the next idea while ideas keep paying off. More turns are for when you are truly out of ideas, not a reason to stop early.',
    `- Measure with \`${checkCommand()}\` instead of running the scorekeeper. It runs the scorekeeper for the loop and, when the score beats the best, saves that version at once: nothing you try afterwards can lose it.`,
    // A count of checks has units: one feature at a time keeps every gain saved and nothing broken.
    ...(state.scoreMax === undefined
      ? []
      : ['- The score counts checks: work in small units. Take one failing feature (its group of failing checks), make it pass, measure with check, which saves it, then take the next. Do not rewrite what already passes: a version that breaks a passing check scores lower and is not kept.']),
    '- End your turn only when you are out of ideas. The loop then judges the files: if they are worse than the best, they go back to the best saved version. A fresh brief follows; a turn with nothing better counts toward the plateau limit.',
    `- A change too big for one turn (a new algorithm, a rewrite): end the turn with <loop-draft>what is left</loop-draft> and the loop keeps your files unscored, up to ${MAX_DRAFTS} turns in a row. The next turn without the tag is scored with the whole draft, which is kept only if it beats the best. Without the tag, a change is judged on its own score: preparation that does not raise the score is rolled back.`,
    `- Never touch protected paths${config.protect.length ? ` (${config.protect.join(', ')})` : ''}: such a change is rejected unscored.`,
    '- Do not commit, stash, reset, checkout or clean: the loop saves and restores versions itself.',
    '- No placeholders, no special-casing tests, no skipped work. Hidden checks may run before the loop finishes.',
    '- For a change that is not obviously right, ask the read-only `checker` subagent to review it before you end your turn.',
    ...config.rules.map((rule) => `- ${rule}`),
    '- End your reply with <loop-note>what you changed and why, one line</loop-note>.',
    '- Never ask permission to try an idea, to spend several turns on it (use <loop-draft>) or to run a command: do it. <loop-human>the question</loop-human> (the loop pauses) is only for what the goal itself should be. The goal impossible as stated, for example two tests contradict each other: first take every point you honestly can, then <loop-stuck>why</loop-stuck>.',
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
  return `The next change toward: ${config.goal}`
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
    state.holdoutResult
      ? `- Hidden checks: ${state.holdoutResult}`
      : config.holdout
        ? '- Hidden checks: not run (they run once the visible target is reached)'
        : '- Hidden checks: none configured',
    '',
    'The working tree holds the best version. Review it with `git diff` (and `git status` for new files), then commit it yourself.',
    `Each kept version is a tree under \`refs/localix-loop/${id}/\`; \`git diff refs/localix-loop/${id}/base\` shows the whole change.`,
    '',
    '## Iterations',
    '',
    ...journal.map((entry) => `- ${entryLine(entry)}`),
    '',
    // The lab's support line: once, last, in the report a person reads (never in the brief).
    'localix-loop is free and made by a small lab without investors. If it saves you time, you can [buy us a coffee](https://buymeacoffee.com/localix).',
    '',
  ].join('\n')
}
