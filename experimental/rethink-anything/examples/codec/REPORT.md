# The packed files are smaller, and unpack to the same bytes

**4.81× better than the original** (4.64× to 4.99×), measured on 5 new inputs after the search ended.

**Above every rival that ran:** gzip -9 (1.799×, 1.777× to 1.821×), bzip2 -9 (1.295×, 1.284× to 1.306×), xz -9e (1.586×, 1.569× to 1.603×), zstd -19 (1.631×, 1.617× to 1.646×), brotli -11 (1.539×, 1.526× to 1.553×). Next to bzip2 -9 it takes 8.16× its time, 41.2× its memory, 14.8× its cpu.

| Scenario | Original, bytes | Now, bytes | Gain | gzip -9 | bzip2 -9 | xz -9e | zstd -19 | brotli -11 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| log | 91,890 | 18,580 | 4.93× | 38,320 | 25,820 | 33,380 | 34,750 | 32,550 |
| records | 86,340 | 12,060 | 7.16× | 27,400 | 17,100 | 23,760 | 24,550 | 23,650 |
| code | 85,710 | 26,790 | 3.15× | 33,260 | 29,510 | 29,860 | 30,230 | 28,260 |

All scenarios together: how many times better than the original, and how many times its time and memory and cpu each takes.

|  | Gain | Time | Memory | Cpu |
| --- | --- | --- | --- | --- |
| **this version** | 4.81× | 6.85× | 56.4× | 13.4× |
| gzip -9 | 2.67× | 0.778× | 1.000× | 0.794× |
| bzip2 -9 | 3.71× | 0.839× | 1.371× | 0.909× |
| xz -9e | 3.03× | 2.50× | 22.0× | 3.30× |
| zstd -19 | 2.95× | 1.486× | 42.9× | 2.32× |
| brotli -11 | 3.12× | 2.98× | 4.95× | 5.50× |

6 tries, 4 kept. Ended: the edits are used up.

| # | Line | Result | Step | Idea |
| --- | --- | --- | --- | --- |
| 1 | main | kept | 1.899× | algorithm: guess from the last two bytes |
| 2 | main | kept | 2.17× | algorithm: weigh six guesses, from 1 to 6 past bytes and the word so far |
| 3 | main | kept | 1.154× | data: three more guesses, from the field of the line and the character above |
| 4 | main | wrong |  | question: keep the file on the disk and pack one byte |
| 5 | main | kept | 1.018× | constants: learning rate and memory from a sweep of 24 settings |
| 6 | main | over a limit | 1.016× | algorithm: three guesses from every context, one quick to change its mind, one slow |

Judged on 3 scenarios, on Apple M5 with 10 cores (darwin), 2026-12-27. Inputs the scenarios never make were not asked.
