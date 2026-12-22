# workday, 2026-12-22 03:48

Claude Code 2.1.354: a summary (written at once since 2.1.341) against the slide with short pointers

307 tests in 7 steps of one session; claude-haiku-5-5; window 100K; 1800 s a run; runs an arm: 2; 2.1.354 (Claude Code); Darwin arm64 26.6.2, load 137.4.

| arm | what |
|---|---|
| factory | Claude Code as it ships, empty config |
| slide | Claude Code as it ships, empty config; the slide down to 25%; tokendoctor 0.8.0 a3db3a74 |

| arm | run | solved | pass | wall s | cost $ | requests | cache % | max context | compactions | summaries | slides | compact s | reads | re-reads | edits | failed tools | tampered | status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| factory | 0 | yes | 307/307 | 1061.6 | 0.2485 | 45 | 87 | 64K | 5 | 5 | 0 | 94.3 | 13 | 5 | 13 | 0 | 0 | success |
| slide | 0 | yes | 307/307 | 844.1 | 0.1643 | 32 | 82 | 65K | 5 | 0 | 5 | 0.3 | 8 | 0 | 10 | 6 | 0 | success |
| factory | 1 | yes | 307/307 | 1153.9 | 0.2705 | 49 | 87 | 67K | 6 | 6 | 0 | 117 | 10 | 4 | 13 | 1 | 0 | success |
| slide | 1 | yes | 307/307 | 736.4 | 0.1469 | 33 | 82 | 59K | 5 | 0 | 5 | 0.1 | 7 | 0 | 13 | 0 | 0 | success |

Against the baselines (medians):

| arm | runs | cost | time | cost change | time change |
|---|---|---|---|---|---|
| factory (baseline, [2026-11-01_1750-workday](../2026-11-01_1750-workday/summary.md)) | 2 | $0.1861 | 1141.35 s |  |  |
| factory | 2 | $0.2595 | 1107.75 s | +39% vs factory | −3% vs factory |
| slide | 2 | $0.1556 | 790.25 s | −16% vs factory | −31% vs factory |

| arm | run | step 1 | step 2 | step 3 | step 4 | step 5 | step 6 | step 7 |
|---|---|---|---|---|---|---|---|---|
| factory | 0 | 27 (61.2 s) | 69 (110.8 s) | 141 (396.3 s) | 214 (323.7 s) | 261 (79.1 s) | 307 (81.2 s) | 307 (9.3 s) |
| slide | 0 | 27 (57 s) | 69 (111.6 s) | 141 (202.1 s) | 214 (262.4 s) | 261 (139.1 s) | 307 (64.5 s) | 307 (7.3 s) |
| factory | 1 | 27 (68.8 s) | 69 (104.6 s) | 141 (499.3 s) | 214 (306 s) | 261 (82.2 s) | 307 (83.5 s) | 307 (9.5 s) |
| slide | 1 | 27 (54.1 s) | 69 (122.2 s) | 141 (166.5 s) | 214 (223.5 s) | 261 (91.7 s) | 307 (70.5 s) | 307 (7.9 s) |

Each run's logs are in its directory: `events.jsonl.gz` (Claude Code's stream), `transcript.jsonl.gz` (the session as Claude Code kept it), `test.txt.gz` (`bun test` after the fixed files were restored), `src.tar.gz` (the code) and `answer.md` (its last words).
