# AGENTS.md — computer-use

The guide for any agent working on computer-use, one plugin of the Localix Lab hub (`localixai/plugins`; the hub's own rules are in its
root `AGENTS.md`). The folder is its own product (H3). It is built like the lab's TypeScript monorepo template and meets the lab's engineering
standard (`LS-` ids). The code was moved here from Localix Code, with its tests.

## Design

- **One short program does a whole task (C1).** The tool takes a program and not steps: each call costs a model's turn, a line costs none. It
  is carried out by our own evaluator, which has no way out to the engine it runs in.
- **Layers, one way only (C2).** The server speaks the protocol and starts the system's strategy. The tool (`packages/tool`) works a computer
  by one contract, `Desk` (`desk.ts`), and names no system. A strategy gives a `Desk` and its `System`: what the system is called and what it
  has. What a system cannot do is null there, and so absent from the tool and from its description.
- **The tool runs inside the helper (C3).** The helper app holds the leaves of macOS, so whoever drove its desk bare would have them past every
  question. So it has the tool linked into its signed binary, and the line from the server carries an agent's programs, never a desk's questions.
- **The person's answer comes from the person (C4).** Questions stand in the helper's window. No way of the tool's leads to it: an app whose id
  begins with `ai.localix.` is never opened, and an event this process made is not heard there.

## Layout

| Path | Layer | What it is |
| --- | --- | --- |
| `source/` | | The workspace what runs is built from; the paths from here to `config/` are in it |
| `packages/program` | 0 | An agent's program, read by acorn and carried out step by step: the language, its checks, its end |
| `packages/hands` | 1 | How a thing is found by its name and what is done with it (`controls.ts`, `acting.ts`), a program's functions (`program/`), apps' own commands and what of them is asked or refused (`commands/`, the rules in `gate.ts`) |
| `packages/tool` | 2 | The tool `app` over `Desk`: pages of an app and of the system's own places, what a question says (`app-word.ts`), who may use it (`app-leave.ts`), where the agent is (`places.ts`), the person's questions (`person.ts`) |
| `packages/macos` | 3 | What of macOS is known with nothing of it running: its `System`, and the words on the line to the helper |
| `apps/server` | 4 | The MCP server, for Node: `mcp.ts` the protocol, `strategies.ts` the one list of systems, `macos-helper.ts` the way to the helper |
| `apps/macos/src` | 4 | The tool joined to the helper (`host.ts` is what Swift gives it) |
| `apps/macos/swift/helper` | | The app: its socket (`Door`, `Line`), who came (`Peer`, `Leaves`), the engine (`Engine`), the window (`Asked`, `AskWindow`) |
| `apps/macos/swift/desk` | | The desk, all native work: each question by its name is in `Ask.swift` |
| `config/layers.cjs` | | Which workspace may depend on which: the one table |
| `dist/main.mjs`, `dist/Localix Computer Use.app` | | What runs, committed: the server's bundle and the signed app |
| `scripts/computer-use` | | The server's launcher, for every client |
| `scripts/build-app`, `source/scripts/build.ts` | | Builds both into `dist/` |
| `plugin.json`, `mcp.json` | | The same plugin for a client of Agent Plugins |
| `results/` | | Measured runs; the README's figures come from here only |

Another system is a package with its `System`, an entry in `apps/server/src/strategies.ts`, and whatever holds its leaves. Nothing in `packages/tool` changes.

## Commands

- `scripts/check`: every gate, the bundle and the app against the sources, the TypeScript tests. No Mac needed.
- `scripts/check --fast`: the gates and what is built, seconds. The hub's pre-commit hook.
- `scripts/check --all`: also the Swift tests (a Mac with Xcode) and `claude plugin validate --strict`.
- `scripts/build-app`: builds `dist/` anew, a minute. After any change under `apps/macos`, or in a package the tool is made of. Commit what it wrote.
  It signs with the lab's Developer ID; `SIGN=- scripts/build-app` signs for this Mac alone, and is never committed.
- `bun test <file>` in `source/`: one test file.
- A release is the hub's `scripts/release.mjs computer-use <version>` (H4). The version is in the server's bundle alone, so the app stays as it was signed.

Work in windows is never tried on a person's own Mac: a virtual one (`twin`) has the leaves and answers the questions.

## Rules

Each rule has a local id and the lab's. "Checked by" names what holds it; **review** means nothing does yet.

| Id | Lab id | Rule | Checked by |
| --- | --- | --- | --- |
| C1 | | One tool, whose description is whole for every client: under 4050 bytes, with what waits for the person at its end. | `packages/macos/tests/system.test.ts` |
| C2 | LS-ARCH-1, LS-ARCH-2 | A workspace depends only on lower ones it `uses`; no system is named in `packages/tool` or below it, but in the words of apps' commands. | `scripts/check-layers.ts`, dependency-cruiser; the names by review |
| C3 | | Nothing but an agent's program and its end goes over the line, and no file beside the signed app is run with its leaves. | `packages/macos/src/line.ts` and its decoders; **review** |
| C4 | | A yes is heard only from the window, only for the question it was given to, and only once that has stood for 450 ms. | `AskedTests.swift`, `apps/macos/tests/served.test.ts`, `packages/tool/tests/person.test.ts` |
| C5 | | What sends, deletes, empties or runs by a command is refused without a question. | `packages/hands/tests/commands/gate.test.ts` |
| C6 | | A call answers within 40 s, and with the question of who may use it within 55. | `PATIENCE_MS`, `WAITS_MS`; **review** |
| C7 | LS-CORE-1 | Layers 0 and 1 name no runtime, clock, randomness or timer. Two readings of the clock came along with `acting.ts`, and are the ratchet's. | `scripts/check-quality.ts` |
| C8 | LS-TYPE-3, LS-TYPE-4, LS-EVT-1 | No `switch`, no kind compared to a string, no TS `enum`; no periodic timer without its listed reason. | `scripts/check-quality.ts`, `scripts/check-timers.ts` |
| C9 | LS-REPO-1, LS-DOC-3, LS-REPO-2 | At most 300 lines of code a file, each opening with what it is; at most 80 lines a function. Swift too, by review. | `scripts/check-files.ts`, oxlint |
| C10 | LS-TS-1, LS-TS-2, LS-DEP-2, LS-DEP-5 | Strict types, no `any`, the lab's format; exact versions, no unused file, export or dependency. | `tsc`, oxlint, oxfmt, knip |
| C11 | LS-GATE-1 | What is in `dist/` is built from these sources, and the app's signature holds. | `scripts/check` |

The whole standard: `standard/README.md` in the lab's workspace repository.
