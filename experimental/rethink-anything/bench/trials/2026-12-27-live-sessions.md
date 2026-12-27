# Two live sessions, 27 December 2026

Claude Code 2.1.358 with Sonnet 5.6, the plugin loaded with `--plugin-dir`, nobody answering questions, on an Apple M5 with 10 cores.
The agent wrote every version itself; the figures are the judge's last race on new inputs.

| System | Before | After | Overall | Tries | Time |
| --- | ---: | ---: | ---: | --- | --- |
| The search service of `examples/backend`, 30 requests | 634.3 ms | 16.08 ms | 40.4× (33.3× to 49.0×) | 6, 4 kept | about 10 minutes |
| A command of a plugin of ours that reads gigabytes of logs, on made-up logs | | | 1.978× (1.858× to 2.11×) | 8, 1 kept | 38 minutes |

- **The service** was asked for a tenth of the time. Its first version compared letters by bits (9.53×). Two builders then went two ways side by side:
  names packed into one flat array won with another 4.05×, skipping names by lower bounds came to 34.8× over the original and stayed behind.
- **The command** read files on four threads: 2.94× on many logs, nothing on a small set or one long file, for 1.454× the memory. On the author's
  real logs it was about 3.2×. We did not take it: keeping what was read of finished logs, which the agent named and did not
  try, gave 5× without threads.

What went wrong, and was mended: the judge turned down two repairs because they gained nothing (0.3.0) or because noise hid a possible
loss (0.3.1); the agent did not see that the best version was on another line; builders left their worktrees behind.
