# How it finds

dispatch does not guess with a model of its own and keeps no embeddings. It turns your transcripts
into short cards, and Claude searches them the way it searches code: with Grep and Read.

## The cards

Claude Code keeps every session and subagent as a transcript under `~/.claude/projects`. A busy
month is gigabytes, mostly tool output. For each transcript of the last 30 days, dispatch writes a
card of a few kilobytes:

- its title, folder, branch, model and when it ran;
- the tasks it was given, the first and the latest;
- its last report;
- the files it wrote and read (a file written from the shell, with `>`, `tee`, `cp` or `sed -i`, counts as written);
- its steps: the descriptions of its commands and of the agents it started.

It reads each transcript once, then only what was appended since, so keeping the cards fresh takes
a second or less.

## How Claude searches them

1. It starts from the shortlist: `dispatch find`, or the agents a hook named when it stopped a
   call. The shortlist gives the reasons, such as the words a transcript shares with the task and
   the files it wrote.
2. It reads the cards of the best three. A card's tasks and last report show whether that agent
   really did this work.
3. It greps the cards for what the shortlist may have missed: the task's words in your language
   and in English, file and folder names, an error's text, and reads any card that matches
   strongly.
4. It picks the agent whose own tasks were this work and whose files the task touches, recent and
   not near its context limit. When none is really about this work, it starts a fresh agent and
   briefs it from what the closest cards say.

For a detail a card lacks, Claude reads the transcript itself around a match, never whole.

On the history of one busy session (28 hand-offs between two subagents, the catalog rebuilt as it
was at each moment), the shortlist named the agent the session chose 17 times. A small model
searching the cards with Grep and Read alone did so 11 times, and often ran out of steps among
1,800 cards. Most of the rest were hand-offs to whichever agent was free, which the queue decides.

How often the hook itself is right was measured on 15 sessions of one person (233 tasks they sent to
an agent they had chosen), as if each had been a call for a new agent. It held 80 of them. The agent
it named first was the one they chose in 53% of those, and one of the named in 63%. A wrong hold
costs one repeated call.

## The shortlist

`dispatch find "<task>"` lists the five best transcripts with the reasons. It weighs the words
the task repeats that few sessions have, counts a file few sessions wrote above one every
session wrote, and prefers this session's agents, recent ones, smaller contexts and agents that
worked in this folder (unless the task names the other folder). Writing the very file a task
names is the strongest sign: it outweighs a few shared words from elsewhere. The hook uses the
same shortlist and holds a call only for an agent of the same kind that worked in this folder,
or in one the task names, and that did this work. Either it is one of the first two and has at
least three of those words in its own tasks, words that few sessions have, or wrote a file the
brief names that few sessions wrote. Or it stands far ahead of every other: a brief often names
no file ("give the log command a `--json` option"), and the agent that wrote the command still
scores two and a half times the next one. Then their titles must share two words, and it is
named once a session. Paths count by their last parts, so the folders every path shares (your
home folder, the workspace) match nothing, and the words of the folder the work happens in never
count as task words: they say where, not what.

## Who can take the work

| Where it is | How it gets the task |
| --- | --- |
| A subagent of this session | SendMessage to its id |
| A subagent of a past session | `dispatch wake <id>` copies it into this session, then SendMessage |
| A past session | The same, as a subagent; or `dispatch wake <id> --bg "<task>"` lets a copy go on in the background |
| A session that is still running | SendMessage to its name |

A subagent that is at work in another running session is not copied: the copy would split from it.
