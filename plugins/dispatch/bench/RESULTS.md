# Search results

## What waking is worth (`bench/value.mjs`)

Measured 2026-12-22 on Claude Code 2.1.354, Haiku 5.5. A subagent adds a command to a small real
project (awake 0.3.0). A new session then asks a subagent for two options of that command, once with
dispatch, which wakes the agent that wrote it, and once without the plugin in a copy of the project,
where a fresh agent starts from the code. The same words, 3 repetitions; afterwards the command is run
to see that it does what was asked.

| | Woken | Fresh | |
| --- | ---: | ---: | ---: |
| Cost of the session | $0.0254 | $0.0461 | −45% |
| The same with the woken agent's cache gone cold | $0.0320 | $0.0461 | −31% |
| Time | 141 s | 323 s | −56% |
| The agent's own requests | 10.7 | 32.0 | −67% |
| What was asked works | 9 of 9 | 9 of 9 | |

The woken agent was cheaper and faster in every repetition ($0.023 to $0.028 against $0.044 to $0.050,
132 to 155 s against 301 to 342 s). dispatch named it and the model woke it in 3 of 3. This is its best
case, a follow-up on the same code minutes later. A brief that only looks alike costs a repeated call
instead (below), and one task on one small project says nothing of large ones.

Two earlier passes changed the plugin and count for nothing here. In the first the hook named no one:
the brief had no file and no rare word in it, though the agent that wrote the command stood first by
72 to 15. In the second it named agents of another copy of the project, and the model stopped to ask
the person which one to take.

## The hold, on 15 sessions (`bench/holds.mjs`)

Measured 2026-12-22 on the 15 sessions of the author's last 30 days with the most hand-offs. Each task
a session sent to a subagent it had chosen (233 of them) is given to the hook as if it had been a call
for a new agent of that type, with the catalog as it was at that moment. The agent it really went to is
the right answer.

| Rule | Held | The right agent first | Named at all | New agents held |
| --- | ---: | ---: | ---: | ---: |
| 0.1.2: three rare words of the brief or a rare file, the first two of the list | 96 of 233 | 49 (51%) | 60 (63%) | 111 of 184 |
| Now: never one of another folder; also one far ahead of every other and called alike | 80 of 233 | 42 (53%) | 50 (63%) | 93 of 184 |

For a new agent no right answer is known: the person started a fresh one, without dispatch to tell them
of another. A wrong hold costs one repeated call.

So on a long history the new rule names the right agent as often as the old one and holds fewer new
agents, 51% against 60%. "Far ahead" decides next to nothing there. It is for a small project, where a
follow-up names no file and no rare word: that is the task above, which 0.1.2 let through. Standing far
ahead is not enough by itself, since in a new folder the one agent that worked there is far ahead for
any task, by the folder's words alone. `live.mjs` showed it, naming the agent of a zebra task for two
giraffe tasks. So the call's title and the agent's must share two words, those with a digit aside, and
such an agent is offered once a session.

## The ranked shortlist (`bench/replay.mjs`)

Every SendMessage the session sent one of its own subagents, compared with what `rank()` put first.

| Version | Hand-offs | First among the session's agents | In its top two | First of all transcripts |
| --- | --- | --- | --- | --- |
| BM25 over every word of the brief | 25 | 16 | 22 | 14 |
| The 24 heaviest words of the brief (count × rarity), task words, file rarity | 26 | 19 | 24 | 16 |
| The same, measured again later as the session went on | 37 | 25 | 33 | 22 |
| The same, with the home folder left out of words and only rare task words counted (shipped) | 37 | 25 | 33 | 17 |

The last change keeps the session's own agents where they were and stops a false hint: a short brief
with an absolute path no longer matches every agent whose brief named the same folders.

Most of the remaining misses were hand-offs to whichever agent was free while the other was busy:
the shortlist named the one that knew the work, and the queue (not the search) decides those.

By the last measurement the session had started five fresh subagents. The hook would have stopped
four and let the fifth, a search agent, through as always:
- one stop named an agent that had built the very runtime the task fixed;
- another named the agent that had built the phone's local server, for a task porting it to the
  web;
- two named one large session that had written files their briefs named: a fair hint, though a
  heavy one to wake.

## The cards alone (`bench/organic.mjs`)

A small model (Haiku, at most 14 turns, only Grep, Read and Glob) searched the cards as they were
at each moment and named an agent or NEW. 30 moments, $0.60.

| | Hand-offs | Same agent as the session | NEW | Ran out of turns |
| --- | --- | --- | --- | --- |
| Cards alone | 28 | 11 | 8 | 8 |
| The ranked shortlist, same moments | 28 | 17 | | |

Searching 1,800 cards by Grep alone, a small model often ran out of steps before it found the
session's own agents. So the skill and the hook start from the shortlist and use Grep and Read to
check it and to find what it missed.

## Speed (`bench/same-digests.mjs`, `dispatch index`, the hook)

