# Changelog

## Unreleased

### Changed

- **The docs come with the plugin,** in its `docs/` folder, and are on localix.ai/plugins/docs as before. The
  plugin's page is its folder on GitHub: the address in `/plugin` leads there.

## 0.4.0

### Changed

- **The display sleeps and locks as your system is set.** awake used to keep it on (`caffeinate
  -dims`), which also kept an unattended computer from locking. Turn on "Keep the display on too" in
  `/config`, or set `AWAKE_DISPLAY=on`, to have it back.
- **No tool call waits for the hook.** It ran before and after every call and took 28 ms each time on
  a Mac; it runs in the background now.

### Added

- **Two settings in Claude Code's `/config`:** the minutes awake after the last activity, and whether
  the display stays on. The `AWAKE_*` variables stand over them.
- **Background work holds the computer on Team and Enterprise logins too.** There Claude Code's own
  guard keeps plugins from hearing the answer that says what still runs; the hook now reads it.
- The README says what Claude Code already does by itself on a Mac, measured, and what is left for
  this plugin.
- **`awake status` ends with one quiet line about buying the lab a coffee.** Not in the hook, which
  still prints nothing, nor in the status line, nor when the hold was refused.

### Fixed

- **It works from a folder behind a link.** With `~/.claude` linked from a dotfiles repository, no
  hold ever started, and nothing said so.
- **The status line no longer promises a hold that is not there.** It counted minutes from the last
  activity alone; work with nothing holding the computer now reads `awake: not held`.
- **A keeper stopped in its first moment gives its place up.** It listened for signals only once its
  hold was granted, so one stopped before that left its process id behind.
- **A refusal that comes late says why.** On a busy machine the system's program could answer after
  the keeper stopped listening, and the log said only that it had ended.

## 0.3.0

- **Work that sends no event keeps the computer awake too,** in Claude Code: a model turn still
  running, a tool call that takes long, and background work the agent waits on after it answered
  (a build started with `run_in_background`, a background subagent, a monitor). While any of these
  lasts, the plugin marks the activity once a minute; when it ends, the hold runs out as before.
  Waiting for a person does not count, and neither do scheduled wakeups.
- **The status line says what the hold waits on:** `awake: waiting: 1 task` while it is held for
  background work, so a server left running in the background is seen.
- The plugin still changes no setting: the mark is one file's time in its own folder, written only
  when the hook has made that folder, with no process started. `AWAKE=off` turns it off too.

## 0.2.0

- **The status line shows how long the computer stays awake** in Claude Code: `awake: 14m` while it
  is held, `awake: not held` when the system refused the hold, and nothing once no agent has worked
  for the window. It reads two files' times when the label would change (the next minute down, the
  end of the hold), at least every 30 seconds, and a second after each prompt; it starts no
  process. `AWAKE=off` hides it too.

## 0.1.0

- **The computer stays awake while an agent works.** Every prompt, tool call, subagent, compaction
  and answer marks the activity. One keeper process per user holds the computer awake
  (`caffeinate -dims` on macOS, `systemd-inhibit` on Linux) and ends 15 minutes after the last
  activity, taking the hold with it. `AWAKE_SECONDS` sets the window, `AWAKE=off` turns it off.
- **One hold for every agent.** Sessions, clients and parallel tool calls share the one keeper. The
  hook is a short shell script: it marks the activity and starts a keeper only when none runs.
- **Claude Code and the Agent Plugins core.** The plugin carries both manifests and both hook
  files, so the same folder loads in Claude Code and in any client of the core.
- **`awake status`** says whether the computer is held awake and, when it is not, why.
