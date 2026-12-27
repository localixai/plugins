// The judge: what happens each time the agent ends a turn while its loop is active.
//
// The agent only proposes. The judge snapshots the working tree, rejects a change to a protected
// path unscored, runs the scorekeeper itself, keeps the change only if the score beats the best
// and rolls it back otherwise, then decides whether the loop goes on. "Done" comes from the
// score (and the hidden checks), never from anything the agent says.

import { restore, setRef, snapshot, treeChanges } from './git.mjs'
import { isProtected } from './glob.mjs'
import { checkEnv, REF_PREFIX } from './lifecycle.mjs'
import { acceptHidden, hiddenGate, hiddenUp, overfitText } from './holdout.mjs'
import { excerpt, formatScore, improves, measure, reaches } from './score.mjs'
import { MAX_DRAFTS, readSignals } from './signals.mjs'
import { appendJournal, loopForSession, readJournal } from './state.mjs'
import { persist } from './persist.mjs'
import { brief } from './text.mjs'

const NO_CHANGE_LIMIT = 3

const CHANGED_SHOWN = 6

/** Attempt one: protected paths, a draft, a repeat of a rolled-back attempt, then the score. */
function judgeAttempt(loop, top, n, signals) {
  const note = signals.note
  const { state, config, paths } = loop
  const current = snapshot(top, paths.scratch)
  const changes = treeChanges(top, state.bestTree, current)
  if (changes.length === 0) {
    // The files are the version a mid-turn check saved: the turn's progress is already scored.
    if (state.turnSaves > 0) return { n, kind: 'kept', fromChecks: state.turnSaves, score: state.bestScore, max: state.scoreMax, note, improved: true }
    state.noChange += 1
    return { n, kind: 'nochange', note }
  }
  state.noChange = 0
  const changed = changes.map((change) => change.path).slice(0, CHANGED_SHOWN)

  const touched = changes.map((change) => change.path).filter((path) => isProtected(config.protect, path))
  if (touched.length > 0) {
    restore(top, state.bestTree, paths.scratch)
    return { n, kind: 'tamper', paths: touched.slice(0, 8), note }
  }

  if (signals.draft && state.draftStreak < MAX_DRAFTS) {
    state.draftStreak += 1
    return { n, kind: 'draft', note, changed, left: signals.draft, streak: state.draftStreak }
  }
  state.draftStreak = 0

  // The very tree an earlier attempt was rolled back with: no need to score it again, and the
  // agent learns it is going in circles.
  const before = readJournal(paths.journal).findLast((entry) => (entry.kind === 'discarded' || entry.kind === 'overfit') && entry.tree === current)
  if (before) {
    restore(top, state.bestTree, paths.scratch)
    return { n, kind: 'discarded', repeatOf: before.repeatOf ?? before.n, score: before.score, max: before.max, note, changed, tree: current }
  }

  const result = measure(config.score, { cwd: top, env: checkEnv(loop) })
  if (result.error) {
    restore(top, state.bestTree, paths.scratch)
    return { n, kind: 'error', reason: result.error, excerpt: excerpt(result.output ?? ''), note }
  }
  const better = improves(result.value, state.bestScore, config.score)
  const same = !better && result.value === state.bestScore
  const equalKept = same && config.onEqual === 'keep'
  // The same score passing more hidden checks is progress the visible checks can't show.
  const up = same ? hiddenUp(loop, { cwd: top, env: checkEnv(loop) }) : { ok: false }
  if (better || equalKept || up.ok) {
    // A better score that loses hidden checks is overfitting, never a new best.
    const gate = up.ok ? up : hiddenGate(loop, { cwd: top, env: checkEnv(loop) })
    if (!gate.ok) {
      restore(top, state.bestTree, paths.scratch)
      return { n, kind: 'overfit', score: result.value, max: result.max, note, changed, tree: current, reason: overfitText(loop, gate.hidden) }
    }
    acceptHidden(state, gate.hidden)
    state.bestTree = current
    state.bestScore = result.value
    state.scoreMax = result.max ?? state.scoreMax
    setRef(top, `${REF_PREFIX}/${loop.id}/best`, current)
    setRef(top, `${REF_PREFIX}/${loop.id}/k${n}`, current)
    // What still fails at the new best, so the next attempt starts from it rather than blind.
    const remaining = reaches(result.value, result.max, config.score.direction) ? undefined : excerpt(result.output)
    return { n, kind: 'kept', score: result.value, max: result.max, note, files: changes.length, changed, improved: better || up.ok, hiddenUp: up.ok || undefined, excerpt: remaining }
  }
  restore(top, state.bestTree, paths.scratch)
  // Better, but by less than the noise threshold: the agent should know it was close, not wrong.
  const withinNoise = improves(result.value, state.bestScore, { ...config.score, minDelta: 0 }) || undefined
  return { n, kind: 'discarded', score: result.value, max: result.max, note, changed, tree: current, excerpt: excerpt(result.output), withinNoise }
}

function end(state, status, reason) {
  state.status = status
  state.stopReason = reason
  state.endedAt = new Date().toISOString()
}

