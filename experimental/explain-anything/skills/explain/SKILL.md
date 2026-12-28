---
name: explain
description: Explains how something works as one page with a drawing you can play, open and turn - an idea, an algorithm, a data flow, a system, a product - drawn as a machine with labels, 3 to 6 steps, a phone and a desktop layout, a dark and a light theme, and films for posts. Use it when someone asks to explain, draw, visualise or show how X works, for an explainer, a diagram that moves, a demo picture or a GIF of an idea, a README or a post. Not for charts of data, photos, people or exact engineering drawings.
argument-hint: "[what to explain, and for whom]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/explain.mjs" *)
---

# Explain it as a machine

You write one short story file. The engine places the things, the labels and the camera, for every screen and both
themes, and times the motion. You write no coordinates, no drawing code and no HTML.

`explain` below stands for `node "${CLAUDE_PLUGIN_ROOT}/scripts/explain.mjs"`.

## 1. Find the picture

Know the subject before you draw it: read the code, the docs or the source, and never draw what you guess. Then answer:

- **What moves?** A message, a file, a version, a request. That is the story's hero: `paper`, the brightest thing.
- **What is the one surprise?** The page is about it: "every answer reads the whole chat again".
- **What would each part be if you could touch it?** Things that wait stand in a `row`, or on a `pile` when the last goes first; memory is a stack or a tank; a choice a gate;
  a test a race; what is inside a product stands in a case; time is a clock, distance an empty stretch of floor.
- **What does the reader see change?** Every sentence has its motion. A step that only lights things up explains nothing.

Four to eight things and three to six steps. When it takes more, explain one part of it.

## 2. Write `<name>.story`

```
title Why a long chat costs more
intro A model keeps nothing between two requests. So each time you write, the whole conversation is sent again.
hook Every new answer reads the whole chat again.
mark github.com/you/project
bends The sizes are only for the picture. Text read from the cache costs less, but it is still read.
fact A short title. The fact itself, with its figure.
source The page's name https://example.com/where-it-says-so
quote That page's own sentence, copied

plan
  chat board
  chat model

things
  chat: stack rules ask tool:30 answer ask tool:46 answer | The chat. Everything said so far, sent every time.
  board: screen bars big "Read for each answer" 0.2 0.4 0.7 1! 0.2* | Reading. One bar for each answer.
  model: chip "model" | The model. It starts from nothing each time.

step Ask | Your new message goes on top of everything said before. | One thin sheet more
  bars board 1
  + add chat
step Read | To answer, the model reads the whole stack from the start.
  scan chat
  + send chat -> model x4
  bars board 2
  look chat
```

