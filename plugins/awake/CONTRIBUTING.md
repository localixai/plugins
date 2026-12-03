# Contributing to awake

Thank you for helping. A change that fits the project's rules goes in fastest, so here is how the
repository works.

## Before you start

- A bug: open an issue with the bug form, or send the fix with a test that failed before it.
- Anything larger than a fix: open an issue first and say the problem and the outcome you want.
  A change agreed on before it is written is not written twice.
- A security problem: never in a public issue. [SECURITY.md](SECURITY.md) says where.

## Build and check

```sh
npm test               # every test; Node 20 or later, no dependencies to install
npm run validate       # claude plugin validate . --strict: the manifests and the hooks module
```

`npm run test:mod` runs the hooks module's tests and needs `claude` on `PATH`. The end-to-end tests
put a stand-in holder on `PATH`; `test/real.test.mjs` runs `caffeinate` on macOS, and CI runs Linux
and macOS on Node 20 and 22. `claude --plugin-dir .` loads the working tree in a real session, and
`bin/awake status` shows what it holds; a change to `bin/` or `lib/` is tried there once.

## The rules

[AGENTS.md](AGENTS.md) is the guide: how the hook, the keeper and the holder fit, and the rules a
change keeps (the hook stays cheap, one keeper, the holder ends with the keeper). A change that
does not fit a rule is redesigned, never excepted in code. Name the rules your change touches in
the pull request.

## Sending a change

- One change a pull request, with its tests and its entry under **Unreleased** in
  [CHANGELOG.md](CHANGELOG.md). The version moves only at a release (below).
- Commits in the repository's style (a short sentence, a prefix such as `ci:` where it fits),
  English only.
- The checks pass before review; a hook is never skipped.

## Releases

From the hub's root, on an up-to-date `main`:

```sh
scripts/release.mjs awake <version> --push
```

It bumps the version in `package.json` and `.claude-plugin/plugin.json` together, turns
**Unreleased** into that version, runs the checks, commits, tags `awake-v<version>` and pushes; the
tag's workflow publishes the GitHub release from the changelog. `--dry` shows what it would do.

By contributing you agree that your work is licensed under the project's licence
([LICENSE](LICENSE)).
