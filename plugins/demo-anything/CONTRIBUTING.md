# Contributing to demo-anything

Thank you for helping. A change that fits the project's rules goes in fastest, so here is how the
repository works.

## Before you start

- A bug: open an issue with the bug form, or send the fix with a test that failed before it.
- Anything larger than a fix: open an issue first and say the problem and the outcome you want.
  A change agreed on before it is written is not written twice.
- A security problem: never in a public issue. [SECURITY.md](SECURITY.md) says where.

## Build and check

demo-anything lives in the Localix Lab plugins hub, in `plugins/demo-anything/`; run these there.

```sh
bun install              # the workspace (the hub's .githooks run the checks on commit and push)
scripts/check            # every gate and the tests: what CI runs (--fast: the gates alone)
scripts/check --all      # also films fixtures/notes through the committed launcher (ffmpeg on PATH)
(cd source && bun run build)   # the committed bundles, after a change to source/
claude --plugin-dir .    # the working tree in a real session, without installing it
```

In `source/`, `bun test <file>` runs one test file. `bun source/apps/cli/src/main.ts record fixtures/notes/demo.json
--out /tmp/notes` films the fixture from the sources.

## The rules

[AGENTS.md](AGENTS.md) is the guide: the layers, what each part owns, and the rules, each with an
id and the check that holds it. A change that does not fit a rule is redesigned, never excepted in
code. Name the rule ids your change touches in the pull request.

## Sending a change

- One change a pull request, with its tests, and its line under **Unreleased** in
  [CHANGELOG.md](CHANGELOG.md) when a person would notice it.
- Commits as plain sentences, English only.
- The checks pass before review; a hook is never skipped.
- A change to the camera, the edit or the render says what it does to the films: render the
  examples again and look at `sheet.png` at full size.

## Releases

From the hub's root, on an up-to-date `main`, after writing what changed under **Unreleased**:
`scripts/release.mjs demo-anything <version> --push`. It moves both manifests' version and the
changelog together and tags `demo-anything-v<version>`.

By contributing you agree that your work is licensed under the project's licence
([LICENSE](LICENSE)).
