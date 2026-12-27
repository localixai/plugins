// A lock between processes, held by the kernel on an open file. Whoever waits is woken when it is
// free, and the lock of a process that dies goes with it.

import { spawnSync } from 'node:child_process'
import { closeSync, ftruncateSync, openSync, readFileSync, writeSync } from 'node:fs'

// Node cannot lock a file, but the system's tools can lock one they are handed as number 3. The lock is
// on the open file, which stays ours when the tool has ended. `ask` answers `busy` when it is taken.
const PERL = 'open(my $file, ">&=", 3) or exit 70; flock($file, $ARGV[0]) or exit 75'
const TOOLS = [
  { ask: ['/usr/bin/lockf', '-s', '-t', '0', '3'], wait: ['/usr/bin/lockf', '-s', '3'], busy: 75 },
  { ask: ['flock', '-n', '3'], wait: ['flock', '3'], busy: 1 },
  { ask: ['perl', '-e', PERL, '6'], wait: ['perl', '-e', PERL, '2'], busy: 75 },
]

const call = ([tool, ...args], file) => spawnSync(tool, args, { stdio: ['ignore', 'ignore', 'ignore', file] }).status

/** Runs `work` while holding the lock at `path`; waits for whoever holds it. */
export function alone(path, work) {
  const file = openSync(path, 'a+')
  try {
    take(file, path)
    ftruncateSync(file)
    writeSync(file, String(process.pid)) // for whoever has to wait
    return work()
  } finally {
    closeSync(file)
  }
}

function take(file, path) {
  for (const { ask, wait, busy } of TOOLS) {
    const answer = call(ask, file)
    if (answer === 0) return
    if (answer !== busy) continue // the tool is not here, or cannot do this
    console.error(`rethink-anything: waiting for process ${readFileSync(path, 'utf8')}, which is measuring`)
    if (call(wait, file) === 0) return
  }
  throw new Error('cannot lock a file: neither lockf nor flock nor perl works here')
}
