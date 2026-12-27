// Starting, stopping and resuming a loop.

import { cpSync, existsSync, realpathSync, rmSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { CONFIG_FILE, loadConfig } from './config.mjs'
import { deleteRefs, dirtyPaths, snapshot, setRef, toplevel } from './git.mjs'
import { isProtected } from './glob.mjs'
import { acceptHidden, lastHoldout, runHidden } from './holdout.mjs'
import { measure, reaches, formatScore } from './score.mjs'
import {
  appendJournal,
  bindSession,
  createLoop,
  loopDir,
  loopForSession,
  newId,
  openLoop,
  readJournal,
  unbindSession,
  writeJson,
} from './state.mjs'
import { persist } from './persist.mjs'
import { brief } from './text.mjs'

export const REF_PREFIX = 'refs/localix-loop'

/** The environment every scorekeeper and hidden check runs with. */
export function checkEnv(loop) {
  return { LOCALIX_LOOP: '1', LOCALIX_LOOP_ID: loop.id, LOCALIX_LOOP_HOLDOUT: loop.paths.holdout }
}

/**
 * Starts a loop for `sessionId` in the repository holding `cwd`: reads the definition, takes the
 * baseline snapshot and score, and returns the first brief. Throws with a readable reason.
 */
export function start({ cwd, sessionId, configPath, holdoutDir, allowDirty = false, fresh = false, now = new Date() }) {
  if (!sessionId) throw new Error('no session id: start the loop through /localix-loop:start')
  const top = toplevel(cwd)
  if (!top) throw new Error('not inside a git repository: the loop saves versions with git')
  const running = loopForSession(top, sessionId)
  if (running?.state.status === 'active') {
    throw new Error(`this session already runs loop ${running.id}; /localix-loop:stop it first`)
  }
  const definition = resolve(top, configPath ?? CONFIG_FILE)
  const config = loadConfig(definition)
  const relativeDefinition = definition.startsWith(`${top}/`) ? definition.slice(top.length + 1) : undefined
  if (relativeDefinition && !config.protect.includes(relativeDefinition)) config.protect.push(relativeDefinition)

  // The scorekeeper's own files may be new: they are written before the loop starts, protected,
  // and part of its baseline, not of its work.
  // Hidden checks written inside the working tree (a sandbox may allow no other place) are moved
  // into the loop's own folder below: they are not part of the tree either.
  // The real path: the repository's top is one, and /var and /private/var are the same folder.
  const holdoutSource = holdoutDir && existsSync(resolve(cwd, holdoutDir)) ? realpathSync(resolve(cwd, holdoutDir)) : undefined
  const holdoutInside = holdoutSource && !relative(top, holdoutSource).startsWith('..') ? relative(top, holdoutSource).split(sep).join('/') : undefined
  const inHoldout = (path) => holdoutInside !== undefined && (path === holdoutInside || path.startsWith(`${holdoutInside}/`))
  const dirty = dirtyPaths(top).filter((path) => path !== relativeDefinition && !isProtected(config.protect, path) && !inHoldout(path))
  if (dirty.length > 0 && !allowDirty) {
    throw new Error(
      `the working tree has uncommitted changes (${dirty.slice(0, 5).join(', ')}${dirty.length > 5 ? ', …' : ''}). ` +
        'Commit or stash them first so the loop\'s work is its own diff, or pass --allow-dirty. ' +
        'When they are only the scorekeeper\'s setup (a test dependency the examiner added to the manifest and lock file), pass --allow-dirty: they become part of the baseline.',
    )
  }

  // A definition that names hidden checks needs them: without a folder they would fail every
  // time, and the loop could never be done. A next goal keeps the last loop's, as it keeps the tests.
  const carried = !holdoutDir && config.holdout ? lastHoldout(top) : undefined
  if (!holdoutDir && config.holdout && !carried) {
    throw new Error('the definition names hidden checks (`holdout`), but no folder was given and no earlier loop here kept any: pass --holdout <folder>, or take `holdout` out of the definition')
  }
  // Hidden checks given with no word on how to run them would never run, and "done" would skip
  // them: the examiner's run.mjs is the command, and a folder without one is refused.
  const hiddenFolder = holdoutDir ? resolve(cwd, holdoutDir) : carried?.dir
  if (hiddenFolder && !config.holdout) {
    if (!existsSync(join(hiddenFolder, 'run.mjs'))) {
      throw new Error('hidden checks were given, but the definition has no `holdout.run` and the folder no run.mjs: add `"holdout": { "run": "<command>" }` to the definition')
    }
    config.holdout = { run: 'node "$LOCALIX_LOOP_HOLDOUT/run.mjs"', timeoutSec: config.score.timeoutSec }
  }

  const { id, paths } = createLoop(top, newId(config.goal, now))
  try {
    const result = begin({ id, paths, top, cwd, sessionId, config, holdoutDir, carried, fresh, now })
    // Inside the tree, the agent could read them later and every snapshot would carry them. Only
    // once the loop has started: a start that fails must not lose them.
    if (holdoutInside !== undefined) rmSync(resolve(cwd, holdoutDir), { recursive: true, force: true })
    return result
  } catch (error) {
    // A start that fails leaves nothing behind: no half-made loop, no refs.
    rmSync(loopDir(top, id), { recursive: true, force: true })
    deleteRefs(top, `${REF_PREFIX}/${id}/`)
    throw error
  }
}

/** The rest of a start, in the new loop's folder: hidden checks, baseline, state. */
function begin({ id, paths, top, cwd, sessionId, config, holdoutDir, carried, fresh, now }) {
  const loop = { id, paths, config, state: undefined }
  if (holdoutDir) {
    const source = resolve(cwd, holdoutDir)
    if (!existsSync(source) || !statSync(source).isDirectory()) throw new Error(`hidden checks folder not found: ${source}`)
    cpSync(source, paths.holdout, { recursive: true })
  } else if (carried) {
    cpSync(carried.dir, paths.holdout, { recursive: true })
  }
  writeJson(paths.config, config)

  const baseTree = snapshot(top, paths.scratch)
  setRef(top, `${REF_PREFIX}/${id}/base`, baseTree)
  setRef(top, `${REF_PREFIX}/${id}/best`, baseTree)
  const baseline = measure(config.score, { cwd: top, env: checkEnv(loop) })
  if (baseline.error) throw new Error(`the scorekeeper does not work yet: ${baseline.error}\n${baseline.output?.slice(-1500) ?? ''}`)
  if (config.score.target === undefined && baseline.max !== undefined) config.score.target = baseline.max
  // A target above the most the scorekeeper can print can never be reached: the loop would only
  // end by giving up. The definition is wrong, not the work.
  if (config.score.direction !== 'lower' && baseline.max !== undefined && config.score.target > baseline.max) {
    throw new Error(`score.target is ${formatScore(config.score.target)}, but the scorekeeper counts out of ${formatScore(baseline.max)}: set the target to ${formatScore(baseline.max)} or leave it out`)
  }
  // From now on the scorekeeper must answer in the form its baseline did.
  if (config.score.parse === 'auto') config.score.parse = baseline.form === 'line' ? 'line' : 'exit'
  if (config.score.parse === 'exit' && config.score.direction === 'lower') {
    throw new Error('the scorekeeper prints no `score: N` line, and an exit-code score (1 pass, 0 fail) cannot be lower-is-better: print the score')
  }
  writeJson(paths.config, config)

  loop.state = {
    id,
    sessionId,
    toplevel: top,
    status: 'active',
    startedAt: now.toISOString(),
    iteration: 0,
    baseTree,
    bestTree: baseTree,
    baselineScore: baseline.value,
    fresh: fresh || undefined, // each turn in a new session, driven by scripts/drive.mjs
    bestScore: baseline.value,
    scoreMax: baseline.max,
    holdoutSource: holdoutDir ? resolve(cwd, holdoutDir) : undefined,
    kept: 0,
    discarded: 0,
    plateau: 0,
    noChange: 0,
    human: [],
  }
  // The hidden checks' starting count: a later best may not pass fewer.
  acceptHidden(loop.state, runHidden(config.holdout, { cwd: top, env: checkEnv(loop) }))
  appendJournal(paths.journal, { n: 0, kind: 'baseline', score: baseline.value, max: baseline.max, at: now.toISOString() })
  if (reaches(baseline.value, config.score.target, config.score.direction)) {
    loop.state.status = 'done'
    loop.state.stopReason = 'the baseline already reaches the target'
    loop.state.endedAt = now.toISOString()
    persist(loop)
    return { loop, text: `The baseline score ${formatScore(baseline.value, baseline.max)} already reaches the target: there is nothing for the loop to do. Raise the target or sharpen the scorekeeper.` }
  }
  bindSession(top, sessionId, id)
  const journal = persist(loop)
  return { loop, text: brief({ ...loop, journal }) }
}

/** Ends the session's loop by hand; the working tree keeps the best version. */
export function stop({ cwd, sessionId, reason = 'stopped by hand' }) {
  const loop = loopForSession(cwd, sessionId)
  if (!loop) throw new Error('this session runs no loop')
  if (loop.state.status === 'active' || loop.state.status === 'paused') {
    loop.state.status = 'stopped'
    loop.state.stopReason = reason
    loop.state.endedAt = new Date().toISOString()
  }
  persist(loop)
  return loop
}

/**
 * Goes on with a loop that paused or stopped, in this session: binds it, optionally adds budget,
 * and returns the brief. `id` picks a loop other than the session's own (after a restart).
 */
export function resume({ cwd, sessionId, id, addIterations = 0, answer }) {
  if (!sessionId) throw new Error('no session id: resume through /localix-loop:resume')
  const top = toplevel(cwd)
  const loop = id ? openLoop(top, id) : loopForSession(top, sessionId)
  if (!loop) throw new Error(id ? `no loop ${id}` : 'this session runs no loop; pass the loop id')
  if (loop.state.status === 'done') throw new Error(`loop ${loop.id} is done: start a new one`)
  if (addIterations > 0) {
    loop.config.budget.iterations += addIterations
    writeJson(loop.paths.config, loop.config)
  }
  if (loop.state.iteration >= loop.config.budget.iterations) {
    throw new Error(`the iteration budget (${loop.config.budget.iterations}) is spent: pass --more <n>`)
  }
  if (answer && loop.state.human.length > 0) {
    const question = loop.state.human.at(-1)
    loop.config.rules.push(`A person answered "${question.question}": ${answer}`)
    writeJson(loop.paths.config, loop.config)
  }
  loop.state.status = 'active'
  loop.state.stopReason = undefined
  loop.state.endedAt = undefined
  loop.state.sessionId = sessionId
  loop.state.plateau = 0
  loop.state.noChange = 0
  loop.state.draftStreak = 0
  loop.state.stuckClaim = undefined
  loop.state.human = []
  loop.state.resumedAt = new Date().toISOString()
  bindSession(top, sessionId, loop.id)
  const journal = persist(loop)
  return { loop, text: brief({ ...loop, journal }) }
}

/** The session's loop with its journal, for status and the report. */
/**
 * Hands an active loop to a new session, for the fresh-session mode: the counters stay, only the
 * session it answers to changes. Returns the brief for that session.
 */
export function handOver({ cwd, id, sessionId }) {
  const top = toplevel(cwd)
  const loop = openLoop(top, id)
  if (!loop) throw new Error(`no loop ${id}`)
  if (loop.state.status !== 'active') throw new Error(`loop ${id} is ${loop.state.status}`)
  if (loop.state.sessionId) unbindSession(top, loop.state.sessionId)
  loop.state.sessionId = sessionId
  bindSession(top, sessionId, loop.id)
  const journal = persist(loop)
  return { loop, text: brief({ ...loop, journal }) }
}

export function status({ cwd, sessionId }) {
  const loop = loopForSession(cwd, sessionId)
  if (!loop) return null
  return { ...loop, journal: readJournal(loop.paths.journal) }
}

export const definitionPath = (top) => join(top, CONFIG_FILE)
