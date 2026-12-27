# Security

rethink-anything runs inside a person's Claude Code session. It runs the commands in the project's
`.rethink.json` with the person's own rights: read that file before you start a search in a repository you do
not trust. It is not a sandbox: a version under trial can do whatever a program can.

The judge makes no network call, never commits and never pushes. Its state is under the repository's git
folder (`.git/rethink-anything/`). The `scout` command and subagent do search: the words the agent chose go to GitHub (through
your own `gh`, signed in as you), OpenAlex, Hacker News' search, npm and the web. They write nothing there. A day's answers, the log of
searches and the findings stay in `~/.cache/rethink-anything`. What they read was written by strangers; none of it is run.

The page of a result is one file in that same folder. Its content policy lets it load nothing and send nothing. To look
at it before you do, Chrome runs without a window and with an empty profile.

Report a problem privately:
[open a security advisory](https://github.com/localixai/plugins/security/advisories/new).
A way for an agent to change a verdict without a better version that is right is a problem worth reporting.
