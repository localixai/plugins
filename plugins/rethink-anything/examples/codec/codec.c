// A compressor: `codec pack` and `codec unpack`, from stdin to stdout. It guesses every next bit
// and an arithmetic coder spends the fewer bits the better the guess was. The guess here knows only
// how often each byte occurs.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static uint16_t seen[256];
static int node = 0; // 0: is there another byte? else its bits so far, after a leading 1

// The chance that the next bit is 1, of 65536.
static uint32_t guess(void) { return seen[node]; }

static void learn(int bit) {
  seen[node] += bit ? (65535 - seen[node]) >> 5 : -(seen[node] >> 5);
  node = node ? node * 2 + bit : 1;
  if (node >= 256) node = 0;
}

static void setup(void) {
  for (int i = 0; i < 256; i++) seen[i] = 32768;
}

static uint32_t low = 0, high = 0xffffffff, code = 0;

static uint32_t split(void) {
  uint32_t p = guess();
  if (p < 32) p = 32;
  if (p > 65504) p = 65504;
  return low + (uint32_t)(((uint64_t)(high - low) * p) >> 16);
}

static void put(int bit) {
  uint32_t at = split();
  if (bit) high = at; else low = at + 1;
  learn(bit);
  while ((low ^ high) >> 24 == 0) { putchar(high >> 24); low <<= 8; high = high << 8 | 255; }
}

static int get(void) {
  uint32_t at = split();
  int bit = code <= at;
  if (bit) high = at; else low = at + 1;
  learn(bit);
  while ((low ^ high) >> 24 == 0) { low <<= 8; high = high << 8 | 255; code = code << 8 | (uint32_t)(getchar() & 255); }
  return bit;
}

int main(int argc, char **argv) {
  setup();
  if (argc > 1 && strcmp(argv[1], "pack") == 0) {
    for (int c; (c = getchar()) != EOF;) {
      put(1);
      for (int i = 7; i >= 0; i--) put(c >> i & 1);
    }
    put(0);
    for (int i = 0; i < 4; i++) { putchar(low >> 24); low <<= 8; }
  } else {
    for (int i = 0; i < 4; i++) code = code << 8 | (uint32_t)(getchar() & 255);
    while (get()) {
      int c = 0;
      for (int i = 0; i < 8; i++) c = c * 2 + get();
      putchar(c);
    }
  }
}
