# Security

explain-anything runs inside a person's Claude Code session. Its command reads the story file it is given (and a logo you name),
writes the page, its picture and its films beside it, and runs two programs of your computer: Chrome or Edge without a window and with an empty
profile, and ffmpeg for a film. It makes no network call.

A page is one file. It loads nothing and sends nothing; the theme a reader picks stays in that browser's storage. The words
of a story are put into the page as text, never as code.

Report a problem privately:
[open a security advisory](https://github.com/localixai/plugins/security/advisories/new).
A story that makes a page run its own code is a problem worth reporting.
