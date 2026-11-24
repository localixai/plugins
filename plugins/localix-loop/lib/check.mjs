// A verdict in the middle of a turn: the agent asks, the judge measures and saves.
//
// `loop.mjs check` is what the agent runs instead of the scorekeeper. It runs the scorekeeper the
// way the judge does and, when the score beats the best, makes that version the best at once, so
// the turn can go on trying things without risking it. The agent asks for a verdict sooner; it
// never decides one (L1). Nothing is rolled back here: the agent is still working. At the end of
// the turn the judge compares the files with the best, which may be a version saved here.

import { setRef, snapshot, treeChanges } from './git.mjs'
import { isProtected } from './glob.mjs'
import { checkEnv, REF_PREFIX } from './lifecycle.mjs'
import { acceptHidden, hiddenGate, hiddenUp, overfitText } from './holdout.mjs'
import { excerpt, formatScore, improves, measure } from './score.mjs'
import { appendJournal, loopForSession } from './state.mjs'
import { persist } from './persist.mjs'

// Scores of trees already measured in this loop, so asking twice about the same files neither
// costs a run nor gives a noisy score a second chance.
const CACHE = 40

function remember(state, tree, value) {
  state.checked = [...(state.checked ?? []).filter((item) => item.tree !== tree), { tree, value }].slice(-CACHE)
}

/** Measures the files now and saves them as the best if they beat it. Returns the text to print. */
export function check({ cwd, sessionId, note, now = new Date() }) {
  const loop = loopForSession(cwd, sessionId)
  if (!loop || loop.state.status !== 'active') return 'This session runs no active loop: run the scorekeeper directly.'
  const { state, config, paths } = loop
  const top = state.toplevel
  const best = () => formatScore(state.bestScore, state.scoreMax)
  const current = snapshot(top, paths.scratch)
  if (current === state.bestTree) return `No change from the best version (score ${best()}).`

  const changes = treeChanges(top, state.bestTree, current)
  const touched = changes.map((change) => change.path).filter((path) => isProtected(config.protect, path))
  if (touched.length > 0) {
    return `Not scored: the files change protected paths (${touched.join(', ')}). Undo that: a turn that ends with it is rejected and rolled back.`
  }

  const known = state.checked?.find((item) => item.tree === current)
  const result = known ? { value: known.value, max: state.scoreMax, output: '' } : measure(config.score, { cwd: top, env: checkEnv(loop) })
  if (result.error) return `The scorekeeper failed: ${result.error}\n${excerpt(result.output ?? '')}`
  remember(state, current, result.value)

  const score = formatScore(result.value, result.max)
  // The same score passing more hidden checks is progress the visible checks can't show.
  const up = result.value === state.bestScore ? hiddenUp(loop, { cwd: top, env: checkEnv(loop) }) : { ok: false }
  if (!up.ok && !improves(result.value, state.bestScore, config.score)) {
    persist(loop)
    const near = improves(result.value, state.bestScore, { ...config.score, minDelta: 0 }) ? ` (better, but by less than score.minDelta ${config.score.minDelta})` : ''
    return `Score ${score}: not better than the best ${best()}${near}. Nothing saved; keep working. If the turn ends worse than the best, the files go back to it.${known ? ' (These exact files were measured before.)' : ''}\n${excerpt(result.output)}`.trimEnd()
  }

  // A better score that loses hidden checks is overfitting: measured, never saved.
  if (known?.overfit) return `Score ${score}: not saved, as measured before: ${known.overfit}`
  const gate = up.ok ? up : hiddenGate(loop, { cwd: top, env: checkEnv(loop) })
  if (!gate.ok) {
    const why = overfitText(loop, gate.hidden)
    state.checked = state.checked.map((item) => (item.tree === current ? { ...item, overfit: why } : item))
    persist(loop)
    return `Score ${score}: not saved: ${why}`
  }
  acceptHidden(state, gate.hidden)

  const n = state.iteration + 1
  state.checkSaves = (state.checkSaves ?? 0) + 1
  state.turnSaves = (state.turnSaves ?? 0) + 1
  state.bestTree = current
  state.bestScore = result.value
  state.scoreMax = result.max ?? state.scoreMax
  state.kept += 1
  setRef(top, `${REF_PREFIX}/${loop.id}/best`, current)
  setRef(top, `${REF_PREFIX}/${loop.id}/k${n}-${state.turnSaves}`, current)
  appendJournal(paths.journal, {
    n,
    kind: 'kept',
    check: state.turnSaves,
    score: result.value,
    max: result.max,
    note,
    files: changes.length,
    changed: changes.map((change) => change.path).slice(0, 6),
    improved: true,
    at: now.toISOString(),
  })
  persist(loop)
  return `Score ${score}: the new best, saved. Keep going from here; a later mistake cannot lose it.\n${excerpt(result.output)}`.trimEnd()
}
