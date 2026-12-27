// Running one command, with its time, its peak memory and its processor time.

import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

const TAIL = 2000

// The system's own `time` knows what it ran took: the peak memory (bytes on a Mac, kilobytes on Linux) and the
// seconds of all processors together, in hundredths. Under one of those it says 0: half of one stands for it.
const TIME = '/usr/bin/time'
const spent = (user, sys) => Math.max(5, (Number(user) + Number(sys)) * 1000)
const METER = {
  darwin: { flags: ['-l'], read: (text) => ({ memory: Number(/^\s*(\d+)\s+maximum resident set size/m.exec(text)?.[1]), cpu: spent(...(/([\d.]+) user\s+([\d.]+) sys/.exec(text)?.slice(1) ?? [])) }) },
  linux: { flags: ['-f', '%M %U %S'], read: (text) => { const [peak, user, sys] = text.trim().split('\n').at(-1).split(' '); return { memory: Number(peak) * 1024, cpu: spent(user, sys) } } },
}
/** Whether memory and processor time can be measured here. */
export const metered = existsSync(TIME)

/**
 * Runs a shell command with its output in files (a pipe would time our reading too). Whatever it
 * leaves running is killed. `pid` is a file that names the command's process group while it runs, for
 * whoever comes after a judge that was killed. Returns `{ ok, ms, memory, cpu, stdout, stderr, why, tail }`;
 * `stdout` and `stderr` are paths. The memory is that of the biggest process the command started, `cpu` the
 * milliseconds of all of them; both only with `costs`, since the system's `time` adds a millisecond or two of
 * its own to every run.
 */
export function run(command, { cwd, env, timeoutSec, dir, pid, costs = false }) {
  if (costs && !metered) throw new Error('measuring memory or cpu needs /usr/bin/time (on Debian and Ubuntu: apt install time)')
  killOrphans(pid)
  mkdirSync(dir, { recursive: true })
  const [stdout, stderr, peak] = ['stdout', 'stderr', 'peak'].map((name) => join(dir, name))
  const out = openSync(stdout, 'w')
  const err = openSync(stderr, 'w')
  // The shell writes the number of its group, which is its own, or that of `time` above it.
  const shell = ['/bin/sh', '-c', `echo ${costs ? '$PPID' : '$$'} > "$0"; rethink=$1; shift; eval "$rethink"`, pid, command]
  const [file, ...args] = costs ? [TIME, ...METER[process.platform].flags, '-o', peak, ...shell] : shell
  let done
  let ms
  try {
    const started = process.hrtime.bigint()
    done = spawnSync(file, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', out, err],
      detached: true, // a group of its own, so that all of it can be stopped
      timeout: Math.round(timeoutSec * 1000),
      killSignal: 'SIGKILL',
    })
    ms = Number(process.hrtime.bigint() - started) / 1e6
  } finally {
    closeSync(out)
    closeSync(err)
  }
  if (done.pid) killGroup(done.pid)
  rmSync(pid, { force: true })
  const why = failure(done, timeoutSec)
  return {
    ok: why === undefined,
    ms,
    ...(costs && why === undefined && METER[process.platform].read(readFileSync(peak, 'utf8'))),
    stdout,
    stderr,
    why,
    tail: why === undefined ? '' : tail(stderr) || tail(stdout),
  }
}

function failure(done, timeoutSec) {
  if (done.error?.code === 'ETIMEDOUT') return `took more than ${timeoutSec} s`
  if (done.error) return done.error.message
  return done.status === 0 ? undefined : `exit ${done.status ?? done.signal}`
}

function killGroup(group) {
  try {
    process.kill(-group, 'SIGKILL')
  } catch {
    // the group is gone already: nothing was left running
  }
}

const tail = (path) => readFileSync(path, 'utf8').trimEnd().slice(-TAIL)

/**
 * Stops what a judge that was killed left running: it would be measured along with the next version.
 * Numbers of processes are used again, so a group counts as ours only when one of its processes
 * started in the seconds when its number was written.
 */
function killOrphans(pid) {
  if (!existsSync(pid)) return
  const group = readFileSync(pid, 'utf8').trim()
  const written = statSync(pid).mtimeMs
  const { stdout } = spawnSync('ps', ['-axo', 'pgid=,lstart='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } })
  const ours = (stdout ?? '').split('\n').some((line) => {
    const [, number, started] = /^\s*(\d+)\s+(.+)$/.exec(line) ?? []
    return number === group && Math.abs(Date.parse(started) - written) < 3000
  })
  if (ours) killGroup(Number(group))
  rmSync(pid, { force: true })
}

/** An empty folder at `path`. */
export function fresh(path) {
  rmSync(path, { recursive: true, force: true })
  mkdirSync(path, { recursive: true })
  return path
}
