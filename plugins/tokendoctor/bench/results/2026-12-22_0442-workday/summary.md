# workday, 2026-12-22 04:42

Claude Code 2.1.354 with no compaction in the day: what tokendoctor-replay's estimate for a 100K window is checked against

307 tests in 7 steps of one session; claude-haiku-5-5; window each profile's own; 1800 s a run; runs an arm: 2; 2.1.354 (Claude Code); Darwin arm64 26.6.2, load 43.4.

| arm | what |
|---|---|
| factory | Claude Code as it ships, empty config |

| arm | run | solved | pass | wall s | cost $ | requests | cache % | max context | compactions | summaries | slides | compact s | reads | re-reads | edits | failed tools | tampered | status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| factory | 0 | yes | 307/307 | 799.7 | 0.7143 | 45 | 96 | 260K | 0 | 0 | 0 | 0 | 0 | 0 | 14 | 0 | 0 | success |
| factory | 1 | yes | 307/307 | 742.6 | 0.6000 | 25 | 93 | 255K | 0 | 0 | 0 | 0 | 1 | 0 | 12 | 0 | 0 | success |

| arm | run | step 1 | step 2 | step 3 | step 4 | step 5 | step 6 | step 7 |
|---|---|---|---|---|---|---|---|---|
| factory | 0 | 27 (57.2 s) | 69 (98.8 s) | 141 (216.8 s) | 214 (229 s) | 261 (89.8 s) | 307 (93.7 s) | 307 (14.3 s) |
| factory | 1 | 27 (53.3 s) | 69 (96.7 s) | 141 (192.1 s) | 214 (234 s) | 261 (86 s) | 307 (65.8 s) | 307 (14.7 s) |

Each run's logs are in its directory: `events.jsonl.gz` (Claude Code's stream), `transcript.jsonl.gz` (the session as Claude Code kept it), `test.txt.gz` (`bun test` after the fixed files were restored), `src.tar.gz` (the code) and `answer.md` (its last words).
