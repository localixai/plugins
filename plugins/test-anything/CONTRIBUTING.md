# Contributing to test-anything

Thank you for helping. A change that fits the project's rules goes in fastest, so here is how the
repository works.

## Before you start

- A bug: open an issue with the bug form, or send the fix with a test that failed before it.
- Anything larger than a fix: open an issue first and say the problem and the outcome you want.
  A change agreed on before it is written is not written twice.
- A security problem: never in a public issue. [SECURITY.md](SECURITY.md) says where.

## Build and check

```sh
scripts/check            # every gate, the bundle and the unit tests: what CI runs
scripts/check --all      # also the browser tests and the plugin's validation
```

The TypeScript lives in `source/`, a workspace of its own; `scripts/check` installs it when
`source/node_modules` is missing. `scripts/check --fast` takes seconds (format, lint, types,
layers, dead code, the bundle); `bun run build` in `source/` writes the bundle the plugin runs,
`dist/main.js`, committed with the change that moved it. The integration tests start the seeded
shop in `source/fixtures/` and a headless Chromium.

## The rules

[AGENTS.md](AGENTS.md) is the guide: the layers, what each part owns, and the rules, each with an
id and the check that holds it. A change that does not fit a rule is redesigned, never excepted in
code. Name the rule ids your change touches in the pull request.

## Sending a change

- One change a pull request, with its tests, and its line under `[Unreleased]` in
  [CHANGELOG.md](CHANGELOG.md) when a person would notice it.
- Commits in plain sentences, English only.
- The checks pass before review; a hook is never skipped.

By contributing you agree that your work is licensed under the project's licence
([LICENSE](LICENSE)).
