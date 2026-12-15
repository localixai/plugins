---
name: route
description: Before handing a task to a subagent, or when the person asks to carry on work done in an earlier session, find the subagent or session that already did this work, wake it and send the task there instead of starting a cold agent. Also queues tasks by priority (P0-P3), with as many agents at work as the max_agents setting allows. Use when you dispatch work, balance subagents, or hear "continue what we did", "the agent that did X", "give it to the one who knows".
argument-hint: "[task] [P0-P3]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" *), Bash(dispatch *), Grep, Read
---

# Route a task to the agent that already knows it

The task: $ARGUMENTS

A hook runs this check by itself whenever you start a subagent, and stops the call when it finds a
warm agent: its message names the candidates and their cards. Then start from step 3. Run the whole
skill yourself when the person asks to carry on earlier work, or to queue several tasks.

You are the dispatcher. An agent that already worked on these files and this goal is warm: it
knows the code, the decisions and the person's words, and a few lines of "what is new" brief it.
A fresh agent learns all of that again. So look for the warm one first, and start a fresh one only
when none fits. The command below is `D`:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" <command> --data "${CLAUDE_PLUGIN_DATA}" --session ${CLAUDE_SESSION_ID}
```

## 1. Bring the catalog up to date

Run `D index`. The first run in a while reads a month of transcripts (up to a minute); later runs
read only what was appended, in a second or less. It prints the catalog's folder.

The catalog holds one short card per main session and per subagent of the last 30 days: its tasks,
last report, files written and read, steps, folder, model, context size. The transcripts themselves
are hundreds of megabytes of tool output; search the cards, not them.

## 2. Search: the shortlist first, then your own eyes

- `D find "<task in words>" --files <paths>` gives the best five with the reasons, and says who is
  running now (`busy`, `busy elsewhere`). Start there: on a real session's history the shortlist
  named the agent the dispatcher chose about twice as often as a search of the cards alone.
- Read the cards of the best three. A card's tasks and last report tell you whether it really did
  this work.
- Then Grep the catalog folder for what the shortlist may have missed: the task's words in both
  languages the person and the agents use, the file and folder names it touches, component names,
  an error's text. Use `output_mode: "count"`, and Read any card that matches strongly.
- For a detail a card lacks, search the transcript it names with a window around the match
  (`rg -o '.{0,200}word.{0,200}' <transcript> | head`), never whole.

## 3. Choose

The best worker wrote the files this task touches, and its latest tasks are about the same goal.
Between two such workers, prefer one of this session's subagents, then a running session, then a
past subagent, then a past session. Prefer a recent one, and a smaller context over one near its
limit. Skip one marked `busy elsewhere`: it is working in another session. When no card is really
about this work, say so and use a fresh subagent, briefed from what the closest cards say.

Tell the person in one line whom you chose and why (the card's title, what it did, when).

## 4. Queue it, and hand it over

1. `D add "<task>" -p <P0-P3> --files <paths> --to <id>`, with P2 unless the person said otherwise
   or it blocks other work (P0 blocks the person, P1 matters today, P3 can wait). `--to` is the
   chosen id; leave it out for a fresh agent.
2. The command prints the plan: `go` or `wait`. A task waits when its worker is busy, when a running
   task holds its files, or when as many agents are at work as the limit allows (`D config` shows
   it). Do not go around the plan.
3. For each `go`:
   - This session's subagent: SendMessage to its id.
   - A past subagent or session: `D wake <id>` first. It copies the transcript into this session
     (the original stays as it was) and prints the id to SendMessage. `D wake <id> --bg "<task>"`
     instead lets a past main session go on by itself in the background: use it when that work
     belongs in its own project and session.
   - A running session: SendMessage to its name, ask for a short report when done, and set
     `notify_when_idle: true`.
   - A fresh agent: the Agent tool, with a brief built from the cards you read.
   Then `D start <task> <agent id or session name>`.
4. Write the message for what the agent does not know yet: the task in the person's words, what
   changed since its last work (files others touched, decisions), the rules (never commit unless
   the person said so), and the report you want back.

When a worker reports, check its work, then `D done <task>` (or `D drop <task>`), and `D next`
for what goes now. The hooks mark a worker that stops as reported on their own.
