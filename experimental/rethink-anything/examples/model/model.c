// The model as the formula reads: for every new token the whole text is computed again.
#include "model.h"
#include <math.h>
#include <string.h>

// Weights lie by column: weight (row, column) of a matrix is at [column * rows + row].
static float embed[DIM * VOCAB], place[DIM * CONTEXT], speak[VOCAB * DIM];
static float query[LAYERS][DIM * DIM], key[LAYERS][DIM * DIM], value[LAYERS][DIM * DIM], join[LAYERS][DIM * DIM];
static float widen[LAYERS][HIDDEN * DIM], narrow[LAYERS][DIM * HIDDEN];

static unsigned state;

static void fill(float *weights, int count, float scale) {
  for (int i = 0; i < count; i++) {
    state ^= state << 13; state ^= state >> 17; state ^= state << 5;
    weights[i] = ((float)(state >> 8) / 8388608.0f - 1.0f) * scale;
  }
}

void load(unsigned seed) {
  state = seed;
  fill(embed, DIM * VOCAB, 1);
  fill(place, DIM * CONTEXT, 1);
  fill(speak, VOCAB * DIM, 1);
  for (int l = 0; l < LAYERS; l++) {
    float scale = 1.7f / sqrtf(DIM);
    fill(query[l], DIM * DIM, scale); fill(key[l], DIM * DIM, scale); fill(value[l], DIM * DIM, scale); fill(join[l], DIM * DIM, scale);
    fill(widen[l], HIDDEN * DIM, scale); fill(narrow[l], DIM * HIDDEN, scale / 2);
  }
}

static void multiply(const float *weights, const float *in, float *out, int rows, int columns) {
  for (int r = 0; r < rows; r++) {
    float sum = 0;
    for (int c = 0; c < columns; c++) sum += weights[c * rows + r] * in[c];
    out[r] = sum;
  }
}

static void normalize(const float *in, float *out) {
  float sum = 1e-6f;
  for (int i = 0; i < DIM; i++) sum += in[i] * in[i];
  float scale = 1 / sqrtf(sum / DIM);
  for (int i = 0; i < DIM; i++) out[i] = in[i] * scale;
}

static void attend(int l, float x[][DIM], int length) {
  static float q[CONTEXT][DIM], k[CONTEXT][DIM], v[CONTEXT][DIM];
  for (int t = 0; t < length; t++) {
    float in[DIM];
    normalize(x[t], in);
    multiply(query[l], in, q[t], DIM, DIM);
    multiply(key[l], in, k[t], DIM, DIM);
    multiply(value[l], in, v[t], DIM, DIM);
  }
  for (int t = 0; t < length; t++) {
    float seen[DIM] = {0}, out[DIM];
    for (int h = 0; h < HEADS; h++) {
      int size = DIM / HEADS, from = h * size;
      float weight[CONTEXT], total = 0;
      for (int p = 0; p <= t; p++) {
        float match = 0;
        for (int i = from; i < from + size; i++) match += q[t][i] * k[p][i];
        total += weight[p] = expf(match / sqrtf((float)size));
      }
      for (int p = 0; p <= t; p++)
        for (int i = from; i < from + size; i++) seen[i] += weight[p] / total * v[p][i];
    }
    multiply(join[l], seen, out, DIM, DIM);
    for (int i = 0; i < DIM; i++) x[t][i] += out[i];
  }
}

static void think(int l, float *x) {
  float in[DIM], wide[HIDDEN], out[DIM];
  normalize(x, in);
  multiply(widen[l], in, wide, HIDDEN, DIM);
  for (int i = 0; i < HIDDEN; i++) wide[i] = wide[i] > 0 ? wide[i] : 0;
  multiply(narrow[l], wide, out, DIM, HIDDEN);
  for (int i = 0; i < DIM; i++) x[i] += out[i];
}

static int likeliest(const float *x) {
  float in[DIM], score[VOCAB];
  int best = 0;
  normalize(x, in);
  multiply(speak, in, score, VOCAB, DIM);
  for (int w = 1; w < VOCAB; w++) if (score[w] > score[best]) best = w;
  return best;
}

void write_on(int *text, int length, int count) {
  static float x[CONTEXT][DIM];
  for (int end = length + count; length < end; length++) {
    for (int t = 0; t < length; t++)
      for (int i = 0; i < DIM; i++) x[t][i] = embed[text[t] * DIM + i] + place[t * DIM + i];
    for (int l = 0; l < LAYERS; l++) {
      attend(l, x, length);
      for (int t = 0; t < length; t++) think(l, x[t]);
    }
    int next = 0;
    for (int t = 0; t < length; t++) next = likeliest(x[t]);
    text[length] = next;
  }
}
