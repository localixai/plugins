// The keeper: the one process of this user that holds the computer awake. It sleeps on a single
// timer until the last sign of work plus the window, reads the activity's time again, and sleeps
// again (another window while an agent waits on work in the background) or ends; the system's holder (lib/holder.mjs) ends with it. Nothing polls: the keeper
// wakes once per window at most, the hook never waits for it.
//
//   node keeper.mjs launch <dir>   start a keeper in the background unless one runs (the hook)
//   node keeper.mjs run <dir>      be the keeper (started by `launch`)
//   node keeper.mjs status <dir>   whether the computer is held awake, and for how long

import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { holder } from './holder.mjs'
import {
  claim,
  clearFailure,
  fail,
  failure,
  keeper,
  lastActivity,
  log,
  release,
  waiting,
  windowSeconds,
} from './state.mjs'

/** A holder that ends this soon after its start was refused (no permission, no such program). */
const SETTLE_MS = 300
/** Past the end, so that the timer never fires a moment before it. */
const MARGIN_MS = 250

/** Starts the keeper detached from the hook, in its own session, with no stdio shared. */
export async function launch(dir, env = process.env) {
  if (keeper(dir)) return null
  return claim(dir, () => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', dir], {
      detached: true,
      stdio: 'ignore',
      env,
    })
    child.unref()
    return new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('spawn', () => resolve(child.pid))
    })
  })
}

/** Holds the computer awake until the window after the last sign of work has passed. */
export async function run(dir, { env = process.env, platform = process.platform } = {}) {
  const seconds = windowSeconds(env)
  let child
  let done = false
  const stop = () => {
    done = true
    child?.process.kill('SIGTERM')
    release(dir)
  }
  // Before the holder starts: a signal in that first moment gives the place up too, and a holder
  // on its way ends with this process (lib/holder.mjs).
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    process.once(signal, () => {
      stop()
      process.exit(0)
    })
  }
  const argv = holder(platform, process.pid, env)
  if (!argv) {
    fail(dir, `no keep-awake program on ${platform}`)
    release(dir)
    return
  }
  try {
    child = await startHolder(argv, env)
  } catch (error) {
    fail(dir, error.message)
    release(dir)
    return
  }
  clearFailure(dir)

  child.process.once('close', (code, signal) => {
    if (done) return
    fail(dir, ended(argv[0], 'while held', code, signal, child.said()))
    release(dir)
    process.exit(1)
  })

  for (;;) {
    const left = lastActivity(dir) + seconds * 1000 - Date.now()
    if (left > 0) {
      await sleep(left + MARGIN_MS)
      continue
    }
    if (waiting(dir)) {
      await sleep(seconds * 1000)
      continue
    }
    release(dir)
    // A hook that found this keeper alive had touched the activity before it looked, so a sign
    // of work that came before the release shows in this second read.
    if (lastActivity(dir) + seconds * 1000 > Date.now() && (await claim(dir))) continue
    break
  }
  stop()
}

export function status(dir, env = process.env, now = Date.now()) {
  const pid = keeper(dir)
  const left = Math.round((lastActivity(dir) + windowSeconds(env) * 1000 - now) / 1000)
  if (pid && left <= 0 && waiting(dir)) return `Awake: held by keeper ${pid} while an agent waits on work in the background.`
  if (pid) return `Awake: held by keeper ${pid} for another ${Math.max(left, 0)}s, longer if an agent works.`
  const why = failure(dir)
  return why ? `Not held: ${why}` : 'Not held: no agent has worked recently.'
}

/** The lab's support line, the last line of `awake status` once; never in the hook or an error. */
const SUPPORT =
  'awake is free and made by a small lab without investors. If it saves you time, you can buy us a coffee: https://buymeacoffee.com/localix'

/** What `awake status` prints: the status, then the support line unless the hold was refused. */
export function report(dir, env = process.env, now = Date.now()) {
  const text = status(dir, env, now)
  return !keeper(dir) && failure(dir) ? text : `${text}\n${SUPPORT}`
}

/** The holder's end in words, with the first line of what it said, which is the reason when it was refused. */
const ended = (name, when, code, signal, said) => {
  const reason = said.trim().split('\n')[0]
  return `${name} ended ${when} (${signal ?? `exit ${code}`})${reason ? `: ${reason}` : ''}`
}

/** Starts the holder. Resolves to its process and what it has said, once it has not ended at once. */
function startHolder(argv, env) {
  const child = spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'ignore', 'pipe'], env })
  // Read for as long as it runs: on a busy machine a refusal can come after the first moment, and
  // with the pipe closed the holder would die of writing it instead of saying why.
  let said = ''
  child.stderr.setEncoding('utf8').on('data', (text) => (said = (said + text).slice(0, 2000)))
  return new Promise((resolve, reject) => {
    child.once('error', (error) => reject(new Error(`${argv[0]}: ${error.message}`)))
    child.once('spawn', () => {
      const settled = setTimeout(() => {
        child.removeAllListeners('close')
        resolve({ process: child, said: () => said })
      }, SETTLE_MS)
      // `close` comes once its last words are read.
      child.once('close', (code, signal) => {
        clearTimeout(settled)
        reject(new Error(ended(argv[0], 'at once', code, signal, said)))
      })
    })
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Node names this file by its real path and the command line as it was typed: a plugin folder behind
// a link (a `~/.claude` kept among one's dotfiles) differs in the two.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, dir] = process.argv.slice(2)
  if (!dir || !['launch', 'run', 'status'].includes(command)) {
    console.error('usage: keeper.mjs launch|run|status <dir>')
    process.exit(2)
  }
  try {
    if (command === 'launch') await launch(dir)
    else if (command === 'run') await run(dir)
    else console.log(report(dir))
  } catch (error) {
    log(dir, `${command}: ${error?.stack ?? error}`)
    process.exitCode = 1
  }
}
