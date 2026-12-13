# Security

dispatch runs inside a person's Claude Code session. It reads Claude Code's transcripts under
`~/.claude/projects`. It writes its index, its cards and each session's queue to its own data
folder. When it wakes a past agent, it writes a copy of that agent's transcript into the current
session's subagents folder. It never changes a transcript, makes no network call and runs no model.
`wake --bg` starts `claude --bg --resume` for a past session, in that session's own folder and
permission settings.

The cards and the copies hold what the transcripts hold, including anything a person pasted into
a session. They stay in the same user's folders as the transcripts themselves. A way for dispatch
to write outside those folders, or to change a transcript, is a security problem.

## Reporting a problem

Report it privately, not in an issue:
[open a security advisory](https://github.com/localixai/plugins/security/advisories/new).
Say what you ran, on which version, and what happened. The latest release is the one that gets the
fix.
