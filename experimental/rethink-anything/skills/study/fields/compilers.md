# Compilers, interpreters, query engines

## What limits it

There are two clocks: the time to compile and the time the result runs. For code compiled while it runs
there is a third, the warm-up. Find where they break even for real programs. An interpreter is limited by
work per operation (finding the operation, its operands, their types) and hardly by arithmetic; a
compiler by walks over its own data structures and by memory.

## Moves

- **question**: what was compiled before and has not changed; what is never called, so never compiled.
- **algorithm**: passes that grow with the square of a function's size; facts kept sparse, only where
  they change; rewrites kept side by side and the cheapest picked at the end, with a bound on growth.
- **data**: the program in flat arrays with indexes instead of a tree of pointers; names as numbers;
  one arena.
- **system**: functions compiled side by side; a server that keeps its state between runs.
- **runtime**: tiers. The tree walked; then every node a function made once; then machine code put
  together from pieces compiled in advance, in microseconds; then an optimiser for the few hot spots.
  Types seen before are assumed, checked and undone when wrong. What it gives depends on the
  language: a few percent where values stay boxed and types change, ten times and more on loops over
  plain numbers.
- **hardware**: hot code laid out together by a profile, since large programs wait for instructions;
  registers instead of a stack in memory.

## Judging it

Run many programs through the old and the new, generated ones too, and compare all they print.
Scenarios: loops, calls, strings, allocation, and a large program run once, where compiling is the
cost. Score the run and limit the compile time, or the other way round.

## Traps

- Overflow, division by zero, the order of evaluation, the sign of zero, error messages. `examples/compiler`
  in this plugin has a version 9 times faster than the one before it, wrong only on large products.
- A benchmark the compiler can solve at compile time.
- Warm-up counted for one side only.
