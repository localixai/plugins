# Detectors, a second fixture, deterministic replay and the package (2026-12-10, second pass)

Every figure below is from a run listed here; the run folders were under `runs/` (ignored). Sonnet
and Haiku are Claude Code's `sonnet` and `haiku` (5.5), costs as Claude Code reports them (list
price). Merged findings are counted after the report's merge. Wall is the longest persona.

## What changed since the first pass ([2026-12-10.md](2026-12-10.md))

- Seven detectors run in the driver during every exploration and replay, with no model: console
  errors and uncaught exceptions, failed requests, links to missing pages (each same-origin link
  requested once), sideways overflow (with the widest element), controls with no accessible name,
  images with no alt, and a loading indicator still shown after 10 s. Each is kept once, with the
  step, the time and a screenshot, and marked "detected".
- Personas are told the detectors exist, and `report_bug` takes the element's ref. Reports merge
  by kind and subject (detected), by page and element (reported), by words only when a report
  points at nothing, and a report joins a group through any member.
- Recording and replay fix the clock (a set date, one second further each step, timers running)
  and draw `Math.random`, `crypto.getRandomValues` and `crypto.randomUUID` from one seed, the next
  seed on each page load.
- The report's top: counts by severity and by source, the time in words, the replay command.
- A plugin folder, a marketplace file, the project kit, and a package for Node 20 or later.

## 1. Recall on two fixtures

The shop (`fixtures/buggy-shop`, B1-B8) is the fixture the first pass was built on. The task tracker
(`fixtures/team-tasks`, T1-T8) was written after the detectors and prompts were frozen and was
never used to tune them. Personas never see either `SEEDED.md`.

| Fixture | Model, personas                          | Run |          Seeded found | Seeded found by a detector only | Other real | False positives | Merged | Turns | Wall |   Cost |
| ------- | ---------------------------------------- | --- | --------------------: | ------------------------------: | ---------: | --------------: | -----: | ----: | ---: | -----: |
| shop    | sonnet, first-time                       | a   |    5 (B1 B3 B5 B7 B8) |                          1 (B5) |          0 |               0 |      7 |    29 | 64 s |  $0.16 |
| shop    | sonnet, first-time                       | b   | 6 (B1 B2 B3 B5 B7 B8) |                          1 (B5) |          0 |               0 |      8 |    32 | 71 s |  $0.17 |
| shop    | sonnet, first-time + careless + keyboard | a   |    5 (B1 B2 B3 B5 B7) |                               0 |          1 |               0 |      8 |    71 | 64 s |  $0.36 |
| shop    | sonnet, first-time + careless + keyboard | b   |    5 (B1 B2 B3 B5 B7) |                               0 |          1 |               0 |      8 |    72 | 67 s |  $0.38 |
| shop    | haiku, first-time                        | a   |       4 (B1 B3 B5 B7) |                          1 (B5) |          0 |               1 |      6 |    36 | 79 s | $0.014 |
| shop    | haiku, first-time                        | b   |          3 (B1 B5 B7) |                          1 (B5) |          0 |               0 |      4 |    23 | 57 s | $0.008 |
| tasks   | sonnet, first-time                       | a   |    5 (T1 T2 T4 T6 T7) |                          1 (T7) |          0 |               0 |      6 |    18 | 42 s |  $0.11 |
| tasks   | sonnet, first-time                       | b   | 6 (T1 T2 T3 T4 T6 T7) |                          1 (T7) |          0 |               0 |      8 |    24 | 54 s |  $0.15 |
| tasks   | sonnet, first-time + careless + keyboard | a   | 6 (T1 T2 T3 T4 T6 T7) |                               0 |          2 |               0 |     13 |    50 | 44 s |  $0.35 |
| tasks   | sonnet, first-time + careless + keyboard | b   | 6 (T1 T2 T3 T4 T6 T7) |                               0 |          1 |               0 |     13 |    50 | 52 s |  $0.33 |
| tasks   | haiku, first-time                        | a   |    5 (T1 T2 T4 T6 T7) |                          1 (T7) |          0 |               0 |      6 |    23 | 50 s | $0.010 |
| tasks   | haiku, first-time                        | b   | 6 (T1 T2 T3 T4 T6 T7) |                          1 (T7) |          0 |               0 |      8 |    24 | 60 s | $0.012 |

- Against the first pass on the shop (sonnet): one persona 5, 5 then; 5, 6 now. Three personas
  5, 6 then; 5, 5 now. Haiku: 2 then (one smoke run); 4, 3 now.
- Never found by anyone: B4 (Checkout on an empty cart: no persona tried it), B6 (the overflow
  shows only at a phone width; these runs were at 1280), T5 ("Cancel" in the delete dialog
  deletes), T8 (Enter in the edit field discards the edit). B4 and B6 are detector-shaped; the
  detectors caught them as soon as a session reached them (section 4).
