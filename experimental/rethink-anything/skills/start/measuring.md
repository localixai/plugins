# Setting up the measurement

The judge needs a command that does the work without a person, gives an answer that can be judged, and
takes long enough to measure. For most systems it does not exist yet: write it first, in a folder you
then name in `protect`.

| What | The command | The answer | The score |
| --- | --- | --- | --- |
| A program, a library | A small driver that calls the hot function on a made input, for 100 ms or more | All results, or a checksum of them | `time` |
| A language model | A fixed prompt and count of new tokens, the likeliest token each time, the model in `share` | The tokens, exact; with a loss allowed, a limit on the loss over a fixed text | A line: tokens per second, `higher`. Reading and writing are two scenarios |
| A game or a simulation | No screen, a fixed step, a scripted input, a set number of frames | The state of the world every few steps; pictures by a `check` with an allowed error | A line: the 99th percentile of frame time |
| A server | A driver that starts it on a free port, sends what `prepare` made, stops it and waits for its end | The bodies of the answers | A line: the 99th percentile at a fixed rate of arrivals; memory limited |
| A compiler, an interpreter | Many programs, generated ones too, compiled and run | All they print | A line: the run, with the compile time limited, or the other way round |
| A codec | Pack, then unpack in another process | The file itself | A line: bytes; time and memory limited |
| A GPU kernel | A driver that makes inputs on the GPU, runs the kernel many times and waits for the end | The output buffer, `numbers`, for several shapes | A line: the GPU's own clock |
| A query, a pipeline | A scratch database filled by `prepare` | The rows, in order | `time`, cold and warm as two scenarios |
| A page, an app | A headless run of a scripted visit | The text of the final page | A line: the time of the step in question |
| A build | A clean build, and one after a touched file | That the result runs | `time`; the build is then the `run` |
| A heuristic, a plan | Instances made from the seed | A `check` that the plan is valid | A line: its cost; time limited |

Size a scenario for the version you hope for: it should still take 100 ms. Under 50 ms the start of a process is
most of the time, and further gains hardly show. The original may then take seconds; when it takes minutes, set
`rounds` to `[3, 6]`: a large gain is proven all the same.

Draw every input from `{seed}` that can be drawn. Each round of a race then has a new one, and a gain is proven
across inputs. With one fixed input it is proven for that input alone.

## Mistakes that make a judge lie

- **The clock is in the code that is judged.** Keep it in a protected file.
- **The original was never right.** It is the truth for every version, its bugs included. Where they
  matter, judge by a `check`.
- **The work is not finished**: the GPU was not waited for, a write is still in a buffer, a queue drains
  after the answer.
- **The compiler threw the work away.** Print something that depends on every result.
- **The first run is unlike the rest**: shaders compiled, files read from disk, code warmed up. The judge
  drops one run of each side; a system with a longer warm-up does it before its clock starts.
- **Quality is dropped to win.** Fewer bits, steps or pixels make another system. Allow only what the
  person agreed to, and put it into `limits` or `answer`.
- **Files are left outside the project.** Every run starts from a clean checkout as built, a copy of its input
  and an empty `$TMPDIR`. A program can still write elsewhere on the disk, into the home folder for instance, and
  read it in the next run. On a Mac, `sandbox-exec` shuts the disk.
- **The first part to fail is not the program's**: a port in use, a machine out of memory. A run that fails is
  repeated once. A version that fails now and then is still not kept.
- **A laptop that is hot, on battery or busy** makes verdicts slower and small gains unprovable. They
  stay fair, since both sides suffer alike.
