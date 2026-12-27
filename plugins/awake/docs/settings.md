# Settings

awake needs no setup. Two settings are in Claude Code's `/config`, the rest are environment variables.

## In Claude Code

| Setting | Default | |
| --- | --- | --- |
| Minutes awake after the last activity | 15 | 1 to 1440 |
| Keep the display on too | off | off, the display sleeps and locks as your system is set |

A change applies from the next hold.

## Variables

Set them in your shell or under `env` in Claude Code's `settings.json`. They stand over `/config`.

| Variable | Default | |
| --- | --- | --- |
| `AWAKE_SECONDS` | `900` | how long the computer stays awake after the last activity |
| `AWAKE_DISPLAY` | off | `on` keeps the display on too |
| `AWAKE` | on | `off` turns the plugin off |
| `AWAKE_CAFFEINATE_FLAGS` | `-ims` | macOS: what `caffeinate` holds |
| `AWAKE_INHIBIT_WHAT` | `sleep` | Linux: what `systemd-inhibit` holds |
| `AWAKE_DIR` | `localix-awake-<user>` in `$XDG_RUNTIME_DIR` or the temp folder | the shared state and `awake.log` |

## How it holds

One small process per user, the keeper, holds the computer awake while it runs:

| System | Hold |
| --- | --- |
| macOS | `caffeinate -ims -w <keeper>` |
| Linux | `systemd-inhibit --what=sleep`, around a wait for the keeper |

All your agents share it, so ten sessions in three clients start one background process. The keeper
sleeps on one timer until 15 minutes after the last activity. When it wakes, it checks the time
again. If the agent did something meanwhile, or still waits on work in the background, it sleeps on;
if not, it exits and the hold ends with it. A killed keeper takes its hold along, and the next tool call starts a new one.
