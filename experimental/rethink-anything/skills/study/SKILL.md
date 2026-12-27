---
name: study
description: Algorithmic analysis of any system - what it computes, what limits it, how far it is from the least work any method needs, and which redesigns would change that, on every level from another algorithm to a part in another language, code that adapts while it runs, or hardware left idle. Reads and measures, changes nothing, and gives ranked proposals with the arithmetic behind each. Use when someone asks why something is slow, big or costly, whether it could be many times better, whether part of it belongs in Rust or on the GPU, how to run a model faster, how to improve an engine, a compiler, a codec, a server or a query, or for a better or a new algorithm.
argument-hint: "[what to study]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" *), Bash(scout *)
---

# Study a system

In Codex, read [codex.md](../codex.md) first: where the scripts are, and what is done another way.

The person asks: $ARGUMENTS

Find out what the system computes, what that costs, how little it could cost, and which redesign
would get it there. Read and measure; change nothing in the project. Experiments go to a temporary
folder.

`rethink` below stands for `node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs"`. Run `rethink study`
first: it prints the last study of this repository, if there is one.

## 1. Say what is computed, without the code

One paragraph: what comes in, how big it is and will become, what has to come out, what must hold,
who needs which part of it and when. Note at once what the problem does not ask for and the system
does anyway: results nobody reads, digits nobody needs, everything computed again when one thing
changed.

## 2. Count

Run it on a real load. For every part: its share of the whole, how often it runs, how many items,
bytes and trips it takes, and what it waits for. Use what the platform has: `sample` and `xctrace`
on a Mac, `perf` on Linux, the language's profiler, a GPU capture, the database's plan.

- **One thing limits a part at a time**: arithmetic, memory bandwidth, memory latency, disk, network,
  a lock, another processor that is not done. Find which by changing one thing and watching: half the
  data, one thread, the file already in memory, the same calls with empty bodies. Months of work go
  into the wrong part because the limit was guessed.
- **How the cost grows**: run it at one, two and four times the size. A curve steeper than the
  problem asks for is a method to replace.

## 3. Find the floor

The least that any method has to do on this machine:

- bytes that must be read or written, divided by the bandwidth you measured;
- operations that must be done, divided by the processor's rate;
- round trips that must happen, times their latency;
- what the theory says: entropy for compression, comparisons for search, the longest chain of steps
  that wait for each other for anything parallel.

Now write down, before you look at anybody else's work, the best design you see from here. Designs seen first become the
frame of every later thought; this page is the only one free of them.

Then ask the `scout` subagent for the best known methods at this size and shape, their numbers, what holds each of them back,
and what was tried and given up. Your memory of the field is out of date. **The best known one is the bar**: what you propose has to
be no worse than it, and it is not a pattern to copy. For what failed, ask why. A *law* still holds: arithmetic, entropy, a proof. A
*circumstance* may be gone: missing hardware, a weak model, an author who ran out of evenings. What failed by circumstance is an
opening.

What it costs now, divided by the floor, is the room there is. With 1.3 times of room, say that it is
good as it is. With 50, the method is wrong, and tuning will not save it. Set the best known one against the floor too: when it is
near, nobody will be many times better on this measure, and the win is elsewhere, in another measure or another question.

Aim at times and not at percents. Others were held back by their year, their tools and their hours. Which of their assumptions no
longer holds? What does everybody compute, send or store that nobody needs? Which other field has solved this shape of problem? Which
two ideas, from two projects, have never met?

## 4. Go through the levels

From the top, because a change above moves everything below. Ask each level its question and write
down every move that fits; [levels.md](levels.md) has the usual ones.

| Level | Its question |
| --- | --- |
| question | What is computed that nobody needs, or needs that exactly, or needs now? |
| algorithm | Which method grows as the problem does? What do all known methods assume that is not so here? |
| data | In what shape would this be cheapest to read? |
| system | Is each piece of work in the right place: process, machine, language? What crosses between them, how often, in how large pieces? |
| runtime | What is only known while it runs, and could be used: sizes, habits, what will probably be asked next? |
| hardware | Which unit is idle while another is the limit? |
| constants | Which numbers were never measured? |

Read the notes of the field before you write, when there are any:

- [models](fields/models.md): running and training neural networks, language models first
- [engines](fields/engines.md): games, graphics, physics, simulation
- [codecs](fields/codecs.md): compression, formats, hashing
- [compilers](fields/compilers.md): compilers, interpreters, query engines
- [backends](fields/backends.md): servers, databases, pipelines, and parts in another language
- [kernels](fields/kernels.md): numeric code, GPUs, scientific computing

## 5. Estimate and probe

For every move:

- **Gain.** A part with share s made k times faster gives 1 / (1 - s + s / k). Show the numbers.
- **Cost.** Days, lines, a new language or dependency in the build, memory, what becomes harder.
- **Risk.** Which answers could change, and who would notice.
- **Probe.** The smallest experiment that could kill it: a loop that only reads the bytes, the calls
  with nothing in them, the method on paper with the real counts. Run the probes of the moves you
  rank highest. Minutes here save days later.

## 6. Tell the person

Write the whole study to a file in the temporary folder and keep it with `rethink study <file>`: a later search
starts from it. When you came here from `start`, go back there now. Otherwise answer in the person's language:

1. what limits the system, in a sentence or two, with the number;
2. how much room there is and how you know, and where the best known one stands in it;
3. three to seven proposals, the best first: level, move, expected gain with its arithmetic, cost, and
   whether the number is measured or estimated;
4. what you would do first, and what you would leave alone and why.

Do not fill the list up. When nothing is worth changing, say that. When they want it done, that is
`/rethink-anything:start`.
