# A trial: count the lines of a file, most frequent first

2026-12-27, an Apple M5 with 10 cores. A fresh agent got the skills of `scout-anything`, whose search is part of this
plugin since, and one request: a command that does what
`sort | uniq -c | sort -rn` does. 27 minutes, no help. It ran the first version of the plugin; what it stumbled over is fixed since.

- **The bar it found:** `clickhouse local` on large files, named in a comment under a weaker rival; `cuniq` on small ones. The searches
  alone found only the weaker ones.
- **What it built:** 386 lines of Rust. Every core counts its own part, flushed into hash partitions; written down before the search.
- **The verdict: below.** 1.6 to 3.9 times faster than the best known tool at the same work, but it takes 13 to 24% more memory on two of
  the seven cases, so it is no win. With ties left unordered, ClickHouse is level on data that hardly repeats.
- **Against the pipeline itself,** by time alone: 12 to 36 times faster.
- **The aim of ten times against the best tool was not reached.**

A script ran both by turns on the same work, as it was printed (`rss_mb` is peak memory):

```text
BELOW. Below the best known. Take that one, or go back to the measure that is worse.
Above 1× ours is better; in brackets the range the middle lies in, at 95%.
- log, time: better, 2.28× (2.22× to 2.30×)
- log, rss_mb: better, 2.18× (2.11× to 2.29×)
- short, time: better, 1.64× (1.60× to 1.68×)
- short, rss_mb: better, 1.80× (1.79× to 1.83×)
- fastq, time: better, 2.57× (2.43× to 2.71×)
- fastq, rss_mb: the same, 1.00× (0.980× to 1.03×)
- distinct, time: better, 2.89× (2.82× to 3.22×)
- distinct, rss_mb: worse, 0.885× (0.814× to 0.911×)
- mid, time: better, 1.64× (1.56× to 1.67×)
- mid, rss_mb: worse, 0.806× (0.773× to 0.821×)
- ugly, time: better, 3.87× (3.72× to 4.05×)
- ugly, rss_mb: better, 7.71× (7.40× to 7.97×)
- small, time: better, 3.67× (3.64× to 3.94×)
- small, rss_mb: better, 46.8× (46.6× to 46.9×)
```
