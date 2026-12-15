#!/usr/bin/env node
// dispatch's command, for the skills and for a person. `dispatch help` lists the commands.
import { cmdConfig } from '../lib/cli/config.mjs'
import { contextOf, parseArgs } from '../lib/cli/context.mjs'
import { cmdFind, cmdIndex, cmdLive, cmdShow } from '../lib/cli/look.mjs'
import { cmdAdd, cmdDone, cmdDrop, cmdMax, cmdNext, cmdQueue, cmdStart } from '../lib/cli/tasks.mjs'
import { cmdWake } from '../lib/cli/wake.mjs'

const HELP = `dispatch: find the agent that already did this work, wake it, and keep a queue by priority.

  index                         bring the index and the catalog of cards up to date
  find <task> [--files a,b]     the transcripts that did work like it, best first, with reasons
  show <id>                     one transcript's card, and where it stands from here
  live                          running sessions, and this session's subagents at work or idle
  wake <id> [--force]           adopt a past subagent or session into this session to message it
  wake <id> --bg "<task>"       or let a past session go on by itself in the background
  add <task> [-p P0-P3] [--files a,b] [--to <id>]   queue a task (P2 when none is given)
  queue | next                  the open tasks and what goes now, what waits and why
  start <task> <agent>          the task is with that agent now
  done <task> | drop <task>     close it
  max <n> | max default         this session's own limit of agents at work, or back to the setting
  config                        the settings in effect and where each came from

Options: --data <dir> (the plugin's data folder), --session <id> (this session; Claude Code sets
CLAUDE_CODE_SESSION_ID), --days <n> (how far back to look; the days setting, 30 unless changed;
0 for all), --json (find).

Settings (/config, or claude plugin configure dispatch@localix-lab): max_agents, route_agents,
limit_agents, track_agents, restore_queue, days. \`dispatch config\` shows them.`

const COMMANDS = {
  index: cmdIndex,
  find: cmdFind,
  show: cmdShow,
  live: cmdLive,
  wake: cmdWake,
  add: cmdAdd,
  queue: cmdQueue,
  next: cmdNext,
  start: cmdStart,
  done: cmdDone,
  drop: cmdDrop,
  max: cmdMax,
  config: cmdConfig,
}

// Options may come before the command (`--data <dir> find …`), as the hooks write it.
const opts = parseArgs(process.argv.slice(2))
const name = opts._.shift()
const command = COMMANDS[name]
if (!command && name && name !== 'help' && name !== '--help') {
  console.error(`dispatch: no command "${name}". Commands: ${Object.keys(COMMANDS).join(', ')}; \`dispatch help\` says what each does.`)
  process.exit(2)
}
if (!command) {
  console.log(HELP)
  process.exit(0)
}
try {
  command(contextOf(opts), opts, (line) => console.log(line))
} catch (e) {
  console.error(`dispatch ${name}: ${e.message}`)
  process.exit(1)
}
