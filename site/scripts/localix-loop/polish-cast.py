#!/usr/bin/env python3
"""Turns a raw asciinema recording of scripts/record-demo.exp into public/demo.cast (taken from
tokendoctor's site, with this demo's chapters).

Drops expect's own lines, types briskly, runs everything else fast, pauses once where the judge's
verdict shows, holds the last screen (the loop's summary), and marks three chapters for the player.
Usage: python3 scripts/polish-cast.py raw.cast public/demo.cast
"""
import json
import re
import sys

src, dst = sys.argv[1], sys.argv[2]
lines = open(src).read().splitlines()
term = json.loads(lines[0])["term"]
events = [json.loads(l) for l in lines[1:]]
events = [e for e in events if e[1] == "o" and not e[2].startswith("spawn ")]

CHAPTERS = [("/localix-loop:start", "Start: /localix-loop:start"), ("Stop says", "The judge scores the turn"), ("localix-loop:status", "Done: the score says so")]
# A pause to read, once per moment: the screen redraws a verdict several times, and a pause per
# redraw left the picture frozen for seconds. Each waits for the screen to settle first.
READ = [("Stop says", 4.5)]
END_HOLD = 8.0  # the last screen, the loop's own summary, stays up before the player loops
# Words on screen are split by cursor moves and colours: match keys on the text without them.
ANSI = re.compile(r"\x1b\[[0-9;?<>=]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\\\)|\x1b[()][A-Z0-9]|\x1b[=>78]")
TYPING = 0.035  # a keystroke: the goal is a long line, typed briskly
SCREEN = 0.045  # any other update: the model's thinking and streaming take a second or two
SETTLED = 0.3  # a raw gap this long means the screen stopped changing

out, seen, said, tail, pending = [], set(), set(), "", None
for i, (gap, _, text) in enumerate(events):
    if pending is not None and gap >= SETTLED:
        out.append([pending, "o", ""])
        pending = None
    cap = TYPING if len(text) <= 2 else SCREEN
    out.append([round(0.2 if i == 0 else min(gap, cap), 3), "o", text])
    tail = (tail + text)[-1200:]
    plain = ANSI.sub("", tail)
    # In order: a chapter only after the one before it.
    for key, label in CHAPTERS[len(seen):len(seen) + 1]:
        if key in plain:
            seen.add(key)
            out.append([0, "m", label])
    for key, seconds in READ:
        if key not in said and key in plain:
            said.add(key)
            pending = seconds
out.append([END_HOLD, "o", ""])

with open(dst, "w") as f:
    f.write(json.dumps({"version": 3, "term": term, "title": "localix-loop in Claude Code"}) + "\n")
    f.writelines(json.dumps(e) + "\n" for e in out)
print(f"{sum(e[0] for e in out):.1f}s, {len(said)} read pauses, {len(seen)} chapters")
