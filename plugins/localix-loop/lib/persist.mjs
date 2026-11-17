// Writes a loop's state and everything derived from it: NOTES.md, ui.json, REPORT.md.

import { writeAtomic, writeJson, readJournal } from './state.mjs'
import { notes, report, entryLine } from './text.mjs'

const UI_HISTORY = 60

/** The compact view the mod draws from; it reads this file and nothing else. */
export function uiView({ id, state, config, journal }) {
  const last = journal.at(-1)
  return {
    id,
    goal: config.goal,
    status: state.status,
    stopReason: state.stopReason,
    iteration: state.iteration,
    maxIterations: config.budget.iterations,
    best: state.bestScore,
    baseline: state.baselineScore,
    max: state.scoreMax,
    target: config.score.target,
    direction: config.score.direction,
    kept: state.kept,
    discarded: state.discarded,
    human: state.human,
    last: last ? { n: last.n, kind: last.kind, score: last.score, line: entryLine(last) } : undefined,
    // One line per turn: a version saved mid-turn by `check` is already in its turn's verdict, and
    // listing both shows the same iteration twice. While a turn runs, `last` shows its saves.
    history: journal
      .filter((entry) => !entry.check)
      .slice(-UI_HISTORY)
      .map((entry) => ({ n: entry.n, kind: entry.kind, score: entry.score })),
    startedAt: state.startedAt,
    updatedAt: new Date().toISOString(),
  }
}

/** Saves the state and re-renders the notes, the UI view and, once ended, the report. */
export function persist(loop) {
  const journal = readJournal(loop.paths.journal)
  const view = { ...loop, journal }
  writeJson(loop.paths.state, loop.state)
  writeAtomic(loop.paths.notes, notes(view))
  writeJson(loop.paths.ui, uiView(view))
  if (loop.state.status !== 'active') writeAtomic(loop.paths.report, report(view))
  return journal
}