/** What the loop says to the person after an iteration, one line. */
function headline(loop, entry) {
  const { state, config } = loop
  const best = formatScore(state.bestScore, state.scoreMax)
  const target = config.score.target === undefined ? '' : ` / target ${formatScore(config.score.target)}`
  const verdicts = {
    kept: `kept, score ${formatScore(entry.score, entry.max)}${entry.hiddenUp ? `, hidden checks up to ${state.holdoutResult}` : ''}`,
    discarded: `rolled back (${formatScore(entry.score, entry.max)} did not beat ${best})`,
    tamper: `rejected: touched ${entry.paths?.join(', ')}`,
    overfit: `rolled back: ${formatScore(entry.score, entry.max)} lost hidden checks`,
    error: `rolled back: ${entry.reason}`,
    nochange: 'no change',
    draft: `draft kept unscored (${entry.streak} of ${MAX_DRAFTS})`,
  }
  return `localix-loop #${entry.n}: ${verdicts[entry.kind]} · best ${best}${target}`
}

/**
 * Runs one iteration for the session's loop. Returns null when the session runs no active loop
 * (the hook then lets the turn end), else `{ continue, context, message }`.
 */
export function judge({ cwd, sessionId, lastMessage, now = new Date() }) {
  const loop = loopForSession(cwd, sessionId)
  if (!loop || loop.state.status !== 'active') return null
  const { state, config, paths } = loop
  const top = state.toplevel
  const signals = readSignals(lastMessage)
  const n = state.iteration + 1
  state.iteration = n

  state.draftStreak ??= 0
  state.turnSaves ??= 0
  const entry = judgeAttempt(loop, top, n, signals)
  entry.at = now.toISOString()
  // Versions saved by `check` during the turn are progress even when the turn ended worse.
  const saves = state.turnSaves
  state.turnSaves = 0
  if (saves > 0 && entry.kind !== 'kept') entry.saves = saves
  if (entry.kind === 'kept' && !entry.fromChecks) state.kept += 1
  if (['discarded', 'overfit', 'tamper', 'error'].includes(entry.kind)) state.discarded += 1
  const progressed = (entry.kind === 'kept' && entry.improved) || saves > 0
  state.plateau = progressed ? 0 : entry.kind === 'nochange' || entry.kind === 'draft' ? state.plateau : state.plateau + 1

  // The best's hidden checks were run when it became the best; done needs them all to pass.
  if ((entry.kind === 'kept' || saves > 0) && reaches(state.bestScore, config.score.target, config.score.direction)) {
    entry.holdout = state.holdoutResult
    if (!config.holdout || state.bestHiddenPassed) end(state, 'done', 'the target is reached' + (config.holdout ? ` and hidden checks pass (${state.holdoutResult})` : ''))
    else state.holdoutFailing = state.holdoutResult
  } else if (entry.kind === 'kept' || saves > 0) {
    state.holdoutFailing = undefined
  }
  if (signals.stuck) entry.stuck = signals.stuck
  appendJournal(paths.journal, entry)

  if (state.status === 'active') {
    const minutes = (now.getTime() - Date.parse(state.resumedAt ?? state.startedAt)) / 60000
    // "It can't be done" ends the loop only when said twice with no progress between: the first
    // time, the agent is asked to try a new design and take every point it honestly can. A claim
    // made in a turn that raised the best counts as a first one: whoever just improved is not stuck.
    if (signals.stuck && state.stuckClaim && !progressed) end(state, 'stopped', `the agent reports the goal cannot be reached: ${signals.stuck}`)
    else if (signals.stuck) state.stuckClaim = { n, why: signals.stuck }
    else if (progressed) state.stuckClaim = undefined
    else if (signals.human) {
      state.human.push({ n, question: signals.human })
      end(state, 'paused', 'waiting for a person')
    } else if (state.noChange >= NO_CHANGE_LIMIT) end(state, 'stopped', `${NO_CHANGE_LIMIT} iterations in a row changed nothing`)
    else if (state.iteration >= config.budget.iterations) end(state, 'stopped', `the iteration budget (${config.budget.iterations}) is spent`)
    else if (minutes >= config.budget.minutes) end(state, 'stopped', `the time budget (${config.budget.minutes} min) is spent`)
    else if (state.plateau >= config.budget.plateau) end(state, 'stopped', `${config.budget.plateau} iterations without progress`)
  }

  const journal = persist(loop)
  const line = headline(loop, entry)
  if (state.status === 'active') {
    // In the fresh-session mode the session ends here and scripts/drive.mjs starts the next one.
    return { continue: true, fresh: Boolean(state.fresh), context: brief({ ...loop, journal }), message: line }
  }
  const ending = {
    done: `localix-loop done: ${state.stopReason}. Score ${formatScore(state.baselineScore, state.scoreMax)} → ${formatScore(state.bestScore, state.scoreMax)}. Review \`git diff\` and commit. Report: ${paths.report}`,
    paused: `localix-loop paused for a person: "${signals.human}". Answer with /localix-loop:resume <answer>.`,
    stopped: `localix-loop stopped: ${state.stopReason}. The working tree holds the best version (${formatScore(state.bestScore, state.scoreMax)}). Report: ${paths.report}`,
  }
  return { continue: false, message: `${line}\n${ending[state.status]}` }
}
