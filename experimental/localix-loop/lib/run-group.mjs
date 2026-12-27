// Runs one shell command in a process group of its own and waits for the command itself, not for
// everything it started. A scorekeeper often starts a server for its tests and leaves it behind;
// that server keeps any pipe open, and a judge reading the pipe would wait for its timeout and
// take a finished score for a hung one. Output goes to a file instead, and whatever the command
// left running is killed once it exits or times out.
//
//   node run-group.mjs <result.json> <output file> <timeout ms> <command>

import { spawn } from 'node:child_process'
import { openSync, writeFileSync } from 'node:fs'

const [resultPath, outputPath, timeoutMs, command] = process.argv.slice(2)
const output = openSync(outputPath, 'w')
const child = spawn('/bin/sh', ['-c', command], { stdio: ['ignore', output, output], detached: true })

let timedOut = false
const killGroup = () => {
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {}
}
const timer = setTimeout(() => {
  timedOut = true
  killGroup()
}, Number(timeoutMs))

child.on('error', (error) => {
  clearTimeout(timer)
  writeFileSync(resultPath, JSON.stringify({ code: 1, timedOut: false, error: error.message }))
  process.exit(0)
})
// 'exit', not 'close': the command is done when its shell is, whoever still holds the output.
child.on('exit', (code, signal) => {
  clearTimeout(timer)
  killGroup()
  writeFileSync(resultPath, JSON.stringify({ code: code ?? (signal ? 128 : 1), timedOut }))
  process.exit(0)
})
