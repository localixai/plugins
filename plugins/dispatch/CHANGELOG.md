# Changelog

## Unreleased

- **First version.** The main session becomes a dispatcher.
  - It finds the subagent or past session that already did a piece of work.
  - It wakes that agent with its memory and hands it the task.
  - Tasks wait in a queue by priority (P0–P3), with at most two agents at work.
- **A catalog to search.** A short card per session and per subagent of the last 30 days: tasks,
  last report, files, steps, folder, time and context size. Claude searches it with its own Grep
  and Read. `find` gives a scored shortlist with reasons.
- **Waking.**
  - A past subagent or session is copied into the current session and messaged there; the original
    transcript is never changed.
  - A running session is messaged by name.
  - `wake --bg` lets a past session go on in the background.
- **Routing without being asked.** Before the main session starts a subagent, a hook checks the
  catalog against the brief.
  - When an agent of the same type already did this work, it stops the call once and names that
    agent, its card and how to wake it.
  - When the limit of agents is at work, it points the task at the queue.
  - Repeating the same call starts a fresh agent.
  - Searches, plans, reviews, checks, forks and a subagent's own calls are left alone.
- **Settings** in `/config` or `claude plugin configure dispatch@localix-lab`: `max_agents`,
  `route_agents`, `limit_agents`, `track_agents`, `restore_queue` and `days`. `dispatch config`
  shows the values in effect, and `dispatch max` gives one session its own limit.
- **Hooks.** SubagentStart and SubagentStop record which subagents are at work and close a task as
  reported. After a compaction or a resume, SessionStart gives the dispatcher its queue back. None
  of them prints anything unless it has something to say.
