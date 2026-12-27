# Programs in the small language run faster and print the same

**35.2× better than the original** (31.9× to 38.9×), measured on 5 new inputs after the search ended.

| Scenario | Original, ms | Now, ms | Gain |
| --- | --- | --- | --- |
| steps | 69.32 | 1.833 | 36.1× |
| sieve | 62.1 | 2.291 | 27.6× |
| mix | 94.58 | 2.166 | 43.8× |

Against the original it takes 0.260× its time.

4 tries, 3 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | kept | 1.327× | data: variables in numbered slots, not looked up by name |
| 2 | main | kept | 3.16× | runtime: every node of the tree becomes a function, once |
| 3 | main | wrong |  | runtime: write the program as JavaScript and let the engine compile it |
| 4 | main | kept | 9.30× | runtime: the same, with products that wrap at 32 bits |

Judged on 3 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-26. Inputs the scenarios never make were not asked.
