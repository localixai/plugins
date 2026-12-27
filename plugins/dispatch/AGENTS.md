# AGENTS.md: dispatch

A Claude Code plugin that turns the main session into a dispatcher. It finds the subagent or past
session that already did a piece of work, wakes it with its memory intact, and hands it the task.
Tasks wait in a queue by priority, with a limit on how many agents work at once. Read `README.md`
for what it does; this file is how it is built and the rules for changing it.

## How waking works

These facts were checked on Claude Code 2.1.346, and the whole chain again on 2.1.347
(`bench/live.mjs`). The code stands on them:

- SendMessage resumes a subagent from a transcript in the session's own
  `<session>/subagents/agent-<id>.jsonl`. An id from another session fails with "No transcript
  found".
- A copy of a subagent's transcript and `.meta.json` in this session's folder resumes there with
  the subagent's context. The original does not change, and the copy is what grows.
- A main session's conversation rows (`user`, `assistant`, `system`, `attachment`), marked
  `isSidechain: true` under a new `agentId`, resume the same way as a subagent.
- `claude --bg --resume <id> --fork-session "<task>"` lets a copy of a past session go on in the
  background under a new id, with its memory. The original transcript's hash does not change.
  `claude agents --json` lists the running sessions with `status`, in about 60 ms.
- A meta file's `finished: true` means the subagent is not running. A resumed subagent's meta file
  loses it while it works.
- The Bash tool's environment has `CLAUDE_CODE_SESSION_ID`. `${CLAUDE_PLUGIN_DATA}` and
  `${CLAUDE_SESSION_ID}` resolve in a skill's body, but not in Bash.
- The plugin's `bin/` is on the Bash tool's PATH, not on the hooks'. So the hook's stop tells the
  model to run `dispatch …`, with `--data` only when the plugin's folder is not the marketplace
  install's (a `--plugin-dir` session gets `dispatch-inline`).
- A PreToolUse deny reaches the model as `PreToolUse:Agent hook error: <reason>`. The reason says
  the hold is on purpose, names the best agent first with the exact command, and keeps "repeat the
  call" for when the cards show other work: an earlier text that listed the ways evenly let a small
  model take the repeat.
- A resumed session runs in a new process. Its subagents from before are gone, and one killed with
  the process never gets `finished: true` in its meta file.

## Layout

| Path | What it is |
| --- | --- |
| `lib/transcript.mjs` | Reading a transcript a line at a time from a byte offset; rows to skip are told by their first bytes and never decoded |
| `lib/digest.mjs` | A transcript's digest, one row at a time: titles, tasks, files, steps, report, context. Pure |
| `lib/shell.mjs` | The files a shell command writes (redirections, `tee`, `cp`/`mv` to a file, `sed -i`), so a file written from Bash counts as a write. Pure |
| `lib/index.mjs` | `<data>/index.json`: a digest per transcript and the offset it was read to; reads only what was appended, and writes the file only when that pays (a transcript came or went, or 8 MB were read) |
| `lib/card.mjs` | The catalog `<data>/catalog/`: a short Markdown card per transcript, for the agent's own Grep and Read |
| `lib/rank.mjs` | The scored shortlist (BM25 over the digest, files, folder, freshness, context size) with reasons. Pure |
| `lib/queue.mjs` | `plan()`: what goes now and what waits, and why. Pure |
| `lib/settings.mjs` | The `userConfig` options: from the hook's environment, else the user's settings file, else defaults |
| `lib/state.mjs` | `<data>/sessions/<id>/state.json`: the queue, the workers, the adoptions, written under a lock |
| `lib/live.mjs` | Running sessions (`claude agents --json`) and this session's subagents |
| `lib/adopt.mjs` | Copying a past subagent or a past main session into this session's subagents |
| `lib/autoroute.mjs` | Before a new subagent starts: stop the call and point at a warm agent, or at the queue at the limit. Pure |
| `lib/hooks.mjs` | What each hook does: PreToolUse on Agent, SubagentStart, SubagentStop, SessionStart (`compact\|resume`) |
| `lib/cli/` | The commands: `look.mjs` (index, find, show, live), `wake.mjs`, `tasks.mjs` (the queue), `config.mjs` |
| `scripts/dispatch.mjs` | The command line the skills and the hook's messages run |
| `bin/dispatch` | The same command on the PATH of Claude's shell while the plugin is enabled (a shell script, so any Node 20 runs it) |
| `scripts/hook.mjs` | The hooks' entry: reads the event, prints what `lib/hooks.mjs` says, swallows failures |
| `skills/route/`, `skills/queue/` | `/dispatch:route` (search, choose, wake, queue) and `/dispatch:queue` |
| `docs/` | The docs, a page a file; the hub's site draws them on localix.ai/plugins/docs/dispatch |
| `assets/` | The logo and the README's picture |
| `test/` | `node --test`, on throwaway configuration folders (`test/helpers.mjs`) |
| `bench/` | The search measured on a real past session: `replay.mjs` (the ranked search and the hook), `organic.mjs` (a model with Grep and Read on the cards), `history.mjs` (the session as of each moment), `holds.mjs` (how often the hook names the right agent, over many sessions); `live.mjs`, the whole chain in real sessions; `value.mjs`, what waking is worth against a fresh agent. Results in `bench/RESULTS.md` |

