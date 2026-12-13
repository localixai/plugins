# Search results

Measured 2026-12-13 on the history of one real session of the author's: a main session that
handed work to two subagents for six hours, plus about 1,800 other transcripts of the month before.
At each moment the catalog was rebuilt as it was then (`bench/history.mjs`), so no later word
leaks in. The session's titles and ids stay out of this file.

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
