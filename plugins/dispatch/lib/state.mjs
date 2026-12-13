// One session's dispatch state in <data>/sessions/<session>/state.json: the queue, the workers the
// hooks saw start and stop, the transcripts adopted into this session. The hooks and the commands
// write it from separate processes, so every change runs under a lock and lands by rename.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { entries, sessionDir, statOf } from './paths.mjs'

const LOCK_WAIT = 5000 // ms a writer waits for the lock
const LOCK_STALE = 30000 // ms after which a lock left by a killed process is taken over

// `max` 0: the session follows the max_agents setting; `dispatch max <n>` sets its own.
export const emptyState = () => ({ max: 0, seq: 0, tasks: [], workers: {}, adopted: {}, passed: [] })

/** How long a session's queue is kept after its last change, whatever the search's period. */
export const RETENTION_DAYS = 60

/** Removes the state of sessions not written to since `since` (ms): the hooks make one per session. */
export function pruneSessions(data, since = Date.now() - RETENTION_DAYS * 864e5) {
  const root = join(data, 'sessions')
  for (const name of entries(root)) {
    const st = statOf(join(root, name, 'state.json'))
    // A folder without state yet is being made by a writer right now: it stays.
    if (st && st.mtimeMs < since) rmSync(join(root, name), { recursive: true, force: true })
  }
}

/** Whether this session has any dispatch state yet. */
export const hasState = (data, sid) => existsSync(join(sessionDir(data, sid), 'state.json'))

export function readState(data, sid) {
  try {
    return { ...emptyState(), ...JSON.parse(readFileSync(join(sessionDir(data, sid), 'state.json'), 'utf8')) }
  } catch {
    return emptyState()
  }
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// A lock left by a killed process: moved aside by rename, which only one waiter wins, so two
// waiters that both find it stale do not both go on; the loser retries.
function takeOver(path) {
  const aside = `${path}.stale.${process.pid}.${Date.now()}`
  try {
    renameSync(path, aside)
  } catch {
    return
  }
  rmSync(aside, { recursive: true, force: true })
}

function lock(dir) {
  const path = join(dir, 'lock')
  const until = Date.now() + LOCK_WAIT
  for (;;) {
    try {
      mkdirSync(path)
      return () => rmdirSync(path)
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      const age = Date.now() - (statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? Date.now())
      if (age > LOCK_STALE) takeOver(path)
      else if (Date.now() > until) throw new Error(`dispatch: ${path} is held; another dispatch command is writing`)
      else pause(25)
    }
  }
}

/** Runs `change(state)` under the session's lock and saves the result; returns what `change` returned. */
export function updateState(data, sid, change) {
  const dir = sessionDir(data, sid)
  mkdirSync(dir, { recursive: true })
  const unlock = lock(dir)
  try {
    const state = readState(data, sid)
    const out = change(state)
    const tmp = join(dir, `state.${process.pid}.tmp`)
    writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`)
    renameSync(tmp, join(dir, 'state.json'))
    return out
  } finally {
    unlock()
  }
}

/**
 * The workers at work now. The hooks' record says who started and has not stopped; where this
 * session's subagents are known (`subs`, from their meta files), it is checked against them, so a
 * worker whose stop never came (a crash, a kill) is not busy for good:
 * - a recorded worker is busy while its meta file exists and does not say finished, or says so
 *   from before the worker last started;
 * - a subagent the hooks never saw (started before dispatch was installed) is busy while its meta
 *   file does not say finished.
 */
export function busyOf(state, subs = null) {
  const busy = new Set()
  const meta = subs ? new Map(subs.map((s) => [s.id, s])) : null
  for (const [id, w] of Object.entries(state?.workers || {})) {
    if (!w.busy) continue
    const m = meta?.get(id)
    if (!meta || (m && (!m.finished || w.since > m.mtime))) busy.add(id)
  }
  for (const s of subs || []) if (!state?.workers?.[s.id] && !s.finished) busy.add(s.id)
  return busy
}
