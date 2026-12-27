# Kernels: numeric code, GPUs, scientific computing

## What limits it

Count operations per byte that has to come from memory. Few: the kernel is limited by bandwidth, and
faster arithmetic changes nothing. Many: by the processor's rate. The two rates of the machine and this one
number say how fast it can ever be. Measure both rates; do not take them from the box. On a GPU look also
at how full its groups are, and at the waits between kernels.

## Moves

- **question**: symmetric, sparse, banded, low in rank? Is double precision needed everywhere?
- **algorithm**: work in blocks that fit each cache; fewer passes over the data with more done in each;
  low precision first and a correction in high precision; the fast-growing method only above the size
  where it pays.
- **data**: tiles, strides that do not hit one memory bank again and again, structures split into arrays,
  padding at the edges so that the inner loop has no special case.
- **system**: small kernels fused, small problems batched, transfers overlapped with work.
- **runtime**: a kernel generated for the shape and the constants at hand; the variant picked by size from a
  table a sweep has filled.
- **hardware**: read the vendor's document for this very chip before you write for it: group sizes, shared
  memory, matrix units, what a barrier costs. What you remember is about another one.

## Judging it

`"answer": { "numbers": 1e-5 }` against the original, or a `check` against a slow reference in higher
precision when the original itself is inexact. Scenarios: the usual shape, one that is not a multiple of
the block, one that barely fits, and hard numbers: huge next to tiny, nearly singular, zeros. The score is
the GPU's own clock, printed by a protected driver.

## Traps

- Queued is not done: wait before you read the clock.
- Half precision passes on easy numbers and fails on hard ones.
- Results that depend on the order of threads.
- A result nobody uses is removed by the compiler, and the kernel is infinitely fast.
