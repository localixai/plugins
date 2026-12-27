# Getting started

test-anything lets your agent use an app the way a person does. It reports the bugs it meets with a
clip and a screenshot, and every path it walked can be replayed later with no model.

## Install

In Claude Code:

```sh
claude plugin install test-anything --marketplace localixai/plugins
```

Before Claude Code 2.1.292 that takes two commands: `claude plugin marketplace add localixai/plugins`,
then `claude plugin install test-anything@localix-lab`.

Restart Claude Code. The plugin's MCP server needs Node 20 or later. The first start fetches
Playwright once (about 10 MB) into the plugin's data folder, and the first page opened downloads
Chromium once (about 300 MB) into the same folder.

The folder is also an Agent Plugins package: another client installs it as it installs any plugin, and
reads `plugin.json`, `mcp.json` and `skills/`.

## The first test

Start your app and ask your agent:

> Test http://localhost:4173/ like a first-time user and like someone on a phone.

or, for a native one:

> Test the Android build in app/build/outputs/apk/debug on a phone.

The agent decides which sessions to run, who to play in each and when to stop. It drives the app
through the plugin's tools and gives you the report's path. A native app runs in a virtual machine:
[every system](systems.md) says which and what it needs.

Point it at a build or an account where clicking, typing and submitting is safe, never at production
data.

## The report

One offline HTML file: counts by severity and source, every finding with its evidence, the sessions
and the paths they walked. A bug has what was expected, what happened, the steps, a full-size
screenshot and a clip of the seconds before.

Some findings need no judgment, so detectors make them after every step with no model: console
errors, failed requests, links to missing pages, sideways overflow, controls with no name, images
with no alt text, loading that never ends, and a native app that crashes.

## Replay after a change

Every session is saved as a flow: its steps, found by role and accessible name where the system gives
a tree, and by the screen where it does not. After a change, ask:

> Replay the flows from the last run against the new build.

The replay runs with no model and stops at the first step whose screen differs, with the line and a
screenshot. The clock and every random source are fixed alike in recording and replay. When the
change was intended, ask for the checkpoints to be recorded again (`update`).

## Many screens at once

To see where a layout breaks, ask for the [device matrix](device-matrix.md): every screen of a web app on phones,
a foldable, tablets and laptops, in one labelled picture.
