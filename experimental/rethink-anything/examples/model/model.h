// A small language model: a transformer with made-up weights.
enum { VOCAB = 256, DIM = 128, HEADS = 4, LAYERS = 4, HIDDEN = 512, CONTEXT = 128 };

void load(unsigned seed);

// Writes `count` tokens after the `length` that are in `text`, always the likeliest one.
void write_on(int *text, int length, int count);
