# Changelog

All notable changes to computer-use are written here. A release's section is its GitHub release's
notes, word for word: `scripts/release.mjs` in the hub turns **Unreleased** into the version.

<!-- A behaviour change adds its line under Unreleased in the same change (LS-DOC-5): what a
     person sees or can do now, in their words, not the code's. -->

## Unreleased

The first version, for macOS. The tool was a part of Localix Code before.

- **One tool, `app`.** Your agent works the apps of your Mac by short programs: in their windows, and by the commands apps
  have of their own. It is an MCP server, for Claude Code, Codex and any other client.
- **Questions in a window of its own.** What sends, pays or deletes waits for your yes at the top right of your screen, named by what is
  really done. The agent cannot press it.
- **Your turn.** For a sign-in, a code or a captcha the agent calls you, and goes on by itself once it is done.
- **The leaves go to one small app.** macOS asks about Localix Computer Use, never about your terminal, and each program that
  wants to use it is asked about once.
