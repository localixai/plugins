# Changelog

## Unreleased

- **The docs come with the plugin,** in its `docs/` folder, and are on localix.ai/plugins/docs as before. The
  plugin's page is its folder on GitHub: the address in `/plugin` leads there.

## 0.2.0

- **No limit on agents unless you set one.** dispatch held the third subagent of a session and sent
  it to the queue. Claude Code runs many at once and starts the rest itself as others finish, so
  `limit_agents` is off by default now. Turn it on in `/config`, or give one session its own with
  `dispatch max <n>`. The queue still hands out `max_agents` tasks at a time.
- **A search or a review at work takes no place under the limit.** It was never held, and yet it
  counted as an agent at work.
- **A hold comes for a brief with no file and no rare word.** "Give the log command a `--json`
  option" named nothing the hook looked for, and a fresh agent started while the one that wrote the
  command stood first by far. It is named now when it scores two and a half times the next of its
  kind and the two titles share two words, and once a session.
- **The limit holds for agents started together.** Two started in one message both passed a limit of
  one, because the first did not count yet while the second was looked at. A call let through now
  takes its place at once. The limit also holds for a call repeated after an agent was named to it.
- **A hold never points at another folder's agent.** One that worked on another copy of the project
  knows other code; pointed at it, the model stopped and asked the person what to do. `find` still
  lists it. An agent started elsewhere that wrote its files here counts as from here.
- **The hold tells the model to go on by itself**, waking or repeating, and not to stop and ask.
- **What waking is worth is measured** (`bench/value.mjs`): the agent that wrote a command, woken for
  a follow-up on it, cost 45% less than a fresh one and took 56% less time, 3 runs of 3.
- **The hook is measured on 15 sessions**, not one (`bench/holds.mjs`): of 80 calls held, the agent
  named first was the one the person chose in 53%, and one of the named in 63%. It holds 51% of new
  agents, against 60% before.

## 0.1.2

- **Files written from the shell count.** A file an agent wrote with `cat > file`, `>>`, `tee`,
  `cp` or `mv` to a file, or `sed -i` is now its write, as one from Write or Edit was. Before, an
  agent that wrote its code through Bash had no "wrote this file" on its card, so its parent
  session could come first and be woken instead of it; and `wake` could not name such a file as
  changed since. Heredoc bodies, quoted text, `2>`, `/dev/null` and paths with variables are left
  out. The index is rebuilt once (version 10).

## 0.1.1

- **Waking names what changed since.** `dispatch wake` lists the files the agent wrote or read
  whose modification time is later than its last work, and those deleted since (their folder still
  there), up to eight in one line. Claude passes them on, so the woken agent reads them again
  instead of trusting a memory of code that has moved. No git, no network, under a millisecond on
  a month of transcripts.

## 0.1.0

- **First version.** The main session becomes a dispatcher.
  - It finds the subagent or past session that already did a piece of work.
  - It wakes that agent with its memory and hands it the task.
  - Tasks wait in a queue by priority (P0–P3), with as many agents at work as `max_agents` allows
    (2 unless changed).
- **A catalog to search.** A short card per session and per subagent of the last 30 days: tasks,
  last report, files, steps, folder, time and context size. Claude starts from `find`'s scored
  shortlist with reasons, then checks it and searches further with its own Grep and Read.
- **Fast on a long history.** The first index of a month of transcripts (7.3 GB) takes 6 to 7
  seconds; after that only what was appended is read, and the hook decides in 0.22 seconds. Lines
  Claude never needs (tool output, recorded requests) are skipped by their first bytes without
  being decoded.
- **Routing without being asked.** Before the main session starts a subagent, a hook checks the
  catalog against the brief.
  - When an agent of the same type already did this work, it holds the call once, names that
    agent and gives the exact command that wakes it.
  - An agent that worked in this folder comes before one with alike words from another folder, and
    the words of the project's own folder never count as the brief's task words.
  - When the limit of agents is at work, it points the task at the queue.
  - Repeating the same call starts a fresh agent.
  - Searches, plans, reviews, checks, forks and a subagent's own calls are left alone.
- **Waking.**
  - A past subagent or session is copied into the current session and messaged there; the original
    transcript is never changed.
  - A running session is messaged by name.
  - `wake --bg` lets a copy of a past session go on in the background (`--fork-session`).
  - When the running sessions cannot be listed, `wake` will not copy one that was at work in the
    last 15 minutes without `--force`.
  - `dispatch` is on the PATH of Claude's shell while the plugin is enabled.
- **Settings** in `/config` or `claude plugin configure dispatch@localix-lab`: `max_agents`,
  `route_agents`, `limit_agents`, `track_agents`, `restore_queue` and `days`. `dispatch config`
  shows the values in effect, and `dispatch max` gives one session its own limit.
- **Hooks.** SubagentStart and SubagentStop record which subagents are at work and close a task as
  reported. After a compaction or a resume, SessionStart gives the dispatcher its queue back, and a
  subagent killed with the session before a resume never holds a place. None of them prints
  anything unless it has something to say.
- **Checked in real sessions.** `bench/live.mjs` runs the whole chain in Claude Code on Haiku: the
  hold, the wake, the woken agent's memory, the untouched original, the limit and the queue.
