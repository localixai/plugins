// Opening a search. The system is frozen as it is and raced against itself: that proves it answers
// the same twice and shows how small a gain this machine can see. Then it meets the rivals.

import { rmSync } from 'node:fs'
import { loadConfig } from './config.mjs'
import { setRef, snapshot, toplevel } from './git.mjs'
import { Inputs, isDrawn } from './inputs.mjs'
import { build, isWatched, openLane } from './lanes.mjs'
import { outside } from './limits.mjs'
import { MAIN } from './lines.mjs'
import { contest, Disqualified } from './race.mjs'
import { meetRivals } from './rivals.mjs'
import { sideOf } from './rules.mjs'
import { judgeBetter } from './stats.mjs'
import { alone, createSearch, note, openSearch, save, setIdle } from './store.mjs'

/**
 * Returns `{ search, warnings, tryMs }`: the open search, what the person should know before trusting it,
 * and how long a try takes.
 */
export function start({ cwd, sessionId, now = new Date() }) {
  const top = toplevel(cwd)
  if (!top) throw new Error('not inside a git repository: versions are kept with git (run `git init`; no commit is needed)')
  return alone(top, () => {
    const open = openSearch(top)
    if (open) throw new Error(`search ${open.id} is still open: finish it first`)
    const search = createSearch(top, loadConfig(top), now)
    try {
      return begin(search, sessionId, now)
    } catch (error) {
      // Nothing half-made stays behind.
      for (const dir of [search.paths.dir, search.paths.work]) rmSync(dir, { recursive: true, force: true })
      throw error
    }
  })
}

function begin(search, sessionId, now) {
  const { top, config, paths } = search
  const tree = snapshot(top, paths.scratch)
  setRef(top, `${search.id}/original`, tree)
  const started = Date.now()
  const [original, champion] = ['original', 'champion'].map((name) => buildFirst(search, openLane(search, name), tree))
  const buildMs = (Date.now() - started) / 2
  const inputs = new Inputs(search, { keep: true })
  const itself = againstItself(search, original, champion, inputs)
  const base = sideOf(itself.medians, 'holder')
  config.minGain ??= itself.still ? 0.001 : 0.01
  // The original may be outside a limit the new version has to keep: then coming inside comes first.
  const limits = outside(search, base, {})
  const each = Object.fromEntries(config.scenarios.map((item) => [item.name, 0]))
  const first = { n: 0, tree, gain: 0, each, paid: {}, excess: limits.excess, led: true }
  search.state = {
    status: 'open',
    home: top,
    work: paths.work,
    sessionId,
    startedAt: now.toISOString(),
    original: tree,
    base,
    still: itself.still,
    noise: Math.max(itself.summary.total.high, -itself.summary.total.low),
    first,
    champion: MAIN,
    lines: { [MAIN]: first },
    traps: [],
    tries: 0,
    dry: 0,
  }
  search.state.field = meetRivals(search, champion, [Math.min(3, config.rounds[0])], inputs)
  setIdle(search, 0)
  note(search, { kind: 'start', tree, at: now.toISOString(), base })
  save(search)
  const lap = 2 * Object.values(base).reduce((sum, measures) => sum + measures.time, 0)
  const tryMs = [config.rounds[0], config.rounds.at(-1)].map((rounds) => buildMs + (rounds + 1.5) * lap)
  return { search, warnings: warningsFor(search, original, limits.why), tryMs }
}

function warningsFor({ config }, original, over) {
  const fixed = config.scenarios.filter((scenario) => !isDrawn(scenario)).map(({ name }) => name)
  return [
    over.length && `The original is outside the limits, so a version inside them comes first, even at a worse score:\n${over.join('\n')}`,
    fixed.length && `${fixed.join(', ')}: the input is the same every time, so a gain is proven for that one input. Use {seed} wherever an input can be made.`,
    fixed.length && !isWatched(original) && 'The build leaves too many files to look through after every run: what a run writes among them may help the next one.',
  ].filter(Boolean)
}

function buildFirst(search, lane, tree) {
  const built = build(search, lane, tree)
  if (!built.ok) throw new Error(`the original does not build in a clean checkout: ${built.why}\nA file git ignores may be missing there: make it in \`build\`, or name it in \`share\`.`)
  return lane
}

function againstItself(search, original, champion, inputs) {
  let result
  try {
    result = contest(search, original, champion, () => ({ verdict: 'unclear' }), { rounds: [search.config.rounds[0]], inputs })
  } catch (error) {
    if (!(error instanceof Disqualified)) throw error
    if (error.kind !== 'answer') throw new Error(`the original does not run in a clean checkout: ${error.message}\nA file git ignores may be missing there: make it in \`build\`, or name it in \`share\`.`)
    throw new Error(`the original does not agree with itself: ${error.message}\nIf its answer may vary (time, order, last digits), print less, fix the seed, or set \`answer\`.`)
  }
  const drift = Math.abs(result.summary.total.mean)
  if (judgeBetter(result.summary, { minGain: 0.01 }).verdict === 'better' || drift > Math.log(1.1)) {
    throw new Error(`the same code raced against itself came out ${((Math.exp(drift) - 1) * 100).toFixed(1)}% apart: this machine or these scenarios cannot measure yet. Stop other work, or make the scenarios longer.`)
  }
  return result
}
