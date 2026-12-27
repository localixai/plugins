# Your sessions

What your own Claude Code use overpays, measured from the transcripts on this machine: the replay at smaller windows, the session report and its findings, the dashboard and the daily trend. None of it changes a setting or a transcript.

## The replay

`/tokendoctor:sessions [days]` opens with your own number: your sessions of the last 30 days (or `days`) replayed as if Claude Code had compacted at a smaller window, and the share of all cost each window would have saved. From a shell it is `tokendoctor-replay`:

```sh
$ tokendoctor-replay --days 45
204 sessions in the last 45 days. Had Claude Code compacted at a smaller window:
   200K   14.0% of all cost saved  (86 sessions affected, 1262 compactions more)
   300K   10.5% of all cost saved  (75 sessions affected, 574 compactions more)
   400K    6.7% of all cost saved  (52 sessions affected, 194 compactions more)
   600K    1.3% of all cost saved  (12 sessions affected, 15 compactions more)
An upper bound: it cannot see the work a model does again after a summary.
In live runs of the benchmark 30 to 90% of it was real.
```

That is the author's own history to 22 December 2026, in which Claude Code mostly compacted between 370K and 570K tokens. Before version 2.1.334 it waited until about 967K where nothing was set, and a period like that shows more to gain at 400K.

Take each figure as the most there is to save. A replay takes the requests as they were, and after a real summary Claude reads some files again. How much that takes away was measured on the [benchmark](https://github.com/localixai/plugins/blob/main/plugins/tokendoctor/bench/README.md), by replaying the runs that never compacted and comparing them with runs really made at the smaller window:

| Work | Window | The replay said | Live runs saved |
| --- | --- | --- | --- |
| a day of work, Claude Code 2.1.354 (December, 2 runs each) | 100K | 74% | 49% |
| a day of work (November, 1 and 3 runs) | 100K | 76% | 67% |
| a week of work (November, 4 runs each) | 400K | 27% | 8% |

`compactions more` is the price: each is a pause of about a minute (a [slide](slide.md) has none).

`--window 200k,400k` picks the windows, `--json` prints the figures as JSON.

## Where the tokens went

After the replay, the report leads with the largest shares: main thread against subagents, the share spent with more than 400K tokens in context, the subagent types that cost the most, and cache rebuilds. Then its findings:

| Finding | Severity | What it catches |
| --- | --- | --- |
| `late-compaction` | warn | Over 30% of main-thread cost spent with more than 400K tokens in context. |
| `subagents-on-top-model` | warn | Subagents on Opus or Fable making over 5% of all cost. Forks always run on the main model. |
| `long-sessions` | info | Sessions of 500+ turns, with their share of cost. |
| `idle-cache-rebuilds` | info | The prompt cache rebuilt after it expired during a break. |
| `images-read-repeatedly` | info | The same image read three or more times. |
| `rereads-after-compaction` | info | Files read before a summary and read again within the next 10 requests: what the summary lost. Shown against slides when there are some. |
| `subagent-work-redone` | info | A quarter or more of the subagent runs that read files (at least 10) were followed by the main conversation reading the same files again, files it went on to edit left out. The figures are in `--json` as `usage.subagentReadsRedone`. |

A finding points to the setting that answers it (`late-compaction` to the compaction window, `subagents-on-top-model` to `CLAUDE_CODE_SUBAGENT_MODEL`), and [the audit](audit.md) checks and fixes them.

## The dashboard

`/tokendoctor:dashboard [days]` builds and opens a local dashboard of every session on this machine: spend by day, kind of token, model, reasoning effort, main thread and each subagent type, context size, project and hour, with filters. It is one HTML file and uses no network. It leads with what most of the spend was: on the author's history, 57% of it was Claude re-reading the conversation.

![The author's tokendoctor dashboard: 57% of the spend was Claude re-reading the conversation](../assets/dashboard.png)

The file holds project names and session ids, so it stays on this machine. From a shell: `tokendoctor-dashboard [--days n] [--open]`.

## The trend

`tokendoctor-sessions --by day` (or `--by week`) shows the trend. The plugin's one hook appends each finished day's totals to `~/.claude/tokendoctor/history.jsonl` when a session starts, so the trend outlives Claude Code's transcript cleanup.

## What is counted

Costs are dollars at each model's Claude API list price. On a Pro or Max plan that is what the same work would cost on the API, not what it took from the plan's limits. Requests Claude Code bills but does not write into transcripts (a summary compaction's own request, titles, WebFetch page reads) are counted from its own session totals where they hold, else estimated. [Limits](limits.md) has the details.

The transcripts are read for usage figures, timestamps, tool names and file paths, never message text.

## What it keeps

The first report reads every transcript of the period. Later ones read only those that changed: what was read of the others is kept in `~/.claude/tokendoctor/rows`. On the author's history of 10 GB that takes a report from 12.5 seconds to 2.5, for 65 MB of disk and a first report that is two to three seconds slower (27 December 2026, Apple M5).

Kept are figures, times, ids, tool names and file paths, never a message or a command. Only your user can read the folder, and what belongs to a transcript goes at the next report after Claude Code has deleted the transcript. You can delete the folder at any time: the next report is slow once and makes it again.
