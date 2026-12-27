# Models: running and training neural networks

## What limits it

Reading a prompt and writing an answer are two problems. Reading is parallel and limited by
arithmetic. Writing one token at a time is limited by memory: every token reads all active weights
and the keys and values kept so far. Its floor: **active bytes per token divided by memory
bandwidth.** With 8 GB of weights at 100 GB/s that is 12 tokens a second, whatever the kernels do. To
pass it, read fewer bytes per token or get more tokens out of one pass.

## Moves

- **question**: scores of the vocabulary only where a token is chosen; a prompt's beginning computed
  once and kept; an easy request sent to a small model.
- **algorithm**: guess several tokens, check them in one pass. The guess can come from the text itself,
  a small model, extra heads, or a drafter that writes a whole block at once. With an exact check the
  answer does not change. The gain is accepted tokens per pass, less the cost of guessing. Authors
  report 2 to 6 times on their own setups; measure how often guesses are accepted on your text first.
- **data**: fewer bits, by how much each tensor minds it; kept keys and values with fewer bits, shared
  between heads or paged out; weights laid out in the order they are read.
- **system**: requests batched as they come and go; reading and writing kept from blocking each other;
  a cache of prompts across requests; what does not fit in fast memory streamed while the last piece
  is computed; choosing the token off the critical path.
- **runtime, the model rebuilt as it runs**: leave early or skip layers when a cheap test says the
  answer is settled; more bits only for hard steps; the length of a guess set by the last acceptances;
  for a mixture of experts, fetch the experts the next layer will probably want, and keep them by
  predicted use; kernels generated for the shapes that occur.
- **hardware**: matrix units, shared memory without copies, several operations in one pass over
  memory, fewer waits between the CPU and the GPU.

## Judging it

Greedy choice, and the tokens have to be the same: `"answer": "exact"`. When a loss is allowed, print
the loss on a fixed text and set a limit, `"loss": { "atMostTimes": 1.01 }`. Make reading and writing
two scenarios, and add a long context. For training, measure the time to a given loss: steps per second
do not count what a step teaches.

## Traps

- Layers saved are not time saved. A skipped layer leaves the kept keys and values out of step, and a
  batch waits for its slowest member.
- A text that repeats itself flatters every guesser.
- The first run compiles kernels; a GPU that was not waited for has not finished; a laptop gets hot.
- Four bits can pass on average and fail on the one task that matters: keep a scenario for it.
