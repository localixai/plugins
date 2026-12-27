# Backends: servers, databases, pipelines, and parts in another language

## What limits it

One request is a chain of waits: draw it, and only the longest path matters. Throughput is limited by the
busiest resource, and waiting explodes when that is more than about 80% busy. Measure the 99th percentile
at a fixed rate of arrivals. A client that waits for each answer before it sends the next request hides
the worst.

## Moves

- **question**: do not compute it on every request: prepare it, keep it with a clear rule for when it is
  stale, send less, answer now and finish later.
- **algorithm**: one query with a join instead of one for every row; the index that covers the query; sums
  updated as rows change; the first ten without sorting the rest.
- **data**: parsing and writing JSON is often the largest share of the processor: fewer fields, a binary
  form inside, bytes passed through untouched.
- **runtime**: requests that arrive together answered in one batch; the same question asked twice at once
  computed once; refusing early when the queue is long.
- **hardware**: one process for each core; buffers handed over without copies; many small writes made one.

## Should this part be in Rust (or Go, C++, on the GPU)?

Yes, when it is compute, takes a large share, is called seldom and takes compact data. Then:

1. **First the better algorithm where it is now.** It is often worth more than the language, and it
   moves along later. In `examples/backend` of this plugin a plain rewrite in Rust gave about 9 times, a
   better algorithm in the old JavaScript 18, and both together, with threads, 65.
2. **Count the crossings.** From Node a native call costs about a tenth of a microsecond, and turning
   strings and objects into the other side's form costs more than the call. Pass buffers, make one call for
   a batch, keep the data on the native side.
3. **Pick the seam.** A native module: the fastest, one build for each platform, and its crash takes the
   process along. WebAssembly: one build, data copied in and out. A process of its own: survives and scales
   apart, pays a trip for every call.
4. **Name the price**: a second toolchain, builds, debugging, who on the team can change it.

An event loop blocked by a long computation needs a worker first, in whatever language.

## Judging it

A driver, protected, starts the service on a free port, sends what `prepare` made, prints the answers and
the measured time, and stops it. `run` names the driver and never the service's language, so a version may
replace what is behind the port. `build` calls a script that versions may change. Limit the memory.
Scenarios: cold and warm, few and many at once, small and large answers.

## Traps

- On one machine the network costs nothing. Count the trips and multiply by the real latency.
- The client is the limit; the cache is warm; the average hides the tail.
