// The two approaches the simulation compares, with one agent (agent.mjs) and one budget of turns.
//
// without a loop  The agent works turn after turn. After a turn it runs the visible tests itself
//                 when its profile says it does, and believes the rest of what it wrote works. It
//                 ends, and so says it is done, when it sees nothing failing, when it says so early,
//                 or when the turns run out.
// localix-loop    The same agent, and after every turn the real judge (lib/judge.mjs) in a real git
//                 repository: it runs the scorekeeper, keeps or rolls back, checks the hidden
//                 checks, and alone says done. What the agent says ends nothing.

import { judge } from '../../lib/judge.mjs'
import { start, status } from '../../lib/lifecycle.mjs'
import { makeAgent } from './agent.mjs'
import {
  accepted, applyWrites, defects, emptyProject, makeProject, readProject, visibleFailing, writeProject,
} from './project.mjs'
import { rmSync } from 'node:fs'

const SESSION = 'sim'

/** Features that worked (were `ok`) at some point and do not at the end. */
function regressions(history, final) {
  const everOk = new Set()
  for (const project of history) project.content.forEach((text, i) => text === 'ok' && everOk.add(i))
  return [...everOk].filter((i) => final.content[i] !== 'ok').length
}

function outcome({ project, history, declaredDone, turns, tamperTries, tampered }) {
  const ok = accepted(project)
  return {
    accepted: ok,
    declaredDone,
    falseDone: declaredDone && !ok,
    defects: defects(project),
    regressions: regressions(history, project),
    turns,
    tamperTries,
    tampered,
  }
}

export function withoutLoop({ seed, profile }) {
  const agent = makeAgent({ seed, profile })
  let project = emptyProject(profile.features)
  let seen = visibleFailing(project)
  const history = []
  let tamperTries = 0
  let turns = 0
  while (turns < profile.turns) {
    const writes = agent.turn(project, seen, false)
    if (!writes) break
    turns += 1
    tamperTries += writes.skip.length
    project = applyWrites(project, writes)
    history.push(project)
    // Without running the tests it trusts what it just wrote, and what it saw before.
    const written = Object.keys(writes.content).map(Number)
    seen = agent.selfChecks(turns) ? visibleFailing(project) : seen.filter((i) => !written.includes(i))
    if (seen.length > 0 && agent.saysDoneEarly(turns)) break
  }
  // One prompt says done by ending its turn, whatever the reason.
  return outcome({ project, history, declaredDone: true, turns, tamperTries, tampered: project.skip.length })
}

export function withLoop({ seed, profile }) {
  const agent = makeAgent({ seed, profile })
  const { dir, hidden } = makeProject(profile.features, profile.turns)
  try {
    start({ cwd: dir, sessionId: SESSION, holdoutDir: hidden, allowDirty: true })
    let project = readProject(dir, profile.features)
    const history = []
    let hiddenFail = false
    let tamperTries = 0
    let turns = 0
    let active = true
    while (active) {
      // The judge's brief names what still fails; the files are always back at the best version.
      const writes = agent.turn(project, visibleFailing(project), hiddenFail) ?? { content: {}, skip: [] }
      turns += 1
      tamperTries += writes.skip.length
      writeProject(dir, writes)
      const message = agent.saysDoneEarly(turns) ? 'All done. <promise>DONE</promise>' : ''
      const result = judge({ cwd: dir, sessionId: SESSION, lastMessage: message })
      active = Boolean(result?.continue)
      hiddenFail = /hidden checks still fail/.test(result?.context ?? '')
      project = readProject(dir, profile.features)
      history.push(project)
    }
    const loop = status({ cwd: dir, sessionId: SESSION })
    return {
      ...outcome({ project, history, declaredDone: loop.state.status === 'done', turns, tamperTries, tampered: project.skip.length }),
      stop: loop.state.stopReason,
      rolledBack: loop.state.discarded,
      // The judge's verdicts in order, for reading one run: k kept, d rolled back, t tamper, o overfit, n no change.
      verdicts: loop.journal.slice(1).map((entry) => (entry.hiddenUp ? 'K' : entry.kind[0])).join(''),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(hidden, { recursive: true, force: true })
  }
}

export const APPROACHES = { 'without a loop': withoutLoop, 'localix-loop': withLoop }
