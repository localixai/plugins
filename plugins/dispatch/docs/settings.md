# Settings

dispatch has six settings. Change them in `/config`, or with
`claude plugin configure dispatch@localix-lab`, then restart Claude Code. `dispatch config` prints
the values in effect and where each came from.

## The settings

| Setting | Default | What it does |
| --- | --- | --- |
| `max_agents` | 2 | How many agents the queue hands work to at once |
| `route_agents` | on | Before a new subagent starts, look for an agent that already did the work |
| `limit_agents` | off | When `max_agents` are at work, stop a new subagent and point Claude at the queue. A search or a review takes no place |
| `track_agents` | on | Record which subagents start and stop, so the queue knows who is busy |
| `restore_queue` | on | After a compaction or a resume, give Claude the session's open tasks |
| `days` | 30 | How far back the catalog reaches |

One session can set its own limit with `dispatch max <n>`, which also turns the limit on for it, and
go back to the settings with `dispatch max default`. With `route_agents` and `limit_agents` both off, nothing stops a subagent
from starting, and the skills and commands still work when called.

## Commands

`dispatch <command>` runs in the shell Claude uses: the plugin puts the command on that `PATH`. In
Claude Code you can run one yourself with `!`, as in `!dispatch config`.

| Command | What it does |
| --- | --- |
| `index` | Brings the catalog up to date |
| `find <task> [--files a,b]` | The best five transcripts for a task, with the reasons |
| `show <id>` | One transcript's card, and whether it is running |
| `live` | Running sessions, and this session's subagents at work or idle |
| `wake <id>` | Copies a past subagent or session into this session so it can be messaged, and names the files it worked with that changed since |
| `wake <id> --bg "<task>"` | Lets a copy of a past session go on in the background instead |
| `add <task> [-p P0-P3] [--files a,b] [--to <id>]` | Queues a task |
| `queue`, `next` | The open tasks; what goes now, what waits and why |
| `start`, `done`, `drop` | Records what happened to a task |
| `max <n>`, `max default` | This session's own limit |
| `config` | The settings in effect |

## Limits

- Waking a past agent reads its whole context again on the first message: a large one costs that
  many tokens once.
- A session's queue is kept 60 days after its last change.
- When `claude agents` cannot be asked, `wake` does not copy a transcript that was at work in the
  last 15 minutes unless you add `--force`: it may still be running, and a copy would split from it.
- Everything stays on your computer. dispatch reads Claude Code's transcripts, writes only to its
  own data folder and the current session's subagents folder, and makes no network calls.
