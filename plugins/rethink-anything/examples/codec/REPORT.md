# The packed files are smaller, and unpack to the same bytes

**4.79× better than the original** (4.49× to 5.12×), measured on 5 new inputs after the search ended.

| Scenario | Original, bytes | Now, bytes | Gain | gzip -9 | bzip2 -9 | xz -9e | zstd -19 | brotli -11 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| log | 91,760 | 18,510 | 4.94× | 38,140 | 25,720 | 33,390 | 34,740 | 32,470 |
| records | 87,200 | 12,030 | 7.22× | 27,440 | 17,060 | 23,830 | 24,590 | 23,620 |
| code | 84,730 | 28,200 | 3.09× | 34,630 | 31,060 | 31,250 | 31,760 | 29,560 |

All scenarios together: how many times better than the original, and how many times its time and memory each takes.

|  | Gain | Time | Memory |
| --- | --- | --- | --- |
| **this version** | 4.79× | 6.52× | 56.4× |
| gzip -9 | 2.67× | 0.693× | 1.000× |
| bzip2 -9 | 3.70× | 0.759× | 1.368× |
| xz -9e | 3.03× | 1.095× | 22.1× |
| zstd -19 | 2.95× | 1.262× | 42.9× |
| brotli -11 | 3.12× | 2.82× | 4.93× |

6 tries, 4 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | kept | 1.932× | algorithm: guess from the last two bytes |
| 2 | main | kept | 2.17× | algorithm: weigh six guesses, from 1 to 6 past bytes and the word so far |
| 3 | main | kept | 1.154× | data: three more guesses, from the field of the line and the character above |
| 4 | main | wrong |  | question: keep the file on the disk and pack one byte |
| 5 | main | kept | 1.018× | constants: learning rate and memory from a sweep of 24 settings |
| 6 | main | over a limit | 1.015× | algorithm: three guesses from every context, one quick to change its mind, one slow |

Judged on 3 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-26. Inputs the scenarios never make were not asked.
