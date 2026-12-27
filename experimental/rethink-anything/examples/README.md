# Examples

Five small systems, each written the plain way first. Beside each: its definition (`.rethink.json`), its bench,
the edits that were tried on it as patches, and the report of the last search on them.

| Example | What it is | What to look at |
| --- | --- | --- |
| [model](model/REPORT.md) | A transformer with made-up weights, in C, computed the way the formula reads | Reading a prompt and writing an answer are two scenarios, and gain very different amounts. Leaving early changes the answer |
| [backend](backend/REPORT.md) | A Node service that finds misspelt names | Two lines of design: one stays in JavaScript, one moves the search to Rust. A build script that a version may change lets it bring the language |
| [compiler](compiler/REPORT.md) | An interpreter for a small language, in JavaScript | Code generated while the program runs, and the version that was fast and lost the low bits of a product |
| [engine](engine/REPORT.md) | The collision step of a game, in C | One change of the algorithm outweighs everything else |
| [codec](codec/REPORT.md) | A compressor, in C | A method searched for from a poor start: the answer is a property, five known tools run beside it, time and memory are limited, and the disk is shut to a codec that would hide the file there |

`./replay backend` gives the edits to the judge again on your machine, in order, and rewrites the report. It takes
from half a minute to two. `backend` needs `rustc`, the ones in C a C compiler, and a rival that is not installed is left out.
`node picture.mjs` draws the picture in the plugin's README from the reports.

The edits were written before the search by the people who made the plugin, bad ones included. They show what the
judge does with an edit, and nothing about the ideas an agent will have.