- Other real: the shop's "Show reviews" has no expanded state; on the tasks, a long title with no
  spaces makes the page 4,000+ px wide (reported and detected), and focus is lost on Edit.
- The one false positive: "cart contents are lost after a page reload" (an in-memory cart that
  never promised to keep them; arguable).
- An unnamed checkbox detected on the tasks is a consequence of T3 (the task with no title).
- Duplicates left after the merge: none on the shop; on the tasks, 1 or 2 a three-persona run
  (two wordings of T2 or T4 with no element) and the detected T6 and T7 beside the personas'
  reports of them, which are of a different kind.

## 2. Haiku against Sonnet, one persona

| Fixture | Sonnet (2 runs)                              | Haiku (2 runs)                                 |
| ------- | -------------------------------------------- | ---------------------------------------------- |
| shop    | 5, 6 found; 0 false; $0.16-0.17; 29-32 turns | 4, 3 found; 1 false; $0.008-0.014; 23-36 turns |
| tasks   | 5, 6 found; 0 false; $0.11-0.15; 18-24 turns | 5, 6 found; 0 false; $0.010-0.012; 23-24 turns |

Haiku costs about a tenth. On the shop it missed B8 in both runs and B3 in one, which Sonnet
found; on the task tracker it matched Sonnet.

## 3. Replay of a real single-page app: localix-flashcards

One persona (first-time, sonnet) on the dev server: 43 turns, 119 s, $0.42, a flow of 37 steps
(create a deck, add one card and four by "Paste many", a whole study session by keyboard, search,
remove a card, the import preview, settings).

| Replay                                                        | Result                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The recorded flow, twice                                      | green both times, 37 steps, 15.9 s and 16.2 s, results identical                          |
| Through a proxy that renames "Show answer" to "Reveal answer" | fails at step 15/37, the click that opens Study, on the line `button "Show answer Space"` |
| Through the same proxy with no rename                         | green, 37 steps                                                                           |

In the first pass the same kind of flow failed at the first Study step (time, `crypto` ids).

The persona's one report: the import preview leaves "mesa = table" unsplit although the page says
an equals sign separates word and translation. Plausible from the recorded checkpoint, not
confirmed by an import. The first recording also listed seven controls with no name: false, all
of them. The tree a tester reads leaves out the names of controls behind a dialog; the detector
now judges names on the full tree, and the replays above find nothing.

## 4. The detectors on their own

No model; a script drove the shop and read what the driver found.

| Session                                                                     | Found                                                                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 390×844: open, Show reviews on Desk lamp, Cart, Checkout with an empty cart | B5 unnamed textbox, B6 overflow (656 px on a 390 px screen), B7 404 link, B4 `uncaught TypeError` |
| 1280×800: open, Show reviews on Desk lamp, end                              | B5, B6 not (it fits), B7, B8 "Loading reviews…" still shown after 10 s                            |
| Replay of a 20-step flow (the install test below)                           | B5, B7, B8                                                                                        |

Every finding has a screenshot from the moment it was first seen.

## 5. The package, installed

`bun run build`, then `npm pack` in `npm/`: `localix-ai-test-anything-0.1.0.tgz`, 176 kB, 4 files
(the bundled command, README, LICENSE, package.json). In an empty folder, with an empty
Playwright browser folder so Chromium had to be fetched:

```sh
npm init -y
npm install --save-dev localix-ai-test-anything-0.1.0.tgz   # 3 packages, 1 s
npx test-anything --version                                   # 0.1.0
npx test-anything run http://localhost:4173/ --personas first-time
npx test-anything replay --tests tests
```

- `run`: 84 s in all. It said "Chromium is not installed yet; downloading it once" on stderr,
  fetched Chrome for Testing and the headless shell (192 + 101 MiB; 586 MB on disk), then the
  persona: 28 turns, 63 s, $0.15, 5 seeded bugs (B1 B3 B5 B7 B8), no false positive.
- `replay`: green twice, 20 steps, 13.1 s and 13.3 s; on Node 25.6.1, and again on Node 20.20.2.
- The name `test-anything` is taken on npm; `@localix-ai/test-anything` was free.

## Totals

22 `claude -p` runs in this pass (20 for sections 1-2, one each for 3 and 5): 523 turns, $2.62.

## How to run it again

```sh
bun install
bun scripts/serve-fixture.ts buggy-shop --port 4173 &
bun scripts/serve-fixture.ts team-tasks --port 4174 &
bun apps/cli/src/main.ts run http://localhost:4173/ --personas first-time --out runs/shop-1 \
  --tests runs/shop-1/tests
bun apps/cli/src/main.ts run http://localhost:4174/ --personas first-time,careless,keyboard --out runs/tasks-3
bun apps/cli/src/main.ts run http://localhost:4174/ --model haiku --out runs/tasks-haiku
bun apps/cli/src/main.ts replay --tests runs/shop-1/tests
bun run build && (cd npm && npm pack)
```
