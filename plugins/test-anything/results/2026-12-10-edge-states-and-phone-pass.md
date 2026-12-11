# Edge states, the phone pass and merging what a detector found (2026-12-10, third pass)

Every figure below is from a run listed here; the run folders were under `runs/` (ignored). Same
conditions as the second pass ([2026-12-10-detectors-and-package.md](2026-12-10-detectors-and-package.md)):
Claude Code's `sonnet`, `--budget 40`, costs as Claude Code reports them (list price).

## What changed since the second pass

- A persona, `edge-states`: empty, zero, very long and duplicate values; starting something and
  backing out of it; submitting twice; reloading in the middle of a task.
- The phone pass ends every run on a web app: each flow the personas recorded is walked again at
  390×844 with no model while the detectors look at each screen, three flows at a time.
  `--no-phone-pass` skips it.
- A persona's report of something a detector found joins that finding: its title speaks of that
  kind of defect ("404", "sideways", "accessible name", "forever") and it names the same thing (a
  word of the detector's subject, or the element's role). The report leads the group, marked
  "also detected".
- Two reports on the same page that point at no element merge at a third of their words in
  common (half before). This bar was set on the shop's reports only: every pair of shop reports
  between a quarter and a half was the same defect.
- An overflow is named by its widest element alone, so the same banner on `/` and `/#/` is one
  finding. The report's wall time adds the phone pass after the personas.

The task tracker was not used to set anything in this pass: one run, after all of the above was
fixed. The `edge-states` brief was written by the person who wrote both fixtures, so it cannot be
blind to them; it says only what the list above says.

## 1. Three personas: before and after

Before: first-time, careless, keyboard (second pass). After: first-time, careless, edge-states,
then the phone pass.

| Fixture | Personas | Run |          Seeded found | False positives | Turns |  Wall |  Cost |
| ------- | -------- | --- | --------------------: | --------------: | ----: | ----: | ----: |
| shop    | before   | a   |    5 (B1 B2 B3 B5 B7) |               0 |    71 |  64 s | $0.36 |
| shop    | before   | b   |    5 (B1 B2 B3 B5 B7) |               0 |    72 |  67 s | $0.38 |
| shop    | after    | a   |             7 (B1-B7) |               1 |    95 | 111 s | $0.50 |
| shop    | after    | b   |             8 (B1-B8) |               0 |    91 | 103 s | $0.47 |
| tasks   | before   | a   | 6 (T1 T2 T3 T4 T6 T7) |               0 |    50 |  44 s | $0.35 |
| tasks   | before   | b   | 6 (T1 T2 T3 T4 T6 T7) |               0 |    50 |  52 s | $0.33 |
| tasks   | after    | a   |             7 (T1-T7) |               0 |    57 |  71 s | $0.38 |

- New finds: B4 (Checkout on an empty cart throws) by `edge-states` in both shop runs; B6 (the
  banner 656 px wide on a 390 px screen) by the phone pass in both; T5 ("Cancel" in the delete
  dialog deletes) by `edge-states`. B8 was found in one shop run, by first-time. T8 (Enter in the
  edit field discards the edit) was still found by no one.
- The false positive: "search with no matches shows a blank list, no message" (the shop never
  promised one; counted strictly).
- Other real on the tasks: a very long title makes the page scroll sideways (reported, and found
  by the phone pass).
- The after rows cost $0.03-0.14 more a run (`edge-states` cost $0.14-0.19 of it). Wall includes
  the phone pass (30-31 s on the shop, 16 s on the tasks).

`edge-states` alone on the shop, the one tuning run: 33 turns, 76 s, $0.16; with the phone pass,
7 of 8 (all but B8), and one false positive ("Show reviews cannot hide the reviews again").

## 2. Does the phone width need a model?

