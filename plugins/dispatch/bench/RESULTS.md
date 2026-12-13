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

Most of the remaining misses were hand-offs to whichever agent was free while the other was busy:
the shortlist named the one that knew the work, and the queue (not the search) decides those.

The session started four fresh subagents. With the second version the hook would have stopped
three: one for an agent that had built the very runtime the task fixed, one for a large session that
wrote the files the brief named, and one search agent was let through as always.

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
