// Runs the model and times it: the clock is here, out of the reach of what is timed.
//   model <seed> <prompt tokens> <new tokens>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "../model.h"

static double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec * 1e3 + (double)t.tv_nsec / 1e6;
}

int main(int argc, char **argv) {
  if (argc < 4) return 2;
  unsigned seed = (unsigned)atoi(argv[1]) | 1u;
  int prompt = atoi(argv[2]), count = atoi(argv[3]), text[CONTEXT];
  load(seed);
  for (int i = 0; i < prompt; i++) text[i] = (int)(((seed * 2654435761u >> (i % 24)) + (unsigned)i * 40503u) % VOCAB);
  double start = now();
  write_on(text, prompt, count);
  fprintf(stderr, "ms: %.4f\n", now() - start);
  for (int i = prompt; i < prompt + count; i++) printf("%d ", text[i]);
  printf("\n");
}
