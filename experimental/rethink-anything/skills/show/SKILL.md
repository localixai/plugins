---
name: show
description: Show the result of a finished search as a page - what became better, what was invented, and a moving picture of how it works - put together from ready components and opened in the browser. Use at the end of a rethink-anything search, or when the person asks to see its result.
argument-hint: "[what to show, or in which language]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" *)
---

# Show the result

In Codex, read [codex.md](../codex.md) first: where the scripts are, and what is done another way.

The person wants: $ARGUMENTS

You make one page about this search. There is no template: what it says, in which order and with which
drawing is yours to decide from what happened here. The look, the motion and the judge's figures come with
the components.

`rethink` below stands for `node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs"`, from the repository's root and
alone in its call.

## 1. Find the story

Read the report (`finish` printed its path) and the diff of the champion. Then answer for yourself:

- What is the one thing that changed, in words a person outside the project understands? That is the title.
- Why does it work? That is the drawing.
- What did it cost, and what was not checked? That is on the page too, in a line or two.

Three to five parts are enough, each with one thought. A search with one good idea is a short page. When
nothing was proven better, the page says so in its title and shows what was tried and learned.

## 2. Write it

Write a file in the temporary folder with what goes inside `<main>`, in English unless the person asked for another language: a `<header>`
with the `<h1>`, then a `<section>` with an `<h2>` for each thought, and a `<footer>` for the conditions.
`<p>`, `<ul>`, `<code>`, `<details>` and `<figure>` with a `<figcaption>` have their look already. Everything
stands in the file itself: nothing is loaded from elsewhere.

| Component | What it shows |
| --- | --- |
| `<rt-gain></rt-gain>` | The gain in large figures, counting up, with its range |
| `<rt-race></rt-race>` | How many runs of the new version fit into one of the original. Where less is better: time, memory, size |
| `<rt-scenarios></rt-scenarios>` | Before and now for each scenario |
| `<rt-levels></rt-levels>` | Which levels the gain came from; the lengths are logarithms, so factors that multiply add up |
| `<rt-rivals></rt-rivals>` | Beside the known tools, when there were any |
| `<rt-costs></rt-costs>` | What the gain is paid with: time, memory or another measure, against the original |
| `<rt-climb></rt-climb>` | The way there: every try, and the best version as a rising line, on a logarithmic scale |
| `<rt-tries></rt-tries>` | The tries as a list. `<p n="4">…</p>` inside it says try 4 in plain words. In `rt-climb` these words show only when a dot is pointed at |
| `<rt-words lang="…" before="…"></rt-words>` | The components' own words in the page's language |

Take the ones that carry this story, not all of them. `rt-gain`, `rt-race` and `rt-scenarios` say the same
thing three ways: two are plenty.

The components draw the judge's figures, so write none by hand where one of them can stand. A gain in your
text (`27×`) has to be one of the judge's, or the page is refused.

On a page that is not in English give `rt-words` these keys, those that appear: `before`, `now`, `this`
(this version), `original`, `replay`, `answers-differ`, the levels (`algorithm`, `data`, …), the names of the scenarios
when they are one word, the measures (`time`, `memory`, the name of the score), and what became of a try: `first`, `wrong`, `worse`, `worse-on`, `same`, `unclear`, `over`, `broken`,
`remembers`, `refused`, `flaky`, `best-wrong`, `fell`.

## 3. Draw the idea

This is the part only you can make, and the reason for the page: show the mechanism, the old way and the new
one beside each other or one turning into the other, at the same pace. Draw the thing itself, the balls, the
bytes, the requests, and let the eye count. A chart is no drawing of an idea, and neither are boxes with arrows.

```html
<figure id="idea"><figcaption>What to look at, in a sentence.</figcaption></figure>
<script>
  scene('idea', {
    seconds: 8,
    height: 320,
    draw({ ctx, t, width, height, ink, part, mix, text }) {
      const x = mix(0, width - 40, part(0.1, 0.6))
      ctx.fillStyle = ink.text
      ctx.fillRect(x, 140, 40, 40)
      text('one block', x, 130, { color: ink.third })
    },
  })
</script>
```

- `draw` paints the whole picture for the moment `t`, from 0 to 1, on a 2D canvas already cleared. Keep nothing between two
  calls: it is replayed, resized, and shown still at `t = 1` to people who want less motion. So the last moment
  has to tell the story by itself.
- `part(from, to)` is the eased progress, 0 to 1, of a step that runs from one moment to the other; `part(from, to, i, n)`
  the same for the i-th of n things that set out one after another, each taking two fifths of the stretch; `mix(a, b, part)` a value on its way.
- **What is the same stays the same.** A byte that is packed travels to where it is packed; it does not vanish here and
  appear there. The eye learns from following one thing.
- **One thing at a time.** First the scene, still, for a moment; then one actor does one step, slowly; then all the
  others do it, fast. Rest at the end for a tenth of the time. Nothing bounces, blinks or runs in circles.
- The person can stop the scene and drag through its time, so every moment has to be readable, not only the end.
- `ink` has the theme's colours, dark and light: `text`, `second`, `third`, `dim`, `line`, `page`, and `spark` and `ember` for the
  one thing the eye should follow. Use no others.
- `width` is 720 on a laptop and about 340 on a phone: place everything by it. `height` may be a function of it,
  `(width) => width / 2`. No word under 13 pixels.
- Choose random things with a fixed seed, so that every frame has the same ones.
- **Make it a picture somebody would like to look at.** Few things, large, with air between them; thin lines and small
  dots before filled blocks. Text in a drawing is a phrase anybody can read, never raw data, random letters or a row
  of packed boxes. When a still of it looks like a dump of the program, choose another way to show the idea.
- A small made-up case explains better than the real size. Say in the caption that it is one, if its numbers could be
  taken for measured ones.

Your own HTML with CSS animations is as welcome; the colours are there as `var(--text)`, `var(--spark)` and so on.
Honour `prefers-reduced-motion` then.

## 4. Look, then open

`rethink page <file> --look` makes a picture of the finished page and says what is wrong with it. Open both
pictures with Read, the laptop's and the phone's. `--look 0.4` draws the page in the middle of its motion: look at that too, a drawing is mostly
wrong halfway. Fix words that collide, a drawing that needs its caption to be understood, a part that says
nothing new. Take away before you add.

Then `rethink page <file>` opens it in the browser. Tell the person it is open, where the file lies, and in two
sentences what it says. It is one file: they can send it to anybody.

Keep it quiet: no gradients, cards, badges, icons or emoji, no praise of the result. Large type, much
space and one drawing do the work.
