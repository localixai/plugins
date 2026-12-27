# Security

## Reporting a vulnerability

Please report it privately through
[GitHub's security advisories](https://github.com/localixai/plugins/security/advisories/new),
never in a public issue. Say what an attacker can do and how to reproduce it. You will get an
answer within a week; a fix goes out as a patch release with credit to you, unless you prefer
otherwise.

Only the latest release is supported.

## What awake can reach

awake is a Claude Code plugin, and an Agent Plugins package, that runs as you. It keeps the
computer awake while an agent works. From [`AGENTS.md`](AGENTS.md) and the [README](README.md):

- **Hooks.** Every hook event that means work (a prompt, a tool call and its result, a subagent, a
  compaction, an answer) runs `bin/awake hook`, a POSIX shell script. It reads nothing in the
  event, prints nothing, exits 0 whatever happens and sends nothing back to the agent. Its work is
  to update the time of one file, `activity`, and to start the keeper when none is alive.
- **The keeper.** One Node process per user (`lib/keeper.mjs`), started only by that hook. It
  starts the system's keep-awake program tied to its own process id: `caffeinate -dims -w <keeper>`
  on macOS, `systemd-inhibit --what=idle:sleep` on Linux. The hold ends with the keeper, and the
  system's own sleep settings apply again. awake changes no system setting.
- **The hooks module** (Claude Code only). Once a minute while a turn, a tool call or background
  work lasts, it writes the same `activity` file, starts no process and ends with the session. The
  status line entry reads file times only.
- **Its folder.** The state folder is `localix-awake-<user>` in `$XDG_RUNTIME_DIR` or the temp
  folder, or `AWAKE_DIR`. It holds `activity`, `keeper.pid` and its claim lock, `failed` and
  `awake.log`. awake writes nowhere else.
- **Environment.** `AWAKE`, `AWAKE_SECONDS`, `AWAKE_CAFFEINATE_FLAGS`, `AWAKE_INHIBIT_WHAT` and
  `AWAKE_DIR` change its behaviour; the two flag variables are passed to the keep-awake program
  as they are.
- **Network.** None: nothing in `bin/`, `lib/` or `hooks/` opens a connection.
