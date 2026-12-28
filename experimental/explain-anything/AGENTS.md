# AGENTS.md: explain-anything

A Claude Code plugin. An agent writes a story; a fixed engine draws it. `README.md` says what it does, `docs/story.md` is the
format; this file is how it is built and the rules for changing it.

## Words

- **story**: the file an agent writes. **thing**: a named object of it. **kind**: what a thing is drawn as. **verb**: what a step does to it.
- **scene**: the story worked out: parts with places, tracks of motion, words. The page gets the scene, never the story.
- **part**: one solid of a thing. **track**: a property's changes in time.
- **stage**: where the drawing is. **wide** and **narrow**: the two layouts.

## Layout

| Path | What it is |
| --- | --- |
| `lib/read.mjs`, `lib/check.mjs` | The story's lines to a model; its words, their length, where a figure comes from, what a verb can be done to |
| `lib/things.mjs` | The kinds: each gives its solids and the floor it takes |
| `lib/place.mjs` | The floor plan to places |
| `lib/acts.mjs` | The verbs to tracks, the timing, the ways light runs |
| `lib/items.mjs` | The verbs that bring small things of their own: items, signs, cards |
| `lib/scene.mjs`, `lib/build.mjs` | The scene; the page as one file |
| `lib/chrome.mjs`, `lib/look.mjs`, `lib/film.mjs` | A browser over a pipe; the page looked at on every screen; the films |
| `scripts/explain.mjs` | The command |
| `scripts/showcase.mjs` | The README's pictures, filmed from the page of `examples/release.story` |
| `runtime/theme.js`, `space.js`, `solids.js`, `faces.js` | The two looks; the view and what is in front; solids; drawings on their faces |
| `runtime/story.js`, `world.js` | What is where at a moment; one frame |
| `runtime/labels.js`, `view.js` | Places for the labels; the camera |
| `runtime/page.js`, `page.html`, `page.css` | The page |
| `skills/explain/SKILL.md` | All an agent reads. Every word there is paid for on every use |
| `examples/` | Five stories, which are also the tests' |

## Rules

| Id | Rule | Checked by |
| --- | --- | --- |
| E1 | **Nobody writes a place.** No coordinate, size, time or colour is needed in a story. What an agent keeps getting wrong becomes the engine's work, not a longer skill. | `test/story.test.mjs`; review |
| E2 | **A mistake is named.** Each message says the line, what is wrong and what there is instead. A verb that would change nothing is one. | `test/story.test.mjs` |
| E3 | **Nothing lies over anything**, on four desks and two phones, at every step, in every example. | `test/page.test.mjs` |
| E4 | **A figure has a source.** One with a unit stands in the quote, or the build stops. | `test/story.test.mjs` |
| E5 | **A moment is a function of time.** A frame depends on nothing that was drawn before it: films are taken in several tabs. | `test/story.test.mjs`; review |
| E6 | **The page is one file** that loads and sends nothing. The words of a story are text in it, never code. | `test/page.test.mjs` |
| E7 | **No dependencies.** Node, and the browser and ffmpeg a person has. | review |
| E8 | **Both themes, both layouts.** A new kind is looked at in all four before it is done. | `lib/look.mjs`; review |

No source file over 300 lines of code. English in code and docs; comments say what and why.

## Checks

`scripts/check` (`--fast` without the tests); the hub's `scripts/check` runs it too. After a change to the runtime build the
examples and open their `.look.jpg`: the checks see overlaps, not ugliness.
