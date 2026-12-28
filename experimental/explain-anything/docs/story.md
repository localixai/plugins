# The story file

A story is lines of plain text. A line at the margin opens something; the indented lines under it belong to it. A line that
starts with `#` is a note. What stands in `"quotes"` is written in the picture as it is.

[SKILL.md](../skills/explain/SKILL.md) has the tables of kinds and verbs, since that is what your agent reads. This page is
the whole format in order, and what the engine does with it.

## Words of the page

| Line | What it is | Words, at most |
| --- | --- | --- |
| `title` | The page's title | 8 |
| `intro` | What it is about, under the title | 36 |
| `hook` | The first line of a film | 12 |
| `bends` | What the drawing simplifies | 30 |
| `mark` | Whose it is: an address or a name. Optional | |
| `fact` | `A title. The fact itself.` Optional | 40 |
| `source` | The fact's source: its name and an https address | |
| `quote` | The source's own words. Shown to nobody; the build compares figures with it | |
| `slider` | `Name \| shut \| open`: other words for the slider | |
| `turn` | Degrees the drawing is turned, 30 when not said | |
| `links` | `a-b b-c`: lines on the floor from the start | |

A figure with a unit, such as `90%` or `3 times`, has to stand in the quote. Otherwise the build stops.

## The plan

```
plan
  store  .  judge judge
  screen ~  judge judge
```

The floor from above, the back row first. A name in several cells spans them. `.` is an empty cell, and takes no room when its
whole column is empty. `~` is a long stretch of empty floor. Columns and rows are as wide as what stands in them.

`plan judge` is the floor inside the case `judge`.

## The things

```
things
  id: kind options | Name. What it does.
```

A label has at most 17 words, and three to nine things have one. `| Name` alone makes a small label. The option `later`
keeps a thing out of the opening picture; a step has to bring it with `show`, `grow` or `copy`.

## The steps

```
step Name | One sentence of at most 15 words. | Words under the close-up
  verb things
  + verb things
```

Three to six steps. What stands under a step happens in order; a line with `+` happens together with the one above it.

A step lasts as long as its motion and as long as its sentence takes to read, whichever is longer. `step Read 6s | …` sets the
time yourself.

What a step brings with `show`, `grow`, `copy`, `add`, `type`, `load`, `fill` or `bars` is there in the opening picture, which shows
everything at once, and gone when the story starts. `light` and `warn` go out when their step ends, unless you write `keep`.

A verb on a thing it cannot change is a mistake, and the build names it: `"wait" is for a screen clock`.

## The command

```sh
node scripts/explain.mjs build queue.story
node scripts/explain.mjs film queue.story --size tall
```

| Option | For | What it does |
| --- | --- | --- |
| `-o page.html` | both | Where the page goes; the pictures and films go beside it |
| `--theme dark` or `light` | both | A page that starts in this theme whatever the reader's system says; a film in it |
| `--logo mark.svg` | both | Your own mark |
| `--size feed`, `tall` or `wide` | `film` | A square, 9:16 or 16:10 |
