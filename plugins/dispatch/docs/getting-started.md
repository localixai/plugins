# Getting started

dispatch sends each task to the agent that already did the work. Before Claude starts a fresh
subagent, it finds the subagent or past session that knows the files and the goal, wakes it with
its memory, and hands it the task. Tasks it cannot start yet wait in a queue by priority.

## Install

In Claude Code:

```bash
claude plugin install dispatch --marketplace localixai/plugins
```

Before Claude Code 2.1.292 that takes two commands: `claude plugin marketplace add localixai/plugins`,
then `claude plugin install dispatch@localix-lab`.

Restart Claude Code. It runs on macOS and Linux and needs `node` 20 or later on the `PATH` the
agent's hooks see. The first time Claude starts a subagent, dispatch builds its catalog in the
background: a few seconds for a month of heavy use (7 GB of transcripts read in about 5 s).
Routing starts once it is ready.

## What happens when Claude starts a subagent

1. A hook reads the subagent's brief and checks the catalog for an agent of the same kind that
   worked in this folder and whose own tasks were this work, or that wrote a file the brief names.
2. When it finds one, it holds the call once and tells Claude who it is, what it did and the
   command that wakes it. `dispatch show <id>` prints that agent's card.
3. Claude wakes that agent and sends it the task with what changed since its last work. An agent of
   this session gets it by SendMessage. A past one is first copied into this session with
   `dispatch wake <id>`, and its original transcript is never changed. `wake` also names the files
   the agent worked with that changed or went away since, so it reads them again first.
4. When none of them fits, Claude repeats the same call and a fresh agent starts.

Searches, plans, reviews, checks and forks always start fresh, and calls made by a subagent are
left alone.

## The queue

`/dispatch:route` puts tasks in a queue, and as many go at once as the `max_agents` setting allows, 2
unless you change it (see [Settings](settings.md)). Outside the queue Claude Code starts as many
subagents as it likes; with `limit_agents` on, one over the limit is sent to the queue. Claude
runs the queue's commands in its shell, where the plugin puts `dispatch`; in Claude Code you can
run one yourself with `!`, as in `!dispatch next`:

```bash
dispatch add "Fix the crash when a folder is removed" -p P0
dispatch next
```

P0 goes first, then P1, P2 and P3, the oldest first within each. A task meant for an agent that is
busy waits for that agent, unless it is a P0. A queued task never goes to a second agent while another holds its files. After a
compaction or a resume, Claude gets the open tasks back.

## By hand

`/dispatch:route <task>` runs the whole search and wake for a task you name, for example "carry on
what we did with the drawer". `/dispatch:queue` shows what is at work, what waits and why.
