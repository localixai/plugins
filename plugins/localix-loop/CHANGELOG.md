# Changelog

## Unreleased

- The first version. Loop setup with `/localix-loop:start`. A judge on every Stop: protected paths,
  the scorekeeper run by the loop, keep or roll back by tree snapshot, hidden checks, budgets, a
  plateau, pause for a person, stop when stuck. A guard on edits, git takeovers and the hidden
  checks. `NOTES.md` and `REPORT.md` written from the journal. A read-only `checker` subagent. A
  panel, status line and toasts as a mod.
- The bench (`bench/`): every task run with localix-loop, the `ralph-loop` plugin, `/goal` and one
  plain prompt, checked again by the harness; the reference measurement is
  `bench/results/baseline.json` and the README's comparison is drawn from it.
