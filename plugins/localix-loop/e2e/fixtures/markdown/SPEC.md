# The dialect

`markdown(source)` turns this small Markdown dialect into HTML. Everything here is required; what
is not described here is plain text.

## Output

Blocks are joined with one `\n`; there is no newline at the end of the output. In text, `&`, `<`,
`>` and `"` become `&amp;`, `&lt;`, `&gt;` and `&quot;` — everywhere, including inside code, URLs,
titles and `alt` text. Line endings `\r\n` and `\r` count as `\n`.

## Blocks

Blank lines (empty or only spaces) separate blocks and are otherwise dropped. A block starts where
its line starts; nothing may be indented in front of a block marker except where a list item says.

- **Heading**: 1 to 6 `#`, then a space or the end of the line: `<h1>`…`<h6>`. The text is trimmed,
  and a closing run of `#` is dropped when it is the whole text or follows a space. `#5` and
  `####### x` are paragraphs. The text is inline content.
- **Thematic break**: a line of three or more of the same character, `-`, `*` or `_`, with any
  spaces between them and after: `<hr>`. It wins over a list item (`- - -` is a break).
- **Fenced code**: a line ` ``` ` optionally followed by a language name (letters, digits, `_`,
  `+`, `-`), up to a line that is exactly ` ``` ` (trailing spaces allowed) or the end of the
  source. The lines in between are kept as they are, each followed by `\n`, escaped and never
  processed further: `<pre><code class="language-js">…</code></pre>`, without the `class` when no
  language is given.
- **Block quote**: consecutive lines starting with `>`. One `>` and one space after it, if there is
  one, are removed from each line, and the rest is parsed as blocks:
  `<blockquote>\n…\n</blockquote>`.
- **List**: consecutive items of one kind. An unordered item starts with `-` or `*` and one or more
  spaces; a change of the bullet character ends the list and starts a new one. An ordered item
  starts with 1 to 9 digits, `.` and one or more spaces; the list is `<ol start="N">` when its first
  number is not 1. The lines after an item's first line that start with two spaces belong to it,
  with those two spaces removed; the item's text is parsed as blocks. Every list is tight: a
  paragraph directly inside an item is written without `<p>` (one inside a quote in the item
  keeps it). An item is `<li>` + its blocks joined by `\n`
  + `</li>`, with one more `\n` before `</li>` when it has more than one block. A list is
  `<ul>\n` + its items joined by `\n` + `\n</ul>`. A blank line or any other line ends the list.
- **Paragraph**: any other line, and the lines after it up to a blank line or a line that starts
  another block. Leading spaces of each line and trailing spaces of the last are removed. The
  lines stay joined by `\n`: `<p>…</p>`. The text is inline content.

## Inline content

Read left to right; the first rule that applies at a position wins.

- **Backslash**: `\` before an ASCII punctuation character gives that character as plain text.
  `\` at the end of a line is a hard break (below). Any other `\` is plain text.
- **Hard break**: two or more spaces, or a backslash, at the end of a line inside a paragraph:
  `<br>` followed by the `\n`. One space at the end of a line is dropped.
- **Code span**: a run of N backticks up to the next run of exactly N backticks:
  `<code>…</code>`. Line ends inside become spaces; when the content both starts and ends with a
  space and is not only spaces, one space is removed from each end. Nothing inside is processed.
  A run with no closing run is plain text.
- **Image**: `![alt](url)` or `![alt](url "title")`: `<img src="url" alt="alt">`, with
  ` title="title"` at the end when there is one. The URL has no spaces or parentheses; `alt` is the
  bracketed text as written (escaped, not processed).
- **Link**: `[text](url)` or `[text](url "title")`: `<a href="url">text</a>` (and
  ` title="title"` after `href`). The text is inline content; square brackets inside it must
  balance. Brackets not followed by a valid `(…)` are plain text.
- **Autolink**: `<http://…>` or `<https://…>` with no spaces or `<`/`>` inside:
  `<a href="url">url</a>`. Any other `<` is plain text.
- **Emphasis**: a run of `*` or of `_`. A run opens when the character after it is not a space and
  not the end, and, for `_`, the character before it is not a letter or a digit. It closes at the
  first later run of the same character that follows a non-space character (for `_`, also not
  followed by a letter or digit) and has a fitting length — skipping backslash escapes and code
  spans on the way:
  - a run of 3 or more tries first to pair with a closing run of 3 or more:
    `<em><strong>…</strong></em>`;
  - then a run of 2 or more with a closing run of 2 or more: `<strong>…</strong>`;
  - then a single opening character with a closing run of exactly 1 or of 3 or more:
    `<em>…</em>`.

  The content between must not be empty and is inline content. A run that does not open, or finds
  no closer, is plain text.
