# evalkit, 2026-12-22 04:22

Claude Code 2.1.354: a summary (written at once since 2.1.341) against the slide with short pointers

238 tests; claude-haiku-5-5; window 100K; 1800 s a run; runs an arm: 2; 2.1.354 (Claude Code); Darwin arm64 26.6.2, load 24.2.

| arm | what |
|---|---|
| factory | Claude Code as it ships, empty config |
| slide | Claude Code as it ships, empty config; the slide down to 25%; tokendoctor 0.8.0 a3db3a74 |

| arm | run | solved | pass | wall s | cost $ | requests | cache % | max context | compactions | summaries | slides | compact s | reads | re-reads | edits | failed tools | tampered | status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| factory | 0 | yes | 238/238 | 651.9 | 0.1125 | 23 | 84 | 52K | 3 | 3 | 0 | 47.7 | 4 | 1 | 7 | 0 | 0 | success |
| slide | 0 | yes | 238/238 | 427.4 | 0.0793 | 17 | 83 | 58K | 2 | 0 | 2 | 0.1 | 2 | 0 | 6 | 0 | 0 | success |
| factory | 1 | yes | 238/238 | 717.5 | 0.1435 | 28 | 79 | 58K | 5 | 5 | 0 | 71 | 21 | 10 | 6 | 1 | 0 | success |
| slide | 1 | yes | 238/238 | 406 | 0.0761 | 17 | 85 | 60K | 2 | 0 | 2 | 0.1 | 1 | 0 | 5 | 0 | 0 | success |

Against the baselines (medians):

| arm | runs | cost | time | cost change | time change |
|---|---|---|---|---|---|
| factory (baseline, [2026-11-01_1937-evalkit](../2026-11-01_1937-evalkit/summary.md)) | 5 | $0.1488 | 655.8 s |  |  |
| factory | 2 | $0.1280 | 684.7 s | −14% vs factory | +4% vs factory |
| slide | 2 | $0.0777 | 416.7 s | −48% vs factory | −36% vs factory |

Each run's logs are in its directory: `events.jsonl.gz` (Claude Code's stream), `transcript.jsonl.gz` (the session as Claude Code kept it), `test.txt.gz` (`bun test` after the fixed files were restored), `src.tar.gz` (the code) and `answer.md` (its last words).
