# The collision step of 40 frames is faster, every contact the same

**31.1× as fast as the original** (25.7× to 37.6×), measured on 5 new inputs after the search ended.

| Scenario | Original | Now | Gain |
| --- | --- | --- | --- |
| small | 88 ms | 6.46 ms | 14.9× |
| crowd | 671 ms | 10 ms | 65.0× |

5 tries, 2 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | wrong |  | question: no pushes in one frame nobody prints |
| 2 | main | unproven | 0.970× | constants: the register keyword on a counter |
| 3 | main | kept | 1.207× | data: positions in arrays of their own, not in 64-byte records |
| 4 | main | kept | 29.8× | algorithm: a uniform grid, only neighbouring cells are compared |
| 5 | main | worse | 0.586× | constants: cells four times wider, 4096 to clear instead of 65536 |

Judged on 2 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-27. Inputs the scenarios never make were not asked.