- `title` 8 words, `intro` 36, `hook` 12 (a film's first line), `bends` 30: what the drawing simplifies, always true.
- `fact`, `source`, `quote`: optional, all three or none. The quote is the source's own words, copied. **A figure with a unit anywhere on the page
  has to stand in it.** With no source, compare in words.
- `plan`: the floor seen from above, **the back row first**; the reader stands before the last row, a little to its right. Every thing has a
  cell. A name in several cells spans them, `.` is empty, `~` is a long stretch of nothing, `~ ~` a longer one. Tall things go to the back and what moves to the
  front; two or three rows, wider than deep. A thing right behind another is half covered: give it a column of its own. `plan judge` is what
  stands inside the case `judge`.
- `links a-b b-c`: lines between things that are there from the start, for a graph or a network.
- `things`: `id: kind options | Name. What it does.` 17 words at most, with a verb. `| Name` alone makes a small label; no `|`, none. The opening picture shows everything
  at once, as it is at the end. `later` among the options keeps a thing out of it, until a step says `show` or `copy`.
- `step Name | One sentence. | Close-up caption`: 15 words. Under it what happens, in order; a line with `+` happens with the one above. The
  engine sets the time. The close-up is the round lens on a desk; on a phone and in films the camera goes there itself.
- Words are the reader's: plain, one idea a sentence, in the language they asked in.

### Kinds

| Kind | Options | Good for |
| --- | --- | --- |
| `cube` `tower` `disc` `slab` `ball` `plate` | `"A"` written on it; `paper` (default: the brightest, dark on a light page) `silver` `steel` `graphite`; `glass` puts it in a case | whatever moves or is compared |
| `row 5`, `pile 4` | how many places; `row 5 numbered` counts them from 0, and a full place holds a second item on top | a queue, a list; a stack of data; an array, a table |
| `screen` | one of `code`, `app "Name" "Button"`, `text "Head" "line"`, `equal`, `meter "now" "least" 1 0.2`, `bars "Title" 0.2 0.5 1! 0.2*` (`!` the worst, `*` a good one), `clock`; `big`, `small`, `high` (above what stands before it) | what people see, counts, compares |
| `terminal` | `"$ command"` one or more | an agent, a person at a shell |
| `phone` | `"App name"` | a phone |
| `stack` | sheets from the bottom: `rules` `ask` `tool` `answer`, with a height `tool:60` | a chat's context, a log, layers |
| `tank` | a level, 0 to 1 | a limit, a cache, a budget |
| `cabinet`, `disks n`, `rack n`, `doc "Title"` | | an archive or a cache, storage, servers, a file |
| `chip "name"` | | a model, a processor, a service |
| `gate`, `track`, `stand`, `tray` | | a check, a race, the chosen, the refused |
| `case` | `steel` | holds its own `plan`; the slider opens it |

### Verbs

| Verb | What happens |
| --- | --- |
| `send a -> b x3` | light runs along the floor from a to b, no `links` needed; `warn` makes it amber, `fails` sends it back in amber |
| `send a -> b "page"` | a card with that word travels there |
| `put a in q`, `put "job" in q` | an item with a's letter, or the word (10 letters at most), takes the next place; `put "job" in q 2` takes place 2 of a numbered row |
| `take q to b`, `take q` | the first of a row or the last of a pile goes to b, or away; `last`, `first` say otherwise. The rest move up. `take q 2` from a numbered row |
| `mark a 1`, `clear a` | a small sign over a: an order, a distance, "seen"; it stays until cleared or marked again |
| `move a to b`, `move a` | a hops onto b; back to its place |
| `copy a -> b`, `picture a -> b` | b appears out of a, and was absent before; a small picture flies from a to b |
| `show`, `hide`, `grow` a | appears, goes, rises from a stub. What a step shows or grows is absent before it |
| `light`, `warn`, `calm` a | an edge of light, or amber, for this step; `keep` leaves it on. `light q 2`: only what stands in place 2 |
| `open`, `close` a | a cabinet's drawer, a gate |
| `type a`, `click a`, `play a` | the terminal's next line; the pointer presses the app's button; a film on a code screen |
| `load a`, `wait a 2` | what an app or a phone shows arrives; the hand of a clock goes round twice |
| `match a`, `differ a`, `fill a 0.8`, `bars a 3` | an equal screen; a meter or a tank; a level, up or down; bars up to the third, counted over the whole story: none before the first `bars` |
| `add a 2`, `scan a`, `squash a` | a stack grows, is read from the bottom up, is pressed into one sheet |
| `race a on track wins` or `loses` | against the grey block that sets the pace |
| `look a b`, `tell a b` | what the close-up shows and which labels are lit, when the things named are not the right ones |

## 3. Build and look

`explain build <name>.story` names every mistake with its line, writes `<name>.html`, looks at it on four desks and two phones, and saves
`<name>.look.jpg`. **Open that picture** and ask what no check can: is each step true of the real thing; would a stranger get the
idea from the pictures without the words; is the hero the first thing you see; can every word in the drawing be read? The picture shows each
step at its end, so what travels has already arrived: what a step proves has to stay, as an item, a sign or a bar. Mend the story, build again. Twice is usual.

"Hidden behind something": move that thing a row nearer, or what hides it a row back. "No free place" for labels: shorten texts, or drop a thing.

## 4. Hand over

Give the page's path and say in a sentence what the drawing bends. For a post or a README: `explain film <name>.story`, a square
for a feed; `--size tall` is 9:16, `--size wide` 16:10; `--theme light`. It writes an mp4 and a gif, and needs ffmpeg.
