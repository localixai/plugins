# The service answers sooner, with the same answers

**65.0× better than the original** (56.8× to 74.2×), measured on 5 new inputs after the search ended.

| Scenario | Original, ms | Now, ms | Gain |
| --- | --- | --- | --- |
| typing | 626.8 | 9.474 | 65.0× |

Against the original it takes 0.111× its time and 0.357× its memory.

6 tries, 6 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | kept | 1.334× | question: stop counting once a name cannot enter the first ten |
| 2 | main | kept | 13.5× | algorithm: a whole column of the table in one number |
| 3 | rust | opened | 0.286× | system: the distance in Rust, called for every name |
| 4 | rust | kept | 1.824× | system: the whole search in Rust, one call a request |
| 5 | rust | kept | 4.39× | algorithm: the column in one number, in Rust too |
| 6 | rust | kept | 1.719× | hardware: the names split over four threads |

Line main got to about 18.1×. To see it: `git restore --source=refs/rethink-anything/20261226-232447-21dd/line/main -- .`

Judged on one scenario, on Apple M5 with 10 cores (darwin), 2026-12-26. Inputs the scenarios never make were not asked.
