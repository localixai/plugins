# The collision step of 40 frames is faster, every contact the same

**27.3× as fast as the original** (23.7× to 31.5×), measured on 5 new inputs after the search ended.

| Scenario | Original | Now | Gain |
| --- | --- | --- | --- |
| small | 78 ms | 5.92 ms | 13.2× |
| crowd | 594 ms | 10 ms | 56.5× |

5 tries, 2 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | wrong |  | question: no pushes in one frame nobody prints |
| 2 | main | same | 1.002× | constants: the register keyword on a counter |
| 3 | main | kept | 1.149× | data: positions in arrays of their own, not in 64-byte records |
| 4 | main | kept | 24.6× | algorithm: a uniform grid, only neighbouring cells are compared |
| 5 | main | worse | 0.602× | constants: cells four times wider, 4096 to clear instead of 65536 |

Judged on 2 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-26. Inputs the scenarios never make were not asked.
