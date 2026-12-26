# Codecs: compression, formats, hashing

## What limits it

Every bit saved is something known about the data that the other tools do not use. No method is best on
all inputs, so the first question is what this data is: records, logs, text, floats, pictures, weights.
The floor is its entropy under the best model anyone has; a slow and strong archiver shows roughly where
that is. Size, time to pack, time to unpack and memory are traded for each other: make one the score
and the others limits.

## Moves

- **question**: does it have to be lossless, in one stream, seekable? Drop what can be computed again.
- **algorithm**: a compressor is a model and a coder. Repeats found in a window: fast to unpack. Many
  predictors weighed by how well each did lately: the smallest files, slow both ways. Block sorting
  lies between. For the coder, arithmetic or its table-driven kin.
- **data**: take the format apart before you pack it. Columns apart, numbers as differences, words
  through a dictionary, each stream with a coder of its own. On structured records this has beaten
  general tools at size and speed together.
- **system**: a dictionary shared by many small messages; independent blocks for threads and for
  reading from the middle.
- **runtime**: the method chosen block by block; parameters trained on samples; predictors that learn as
  they go, on both sides alike.
- **hardware**: tables that fit the first cache, decoding without branches, several streams interleaved.

## Judging it

The answer is a property: unpacked in another process, it is the same file. `examples/codec` in this
plugin has such a bench. The score is bytes, with limits on time and memory. Rivals: the strongest
settings of the common tools. Scenarios: several kinds of data, one of them real and none of your
making, and also an empty file, a tiny one, and one already packed.

## Traps

- Tuned on the files it is judged by. Use seeds, and keep some files the search never sees.
- Knowledge smuggled in: a dictionary of the test files inside the program, a file left on the disk for
  the other half. Count the program when the files are fixed, and shut the disk.
- Floating point that rounds otherwise on another machine makes files that cannot be unpacked there.
