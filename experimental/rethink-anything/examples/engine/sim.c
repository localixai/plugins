// A game's collision step: `n` balls in a square, 40 frames; every touching pair pushes apart.
// Prints how many contacts each tenth frame had and a checksum of the final positions.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct { int32_t x, y, vx, vy, pad[12]; } Ball;

static uint32_t rng;
static int32_t roll(int32_t limit) {
  rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5;
  return (int32_t)(rng % (uint32_t)limit);
}

int main(int argc, char **argv) {
  int n = atoi(argv[1]);
  rng = (uint32_t)atoi(argv[2]) | 1;
  const int32_t side = 1 << 20, reach = 2600;
  Ball *balls = calloc((size_t)n, sizeof(Ball));
  int32_t *px = calloc((size_t)n, 4), *py = calloc((size_t)n, 4);
  for (int i = 0; i < n; i++) balls[i] = (Ball){roll(side), roll(side), roll(2001) - 1000, roll(2001) - 1000, {0}};
  for (int frame = 0; frame < 40; frame++) {
    long contacts = 0;
    for (int i = 0; i < n; i++) px[i] = py[i] = 0;
    for (int i = 0; i < n; i++)
      for (int j = i + 1; j < n; j++) {
        int64_t dx = balls[i].x - balls[j].x, dy = balls[i].y - balls[j].y;
        if (dx * dx + dy * dy < (int64_t)reach * reach) {
          contacts++;
          px[i] += (int32_t)(dx / 8); py[i] += (int32_t)(dy / 8);
          px[j] -= (int32_t)(dx / 8); py[j] -= (int32_t)(dy / 8);
        }
      }
    for (int i = 0; i < n; i++) {
      Ball *b = &balls[i];
      b->x += b->vx + px[i]; b->y += b->vy + py[i];
      if (b->x < 0 || b->x >= side) { b->vx = -b->vx; b->x = b->x < 0 ? 0 : side - 1; }
      if (b->y < 0 || b->y >= side) { b->vy = -b->vy; b->y = b->y < 0 ? 0 : side - 1; }
    }
    if (frame % 10 == 0) printf("frame %d: %ld contacts\n", frame, contacts);
  }
  uint64_t sum = 0;
  for (int i = 0; i < n; i++) sum = sum * 1000003 + (uint32_t)balls[i].x * 31u + (uint32_t)balls[i].y;
  printf("checksum %llu\n", (unsigned long long)sum);
}