No. In every shop run of this pass the phone pass found B6 with no model, in 16-31 s and at no cost.
In the first pass the phone persona found B6 in 2 of 2 runs at $0.10 each. Walking the flows
also met B4's console error (in the flows `edge-states` recorded), B5 and B7 again, and B8 when a
flow had opened the reviews. Walking three saved shop flows one after another took 64 s; side by
side, 27 s.

## 3. Duplicates left per run

A duplicate is a finding that another finding of the same run already holds.

| Runs                                   | Merge of the second pass | This pass |
| -------------------------------------- | -----------------------: | --------: |
| shop, three personas, second pass (2)  |                     2, 2 |      0, 0 |
| tasks, three personas, second pass (2) |                     4, 5 |      0, 0 |
| shop, three personas, this pass (2)    |                     4, 4 |      0, 0 |
| tasks, three personas, this pass (1)   |                        7 |         0 |

The second-pass runs were merged again from their saved reports. What joined: persona reports of
a 404 link, a failed request, an unnamed control, a page wider than the screen and a reviews list
stuck loading, each with the detector's finding; and two wordings of one defect on one page.
No two different defects were joined in any of these runs (checked by hand against `SEEDED.md`).

## 4. The plugin, installed from the folder

With a throwaway config (`CLAUDE_CONFIG_DIR` in a new temp folder; the owner's config untouched):

```sh
claude plugin marketplace add /path/to/test-anything     # added: test-anything
claude plugin install test-anything@test-anything        # installed 0.1.0, enabled
claude mcp list                                          # plugin:test-anything:test-anything
```

The model step did not run: `claude -p` under that config answers "Not logged in · Please run
/login" (exit 1), and signing a throwaway config in needs a person. Without a model, an MCP client
started the server through the installed plugin's own launcher, with the packed command
(`npm install -g` into a temp prefix) on `PATH`: 12 tools listed (snapshot, open, screenshot,
report_bug, finish, click, fill, select, check, press, back, expect); `open` on the shop answered
with its tree; `report_bug` answered "recorded bug 1: Shipping info link leads to 404"; the
session folder held the flow, the bug's screenshot, a video and two detected findings.

The launcher's last fallback looked for `dist/main.js` at the repository's root; it is
`npm/dist/main.js` now.

## Totals

10 `claude -p` runs in this pass (1 tuning, 6 shop, 3 tasks): 276 turns, $1.50.

## How to run it again

```sh
bun scripts/serve-fixture.ts buggy-shop --port 4173 &
bun scripts/serve-fixture.ts team-tasks --port 4174 &
bun apps/cli/src/main.ts run http://localhost:4173/ --personas first-time,careless,edge-states \
  --out runs/shop-3 --tests runs/shop-3/tests
bun apps/cli/src/main.ts run http://localhost:4174/ --personas first-time,careless,edge-states \
  --out runs/tasks-3 --tests runs/tasks-3/tests
```

## 5. The dark run for the README's film

Both fixtures got a dark theme under `prefers-color-scheme: dark` (colours only; the shop's page is
still 656 px wide at 390 px). `run` and `replay` take `--color-scheme dark|light|no-preference`,
recorded in each flow's target; with none named the browser states no preference, so an app shows
its own default.

| Run                                                            | Seeded found | False positives | Duplicates | Turns | Wall  | Cost  |
| -------------------------------------------------------------- | ------------ | --------------- | ---------- | ----- | ----- | ----- |
| shop, `--color-scheme dark`, first-time, careless, edge-states | 8 (B1-B8)    | 0               | 0          | 94    | 107 s | $0.50 |

- Every flow recorded `"colorScheme": "dark"`; the three flows (67 steps) replayed green once in
  2.2, 4.2 and 13.1 s.
- The report (`runs/hero-dark/report.html`) shot at full size, 1440×6816: no band of it is more
  than 1.7% bright pixels; the screenshots and a frame of a clip are the dark shop.
- With this run the pass used 13 `claude -p` runs: 370 turns, $2.00.
