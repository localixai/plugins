#!/usr/bin/env node
// The command the plugin's skills run: start, status, stop, resume, list, report.
//
//   loop.mjs start  --session <id> [--config <file>] [--holdout <dir>] [--allow-dirty]
//   loop.mjs status --session <id> [--json]
//   loop.mjs stop   --session <id>
//   loop.mjs resume --session <id> [--id <loop id>] [--more <n>] [--answer <text>]
//   loop.mjs check  --session <id> [--note <text>]   (the agent, instead of the scorekeeper)
//   loop.mjs list
//   loop.mjs hidden --to <dir>                       (the last loop's hidden checks, for the examiner)
//   loop.mjs report --session <id>
//
// Prints text for the agent to read and exits 0 even on a refusal, so a skill that runs it still
// renders and the agent can tell the person what went wrong.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { check } from '../lib/check.mjs'
import { toplevel } from '../lib/git.mjs'
import { exportHoldout } from '../lib/holdout.mjs'
import { resume, start, status, stop } from '../lib/lifecycle.mjs'
import { formatScore } from '../lib/score.mjs'
import { listLoops } from '../lib/state.mjs'
import { entryLine } from '../lib/text.mjs'

function parse(argv) {
  const [command, ...rest] = argv
  const flags = {}
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (!arg.startsWith('--')) continue
    const key = arg.slice(2)
    const value = rest[i + 1]
    if (value === undefined || value.startsWith('--')) flags[key] = true
    else {
      flags[key] = value
      i++
    }
  }
  return { command, flags }
}

function session(flags) {
  const id = flags.session
  // An unsubstituted placeholder means the skill ran outside a session that knows its id.
  return typeof id === 'string' && !id.includes('{') ? id : process.env.CLAUDE_CODE_SESSION_ID
}

function summary(loop) {
  const { state, config } = loop
  const target = config.score.target === undefined ? 'none' : formatScore(config.score.target)
  return [
    `Loop ${loop.id}: ${state.status}${state.stopReason ? ` (${state.stopReason})` : ''}`,
    `Goal: ${config.goal}`,
    `Score: baseline ${formatScore(state.baselineScore, state.scoreMax)} · best ${formatScore(state.bestScore, state.scoreMax)} · target ${target} (${config.score.direction} is better)`,
    `Iterations: ${state.iteration} of ${config.budget.iterations} · kept ${state.kept} · rolled back ${state.discarded}`,
    state.human.length ? `Waiting for a person: ${state.human.map((q) => q.question).join(' | ')}` : undefined,
    `Notes: ${loop.paths.notes}`,
  ]
    .filter(Boolean)
    .join('\n')
}

function run({ command, flags }) {
  const cwd = process.cwd()
  switch (command) {
    case 'start': {
      const { text } = start({
        cwd,
        sessionId: session(flags),
        configPath: typeof flags.config === 'string' ? flags.config : undefined,
        holdoutDir: typeof flags.holdout === 'string' ? flags.holdout : undefined,
        allowDirty: flags['allow-dirty'] === true,
      })
      return `localix-loop started.\n\n${text}`
    }
    case 'status': {
      const loop = status({ cwd, sessionId: session(flags) })
      if (!loop) return 'This session runs no loop. Start one with /localix-loop:start.'
      if (flags.json) return JSON.stringify({ id: loop.id, state: loop.state, config: loop.config }, null, 2)
      const recent = loop.journal.slice(-8).map((entry) => `  ${entryLine(entry)}`)
      return `${summary(loop)}\n\nRecent iterations:\n${recent.join('\n')}`
    }
    case 'stop': {
      const loop = stop({ cwd, sessionId: session(flags) })
      return `${summary(loop)}\n\nThe working tree holds the best version. Review it with \`git diff\` and \`git status\`, then commit it yourself. Report: ${loop.paths.report}`
    }
    case 'resume': {
      const { text } = resume({
        cwd,
        sessionId: session(flags),
        id: typeof flags.id === 'string' ? flags.id : undefined,
        addIterations: Number(flags.more) || 0,
        answer: typeof flags.answer === 'string' ? flags.answer : undefined,
      })
      return `localix-loop resumed.\n\n${text}`
    }
    case 'check':
      return check({ cwd, sessionId: session(flags), note: typeof flags.note === 'string' ? flags.note : undefined })
    case 'list': {
      const top = toplevel(cwd)
      const loops = top ? listLoops(top) : []
      if (loops.length === 0) return 'No loops in this repository.'
      return loops.map((loop) => `${loop.id}  ${loop.state.status}  ${formatScore(loop.state.baselineScore)} → ${formatScore(loop.state.bestScore)}  ${loop.config.goal}`).join('\n')
    }
    case 'hidden': {
      const top = toplevel(cwd)
      if (!top) return 'Not inside a git repository.'
      if (typeof flags.to !== 'string') return 'Usage: loop.mjs hidden --to <dir>'
      const to = resolve(cwd, flags.to)
      const { id, files } = exportHoldout(top, to)
      return `Copied the hidden checks of loop ${id} (${files} files) to ${to}. Do not read them: give the folder to the examiner to bring them up to the new goal, then start with --holdout ${flags.to}.`
    }
    case 'report': {
      const loop = status({ cwd, sessionId: session(flags) })
      if (!loop) return 'This session runs no loop.'
      try {
        return readFileSync(loop.paths.report, 'utf8')
      } catch {
        return `${summary(loop)}\n\n(The report is written when the loop ends.)`
      }
    }
    default:
      return 'Usage: loop.mjs start|status|check|stop|resume|list|report --session <id>, or loop.mjs hidden --to <dir>'
  }
}

try {
  process.stdout.write(`${run(parse(process.argv.slice(2)))}\n`)
} catch (error) {
  process.stdout.write(`localix-loop: ${error.message}\n`)
}
