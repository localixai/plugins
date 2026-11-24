# Security

localix-loop runs inside a person's Claude Code session. Its hooks run the scorekeeper and the
hidden checks the person defined, read and write the working tree only to snapshot and restore it,
and keep their state under the repository's git folder (`.git/localix-loop/`). It makes no network
call, never commits, never pushes, and never touches the person's index.

The guard refuses an agent's edits to protected paths, its git commands that would take over the
history, and its reads of the hidden checks. It fails open by design (rule L2 in `AGENTS.md`): the
judge rolls back any protected change anyway. A way for the agent to change a verdict, the score,
or what is protected, past both, is a security problem.

## Reporting a problem

Report it privately, not in an issue:
[open a security advisory](https://github.com/localixai/localix-loop/security/advisories/new).
Say what you ran, on which version, and what the agent was able to do that the loop should have
stopped. The latest release is the one that gets the fix.