Measured 2026-12-15 on the author's laptop (Apple silicon, Node 25.6.1), the last 30 days: about
1,900 transcripts, 7.3 GB. Before is the first version as it was in main (e122822…1bd68ec).

| | Before | Now |
| --- | ---: | ---: |
| Reading every transcript into its digest (`same-digests.mjs … 30`) | 23.5 s | 5.0 s |
| The first `dispatch index` (digests, cards, the index file) | 25.8 s, 545 MB | 6.0 to 7.3 s, 483 MB |
| `rank()` over the index, per brief (141 briefs) | 44 ms | 5.3 ms |
| The hook before an Agent call, end to end (`node scripts/hook.mjs agent`) | 0.26 to 0.32 s | 0.22 s |

`same-digests.mjs` read the same 1,874 transcripts with both versions and found no digest that
differs, so the speed changed nothing the search sees. What made the difference:
- a word bag's size was counted on every row (`Object.keys` over up to 4,000 words); it is kept as
  words are added;
- rows the index never reads (tool output, recorded requests) are told by their first bytes and
  never decoded;
- the ranking summed every transcript's word weights on every search; the sum is stored with the
  digest;
- the hook wrote the 14 MB index after every call, since the session it runs in always grew; a few
  appended lines are now read again instead, and the index is written when a transcript comes or
  goes or 8 MB were read.

`claude plugin details` puts the plugin's cost in every session at about 235 tokens (the two
skills' descriptions); the hooks add nothing to the context unless they hold a call.

## The ranked shortlist, again (2026-12-15)

The same session, which by then had gone on, with breaks, for 28 hours (2026-12-12 20:27 to
2026-12-14 00:14 UTC): 99 hand-offs to 23 subagents and 37 fresh subagents:

| Version | Hand-offs | First among the session's agents | In its top two | First of all transcripts | Fresh subagents held |
| --- | --- | --- | --- | --- | --- |
| As shipped in main | 99 | 61 | 74 | 53 | 25 of 37 |
| An agent from another folder weighs 0.75 unless the brief names that folder; a write to the file a brief names counts twice as much; the folder's own words are never task words | 99 | 61 | 74 | 54 | 25 of 37 |
| Files written from the shell count as writes (`>`, `>>`, `tee`, `cp`/`mv` to a file, `sed -i`; 0.1.2) | 99 | 61 | 73 | 55 | 29 of 37 |

The changes came from the live run below, where they mattered: an agent of another folder with
alike words came before the one that wrote the very file in this folder, and two agents of one
project looked like the same work because both briefs named the project's folder. Tests in
`test/rank.test.mjs` hold both cases; on the real session nothing got worse.

Counting shell writes (0.1.2) gave half the transcripts of the last 30 days writes they did not
have (1,725 of 3,413; subagents with no write at all went from 1,354 to 781). On the replay it moved
one hand-off out of the top two and one into first overall, and held four more fresh subagents. Read
one by one, two of those four point at the agent that wrote the very file the task changes
(`work.rs` for board fields on work tasks; `probe-link.ts` for bringing the page probe under
checks), one at an agent that wrote the account build config for other work, and one at an agent
that wrote `ui.md` for a task cleaning every guide. A wrong hold costs one repeated call. It came
from a live run where the subagent that did the work wrote its file with `cat > file <<EOF`: the
card had no write, its parent session came first, and the model woke the parent. Parsing the
commands is about 5% of a cold index build (profiled; the build itself varied from 6.0 to 7.9 s
between runs on the same transcripts).

## The whole chain in real sessions (`bench/live.mjs`)

Claude Code 2.1.354, Haiku, 2026-12-22, this working tree loaded with `--plugin-dir`, a new project
folder:

| Step | Result |
| --- | --- |
| A subagent writes a file and is told a codeword | pass |
| A new session asks a fresh subagent for more of that work: the hook holds the call and names the agent that did it | pass |
| The model runs `dispatch wake` and sends the task by SendMessage | pass |
| The woken agent answers with the codeword it was told in the other session | pass |
| The change is made, and the original transcript is byte for byte the same | pass |
| With a limit of one, the second of two agents is held for the queue; it goes out later and is closed | pass |

10 of 10 checks, $0.45. Runs that failed changed the plugin:
- two agents started in one message both passed a limit of one (2026-12-22): the second was looked at
  before the first counted as at work. A call let through takes its place at once now;
- with the stop text listing every way to hand over evenly, Haiku repeated the call and started a
  fresh agent; the text now names the best agent first with the exact command;
- past runs' agents (the same zebra file and codeword) were rightly named; the bench now gives each
  run its own word, and the folder-words fix came from the same run.

Again for 0.1.2 (2026-12-15): 10 of 10, $0.24, after two runs that did not pass. In the first
(9 of 10, on 0.1.1) the setup's subagent wrote its file with `cat > file <<EOF`, which the card did
not count as a write, so the parent session came first and was woken: the fix is 0.1.2's shell
writes. In the second (5 of 10) the setup step itself was held, rightly, by earlier runs' agents,
and Haiku stopped instead of repeating the call; step A is setup, so its prompt now says to repeat a
held call.
