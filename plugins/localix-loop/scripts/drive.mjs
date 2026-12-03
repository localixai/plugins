#!/usr/bin/env node
// The fresh-session mode: every turn of the loop in a new Claude Code session.
//
//   node <plugin>/scripts/drive.mjs [--config <file>] [--holdout <dir>] [--allow-dirty] [-- <claude flags>]
//
// Run from the repository, outside Claude Code (a terminal, cron, CI). It starts the loop, then for
// each turn starts `claude -p` with the loop's brief in a new session that has this plugin loaded.
// The Stop hook judges the turn as always; in this mode it lets the session end, and the next turn
// starts with nothing in its context but the brief and the notes. A long run never fills or
// compacts one context. Flags after `--` go to every `claude` (a model, permissions, a turn cap).
//
// Prints each session's stream-json lines as they come, then one line of its own,
// `{"type":"result","subtype":"localix-loop-drive",...}`, with the cost and turns of all sessions.

import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { judge } from '../lib/judge.mjs'
import { handOver, start, status } from '../lib/lifecycle.mjs'

const ROOT = join(import.meta.dirname, '..')
const SESSION_LIMIT_MS = 60 * 60 * 1000

function parse(argv) {
  const split = argv.indexOf('--')
  const own = split === -1 ? argv : argv.slice(0, split)
  const flags = {}
  for (let i = 0; i < own.length; i++) {
    if (!own[i].startsWith('--')) continue
    const key = own[i].slice(2)
    const value = own[i + 1]
    if (value === undefined || value.startsWith('--')) flags[key] = true
    else {
      flags[key] = value
      i++
    }
  }
  return { flags, claude: split === -1 ? [] : argv.slice(split + 1) }
}

function lastText(stdout) {
  const lines = stdout.split('\n').filter(Boolean)
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const message = JSON.parse(lines[i])
      if (message.type === 'result' && typeof message.result === 'string') return message.result
    } catch {}
  }
  return ''
}

const { flags, claude } = parse(process.argv.slice(2))
const cwd = process.cwd()
let sessionId = randomUUID()
let { loop, text } = start({
  cwd,
  sessionId,
  configPath: typeof flags.config === 'string' ? flags.config : undefined,
  holdoutDir: typeof flags.holdout === 'string' ? flags.holdout : undefined,
  allowDirty: flags['allow-dirty'] === true,
  fresh: true,
})
const totals = { cost: 0, turns: 0, sessions: 0 }

while (status({ cwd, sessionId })?.state.status === 'active') {
  const before = status({ cwd, sessionId }).state.iteration
  const run = spawnSync('claude', ['-p', text, '--session-id', sessionId, '--plugin-dir', ROOT, ...claude], {
    cwd,
    encoding: 'utf8',
    timeout: SESSION_LIMIT_MS,
    maxBuffer: 512 * 1024 * 1024,
  })
  const stdout = run.stdout ?? ''
  process.stdout.write(stdout.endsWith('\n') || stdout === '' ? stdout : `${stdout}\n`)
  totals.sessions += 1
  for (const line of stdout.split('\n')) {
    try {
      const message = JSON.parse(line)
      if (message.type === 'result') {
        totals.cost += message.total_cost_usd ?? 0
        totals.turns += message.num_turns ?? 0
      }
    } catch {}
  }
  const after = status({ cwd, sessionId })
  // A session that ended without its Stop hook judging (a crash, a turn cap, a timeout) is judged
  // here, so the loop never stands still on an unjudged turn.
  if (after?.state.status === 'active' && after.state.iteration === before) judge({ cwd, sessionId, lastMessage: lastText(stdout) })
  if (status({ cwd, sessionId })?.state.status !== 'active') break
  const next = randomUUID()
  ;({ loop, text } = handOver({ cwd, id: loop.id, sessionId: next }))
  sessionId = next
}

const end = status({ cwd, sessionId })
process.stdout.write(
  `${JSON.stringify({
    type: 'result',
    subtype: 'localix-loop-drive',
    loop: loop.id,
    status: end?.state.status,
    stopReason: end?.state.stopReason,
    total_cost_usd: totals.cost,
    num_turns: totals.turns,
    sessions: totals.sessions,
  })}\n`,
)
