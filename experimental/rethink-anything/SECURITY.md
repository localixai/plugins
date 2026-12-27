# Security

rethink-anything runs inside a person's Claude Code session. It runs the commands in the project's
`.rethink.json` with the person's own rights: read that file before you start a search in a repository you do
not trust. It is not a sandbox: a version under trial can do whatever a program can.

It makes no network call of its own, never commits and never pushes. Its state is under the repository's git
folder (`.git/rethink-anything/`). The `scout` subagent searches the web: what it is asked about a system goes
into its searches.

Report a problem privately:
[open a security advisory](https://github.com/localixai/plugins/security/advisories/new).
A way for an agent to change a verdict without a better version that is right is a problem worth reporting.
