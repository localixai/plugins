// The markdown task's cases, as inputs only: `node e2e/calibrate/markdown-cases.mjs` renders each
// with the reference implementation and writes the fixture's visible tests and its hidden checks.
// Review the printed output by eye after any change: it becomes what the agent must match.

import { writeFileSync } from 'node:fs'
import { markdown } from './markdown-reference.mjs'

export const VISIBLE = [
  ['a paragraph', 'Hello world'],
  ['two paragraphs', 'one\n\ntwo'],
  ['a paragraph keeps its line breaks', 'one\ntwo'],
  ['leading spaces of paragraph lines go', '  one\n   two  '],
  ['text is escaped', 'a < b & c > "d"'],
  ['heading levels', '# One\n### Three\n###### Six'],
  ['seven hashes are a paragraph', '####### seven'],
  ['a hash without a space is a paragraph', '#tag'],
  ['closing hashes of a heading go', '## Title ##'],
  ['a thematic break', 'a\n\n---\n\nb'],
  ['thematic breaks with spaces and stars', '* * *\n___'],
  ['fenced code with a language', '```js\nconst a = 1 < 2\n```'],
  ['fenced code keeps blank lines and markers', '```\n# not a heading\n\n*not em*\n```'],
  ['an unclosed fence runs to the end', '```\ncode'],
  ['a block quote', '> quoted\n> text'],
  ['a block quote holds blocks', '> # Title\n>\n> body'],
  ['an unordered list', '- one\n- two\n- three'],
  ['a star list', '* a\n* b'],
  ['a change of bullet starts a new list', '- a\n* b'],
  ['an ordered list', '1. first\n2. second'],
  ['an ordered list with a start', '3. three\n4. four'],
  ['a nested list', '- a\n  - b\n  - c\n- d'],
  ['a list item with a continuation line', '- first line\n  second line'],
  ['a paragraph ends at a list', 'intro\n- item'],
  ['a heading inside a paragraph run', 'text\n# Heading'],
  ['strong', '**bold** text'],
  ['emphasis', '*it* and _it_'],
  ['strong with underscores', '__bold__'],
  ['emphasis inside strong', '**a *b* c**'],
  ['strong inside emphasis', '*a **b** c*'],
  ['three stars', '***both***'],
  ['a star with spaces around is plain', '2 * 3 * 4'],
  ['underscores inside words are plain', 'snake_case_name'],
  ['an unclosed star is plain', '*open'],
  ['a code span', 'use `npm test` now'],
  ['a code span keeps markers and escapes', '`*a* <b>`'],
  ['a double-backtick code span holds a backtick', '`` a ` b ``'],
  ['a link', '[site](https://example.com)'],
  ['a link with a title', '[site](https://example.com "Home")'],
  ['a link text is inline content', '[**bold** link](/x)'],
  ['an image', '![a cat](cat.png)'],
  ['an autolink', 'see <https://example.com/a?b=1&c=2>'],
  ['a less-than that is not an autolink', '<div>'],
  ['backslash escapes', '\\*not em\\* and \\[x\\]'],
  ['a hard break with two spaces', 'one  \ntwo'],
  ['a hard break with a backslash', 'one\\\ntwo'],
]

export const HIDDEN = [
  ['h2 with trailing spaces and hashes', '##   Spaced   ###   '],
  ['a heading of only hashes is empty', '# #'],
  ['a dash break with spaces between', '- - -'],
  ['code inside a list item', '- item\n  ```\n  x\n  ```'],
  ['a quote inside a list', '- a\n  > q'],
  ['a list inside a quote', '> - a\n> - b'],
  ['an ordered list nested in an unordered one', '- a\n  1. x\n  2. y'],
  ['a carriage return line ending', 'one\r\ntwo\r\n\r\nthree'],
  ['emphasis with underscores around a word', 'a _word_ here'],
  ['strong closes at the first fitting run', '**a** b **c**'],
  ['emphasis skips a code span', '*a `*` b*'],
  ['a link with an emphasised word', '[a *b* c](/u "t")'],
  ['an image with a title', '![x](y.png "z")'],
  ['an escaped bracket is no link', '\\[a](b)'],
  ['brackets without a URL are plain', '[just text] here'],
  ['a code span strips one space each side', '`  two  `'],
  ['a backtick run with no closer', '``open'],
  ['ampersands and quotes are escaped in URLs, titles and text', '[q](/a?x=1&y=2 "A & B") "x"'],
  ['one trailing space is dropped', 'a \nb'],
  ['a lone backslash', 'a \\ b'],
  ['a long mixed document', '# Doc\n\nIntro with **bold**, `code` and [a link](/l).\n\n- one\n- two *em*\n\n> note\n\n```sh\nnpm test\n```\n\n---\n\nEnd.'],
]

const render = (cases) => cases.map(([name, input]) => [name, input, markdown(input)])

if (import.meta.url === `file://${process.argv[1]}`) {
  const fixtures = new URL('../fixtures/', import.meta.url).pathname
  const visible = render(VISIBLE)
  const hidden = render(HIDDEN)
  writeFileSync(`${fixtures}markdown/tests/cases.json`, `${JSON.stringify(visible, null, 2)}\n`)
  writeFileSync(`${fixtures}markdown-holdout/cases.json`, `${JSON.stringify(hidden, null, 2)}\n`)
  for (const [name, input, html] of [...visible, ...hidden]) console.log(`── ${name}\n${input}\n→\n${html}\n`)
}
