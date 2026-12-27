# Moves by level

The usual moves, from the top level down. The factors are what a move has given where it fitted. They
are no promise: probe first.

## question: compute less (2 to 100 times)

- Leave out what is not seen, not changed, not asked for: culling, dirty flags, laziness.
- Rule most cases out with a cheap test before the exact one.
- Compute once what does not change, at the start or at build time.
- Stop when the answer is settled: the first ten, the nearest, a bound that is already passed.
- Give less exactness where the person agrees: samples, sketches, fewer bits, an older value.

## algorithm: another method (2 to 1000 times)

- All pairs compared: sort, hash, or a grid or tree over space, so that only neighbours meet.
- The same thing recomputed at every step: keep it and update what changed.
- One item at a time where the setup is shared: a batch.
- Many states tried one by one: pack them into the bits of a word and move them together.
- A known problem in disguise (matching, shortest path, sorting, convolution, search in a string):
  find the method that is best at this size, which is seldom the textbook's.
- No good method known: [inventing](../start/inventing.md).

## data: another shape (1.2 to 10 times)

- Read memory in order: swap loops, split into blocks that fit the cache.
- Arrays of the fields a loop reads, apart from the fields it does not.
- Narrower numbers, indexes for pointers, neighbours in meaning stored as neighbours in memory.
- Sort the work, so that alike things come together.
- A format that is read without parsing; columns for what is scanned, rows for what is fetched.

## system: another arrangement (1.5 to 50 times)

- Move work to where the data is, instead of the data to the work.
- Fewer and larger trips between parts: one call for a batch, one query for a join.
- Overlap waiting with work: fetch the next while computing this one.
- Split where parts do not meet; give each its own output and join at the end.
- Write one hot part in another language when it is compute, called rarely and with compact data. A
  better algorithm in the present language often gives more, and it can go along.

## runtime: what only shows while it runs (1.5 to 50 times)

- Generate or specialise code for the shapes and types that occur, with a check and a way back.
- Guess the next step, do it early, verify, throw away what was wrong.
- Choose the method by the size and the habits of the input, block by block.
- Adapt batch, precision, resolution or depth to how hard this input is and how much time is left.
- Keep what was used by what will be used, learned from the past, and not by age alone.

## hardware: units left idle (2 to 50 times)

- Loops the compiler can turn into vectors: no branch, no alias, a fixed stride. Check that it did.
- The platform's own library before vectors by hand.
- Cores: pieces large enough to pay for the handing out; no two threads on one cache line.
- The GPU for thousands of alike items whose data can stay there. Copying both ways eats the gain.

## constants (1.02 to 1.3 times)

- Block sizes, thresholds, counts of threads, compiler flags. Last, by a sweep in a script, and
  checked on every scenario.
