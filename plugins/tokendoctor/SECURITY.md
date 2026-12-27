# Security

tokendoctor reads Claude Code's transcripts and settings on a person's machine and, when they
approve a diff, writes settings. What it reads stays there. So that a report need not read every transcript again, it keeps
figures, times, tool names and file paths from them in `~/.claude/tokendoctor/rows`, which only that person can read: no message
text and no command. Its own network call fetches
Claude Code's public docs for the audit. With keepalive on, it also has Claude Code send the model a one-word fork of the
conversation, like any message of yours.

## Reporting a problem

Report it privately, not in an issue:
[open a security advisory](https://github.com/localixai/plugins/security/advisories/new).
Say what you ran, on which version, and what it read, wrote or sent that it should not have. The
latest release is the one that gets the fix.
