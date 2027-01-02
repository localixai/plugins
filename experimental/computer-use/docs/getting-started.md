# Getting started

computer-use gives your agent one tool, `app`, by which it works the apps of your Mac. It needs macOS 13 or later and
Node 20 or later. Nothing else is downloaded or installed.

## Install

In Claude Code:

```sh
claude plugin install computer-use --marketplace localixai/plugins
```

Restart Claude Code. `/mcp` lists the server `computer-use` with its one tool.

## Other clients

The server is an ordinary one of the Model Context Protocol, over stdin and stdout. Keep this folder in a place that stays, for
example from a clone of the repository:

```sh
git clone https://github.com/localixai/plugins ~/localix-plugins
```

Codex, in a terminal:

```sh
codex mcp add computer-use -- ~/localix-plugins/experimental/computer-use/scripts/computer-use
```

Any client that is set up by JSON (give the whole path, a `~` is not read there):

```json
{
  "mcpServers": {
    "computer-use": { "command": "/Users/you/localix-plugins/experimental/computer-use/scripts/computer-use" }
  }
}
```

In Claude Code install it as a plugin. It keeps the bare name `computer-use` for itself and says nothing when a server of yours has it, so one that
is added by hand there needs another name.

A call answers within 40 seconds, since many clients give one up after a minute. What is not done by then goes on, and the agent's
next call waits for it.

## The first time

1. **Who asks.** The small window at the top right asks whether this program may use your apps. It is asked once for each program:
   Claude Code is one, Codex another. A script run from a terminal has no signature to know it by, and is asked about each time.
2. **Accessibility.** The first app your agent opens brings up the system's own question and that page of System Settings. Turn on
   **Localix Computer Use** there, and tell your agent to go on. Nothing is to be restarted.
3. **Commands to an app.** Before the first command to Notes, Reminders or Finder, macOS asks whether Localix Computer Use may control
   that app, once for each.
4. **Screen Recording**, only when your agent wants a picture of a window. Most of the work needs none, since windows are read as text.

Every question of macOS names Localix Computer Use. None of them names your terminal, which gets no leave by this.

## Taking it back

- The leaves: System Settings, Privacy & Security, then Accessibility, Automation or Screen & System Audio Recording.
- The programs you have let: remove `~/Library/Group Containers/64V3JT9A64.ai.localix.computer-use/programs.json`. Each is then
  asked about again.
- All of it: `claude plugin uninstall computer-use`. The helper app is a part of the plugin's folder and goes with it. What is left is
  `~/Library/Application Support/Localix Computer Use`, an empty folder, and the file above.

## When it does not work

| What you see | Why, and what to do |
| --- | --- |
| The tool says a leave is missing, and its switch is on | Turn it off and on again: macOS keeps the switch of an older copy |
| "the person has said no to … commands" | You pressed Don't Allow for that app. Allow it in Privacy & Security, Automation, then start your agent anew: a no holds for the whole session |
| "the person is in another window, and this can only be done with … in front" | You were in another app, and your agent did not take your keys. Go back to your agent or to that app, and tell it to go on |
| The server does not start | It says why on its error output: most often there is no Node 20 on the PATH your client was started with |
