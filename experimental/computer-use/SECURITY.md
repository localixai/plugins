# Security

## Reporting a vulnerability

Please report it privately through
[GitHub's security advisories](https://github.com/localixai/plugins/security/advisories/new),
never in a public issue. Say what an attacker can do and how to reproduce it. You will get an
answer within a week; a fix goes out as a patch release with credit to you, unless you prefer
otherwise.

Only the latest release is supported.

## What computer-use can reach

- **Your apps.** With the leaves you give it, the helper app reads the windows of other apps, presses and types in them, gives them commands, and takes
  pictures of them. Password managers, password fields and the system's own questions for a password are left alone ([Questions](docs/questions.md)).
- **The model.** The plugin starts none. What an app shows goes to the agent that asked, and through it to that agent's model.
- **The network.** Nothing. No telemetry is sent, and nothing is fetched.
- **Files.** It writes its socket and the list of programs you have let, and nothing else. An agent can have an app save or open a file, as you can.

## How it is held

- **The leaves belong to one signed program.** macOS starts the helper app by itself, never as a child of your client, so its questions name Localix
  Computer Use and your terminal gets nothing.
- **The tool runs inside that program.** Its code is linked into the signed binary. What comes by the socket is an agent's program, never a bare press,
  so whoever reaches the socket meets the same refusals and questions as an agent does.
- **The socket is yours alone**: a folder of mode 0700, a socket of mode 0600, and the other end's user is checked as it connects.
- **Each program is let by you.** Who connects is read from the system by its signature, not from what it says of itself. Your yes is kept in a container that
  macOS 15 and later guard from other programs.
- **An agent's program is not run by the JavaScript engine.** The plugin reads it and carries it out itself, with the language and the tool's functions alone.

What it does not protect against is listed in [Questions](docs/questions.md#what-it-does-not-protect-against).
