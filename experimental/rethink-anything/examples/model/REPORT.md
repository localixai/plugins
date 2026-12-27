# The model writes the same tokens in less time

**84.8× better than the original** (77.1× to 93.3×), measured on 5 new inputs after the search ended.

| Scenario | Original, ms | Now, ms | Gain |
| --- | --- | --- | --- |
| writing | 352.3 | 1.334 | 274× |
| reading | 90.71 | 3.477 | 26.3× |

Against the original it takes 0.042× its time.

7 tries, 4 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | kept | 1.042× | question: score the vocabulary for the last token only |
| 2 | main | kept | 5.95× | algorithm: keep the keys and values of past tokens, compute only the new one |
| 3 | main | wrong |  | runtime: stop at the layer that names the same token as the one before |
| 4 | main | kept | 2.43× | data: weights by row, so that a sum runs along memory |
| 5 | main | wrong |  | data: weights rounded to 4 bits |
| 6 | main | kept | 5.58× | hardware: 32 products at a time |
| 7 | main | worse | 0.052× | hardware: four threads for every product |

Judged on 2 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-26. Inputs the scenarios never make were not asked.