## Rules

- **D1 Transcripts are read, never written.** dispatch never changes a transcript of Claude Code's
  own, and never starts anything that would.
  - Waking a past agent writes a new file in this session's subagents folder.
  - `wake --bg` resumes with `--fork-session`.
  - The original stays exactly as it was; a test hashes the source before and after.
- **D2 Search is the agent's.** The plugin's job is to make the transcripts searchable (the
  catalog) and to say what is live. Choosing whom to wake is the model's, with Grep and Read on the
  cards; `find` is a second opinion. No embeddings, no model call inside the plugin.
- **D3 When is the plan's.** The order, the limit and the waiting come from `queue.plan()` alone,
  so a dispatcher after a compaction decides as before. The rules:
  - the highest priority goes first, then the oldest;
  - at most `max` workers at once;
  - files a running task holds never go to a second worker;
  - a task waits for its busy warm worker, except a P0, which goes to a fresh worker when there is
    room;
  - one task per worker.

  A change to these rules changes the property test with them.
- **D4 Routing happens without being asked, and says only what helps.** Before the main session
  starts a subagent (PreToolUse on Agent), the hook ranks the catalog against the brief.
  - When a warm agent of the same type did this work, it stops the call once and names that agent,
    its card and how to wake it. "Did this work" is one of the first two with the brief's rare words
    in its own tasks or a rare file the brief names, or an agent far ahead of every other of its kind
    whose title shares two words with the call's. Far ahead alone is not enough: where one agent
    worked in a folder, it is far ahead for any task there. Such an agent is offered once a session.
  - Never one that worked in another folder the task does not name: it knows another copy of the
    code, and a model pointed at it stopped to ask the person instead of going on.
  - Where the person set a limit (`limit_agents`, off by default, or `dispatch max <n>` for the
    session) and that many agents are at work, it stops the call and points at the queue. A search
    or a review at work takes no place. A call let through takes its place at once (`starting` in
    the session's state), not when its agent starts: two can be made in one message.
  - The same call is never stopped twice for one reason, so the model keeps the choice (D2). One
    repeated after an agent was named can still meet the limit; one repeated after the queue starts.
  - It never stops a subagent's own calls, a fork, or a search, plan, review or check agent: those
    start fresh on purpose.
  - Every other hook prints nothing unless there is something to say.
  - The hook reads at most 200 MB before a call. The first index, or a bigger catch-up, is built
    in the background, one build at a time, and calls pass until it is ready.
  - A worker whose stop never came does not count as busy: the hooks' record is checked against
    the subagents' meta files, and nothing that started before the session's last resume counts.
- **D5 Hooks fail open.** A hook that fails swallows the error and exits 0. A queue one event
  behind is better than a session that stops.
- **D6 No timers, no polling.** State changes on an event (a hook, a command) or not at all.
  Freshness comes from reading what was appended when a command runs.
- **D7 Text the model reads stays short.** Each line of a command's output is about one thing. The
  SessionStart brief is under 4,000 characters, a stop names at most three agents. A card holds no
  tool output.

Shared conventions of the workspace hold too: no source file over 300 lines of working code,
English in code and docs, comments that say what and why.

## Settings

`.claude-plugin/plugin.json` declares six `userConfig` options (`docs/settings.md` says what each does). A hook gets them
as `CLAUDE_PLUGIN_OPTION_<KEY>` when Claude Code passes them. Claude Code 2.1.346 did not pass a
default with `--plugin-dir`. A command the model runs gets no such variable. So `lib/settings.mjs`
falls back to `pluginConfigs["dispatch@<marketplace>"].options` in `<config>/settings.json`, where
Claude Code saves them, and then to the defaults. A new option goes into all three: the manifest,
`OPTIONS` and the table in `docs/settings.md`.

## Checks

```
npm test && npm run validate
```

A defect gets a test first: reproduce it with the transcripts `test/helpers.mjs` writes, see it fail,
then fix it.

A change to the digest, the ranking or the hook's notion of "warm" is measured before and after
with `node bench/replay.mjs <session id> --summary` on a session that dispatched work and with
`node bench/holds.mjs --sessions 5` on several (see `bench/RESULTS.md`), and a change to the cards or
the skill with `bench/organic.mjs`. A change to
what the hooks print, the skills or the commands they name runs `node bench/live.mjs` (real
sessions on Haiku, about $0.20). A change to how the index is read keeps every digest the same: build
one with the old code and one with the new on the same transcripts and compare.

After a change to the digest's shape, raise `VERSION` in `lib/index.mjs` so every index is
rebuilt. To try a change on real sessions without installing it:
`node scripts/dispatch.mjs find "<task>" --data /tmp/dispatch-data` (the first run reads the last
30 days of transcripts; later runs read only what was appended).
