---
title: API reference
description:
  Every entry point and export of flowdown, and every prop of `<Markdown>`.
---

# API reference

Every entry point and export of flowdown, and every prop of `<Markdown>`.

## Entry points

| Import                             | Holds                                                                     | Needs                    |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------ |
| `@localix-ai/flowdown`             | `<Markdown>`, its components, types and labels. No dependencies.          | `react` 18.2 or 19       |
| `@localix-ai/flowdown/styles.css`  | The stylesheet and its `--fd-*` tokens.                                   |                          |
| `@localix-ai/flowdown/static`      | `renderToHtml`: the same HTML as text. No React.                          |                          |
| `@localix-ai/flowdown/dom`         | `mount`: a page with no framework. No React.                              | a browser                |
| `@localix-ai/flowdown/element`     | `defineMarkdownElement`: a custom element. No React.                      | a browser                |
| `@localix-ai/flowdown/tui`         | `renderToAnsi`: the rows of a terminal. No React.                         |                          |
| `@localix-ai/flowdown/tui/diagram` | `drawDiagram`: Mermaid in a terminal. No React.                           |                          |
| `@localix-ai/flowdown/document`    | A growing text as blocks, for a target of your own.                       |                          |
| `@localix-ai/flowdown/engine`      | The parser alone: `parse` and `toHtml`.                                   |                          |
| `@localix-ai/flowdown/remark`      | The dialect as a remark plugin, blocks, headings, helpers. No React.      |                          |
| `@localix-ai/flowdown/stream`      | Completing a partial reply, without React.                                |                          |
| `@localix-ai/flowdown/prompt`      | The instructions that teach a model the dialect. Plain text.              |                          |
| `@localix-ai/flowdown/html`        | The raw HTML stage (reader and sanitizer).                                |                          |
| `@localix-ai/flowdown/math`        | The math stage.                                                           | `katex` 0.16 or later    |
| `@localix-ai/flowdown/highlight`   | A highlighter for fenced code.                                            | `highlight.js` 11        |
| `@localix-ai/flowdown/mermaid`     | The diagram renderer, for a page that draws ` ```mermaid ` fences itself. | `mermaid`, loaded by you |

The package is ESM only. Every module that uses React hooks starts with `'use client'`.
Only `@localix-ai/flowdown` itself imports React. `/static`, `/tui`, `/document`, `/engine`, `/remark`,
`/stream` and `/prompt` touch no page either and run anywhere; `/dom` and `/element` need a browser.
`@localix-ai/flowdown/react` is the same entry as `@localix-ai/flowdown`.

## `<Markdown>`

```tsx
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

;<Markdown streaming={!done}>{text}</Markdown>
```

| Prop           | Type                                    | Default            | What it does |
| -------------- | --------------------------------------- | ------------------ | ------------ |
| `children`     | `string`                                |                    | The Markdown. While streaming, the whole text so far, not the new part. |
| `streaming`    | `boolean`                               | `false`            | The text is still arriving: its unfinished end is completed and a caret follows it. See [Streaming](streaming.md). |
| `caret`        | `boolean`                               | `streaming`        | Show the caret after streaming text. |
| `smooth`       | `boolean \| number`                     | `false`            | Show a streaming reply at an even pace, in whole words; a number is the time in ms a burst takes to show. See [Streaming](streaming.md#smoothing). |
| `components`   | `MarkdownComponents`                    |                    | Your own elements for any tag or the dialect's, and `diagram` / `tree` for the two fences that are not code. Keep the object stable. See [Components](components.md). |
| `extensions`   | `Extension[]`                           |                    | Your own syntax: inline rules, fences, passes over the tree, on each block. Keep the list stable. See [Extensions](remark.md#your-own-syntax-in-markdown). |
| `headingIds`   | `boolean`                               | `false`            | Give headings ids (`setup`, `setup-1`), the ids `extractHeadings` returns. |
| `html`         | `boolean \| StageOption<Extension>`     | `true`             | Raw HTML. `true` loads the reader the first time a document holds HTML and leaves the tags out until then; `html` from `@localix-ai/flowdown/html` reads it in the first render; `false` drops raw HTML. See [Security](security.md). |
| `math`         | `StageOption<Extension>`                | `null`             | Typeset `$…$`, `$$…$$` and ` ```math `: `@localix-ai/flowdown/math`, or a loader for it. See [Math](math.md). |
| `mermaid`      | `MermaidLoader \| null`                 | `null`             | Draw ` ```mermaid ` fences: `() => import('mermaid')`. See [Diagrams](diagrams.md). |
| `highlight`    | `Highlighter \| null`                   | `null`             | Highlight fenced code. See [Highlighting](highlighting.md). |
| `labels`       | `LabelOverrides`                        | `DEFAULT_LABELS`   | The words the renderer adds, for another language. See [Components](components.md#labels). |
| `urlTransform` | `UrlTransform \| null`                  | `defaultUrlTransform` | Rewrite or refuse a link or image URL. See [Security](security.md#links-and-images). |
| `className`    | `string`                                |                    | Added to the root element beside `flowdown`. |
| `unstyled`     | `boolean`                               | `false`            | Leaves the `flowdown` class off the root, so the stylesheet does not apply: for a surface drawn entirely by `components`. |

The root element is a `div.flowdown`. While streaming it has `data-streaming`, and
`data-caret` while the caret shows.

Functions and objects passed as props are compared by reference. Define loaders, the highlighter,
`components` and `labels` once (at module level or in `useMemo`); a new one on every render makes
every block render again.

## `@localix-ai/flowdown`

### Components

| Export                 | Draws                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `Callout`              | `blockquote`: a typed callout, or a plain quote.                                         |
| `Code`                 | `code`: inline or fenced code, highlighted when a highlighter is set.                    |
| `CodeBlock`            | `pre`: the fenced block with its language, download and copy buttons.                   |
| `Diagram`              | A Mermaid diagram from `source`.                                                         |
| `FileTree`             | A directory tree from `source`, the body of a ` ```tree ` fence. `getIcon` picks icons.  |
| `Tabs`, `Tab`          | `answer-tabs` and `answer-tab`: the `[!TABS]` form.                                      |

### Helpers

| Export                              | Returns                                                     |
| ----------------------------------- | ----------------------------------------------------------- |
| `extractHeadings(markdown)`         | `MarkdownHeading[]`: `{ depth, text, id }` for each heading. |
| `getLanguage(className)`            | The language of a `language-*` class, or `undefined`.       |
| `childrenToText(children)`          | The text of React children.                                 |
| `isCodeBlock(children, className)`  | Whether a `code` element is a block rather than inline.     |
| `DEFAULT_LABELS`                    | The English labels, a `MarkdownLabels`.                     |

### Types

| Type                         | Shape                                                                       |
| ---------------------------- | --------------------------------------------------------------------------- |
| `MarkdownProps`              | The props above.                                                            |
| `Components`                 | The element map: a component for any tag name, which gets the tag's props and `node`. |
| `Highlighter`                | `(code: string, language: string) => string \| null`: HTML, escaped, or `null` to leave the code plain. |
| `StageLoader<T>`             | `() => Promise<T \| { default: T }>`: a dynamic `import()` of a stage.      |
| `StageOption<T>`             | `T \| StageLoader<T> \| null`.                                              |
| `Extension`                  | `{ name, inline?, fences?, transform? }`: syntax added to the parser. The HTML and math stages are extensions. |
| `InlineRule`, `InlineState`, `FenceRule` | The parts of an extension. See [Extensions](remark.md#your-own-syntax-in-markdown). |
| `Node`                       | A node of the parsed tree: `{ type, children?, value?, position?, data? }` and the fields of its kind. |
| `UrlTransform`               | `(url, key, node) => string \| null \| undefined`.                         |
| `MermaidLoader`              | `() => Promise<Mermaid \| { default: Mermaid }>`.                           |
| `MarkdownLabels`             | Every label. `LabelOverrides` is the same with every key optional.          |
| `FileTreeProps`              | `{ source: string; getIcon?: (row: TreeRow, open: boolean) => TreeIcon }`.   |
| `TreeRow`                    | `{ depth, name, comment, folder, path, parent }`: one row of a tree.        |
| `TreeIcon`                   | A component that takes SVG props.                                           |
| `MarkdownHeading`            | `{ depth: number; text: string; id: string }`.                              |

A stage loader is called once per `<Markdown>`, the first time its document needs the stage. A
load that fails leaves the document readable without it.

## `@localix-ai/flowdown/static`, `/dom`, `/element`, `/tui`

See [Other targets](targets.md).

| Export                                   | What it does                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `renderToHtml(markdown, options?)`       | `/static`. The HTML `<Markdown>` draws, as text. `options.streaming` completes an unfinished end.        |
| `mount(target, options?)`                | `/dom`. A `Mounted`: `update(markdown, { streaming })`, `destroy()`, `element`.                          |
| `defineMarkdownElement(name?, options?)` | `/element`. Registers `<flow-down>`: a `markdown` property and a `streaming` attribute.                  |
| `renderToAnsi(markdown, options?)`       | `/tui`. Text for a terminal; `width`, `color`, `streaming`, `highlight`, `math`, `labels`, `extensions`. |
| `renderToLines(markdown, options?)`      | `/tui`. The same as rows: `Line[]`, each a list of `{ text, style }`.                                    |
| `createTerminalView(options?)`           | `/tui`. A view for a reply that streams: `render(text, { streaming, width })`.                           |
| `toAnsi(lines, color?)`                  | `/tui`. Rows as text with escape sequences, or without.                                                  |
| `textWidth(text)`, `lineWidth(line)`     | `/tui`. The columns a text or a row takes.                                                               |
| `printable(text)`                        | `/tui`. The text with what a terminal would act on written out as text.                                  |
| `drawDiagram(source, columns)`           | `/tui/diagram`. A Mermaid diagram as rows, or null: `diagrams`.                                           |

The options of `/static`, `/dom` and `/element` are the props of `<Markdown>` that are not React's:
`extensions`, `headingIds`, `html`, `math`, `highlight`, `labels`, `urlTransform`, `className`,
`unstyled`, `caret`, and `components`, `diagram` and `tree` for drawing of your own. `html` and
`math` take the extension itself (`import { html } from '@localix-ai/flowdown/html'`), not a loader.

## `@localix-ai/flowdown/document`, `/engine`

| Export                          | What it is                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `createDocument(options?)`      | `/document`. `update(text, { streaming, math, headingIds })` gives a `DocumentState`: `blocks`, `closer`, `growing`, `headingIds`. An unchanged block is the same object. With `{ refs: true }` a text with link reference definitions is cut into blocks too, each with the `refs` to pass to `parse`; without it such a text is one block. |
| `usesMath(blocks)`, `usesHtml(blocks)`, `usesRareEntity(blocks)` | `/document`. Whether the document needs a stage a renderer loads on demand. |
| `splitBlocks(markdown)`         | `/document`. The top-level blocks.                                                  |
| `flowdownDialect`, `formOf(node)`    | `/document`. The dialect as an extension for `parse`, and the `Form` it marked a node as: `{ form, kind?, title?, label? }`. |
| `parse(markdown, options?)`     | `/engine`. The tree of a text. `refs` are link definitions from the rest of a document, for a text that is one block of it. |
| `definitions(markdown)`         | `/engine`. The link reference definitions a text holds, by label: its blocks are read, not what they say. |
| `toHtml(tree, options?)`        | `/engine`. The tree as HTML text.                                                   |
| `visit(tree, visitor)`, `toText(node)` | `/engine`. A walk over a tree, and a node's plain text.                      |

## `@localix-ai/flowdown/remark`

See [Extensions and remark](remark.md). The entry has no dependencies: unified is your pipeline's.

| Export                                              | What it is                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| `remarkFlowdown`                                         | The dialect as a remark plugin: callouts, forms, quote sources, figures, section numbers. Use it after `remark-gfm`. |
| `remarkAnswerBlocks`                                | The same plugin under its older name.                                           |
| `sanitizeSchemaFor(schema)`                         | A `rehype-sanitize` schema with the dialect's classes, attributes and elements added. |
| `extractHeadings(markdown)`                         | Every heading with its id.                                                      |
| `remarkHeadingIds`                                  | Gives each heading its id.                                                      |
| `headingIdsByOffset(markdown)`                      | `Map<offset, id>` for every heading.                                            |
| `splitBlocks(markdown)`                             | `MarkdownBlock[]`: the top-level blocks, `{ source, offset, line }`.            |
| `createBlockSplitter()`                             | A `BlockSplitter`: `split(markdown)` for a growing text, reusing unchanged blocks; `lexed`, the characters scanned so far. |
| `escapeLiteralDollars(markdown)`                    | The text with every `$` that is not a math delimiter escaped.                   |
| `isLiteralDollar(text, index)`                      | Whether one `$` is a price or a shell variable.                                 |
| `hasMathSyntax(markdown)`, `hasHtmlSyntax(markdown)` | Whether the text holds math, or raw HTML, outside code.                        |
| `markdownProseWithoutCode(markdown, mathFences?)`   | The text with code blanked out, same length, code read as the parser reads it.  |
| `parseFileTree(source)`                             | `TreeRow[]` from a ` ```tree ` fence body.                                      |
| `parseCalloutMarker(text)`                          | `{ kind, title, consumed }` for a `[!NOTE]`-style marker, or `null`.            |
| `parseContainerMarker(text)`                        | The same for `[!STEPS]`, `[!TABS]`, `[!STATS]`, `[!PROS]`, `[!CONS]`, `[!DETAILS]`, `[!SOURCES]`. |
| `containerMarker(kind)`                             | The marker text for a kind: `[!STEPS]`.                                         |
| `CALLOUT_KINDS`                                     | `note`, `tip`, `important`, `warning`, `caution`.                               |
| `CONTAINER_KINDS`                                   | `steps`, `tabs`, `stats`, `pros`, `cons`, `details`, `sources`.                 |
| `DIAGRAM_FENCE_LANGUAGE`, `TREE_FENCE_LANGUAGE`     | `'mermaid'` and `'tree'`.                                                       |
| `DIAGRAM_KINDS`                                     | The Mermaid kinds the prompt teaches.                                           |
| `ANSWER_FORM_EXAMPLES`                              | The examples the prompt shows.                                                  |
| `ATTRIBUTION_PREFIX`                                | The pattern of a quote's source line, `— Author`.                               |

Types: `MarkdownHeading`, `MarkdownBlock`, `BlockSplitter`, `TreeRow`.

## `@localix-ai/flowdown/stream`

See [Streaming](streaming.md#without-react).

| Export                                 | What it does                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `closePartialMarkdown(text)`           | Completes or hides the constructs a partial reply ends inside: a fence, `**bold`, a link, a formula, a half-typed marker. Never apply it to the final text. |
| `openFenceBody(text)`                  | The body of the code fence `text` ends inside, or `null` when every fence is closed. |
| `isGrowingFence(growing, source)`      | Whether a block's source is that fence body: the one block still being written. |
| `splitBlocks(markdown)`                | The top-level blocks.                                                         |

## `@localix-ai/flowdown/prompt`

See [Prompting](prompting.md).

| Export                                   | What it is                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `answerFormatPrompt(options?)`           | The section that teaches the dialect. Options: `header`, `math`, `diagrams`. |
| `answerFormsPrinciple(header?)`          | Its first line alone, for a system prompt's leading rules.              |
| `ANSWER_FORMAT_HEADER`                   | `'# Answer formatting'`.                                                |
| `ANSWER_FORM_EXAMPLES`                   | The examples, as arrays of lines.                                       |
| `CALLOUT_KINDS`, `DIAGRAM_KINDS`         | The callout kinds and the Mermaid diagram kinds, for a prompt of your own. |
| `DIAGRAM_FENCE_LANGUAGE`, `TREE_FENCE_LANGUAGE` | `'mermaid'` and `'tree'`.                                         |
| `AnswerFormatOptions`                    | The options' type.                                                      |

## `@localix-ai/flowdown/html`

| Export               | What it is                                                                 |
| -------------------- | -------------------------------------------------------------------------- |
| `html` (and default) | The raw HTML stage, an `Extension`: reads the HTML in a block, sanitizes it and makes elements of it. |

It is its own entry, fetched only when a document holds HTML, and it brings every HTML5 character
reference with it (`&nrarr;`); the main entry knows the 253 of HTML 4 and fetches the rest when a
document uses one.

## `@localix-ai/flowdown/math`

| Export                          | What it is                                                         |
| ------------------------------- | ------------------------------------------------------------------ |
| `math` (and default)            | The math stage, an `Extension`: `$…$`, `$$…$$` and ` ```math `, typeset with KaTeX and cached by expression. |
| `typesetMath(source, display)`  | One expression typeset: KaTeX's HTML, or its error form.           |

Import `katex/dist/katex.min.css` on the page.

## `@localix-ai/flowdown/highlight`

| Export                            | What it is                                                                 |
| --------------------------------- | -------------------------------------------------------------------------- |
| `highlight` (and default)         | A `Highlighter` on highlight.js: HTML, or `null` for a language it does not know. |
| `highlightCode(code, language?)`  | The same, returning escaped plain text instead of `null`.                  |

Languages: Bash, CSS, JavaScript, JSON, Markdown, SQL, TypeScript, HTML/XML and YAML; see
[Highlighting](highlighting.md#languages).

## `@localix-ai/flowdown/mermaid`

For a page that draws ` ```mermaid ` fences itself, with `components.diagram`. See
[Diagrams](diagrams.md#your-own-diagram).

| Export                         | What it is                                                                  |
| ------------------------------ | --------------------------------------------------------------------------- |
| `mermaidRendererFor(load)`     | The page's one renderer: `peek(source, look)` for an SVG already drawn, `render(source, look, signal?)` to draw one. The same queue and cache `<Markdown mermaid>` uses. |
| `resolveMermaidLook(element)`  | The Mermaid configuration from the `--fd-*` tokens around `element`.        |
| `MermaidEngine`, `MermaidLoader`, `MermaidRenderer`, `MermaidLook` | Their types.            |
# Compared with similar libraries

flowdown next to five other React Markdown renderers: Streamdown 2.7, react-markdown 10,
markdown-to-jsx 9.10, markstream-react 2.0 and marked-react 4. Each one is set up the way its own
README sets up a chat, without plugins, and gets the same replies.

Every figure and mark here comes from a script in [bench](../bench) that you can rerun. The few rows
taken from a library's documentation say so. The sizes, package counts and feature marks were
rerun and checked with Claude Fable 5.2 on 2026-11-10
([what was checked](../bench/README.md#checked-with-claude-fable-52)).

## While a reply streams

What the reader sees in a frame where the reply stops mid-syntax.

| Library | Unfinished `**bold` | Half-typed link | Open code fence | Half a table row |
| :--- | :---: | :---: | :---: | :---: |
| **flowdown** | ✅ bold | ✅ its text | ✅ | ✅ |
| Streamdown | ✅ bold | ✅ its text | ✅ | ✅ |
| react-markdown | ❌ `**` shows | ❌ `[`, `(` show | ✅ | ✅ |
| markdown-to-jsx | ➖ held back¹ | ✅ its text | ✅ | ✅ |
| markstream | ✅ bold | ✅ its text | ✅ | ✅ |
| marked-react | ❌ `**` shows | ❌ `[`, `(` show | ✅ | ✅ |

¹ It waits for the closing `**`, so the word shows unbolded until then.

## Markdown

All six draw tables, task lists, strikethrough and bare links.

| Library | Footnotes | GitHub alerts | Raw HTML, no setup |
| :--- | :---: | :---: | :---: |
| **flowdown** | ✅ | ✅ | ✅ |
| Streamdown | ✅ | ❌ | ✅ |
| react-markdown | ✅ | ❌ | ❌ needs rehype-raw |
| markdown-to-jsx | ✅ | ✅ | ✅ |
| markstream | ✅ | ❌ | ✅ |
| marked-react | ❌ | ❌ | ❌ |

All six drop `onerror` handlers and `<script>`, render on the server with `renderToString`, and
leave no `javascript:` link that runs. marked-react keeps the link, but React 19 swaps its address
for one that only throws.

How these are checked: the same inputs go through every renderer, and each mark is a check on the
DOM it drew ([bench/src/features.tsx](../bench/src/features.tsx)). The markup behind every mark is
in [bench/results/features.json](../bench/results/features.json).

## In your project

| Library | Download, gzip | Packages installed | Styles | Licence |
| :--- | ---: | ---: | :--- | :--- |
| **flowdown** | 36.3 KB | 1 | Own CSS, light and dark | MIT |
| Streamdown | 155.5 KB | 118 | Tailwind classes; the page needs Tailwind | Apache-2.0 |
| react-markdown | 50.0 KB | 82 | None | MIT |
| markdown-to-jsx | 31.0 KB | 1 | None | MIT |
| markstream | 211.5 KB | 19 | Own CSS, or Tailwind | MIT |
| marked-react | 26.9 KB | 3 | None | MIT |

- **Download** is what loads with the component. Each library is bundled as a page's bundler would
  do it: a production build, minified and gzipped, without React; react-markdown with remark-gfm
  ([bench/src/size.ts](../bench/src/size.ts)).
- **Loaded on demand.** flowdown fetches its HTML reader and the full table of HTML5 character
  references (14 KB together) only for a reply that needs them. Streamdown loads its HTML parser up
  front. Packages a renderer loads only when a reply needs them (KaTeX, Mermaid, D2) are not counted
  for any library.
- **Highlighting.** flowdown with code highlighting for 23 languages is 68 KB.
- **Packages installed** counts dependencies all the way down, read from the lockfile, without
  React ([bench/src/install.ts](../bench/src/install.ts)).

## Code, math and diagrams

From each library's documentation, not measured.

| Library | Code highlighting | Math | Diagrams |
| :--- | :--- | :--- | :--- |
| **flowdown** | highlight.js, `@localix-ai/flowdown/highlight` | KaTeX | Mermaid |
| Streamdown | Shiki plugin | KaTeX plugin | Mermaid plugin |
| react-markdown | rehype plugin | remark and rehype plugins | Your component |
| markdown-to-jsx | Your component | — | Your component |
| markstream | stream-diffs | KaTeX | Mermaid, D2 |
| marked-react | Your renderer | — | — |

## Speed while streaming

Main-thread time to stream a whole reply, one update per animation frame, in milliseconds. Lower is
better.

| Library | Chat, 5k | Answer, 20k | Code, 50k | Tables, 20k | Answer, 100k | Thread of 30 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **flowdown** | **9** | **26** | **42** | **26** | **152** | **43** |
| Streamdown | 51 | 291 | 5,926 | 4,248 | 6,529 | 137 |
| react-markdown | 213 | 3,002 | 3,808 | 3,473 | stopped at 65% | 16,506 |
| markdown-to-jsx | 15 | 127 | 63 | 173 | 2,393 | 591 |
| markstream | 41 | 331 | 1,076 | 908 | 5,714 | 133 |
| marked-react | 37 | 298 | 80 | 280 | 7,709 | 1,765 |

- **Where flowdown wins: everywhere here, and most on length.** It parses again only the block
  still being written, and reads only the new lines of a growing code block, so a 100k reply and a
  30-reply thread cost about as much per update as the first lines.
- **Where the others come close: short replies and one long code block.** markdown-to-jsx is within
  6 ms on a 5k chat answer, and both it and marked-react are within 2× on 50k of code.
  markdown-to-jsx holds unfinished syntax back instead of repairing it.
- **Why react-markdown is slowest.** It parses the whole text again on every update.

How speed is measured: on an Apple M5 in Bun 1.4.4, three runs of each stream and the median
kept. flowdown's row is the whole table three times over; each other row is the mean of five to
seven such runs made over four days, because one run differs from the next by a tenth with how busy
the machine is, and those renderers did not change in between. Pages are drawn with
happy-dom, not a real browser, so the figures compare renderers rather than predict a real page.
Every scenario, chunk pattern and percentile is in
[bench/results/latest.md](../bench/results/latest.md).

### In a real browser

The same replies streamed token by token in Chromium, six updates per animation frame, read from the
browser's own counters. Main-thread time in milliseconds: script, style, layout and paint together,
with script alone in brackets. Lower is better.

| Library | Chat, 5k | Answer, 20k | Tables, 20k | Code, 50k | Answer, 100k |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **flowdown** | 266 (**139**) | **789** (**298**) | **521** (**266**) | **3,279** (**690**) | **6,353** (**2,417**) |
| Streamdown | 569 (490) | 2,872 (2,445) | 18,911 (18,531) | 25,263 (20,219) | 19,005 (16,989) |
| react-markdown | 975 (915) | 13,288 (13,008) | 15,389 (15,041) | 14,315 (11,265) | stopped at 35% |
| markdown-to-jsx | **217** (147) | 2,058 (1,669) | 2,281 (1,875) | 5,285 (837) | 19,042 (17,314) |
| markstream | 525 (424) | 2,829 (2,146) | 5,002 (4,312) | 10,382 (6,813) | 28,066 (23,914) |
| marked-react | 280 (201) | 2,307 (1,967) | 2,179 (1,811) | 4,980 (715) | 25,799 (24,015) |

- **The order holds, the gaps are smaller.** A browser lays the page out and paints it for every
  renderer alike, and that is most of what flowdown has left: on 50k of code it spends 0.7 s in
  script and 3.3 s in all.
- **Behind on a short chat answer.** There markdown-to-jsx takes less of the whole main thread,
  217 ms against flowdown's 266, though more script, 147 ms against 139: on a reply that short,
  laying out and painting flowdown's styled page costs more than the script it saves. flowdown is
  first in every other cell, in script and over the whole main thread.

How this is measured: Chromium 156 on the same Apple M5, the median of three runs, every renderer
in turn so a slow minute falls on all of them, all of them measured again in one run. The run takes
45 minutes and no two runs agree: flowdown's script time on the 100k answer was 1.2 s in the run
before this one and is 2.4 s in this one, for the same code measured an hour apart, so read the
rows against each other, not as what a page will take. flowdown is drawn with its
stylesheet, the others as their components leave them. Every number is in
[bench/results/browser.md](../bench/results/browser.md).

## Parser speed

The parser alone, with no React and no DOM: megabytes of Markdown read in a second, each text of
the benchmark parsed whole. Higher is better.

| Parser | Writes | Bun (JavaScriptCore) | Node (V8) |
| :--- | :--- | ---: | ---: |
| **flowdown** | a tree | **138** | **182** |
| markdown-it | HTML | 38 | 39 |
| marked | HTML | 28 | 46 |
| micromark | HTML | 3 | 4 |
| mdast-util-from-markdown | a tree | 3 | 3 |

- **What is compared.** flowdown's parser is the one `<Markdown>` runs.
  mdast-util-from-markdown is remark's, the one react-markdown and Streamdown run; micromark is the
  tokenizer under it. All read GitHub's extensions: tables, task lists, strikethrough, autolinks
  and, except marked, footnotes.
- **A tree against HTML.** marked and markdown-it write HTML and build no tree. flowdown
  writing HTML from its tree reads 103 and 129 MB in a second.
- **Where the trees differ.** mdast gives every node its position in the source; flowdown's
  tree gives positions to blocks only, which is part of the gap.
- **In a reply's terms.** A 100k-character reply is parsed whole in under 0.9 ms, so the parser is
  a small share of what streaming one costs: the rest is React and the DOM.

How it is measured: the median of three runs on an Apple M5, each parser in a process of its own,
in Bun 1.4.4 and Node 25.6.1. Every text, and what each parser read in it, is in
[bench/results/parse.md](../bench/results/parse.md).

## Which one to pick

- **flowdown.** For an AI chat or assistant whose replies run long, threads that grow, and
  documentation. It repairs unfinished syntax, comes styled, and is one package of 36 KB with its
  own parser. It does not take remark or rehype plugins.
- **markdown-to-jsx.** When a small, unstyled renderer for short replies is enough. It is one
  package and 31 KB. It slows down on very long replies and threads, and ships no styles.
- **Streamdown.** If the app is already on Tailwind and shadcn/ui. It comes from Vercel, with
  plugins for Shiki, math, Mermaid and CJK.
- **react-markdown.** For finished Markdown and the remark and rehype plugins, not for streaming.
- **markstream.** For D2 diagrams and code diffs as a reply streams. It is the largest download.
- **marked-react.** For small, finished Markdown. It has no streaming repairs, footnotes or raw
  HTML.

## Run it yourself

From `bench/`:

```sh
bun run size      # download sizes
bun run features  # what each renderer draws
bun run deps      # packages installed, licence, styles
bun run bench     # streaming speed, about half an hour
bun run charts    # redraw the README chart from the results
```

flowdown's answer forms (steps, tabs, stats, pros and cons, folded sections, sources) are its
own dialect, so they are not
compared here.
---
title: Components
description:
  Replace any element the renderer draws with your own, wrap the built-in ones, and translate the
  words it adds.
---

# Components

`components` maps an element to the React component that draws it, the map react-markdown made
familiar:

```tsx
import { Markdown, type Components } from '@localix-ai/flowdown'
import { Link } from './router'

const components: Components = {
  a: ({ node, href = '', ...props }) =>
    href.startsWith('/') ? (
      <Link to={href} {...props} />
    ) : (
      <a href={href} target="_blank" rel="noreferrer" {...props} />
    ),
}

;<Markdown components={components}>{text}</Markdown>
```

Each component receives the element's attributes as props, its `children`, and `node`, the node of
the parsed tree it was made from. Leave `node` out of what you spread onto the DOM.

> [!IMPORTANT] Keep `components` stable
> Define the map at module level, or in `useMemo`. Blocks are remembered between updates, and a new
> `components` object on every render redraws every block on every token, which undoes most of
> [streaming](streaming.md)'s work.

## What is drawn by default

| Element         | Drawn by    | What it adds                                                                     |
| --------------- | ----------- | -------------------------------------------------------------------------------- |
| `blockquote`    | `Callout`   | A `> [!NOTE]`-style quote becomes `aside.fd-callout` with `role="note"`. Other quotes stay quotes. |
| `table`         | `Table`     | A `div.fd-table` around it that scrolls sideways.                                |
| `answer-tabs`   | `Tabs`      | The `[!TABS]` form: a tab list with the WAI-ARIA tabs keys.                       |
| `answer-tab`    | `Tab`       | One tab's panel; its label is in `data-label`.                                    |
| `pre`           | `CodeBlock` | `figure.fd-code` with the language, a download and a copy button.                |
| `code`          | `Code`      | Highlighting, when a [highlighter](highlighting.md) is set.                       |
| ` ```mermaid `  | `Diagram`   | The [diagram](diagrams.md).                                                       |
| ` ```tree `     | `FileTree`  | A directory tree with folders that open and close.                                |

Every other element (`p`, `a`, `img`, `ol`, `h2`, …) is the plain HTML element.

Your `components` replace these, with one exception: ` ```mermaid ` and ` ```tree ` fences never
reach your `code` or `pre`. A `pre` you pass draws every other fenced block, and a `code` you pass
draws every other piece of code. To draw the two fences yourself, pass `diagram` and `tree`:

```tsx
import { Markdown, type MarkdownComponents } from '@localix-ai/flowdown'

const components: MarkdownComponents = {
  // `growing`: this is the fence still being written. Every diagram above it is complete.
  diagram: ({ source, growing }) => (growing ? <Placeholder /> : <MyDiagram source={source} />),
  tree: ({ source }) => <MyTree source={source} />,
}

<Markdown streaming={!done} components={components}>{reply}</Markdown>
```

## Wrap a built-in component

The built-in components are exported, so you can add to them instead of starting over. A code block
with a "Run" button, keeping the language bar, the copy button and highlighting:

```tsx
import { CodeBlock, childrenToText, getLanguage, type Components } from '@localix-ai/flowdown'

const components: Components = {
  pre: (props) => {
    const code = props.children as React.ReactElement<{ className?: string; children?: unknown }>
    const language = getLanguage(code.props.className)
    return (
      <div className="runnable">
        <CodeBlock {...props} />
        {language === 'sql' && (
          <button onClick={() => runQuery(childrenToText(code.props.children as never))}>Run</button>
        )}
      </div>
    )
  },
}
```

`Code` inside your `pre` still highlights: the inner `code` is drawn by `Code` unless you replace
it too.

## Style the dialect's elements

The forms are plain HTML elements with `fd-` classes and data attributes, so most changes are CSS;
see [Styling](styling.md). To change their markup, override the HTML element and check the class:

| Form          | Element                                                  |
| ------------- | -------------------------------------------------------- |
| Callout       | `blockquote` with `data-callout` and `data-callout-title` |
| Steps         | `ol.fd-steps`, each item a `div.fd-step-head` (title, meta) and `div.fd-step-body` |
| Stats         | `ul.fd-stats`, each item a `div.fd-stat`               |
| Pros and cons | `div.fd-verdicts`, each side an `aside.fd-verdict` with `data-verdict="pros"` or `"cons"` |
| Tabs          | `answer-tabs` with `answer-tab` children                 |
| Folded section | `details.fd-details` with its `summary`                |
| Sources       | `ul.fd-sources`, each item a `div.fd-source` holding the link |
| Code file name | `data-title` on the fence's `code`                      |
| Quote source  | `footer.fd-quote-source`                                |
| Figure        | `figure.fd-figure` with a `figcaption`                  |
| Section number | `span.fd-section-number` at the start of a heading      |

A form with a title (`> [!STEPS] Plan`) is wrapped in `div.fd-form`, the title a `p.fd-steps-title`
(`fd-tabs-title`, `fd-stats-title`, …) before the form.

```tsx
const components: Components = {
  ol: ({ node, className, ...props }) =>
    className === 'fd-steps' ? (
      <ol className={`${className} my-timeline`} {...props} />
    ) : (
      <ol className={className} {...props} />
    ),
}
```

A callout's component receives the kind in `data-callout` (`note`, `tip`, `important`, `warning`,
`caution`) and the author's title, if any, in `data-callout-title`:

```tsx
import { Callout, type Components } from '@localix-ai/flowdown'

const components: Components = {
  blockquote: (props) =>
    props['data-callout'] === 'caution' ? <DangerBanner>{props.children}</DangerBanner> : <Callout {...props} />,
}
```

## Use the components on their own

`FileTree` draws a tree from the body of a ` ```tree ` fence anywhere in your page:

```tsx
import { FileTree } from '@localix-ai/flowdown'

;<FileTree source={'src/\n├── index.ts\n└── app/\n    └── App.tsx'} />
```

Pass `getIcon(row, open)` to choose the icon of each row; `row` is a `TreeRow` with its `name`,
`depth`, `path`, `folder` and `comment`.

`Diagram` takes `source` and draws it with the Mermaid loader of the `<Markdown>` it is inside;
outside one, it shows the source.

## Helpers

| Helper                            | Returns                                                         |
| --------------------------------- | --------------------------------------------------------------- |
| `getLanguage(className)`          | The language of a `language-*` class: `'ts'` for `language-ts`. |
| `childrenToText(children)`        | The text of React children, for copying or measuring.           |
| `isCodeBlock(children, className)` | Whether a `code` element is a block (it has a language or a newline) rather than inline code. |

## Labels

The renderer adds a few words of its own: names of callouts for screen readers, button labels,
diagram notes. Translate them with `labels`; every key is optional:

```tsx
<Markdown
  labels={{
    copy: 'Code kopieren',
    copied: 'Kopiert',
    callouts: { warning: 'Warnung' },
    diagramFailed: (reason) => `Diagramm nicht darstellbar: ${reason}`,
  }}
>
  {text}
</Markdown>
```

| Key                  | Default                                  | Where                                                   |
| -------------------- | ---------------------------------------- | ------------------------------------------------------- |
| `callouts.note`      | `Note`                                   | A callout's name, read by screen readers. Not printed.  |
| `callouts.tip`       | `Tip`                                    |                                                         |
| `callouts.important` | `Important`                              |                                                         |
| `callouts.warning`   | `Warning`                                |                                                         |
| `callouts.caution`   | `Caution`                                |                                                         |
| `variants`           | `Variants`                               | The tab list's name.                                    |
| `fileTree`           | `File tree`                              | The tree's name.                                        |
| `scrollableTable`    | `Scrollable table`                       | A table wider than the reply: the box then scrolls and is a Tab stop. |
| `scrollableCode` | `Scrollable code` | A code block wider than the reply: its `<pre>` then is a Tab stop. |
| `taskDone` | `Completed task` | A ticked box of a task list, to assistive tech. |
| `taskOpen` | `Incomplete task` | An empty one. |
| `diagram`            | `Diagram`                                | A drawn diagram's name.                                 |
| `drawingDiagram`     | `Drawing diagram…`                       | Shown while Mermaid loads and lays out.                 |
| `diagramFailed`      | ``(reason) => `Diagram could not be drawn: ${reason}` `` | Shown when the source does not parse.  |
| `copy`               | `Copy code`                              | The copy button.                                        |
| `copied`             | `Copied`                                 | A copy button after a copy (code, a diagram's source).  |
| `download`           | `Download code`                          | A code block's download button: saves the code as a file. |
| `enlarge`            | `Enlarge diagram`                        | A drawn diagram's toolbar: opens the viewer.            |
| `showSource`         | `Show source`                            | The toolbar: swaps the picture for its source.          |
| `showDiagram`        | `Show diagram`                           | The same button while the source shows.                 |
| `copySource`         | `Copy source`                            | The toolbar: copies the source. `copied` after a copy.  |
| `downloadSvg`        | `Download SVG`                           | The toolbar: saves `diagram.svg`.                       |
| `zoomIn`             | `Zoom in`                                | The diagram viewer.                                     |
| `zoomOut`            | `Zoom out`                               |                                                         |
| `fit`                | `Fit to window`                          |                                                         |
| `actualSize`         | `Actual size`                            | The zoom percentage, which shows the diagram at 100%.   |
| `close`              | `Close`                                  | Closes the viewer.                                      |

A callout with a title (`> [!TIP] Faster builds`) is named by its title instead. `DEFAULT_LABELS`
holds the English set.
# Conformance

<!-- Generated by packages/flowdown/scripts/conformance.ts (`bun run conformance`). Do not edit: a test fails when this page is out of date. -->

flowdown reads Markdown with its own parser. This page is what that parser is held to: every example of the specifications is run, and every piece of syntax below is drawn and looked for in the page. The page is written by a script, and the test suite fails when it no longer matches the code.

| Suite | Examples | Pass |
| --- | ---: | ---: |
| [CommonMark 0.31.2](https://spec.commonmark.org/0.31.2/) | 652 | 652 |
| [GitHub Flavored Markdown](https://github.github.com/gfm/), the extensions | 24 | 24 |
| [cmark-gfm](https://github.com/github/cmark-gfm)'s extension tests | 30 | 30 |

## CommonMark

Every example of the specification, by section. The expected HTML is compared character for character.

| Section | Examples | Pass |
| --- | ---: | ---: |
| Tabs | 11 | 11 |
| Backslash escapes | 13 | 13 |
| Entity and numeric character references | 17 | 17 |
| Precedence | 1 | 1 |
| Thematic breaks | 19 | 19 |
| ATX headings | 18 | 18 |
| Setext headings | 27 | 27 |
| Indented code blocks | 12 | 12 |
| Fenced code blocks | 29 | 29 |
| HTML blocks | 44 | 44 |
| Link reference definitions | 27 | 27 |
| Paragraphs | 8 | 8 |
| Blank lines | 1 | 1 |
| Block quotes | 25 | 25 |
| List items | 48 | 48 |
| Lists | 26 | 26 |
| Inlines | 1 | 1 |
| Code spans | 22 | 22 |
| Emphasis and strong emphasis | 132 | 132 |
| Links | 90 | 90 |
| Images | 22 | 22 |
| Autolinks | 19 | 19 |
| Raw HTML | 20 | 20 |
| Hard line breaks | 15 | 15 |
| Soft line breaks | 2 | 2 |
| Textual content | 3 | 3 |
| **All** | **652** | **652** |

## GitHub Flavored Markdown

The examples of GitHub's specification that are about one of its extensions. (The rest of that document restates an older CommonMark, covered above at 0.31.2.) Task lists and footnotes have no examples there; cmark-gfm's own tests below cover them.

| Extension | Examples | Pass |
| --- | ---: | ---: |
| Tables | 8 | 8 |
| Task lists | 2 | 2 |
| Strikethrough | 2 | 2 |
| Autolinks | 11 | 11 |
| Disallowed raw HTML | 1 | 1 |
| **All** | **24** | **24** |

cmark-gfm is GitHub's parser; these are the tests it keeps for its extensions.

| Section | Examples | Pass |
| --- | ---: | ---: |
| Tables | 6 | 6 |
| Table cell count mismatches | 2 | 2 |
| Embedded pipes | 1 | 1 |
| Oddly-formatted markers | 1 | 1 |
| Escaping | 1 | 1 |
| Embedded HTML | 1 | 1 |
| Reference-style links | 1 | 1 |
| Sequential cells | 1 | 1 |
| Interaction with emphasis | 1 | 1 |
| a table can be recognised when separated from a paragraph of text without an empty line | 1 | 1 |
| Strikethroughs | 2 | 2 |
| Autolinks | 3 | 3 |
| HTML tag filter | 1 | 1 |
| Footnotes | 1 | 1 |
| When a footnote is used multiple times, we insert multiple backrefs. | 1 | 1 |
| Footnote reference labels are href escaped | 1 | 1 |
| Interop | 2 | 2 |
| Task lists | 3 | 3 |
| **All** | **30** | **30** |

## GitHub’s writing syntax

What [Basic writing and formatting syntax](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax) lists, in its order. A dash is syntax that belongs to github.com (its users, issues and emoji), which a reply has no use for: it shows as written.

| Syntax | Supported | Note |
| --- | :-: | --- |
| Headings | ✓ |  |
| Bold | ✓ |  |
| Italic | ✓ |  |
| Strikethrough | ✓ |  |
| Bold with nested italic | ✓ |  |
| All bold and italic | ✓ |  |
| Subscript, superscript, underline | ✓ | raw HTML, sanitized |
| Quoting text | ✓ |  |
| Quoting code | ✓ |  |
| Supported color models (a swatch beside `#0969DA`) | — |  |
| Links | ✓ |  |
| Bare URLs become links | ✓ |  |
| Section links (heading ids) | ✓ | with `headingIds` |
| Custom anchors | ✓ | names are prefixed, as on GitHub |
| Line breaks: two spaces, backslash, `<br/>` | ✓ |  |
| Images | ✓ |  |
| The `<picture>` element | ✓ |  |
| Lists | ✓ |  |
| Nested lists | ✓ |  |
| Task lists | ✓ |  |
| Mentioning people and teams (`@octocat`) | — |  |
| Referencing issues and pull requests (`#12`) | — |  |
| Emoji shortcodes (`:+1:`) | — |  |
| Paragraphs | ✓ |  |
| Footnotes | ✓ |  |
| Alerts: note, tip, important, warning, caution | ✓ |  |
| Hiding content with comments | ✓ |  |
| Ignoring Markdown formatting (`\*`) | ✓ |  |

From the advanced pages of the same guide:

| Syntax | Supported | Note |
| --- | :-: | --- |
| Tables, with column alignment | ✓ |  |
| Collapsed sections (`<details>`) | ✓ | raw HTML, sanitized |
| Fenced code blocks with a language | ✓ |  |
| Diagrams (` ```mermaid `) | ✓ | drawn when `mermaid` is given |
| Mathematical expressions: `$…$`, `$$…$$`, ` ```math ` | ✓ | with `@localix-ai/flowdown/math` |
| `<kbd>` keys | ✓ | raw HTML, sanitized |

## The dialect

What flowdown draws beyond Markdown; [Syntax](syntax.md) describes each form. Every form is plain Markdown to any other renderer.

| Syntax | Supported | Note |
| --- | :-: | --- |
| Callout with a title | ✓ |  |
| Steps | ✓ |  |
| Tabs | ✓ |  |
| Pros and cons | ✓ |  |
| Stats | ✓ |  |
| Details (a folded section) | ✓ |  |
| Sources | ✓ |  |
| Quote with its source | ✓ |  |
| Figure with a caption | ✓ |  |
| File tree | ✓ |  |
| Code block with a file name | ✓ |  |
| Diff | ✓ | colored with `@localix-ai/flowdown/highlight` |
| Numbered sections | ✓ |  |
| Diagram | ✓ | drawn when `mermaid` is given |
| Math | ✓ | with `@localix-ai/flowdown/math` |
---
title: Diagrams
description:
  Draw ```mermaid fences with Mermaid in the colours of the page, loaded only when a reply holds a
  diagram, never drawn half-written.
---

# Diagrams

A ` ```mermaid ` fence is a diagram. Without a Mermaid loader it is shown as its source; pass one to
draw it:

```tsx
import { Markdown } from '@localix-ai/flowdown'

const loadMermaid = () => import('mermaid')

export function Reply({ text }: { text: string }) {
  return <Markdown mermaid={loadMermaid}>{text}</Markdown>
}
```

Install `mermaid`. It is not a dependency of flowdown: the page imports it through the loader,
so a page without diagrams never bundles it, and you choose its version. The loader is called the
first time a document holds a diagram.

````markdown
```mermaid
flowchart LR
  Model -- tokens --> Page
  Page --> Split[Split into blocks]
  Split --> Last[Parse the last block]
```
````

```mermaid
flowchart LR
  Model -- tokens --> Page
  Page --> Split[Split into blocks]
  Split --> Last[Parse the last block]
```

## What is drawn when

| Situation                         | Shown                                                                   |
| --------------------------------- | ----------------------------------------------------------------------- |
| No `mermaid` loader               | The source, as code.                                                    |
| The fence is still being written  | The source, as code. A diagram is drawn only once its fence is closed.  |
| Mermaid is loading or laying out  | The source, with "Drawing diagram…" under it.                           |
| Drawn                             | The diagram, `figure.fd-diagram` labelled "Diagram" for screen readers, with its [toolbar](#toolbar-and-viewer). |
| The source does not parse         | The source, with "Diagram could not be drawn:" and Mermaid's first error line. |

Waiting for the closed fence keeps a streaming reply calm: a half-written diagram would otherwise
fail to parse on every token and flash an error, or redraw its layout dozens of times.

Diagrams are drawn in the browser only. On a server, and in the first render of a hydrating page,
the source is shown; the diagram replaces it after hydration.

## Toolbar and viewer

A drawn diagram has a small toolbar in its top right corner. It shows when the pointer is over the
diagram or the focus is in it, and always on a touch screen, where its buttons are 44 px targets.

| Button                       | Does                                                                     |
| ---------------------------- | ------------------------------------------------------------------------ |
| Enlarge diagram              | Opens the viewer.                                                        |
| Show source / Show diagram   | Swaps the picture for its Mermaid source, and back.                      |
| Copy source                  | Copies the source; the button reads "Copied" for a moment. Uses the Clipboard API, and the copy command where the page has no access to it. |
| Download SVG                 | Saves the picture as `diagram.svg`, sized by its own `viewBox`.          |

A fence still being written, one Mermaid is still drawing, and one that failed show their source
and no toolbar: there is no picture to enlarge or save.

The viewer is a modal `<dialog>` over most of the window (all of it on a phone), with the diagram
fitted to it:

| To                     | Pointer                         | Keys            |
| ---------------------- | ------------------------------- | --------------- |
| Pan                    | Drag                            | Arrow keys      |
| Zoom                   | Wheel, trackpad pinch, two fingers, or **−** and **+** | `-` and `+` |
| Fit to the window      | The fit button                  | `0`             |
| See it at its own size | The percentage (100%)           |                 |
| Close                  | The close button, or a click outside | Escape     |

On close the focus returns to the Enlarge button. The zoom buttons and keys glide unless the reader
has asked for reduced motion; a drag or a pinch follows the hand. The viewer's code is its own
chunk, loaded the first time the pointer or the focus reaches an Enlarge button, so a page whose
diagrams are never enlarged does not download it.

The words are [labels](components.md#labels) (`enlarge`, `showSource`, `zoomIn`, `close`, …), and
the classes are in [Styling](styling.md#restyling-an-element).

## Colours and themes

A diagram is drawn in the colours of the Markdown around it, not in Mermaid's default palette.
flowdown reads the resolved tokens and passes them to Mermaid's `base` theme:

| Token                                   | Used for                          |
| --------------------------------------- | --------------------------------- |
| `--fd-bg`, `--fd-fg`                  | The background and text.          |
| `--fd-fg-soft`, `--fd-fg-faint`       | Secondary text and lines.         |
| `--fd-border`, `--fd-border-strong`   | Node borders and edges.           |
| `--fd-chart-1` … `--fd-chart-8`       | Series and categories: pie slices, chart lines, sections. |

When the colours change, the diagram is drawn again: the system's light or dark scheme, or the
`class`, `data-theme` or `style` attribute of `<html>` (where theme switchers put it). A look that
was drawn before comes from the cache, so switching back is instant.

## Kinds

Any kind your Mermaid version knows is drawn. The prompt teaches the model the ones that are stable
and useful in a reply: `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`,
`pie`, `xychart-beta`, `classDiagram`, `mindmap`, `timeline`, `quadrantChart`, `sankey-beta`,
`radar-beta`, `treemap-beta` and `gitGraph`. Turn diagrams on in the prompt and the renderer
together:

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = answerFormatPrompt({ diagrams: true })
```

## In a terminal

`drawDiagram` of `@localix-ai/flowdown/tui/diagram`, passed to the terminal target as `diagrams`,
draws every kind of diagram itself, with no Mermaid and no package: graphs in boxes and lines, time
in bars and rails, charts in bars, plots and grids. A diagram too wide for the terminal is written
as an outline of what it holds, and one that does not read shows its source.
[Other targets](targets.md#a-terminal) shows what it draws.

## Safety and cost

- Mermaid runs with `securityLevel: 'strict'`: labels are sanitized and click handlers are off, so a
  diagram in a reply cannot run script or open links on its own.
- Each source is parsed before it is rendered, so an invalid one costs a parse, not a layout.
- All diagrams on the page are drawn through one queue, one at a time, because Mermaid's renderer is
  global. A diagram that unmounts before its turn is dropped from the queue.
- Drawn diagrams are cached by source and colours. A thread that re-renders, or a reply that is
  remounted, does not lay them out again.

## Your own diagram

To put your own frame around a diagram, draw the fence with `components.diagram`. It replaces the
whole of the built-in one: the toolbar and the viewer too, so a page that wants other buttons, or
none, draws its own. Keep the page's renderer, so your diagrams and the built-in ones share one
queue and one cache:

```tsx
import { useEffect, useRef, useState } from 'react'
import type { MarkdownComponents } from '@localix-ai/flowdown'
import { mermaidRendererFor, resolveMermaidLook } from '@localix-ai/flowdown/mermaid'

const renderer = mermaidRendererFor(() => import('mermaid'))

function MyDiagram({ source }: { source: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const look = resolveMermaidLook(frame.current!)
    renderer.render(source, look, controller.signal).then(setSvg, () => setSvg(null))
    return () => controller.abort()
  }, [source])
  // The SVG comes from Mermaid in strict mode, which removes scripts and event handlers.
  return <div ref={frame} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
}

const components: MarkdownComponents = {
  // The fence still being written has `growing` set: wait for it to close.
  diagram: ({ source, growing }) => (growing ? <p>Drawing…</p> : <MyDiagram source={source} />),
}
```

## Trees are not diagrams

A ` ```tree ` fence draws a directory layout without Mermaid; see [Syntax](syntax.md). It needs no
loader and is drawn on the server too.
---
title: Getting started
description:
  Install flowdown, render a document, stream a reply and teach the model the dialect.
---

# Getting started

Install flowdown, render a document, stream a reply and teach the model the dialect.

> [!STEPS]
1. **Install the package**
   React 18 or 19 is the only required peer.
2. **Import the stylesheet once**
   It holds the layout of every form and the light and dark colours.
3. **Render Markdown**
   `<Markdown>` takes the text as its child.
4. **Stream a reply**
   Pass `streaming` while the text is still arriving.
5. **Teach the model**
   Add the dialect's instructions to the system prompt.

## 1. Install

> [!TABS]
#### bun

```sh
bun add @localix-ai/flowdown
```

#### npm

```sh
npm install @localix-ai/flowdown
```

#### pnpm

```sh
pnpm add @localix-ai/flowdown
```

#### yarn

```sh
yarn add @localix-ai/flowdown
```

---

The package is ESM only and ships its own types. It runs in any bundler that resolves the `exports`
field (Vite, Next.js, webpack 5, Rspack, esbuild, Bun) and in Node 20 or later.

## 2. Import the stylesheet

```ts
import '@localix-ai/flowdown/styles.css'
```

Import it once, in your app's entry or root layout. Every rule is scoped to the `.flowdown`
element the renderer draws, so it touches nothing else on the page. Colours, fonts and radii are
tokens you can set; [Styling](styling.md) lists them.

## 3. Render

```tsx
import { Markdown } from '@localix-ai/flowdown'

export function Doc({ source }: { source: string }) {
  return <Markdown>{source}</Markdown>
}
```

That is GitHub Markdown — tables, task lists, strikethrough, footnotes, autolinks — plus the
[dialect](syntax.md), with raw HTML parsed and sanitized.

## 4. Stream a reply

While a reply is arriving, pass `streaming`:

```tsx
<Markdown streaming={status === 'streaming'}>{text}</Markdown>
```

- Only the block the new text lands in is parsed again; everything above it is kept.
- The unfinished end is completed so it renders the way it will when finished: `**bo` is bold, an
  open code fence is code, a half-typed link is its text.
- A caret follows the text. Turn it off with `caret={false}`.

Pass the whole text each time, not the new part. When the reply is done, set `streaming` to `false`:
the final text is rendered as written, with nothing completed. [Streaming](streaming.md) explains
the details and shows how to wire it to the Vercel AI SDK.

## 5. Teach the model

A model writes the forms it was told about and no others. Add the dialect's instructions to your
system prompt:

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = ['You are a helpful assistant.', answerFormatPrompt()].join('\n\n')
```

Math and diagrams are left out of the prompt by default, as they are off in `<Markdown>` by default:
turn on `answerFormatPrompt({ math: true, diagrams: true })` together with the page.
[Prompting](prompting.md) shows the full text and how to adapt it.

## Optional: math, diagrams and highlighting

They are off by default, so a page that does not use them does not ship them:

```tsx
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'
import 'katex/dist/katex.min.css'

;<Markdown
  math={() => import('@localix-ai/flowdown/math')}
  mermaid={() => import('mermaid')}
  highlight={highlight}
>
  {text}
</Markdown>
```

Install the engines you use: `katex`, `mermaid`, `highlight.js`. See [Math](math.md),
[Diagrams](diagrams.md) and [Highlighting](highlighting.md).

> [!TIP] Next.js and other server components
> `<Markdown>` uses hooks, so its modules carry `'use client'`, and a server component can render it
> with a text child. Functions cannot cross from the server to the client, though, so a page that
> passes loaders (`math`, `mermaid`), a highlighter or `components` renders `<Markdown>` inside a
> client component of its own.
---
title: Highlighting
description:
  Colour fenced code with the bundled highlight.js setup or a highlighter of your own, styled by the
  `--fd-code-*` tokens.
---

# Highlighting

Highlighting is off by default: fenced code is printed as plain text, with its language and a copy
button above it. Pass a highlighter to colour it:

```tsx
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'

;<Markdown highlight={highlight}>{text}</Markdown>
```

`@localix-ai/flowdown/highlight` is built on highlight.js, an optional peer dependency: install
`highlight.js` (version 11) to use it. A page that highlights some other way, or not at all, bundles
none of it.

## Languages

The bundled highlighter knows the languages replies and READMEs mostly contain:

| Language | Fence names |
| --- | --- |
| Bash | `bash`, `sh`, `shell`, `zsh` |
| C | `c`, `h` |
| C++ | `cpp`, `c++`, `hpp` |
| C# | `csharp`, `cs`, `c#` |
| CSS | `css` |
| Diff | `diff`, `patch` |
| Dockerfile | `dockerfile`, `docker` |
| Go | `go`, `golang` |
| HTML, XML | `xml`, `html`, `svg` |
| Java | `java` |
| JavaScript | `javascript`, `js`, `jsx`, `mjs`, `cjs` |
| JSON | `json` |
| Kotlin | `kotlin`, `kt` |
| Markdown | `markdown`, `md` |
| PHP | `php` |
| Python | `python`, `py` |
| Ruby | `ruby`, `rb` |
| Rust | `rust`, `rs` |
| SQL | `sql` |
| Swift | `swift` |
| TOML, INI | `toml`, `ini` |
| TypeScript | `typescript`, `ts`, `tsx` |
| YAML | `yaml`, `yml` |

In a shell fence the highlighter colours what a reader looks for in an install line: the command
(the first word of each command, after a `$ ` prompt, a `|`, `&&` or `;`), its flags, numbers,
strings, variables and comments. `bun add @localix-ai/flowdown --dev` shows `bun` and `--dev`; the `test` of
`bun test` is an argument and stays plain.

Only the language the fence names is highlighted. A fence without a language, or with one the
highlighter does not know, is printed as plain text: guessing the language mislabels as often as
it helps, and costs time on every update while a reply streams.

## Colours

The bundled highlighter emits highlight.js classes (`hljs-keyword`, `hljs-string`, …), and
`@localix-ai/flowdown/styles.css` colours them from tokens, so code follows your theme and its dark mode:

| Token                | Colours                                    |
| -------------------- | ------------------------------------------ |
| `--fd-code-bg`      | The block's background.                    |
| `--fd-code-fg`      | Plain code.                                |
| `--fd-code-comment` | Comments and quotes, in italics.           |
| `--fd-code-keyword` | Keywords.                                  |
| `--fd-code-string`  | Strings and regular expressions.           |
| `--fd-code-number`  | Numbers, literals, variables, attributes.  |
| `--fd-code-function`| Function and section titles.               |
| `--fd-code-type`    | Types, built-ins, class names, parameters. |
| `--fd-code-tag`     | Tags and selectors.                        |

Set them like any other token; see [Styling](styling.md). A highlight.js theme stylesheet works too,
but the tokens are the way that follows the page's light and dark scheme.

## Your own highlighter

A highlighter is a function:

```ts
type Highlighter = (code: string, language: string) => string | null
```

It is called for a fenced block whose fence names a language, with the code and that language. It
returns HTML for the inside of the `<code>` element, or `null` to leave the code as plain text.

> [!WARNING] Escape the code
> The returned HTML is inserted as it is. A highlighter must escape the code it is given (`<`, `>`,
> `&`, quotes), or a reply that contains `<img onerror=…>` in a code block runs it. highlight.js
> escapes its output; check the one you use.

highlight.js with every language, for example:

```ts
import hljs from 'highlight.js'
import type { Highlighter } from '@localix-ai/flowdown'

export const highlightAll: Highlighter = (code, language) =>
  hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : null
```

The highlighter is synchronous, because it runs while React renders. A highlighter that loads its
grammars asynchronously (Shiki, for instance) must have them loaded before it is passed, and
returns `null` for a language that is not loaded yet.

Highlighted code gets the class `fd-highlighted` beside its `language-*` class.

## While a reply streams

The fence being written is highlighted in pieces of 40 lines, and only its last piece again on each
update, so its colours appear as it grows. A construct that spans two pieces (a block comment, a
template string) can be coloured wrongly until the fence closes; then the block is highlighted
whole. Blocks above it are not highlighted again. A page that draws code itself (`components.pre`
or `components.code`) receives the growing fence whole, as before. Keep the highlighter's reference stable (a module-level
function, as above): a new function on every render makes every code block highlight again.

## In a terminal

`@localix-ai/flowdown/tui` takes the same function: `renderToAnsi(reply, { highlight })`, or
`createTerminalView({ highlight })` for a reply that streams. It reads the kind of each token from
highlight.js's class names and draws it in one of the terminal theme's colours; the `--fd-code-*`
tokens are a page's and do not apply. A highlighter that names its colours another way (Shiki's
inline styles) leaves code in its one colour. The tokens are drawn only when together they are the
code that was given, so a highlighter can change a row's colours and never its text.

A view streams code as a page does: the fence being written is highlighted in pieces of 40 lines,
only the last of them again on each token, and whole once it closes. A fence that is finished is
highlighted once, however long the reply goes on.

While a reply streams, the fence being written is highlighted whole on each update.

## Without the renderer

`highlightCode(code, language)` from `@localix-ai/flowdown/highlight` is the same highlighter for code
outside a reply. It returns escaped plain text, rather than `null`, for a language it does not know.
---
title: Introduction
description:
  Ultrafast, lightweight streaming Markdown for React and AI replies — GitHub Markdown plus steps, tabs, stats, pros
  and cons, callouts, folded sections, sources, file trees, diagrams and math, rendered while it
  streams.
---

# Introduction

Ultrafast, lightweight streaming Markdown for React and AI replies: its own parser, no
dependencies, 36 KB gzipped, and [the fastest to stream](comparison.md) of six React renderers. It renders GitHub Markdown, plus a small dialect
of forms a model can write and a reader can scan: steps, tabs, headline figures, the case for and
against, callouts, folded sections, sources, file trees, diagrams and math. It renders while the text is still arriving,
without flicker or raw syntax showing.

```tsx
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

export function Reply({ text, done }: { text: string; done: boolean }) {
  return <Markdown streaming={!done}>{text}</Markdown>
}
```

## What it looks like

A model asked "Postgres or SQLite for a side project?" can answer like this:

```markdown
> [!TABS]
#### SQLite
> [!PROS]
- one file, nothing to run

> [!CONS]
- one writer at a time

#### PostgreSQL
> [!PROS]
- concurrent writes

> [!CONS]
- a server to run

---

Start with SQLite; move when writes from several processes become the norm.
```

and the reader sees:

> [!TABS]
#### SQLite
> [!PROS]
- one file, nothing to run

> [!CONS]
- one writer at a time

#### PostgreSQL
> [!PROS]
- concurrent writes

> [!CONS]
- a server to run

---

Start with SQLite; move when writes from several processes become the norm.

Where the dialect is not rendered — GitHub, a terminal, an email — the same text still reads as a
quote line and a list. Nothing is lost by writing it.

## Why another Markdown renderer

> [!STATS]
- **1** block re-parsed per token while streaming
- **5** forms beyond GitHub Markdown
- **0** dependencies: the parser is its own

What sets it apart:

- **Forms a model actually uses.** Each form is opt-in by a marker (`> [!STEPS]`), never guessed
  from the shape of a list, and comes with [a prompt](prompting.md) that teaches the model to write
  it. The prompt's examples are the renderer's test cases, so the model is never taught a form that
  would print as raw text.
- **Built for streaming.** The text is cut into top-level blocks and each is remembered: a new token
  re-parses only the last block. The unfinished end is completed (`**bo` is bold, an open fence is
  code, a half-typed `> [!STE` is hidden) so nothing flashes. Every frame is tested to render
  exactly what one parse of that frame would. See [Streaming](streaming.md).
- **Heavy parts load when needed.** The HTML parser is fetched the first time a document holds HTML;
  KaTeX, Mermaid and highlight.js are optional and yours to load. See [Math](math.md),
  [Diagrams](diagrams.md) and [Highlighting](highlighting.md).
- **Plain CSS.** One stylesheet on `--fd-*` custom properties, light and dark built in, no Tailwind
  required. See [Styling](styling.md).
- **Safe by default.** Raw HTML is sanitized, unsafe URLs are dropped and diagrams run in Mermaid's
  strict mode. See [Security](security.md).
- **Not only React.** The same package draws a reply as HTML text on a server, on a page with no
  framework, as a custom element and in a terminal. See [Other targets](targets.md). The dialect is
  also a remark plugin for a pipeline of your own: [Extensions and remark](remark.md).

## Next

- [Getting started](getting-started.md) — install, render, stream.
- [Syntax](syntax.md) — every form, with its source.
- [flowdown.localix.ai](https://flowdown.localix.ai) — a reply streaming live, in a page.
---
title: Math
description:
  Typeset `$…$`, `$$…$$` and math fences with KaTeX, loaded only when a reply holds a formula, and leave the
  dollar signs that are prices or shell variables alone.
---

# Math

Math is off by default: `$…$` stays text and KaTeX is not in the page. With it on, three ways of
writing a formula are typeset, the three GitHub reads: `$…$` in a line, `$$…$$` on lines of its own,
and a fence whose language is `math`. Pass the math stage to turn it
on:

```tsx
import { Markdown } from '@localix-ai/flowdown'
import 'katex/dist/katex.min.css'

const loadMath = () => import('@localix-ai/flowdown/math')

export function Reply({ text }: { text: string }) {
  return <Markdown math={loadMath}>{text}</Markdown>
}
```

Install `katex` (version 0.16 or later). It is an optional peer dependency, so a page without math
does not install it. KaTeX's stylesheet holds its fonts and layout, and it is yours to import: without
it a formula renders as stacked, unstyled text.

## A loader or the stage itself

| `math`                              | What happens                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `null` (the default)                | `$…$` is text.                                                                                                                 |
| `() => import('@localix-ai/flowdown/math')` | KaTeX is fetched the first time a document holds a formula. Until it arrives, the formula reads as its source.                |
| `math` from `@localix-ai/flowdown/math`     | Typeset in the first render. Use this on a server, or on a prerendered page that hydrates, so both renders draw the same markup. |

The loader is called once per `<Markdown>`, when its document first needs math. If the load fails
(a chunk lost on a bad connection), it is tried again three times, a second and a half apart; the
document stays readable meanwhile, its formulas shown as source, and they are typeset the moment
the chunk arrives.

> [!TIP] Keep the loader stable
> Define the loader once, at module level, as above. Every `<Markdown>` that is handed the same
> function shares the loaded stage, so a thread of replies fetches KaTeX once. A new arrow function
> on every render works, but each document then waits for its own load.

## Writing formulas

Inline math sits between single dollars, `$e^{i\pi} + 1 = 0$`, and reads as $e^{i\pi} + 1 = 0$. A
display formula goes between `$$` lines:

```markdown
$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$
```

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

A formula KaTeX cannot parse is not an error page: it shows its source in KaTeX's error style, and
the rest of the reply renders as usual.

## Dollar signs that are not math

A single dollar is a math delimiter only by pandoc's rule, the one GitHub follows: the opening `$`
has something other than a space right after it, and the closing `$` has something other than a
space right before it and no digit right after. So a shell line in a reply,
`for i in $(seq 1 12); do printf "line %s" $i; done`, stays text: the `$` before `i` has a space
before it and closes nothing.

That rule alone still reads "costs $5 and x$" as a formula. So flowdown also decides which
dollars are dollar signs by their look, and escapes them before the parser sees them:

| Written                        | Read as                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| `$5`, `$1,200`, `$3.5k`, `$2M` | A price: digits, an optional `k`, `m` or `b`, then a space, punctuation or the end.   |
| `$5–$10`, `costs $5 and $10`   | Prices.                                                                               |
| `$HOME/bin`, `$PATH:`          | A shell variable: an upper-case name followed by `/ : . , ; ) ]`, a quote or the end. |
| `$PATH before`                 | A shell variable: an upper-case name of three or more characters before a space.      |
| `$AB = CD$`                    | Math: a name of two characters before a space does not count as a variable.           |
| `$ x $`, `$x $`                | Text: a space after the opening or before the closing dollar.                         |
| `$a$5`                         | Text: a digit right after the closing dollar.                                         |
| `$x$`, `$\pi r^2$`, `a $b$, c` | Math.                                                                                 |
| `$$…$$`                        | Display math, always.                                                                 |
| `\$`                           | A dollar sign, always. Inside a formula, `$a + \$b$`, it closes nothing.              |

A formula does not reach across a blank line. Code is left exactly as written: `` `$HOME` `` and
fenced blocks are never escaped or typeset. When the rules guess wrong for your text, escape the
dollar yourself: `\$`.

These rules apply only while `math` is set. Without it, no `$` is touched.

## While a reply streams

Formulas are typeset as the reply arrives, not only when it is finished:

- A formula still being typed (`$\frac{a}{`) is held back from its opening `$` until the closing
  one arrives, so half a formula never flashes as raw TeX or as a KaTeX error. The same rule
  decides: a `$` that cannot open (`5$ and`, `$ x`) hides nothing, and once a `$` arrives that
  does not close the open one (`$(seq 1 12) … $i`), the line shows as the text it is.
- Each expression is typeset once. The result is cached by its source (up to 1,000 expressions), and
  the next update reuses the same nodes. A reply with thirty formulas pays KaTeX only for the one
  being written.

## Tell the model

Turn math on in the prompt and in the renderer together. A model that is told about math it cannot
see rendered writes `$` where it should not; a renderer that typesets math the model was not told
about receives none.

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = answerFormatPrompt({ math: true })
```

See [Prompting](prompting.md).

## In a terminal

`@localix-ai/flowdown/tui` reads the same three ways to write a formula and needs no KaTeX: it writes the
formula in Unicode, `x^2` as `x²` and `\frac{a}{b}` as `a/b`. It is on by default there
(`renderToAnsi(reply, { math: false })` turns it off). See
[targets](targets.md#a-terminal).

## Without React

`@localix-ai/flowdown/math` is an [extension](remark.md#your-own-syntax-in-markdown) of `<Markdown>`'s own
parser, not a unified plugin. In a unified pipeline of your own use `remark-math` and `rehype-katex`
with [`remarkFlowdown`](remark.md). `typesetMath(source, display)` typesets one expression with KaTeX,
from the same cache `<Markdown>` uses.
---
title: Prompting
description:
  Teach a model the dialect with one function — what the prompt says, what it costs, where to put
  it, and how to keep it in step with the renderer.
---

# Prompting

A model writes the forms it was told about and no others. `@localix-ai/flowdown/prompt` holds the
instructions that teach it the dialect, ready to place in a system prompt:

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = ['You are a helpful assistant.', answerFormatPrompt()].join('\n\n')
```

The entry is plain text with no React and no DOM, so it runs on a server, in an edge function or in
a build script.

## What it costs

| Call                                            | Characters | Tokens, about |
| ----------------------------------------------- | ---------- | ------------- |
| `answerFormatPrompt()`                          | 1,983      | 500           |
| `answerFormatPrompt({ math: true, diagrams: true })` | 2,454 | 610           |

Tokens are estimated at four characters each; the exact count depends on the model's tokenizer.

The text is the same on every call with the same options. Place it in the stable part of the system
prompt, before anything that changes per request, and it stays inside a cached prompt prefix.

## What it says

The default prompt, in full:

```markdown
# Answer formatting
- Shape every reply with the forms in "Answer formatting": the reader sees them drawn, and a plain list or table where a form fits is a formatting defect.
Replies render as GitHub Markdown plus the forms below; the user's style preferences override them.
Match the content to the first form that fits; a table or list is the fallback. Write a marker as its own quote line, the content unquoted after it.
- Lead with the answer. Short replies use prose; long ones use `##` per thread, short paragraphs and selective bold.
- Options compared (X vs Y, which to use) or variants (per OS, language): a tab per option, `#### Label`; a compared option holds its sides. After them a `---`, then one line on when to pick which:
  > [!TABS]
  #### PostgreSQL
  > [!PROS]
  - concurrent writes

  > [!CONS]
  - needs a server

  ---
- One option weighed (should I, is it worth it): its sides, then the verdict:
  > [!PROS]
  - typed APIs

  > [!CONS]
  - a build step
- Stages in order (a plan, recovery, schedule, by day, a procedure): steps, never a numbered list:
  > [!STEPS]
  1. **First 24 hours**
     *Day 1*
     Rest and keep warm.
- Headline figures (speedups, sizes, key numbers): stats:
  > [!STATS]
  - **3×** faster installs
  - **−40%** memory
- Exact values across options (specs, prices, limits): a table.
- A risk or key aside: one or two callouts, quotes starting `> [!KIND]` ([!NOTE] [!TIP] [!IMPORTANT] [!WARNING] [!CAUTION]); text after the marker titles it.
- Long secondary material (a full log, raw output, a derivation): folded, its content quoted:
  > [!DETAILS] Full log
  > The long part, quoted.
- Pages the reply draws on: sources, last:
  > [!SOURCES]
  - [Page title](https://example.com/page)
- A directory layout: a ```tree fence of `├──`/`└──` lines. Things to do: `- [ ] item`.
- Code for a file names it: ```ts title="src/app.ts". A change to code: a ```diff fence.
- Quote attribution: `> — Author`. Image caption: `![alt](url "Caption")`.
```

Why it is written this way:

- **A decision list, not a catalogue.** Each line names the content first ("options compared",
  "stages in order") and the form second, and the first match wins. A list of the forms with what
  each looks like made "compare X and Y" match only the table, and every comparison came back as a
  table.
- **An example under each rule.** A model that was only told about a form kept writing the numbered
  list it writes by habit. A short example, two spaces in, is copied.
- **The user's style wins.** A user who asks for plain text, or for no tables, gets it.

Each example is rendered by the package's tests and must come out as its form, with no marker left
as text. A change to the dialect that would leave the prompt teaching a broken form fails there.

## Options

```ts
answerFormatPrompt({
  header: '## Formatting', // the section's heading line; '# Answer formatting' by default
  math: true, // mention $…$ math
  diagrams: true, // teach ```mermaid diagrams and the kinds that draw well
})
```

> [!IMPORTANT] Turn features on in both places
> `math` and `diagrams` are off in the prompt for the same reason they are off in `<Markdown>`. A
> model told about diagrams the page does not draw shows the reader Mermaid source; a page that
> draws diagrams the model was not told about never receives one. Pass the same choice to both:
>
> ```ts
> const features = { math: true, diagrams: true }
> const system = answerFormatPrompt(features)
> // and on the page:
> // <Markdown math={features.math ? loadMath : null} mermaid={features.diagrams ? loadMermaid : null}>
> ```

## In a system prompt with its own rules

Many system prompts open with a short list of rules and put longer sections below. A form described
only in a section further down reads as an optional reference: a model still answered "plan it by day"
with a numbered list. `answerFormsPrinciple()` is the first line of the section on its own, to place
among your leading rules as well:

```ts
import { answerFormatPrompt, answerFormsPrinciple } from '@localix-ai/flowdown/prompt'

const system = [
  'You are a helpful assistant.',
  ['Rules:', '- Be concise.', answerFormsPrinciple()].join('\n'),
  // … your other sections
  answerFormatPrompt(),
].join('\n\n')
```

Pass the same `header` to both if you change it: the principle names the section by its heading.

## Building your own prompt

`ANSWER_FORM_EXAMPLES` holds the examples the prompt shows (`comparison`, `verdict`, `steps`, `stats`,
`details`, `sources`), each as an array of lines, and `ANSWER_FORMAT_HEADER` the default heading. Use them to
write instructions in your own words while showing the model forms the renderer is known to draw.

The full syntax a model can use is on [Syntax](syntax.md).
---
title: Vercel AI SDK
description:
  Stream a chat reply from the Vercel AI SDK 7 into flowdown, with the dialect taught to the
  model and the text paced by words.
---

# Vercel AI SDK

A chat that streams the model's reply into `<Markdown>`, written for AI SDK 7 (`ai` and
`@ai-sdk/react`) and the Next.js App Router. Any other transport works the same way: give
`<Markdown>` the whole text so far, and `streaming` while it grows.

## The route

The server teaches the model the dialect and paces the text by words, so it arrives evenly rather
than in bursts:

```ts
// app/api/chat/route.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  smoothStream,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json()
  const result = streamText({
    model: 'anthropic/claude-sonnet-5.5',
    instructions: ['You are a helpful assistant.', answerFormatPrompt()].join('\n\n'),
    messages: await convertToModelMessages(messages),
    experimental_transform: smoothStream({ chunking: 'word' }),
  })
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })
}
```

`answerFormatPrompt()` is static text, the same on every request, so it sits well inside a cached
prompt prefix. See [Prompting](../prompting.md).

## The page

Each text part of a message carries its own `state`, `'streaming'` until the part is complete. That
is exactly what `streaming` wants:

```tsx
// app/page.tsx
'use client'
import { useChat } from '@ai-sdk/react'
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'
import '@localix-ai/flowdown/styles.css'
import { useState } from 'react'

export default function Chat() {
  const { messages, sendMessage, status } = useChat()
  const [input, setInput] = useState('')

  return (
    <main>
      {messages.map((message) => (
        <article key={message.id} data-role={message.role}>
          {message.parts.map((part, index) =>
            part.type === 'text' ? (
              <Markdown
                key={index}
                streaming={part.state === 'streaming'}
                highlight={highlight}
                mermaid={() => import('mermaid')}
              >
                {part.text}
              </Markdown>
            ) : null,
          )}
        </article>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!input.trim()) return
          sendMessage({ text: input })
          setInput('')
        }}
      >
        <input value={input} onChange={(event) => setInput(event.target.value)} />
        <button type="submit" disabled={status !== 'ready'}>
          Send
        </button>
      </form>
    </main>
  )
}
```

The page is a client component, so it can pass loaders (`mermaid`) and a highlighter.

## User messages

A person's own message is usually shown as typed, not as Markdown. If you do render it, leave
`streaming` off: it arrives whole.

## Notes

- **Long chats.** A finished message keeps the same text, so its blocks are never parsed again when
  a later message streams. You can wrap `<Markdown>` in `memo` too; it is cheap either way.
- **Stopping.** When the person stops a reply, its last part may never reach `'done'`. Treat a part
  as finished when the chat's `status` is no longer `'streaming'`:
  `streaming={part.state === 'streaming' && status === 'streaming'}`.
- **Math.** Turn it on in both places: `answerFormatPrompt({ math: true })` on the server,
  `math={() => import('@localix-ai/flowdown/math')}` and the KaTeX stylesheet on the page.
---
title: A documentation site
description:
  Render Markdown pages with flowdown in a prerendered site — headings with ids, a table of
  contents, links between pages, and pages that hydrate without a mismatch.
---

# A documentation site

A site of Markdown pages, rendered with React and prerendered to HTML, the pages kept as Markdown
files beside the code. This recipe shows the parts that are about flowdown.

## One wrapper for every page

Set the renderer up once, with the stages the site uses, and render every page through it:

```tsx
// markdown.tsx
import { Markdown, type MarkdownProps } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'
import { html } from '@localix-ai/flowdown/html'
import '@localix-ai/flowdown/styles.css'
import 'katex/dist/katex.min.css'

const loadMath = () => import('@localix-ai/flowdown/math')
const loadMermaid = () => import('mermaid')

export function DocMarkdown(props: Omit<MarkdownProps, 'html' | 'math' | 'mermaid' | 'highlight'>) {
  return <Markdown {...props} html={html} math={loadMath} mermaid={loadMermaid} highlight={highlight} />
}
```

- **`html={html}`, the stage itself.** Docs hold a few tags (`<kbd>`, `<details>`). With the default
  loader, the prerendered page would leave them out and the client would add them after loading the
  parser: the markup would not match and React would warn while hydrating. Passing the stage
  parses them in the first render, on the server and the client alike.
- **Math and Mermaid as loaders.** A page without a formula never fetches KaTeX, and a page without
  a diagram never fetches Mermaid. The prerendered page shows a diagram's source, and the client
  draws it after hydration, which React does not count as a mismatch.
- **Loaders at module level.** Every page shares one loaded KaTeX and one Mermaid.

## Headings and a table of contents

`headingIds` gives each heading an id, and `extractHeadings` returns the same ids for an outline:

```tsx
import { useMemo } from 'react'
import { extractHeadings } from '@localix-ai/flowdown'

export function DocPage({ body }: { body: string }) {
  const headings = useMemo(() => extractHeadings(body), [body])
  return (
    <>
      <article>
        <DocMarkdown headingIds>{body}</DocMarkdown>
      </article>
      <nav aria-label="On this page">
        {headings
          .filter((heading) => heading.depth === 2 || heading.depth === 3)
          .map((heading) => (
            <a key={heading.id} href={`#${heading.id}`} data-depth={heading.depth}>
              {heading.text}
            </a>
          ))}
      </nav>
    </>
  )
}
```

A repeated heading is numbered (`setup`, `setup-1`) in both, so the outline links to the right one.
`extractHeadings` also feeds a search index: each heading is a place a result can link to.

## Links between pages

Docs link to each other by file (`[Math](math.md)`), which also works on GitHub. Override `a` to turn
those into the site's routes, and to open other sites in a new tab:

```tsx
import type { Components } from '@localix-ai/flowdown'

function linkFor(pagePath: string): Components['a'] {
  return ({ node, href, ...props }) => {
    const target = href ? resolveDocHref(href, pagePath) : href // math.md#x → /math/#x
    const external = !!target && /^https?:/.test(target)
    return external ? (
      <a href={target} target="_blank" rel="noreferrer" {...props} />
    ) : (
      <Link to={target ?? ''} {...props} />
    )
  }
}

// In the page: one components object per page, not per render.
const components = useMemo<Components>(() => ({ a: linkFor(page.path) }), [page.path])
```

The components object is created once per page: a new one on every render would redraw every block.

## Front matter

flowdown renders Markdown, not front matter. Read the `title` and `description` from the file
and pass only the body:

```ts
const [, frontMatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw) ?? [, '', raw]
```

Turn the front matter into the page's `<title>` and `<meta name="description">`.

## For people and for models

The source of each page is already the best version for a model. Publish it beside the HTML:

- each page's Markdown at its own URL, and a "Copy page as Markdown" button;
- `llms.txt`, the [llms.txt](https://llmstxt.org) index of every page with its description;
- `llms-full.txt`, every page in one file.

## Check it

- Build and open a page with JavaScript off: the text, tables, callouts and code are all there.
- Open the console while the page hydrates: no hydration warnings.
- Switch the theme: diagrams are drawn again in the new colours.
---
title: Migrating
description:
  Move from react-markdown or Streamdown to flowdown — what maps one to one, what moves to CSS,
  and what has no equivalent.
---

# Migrating

Moving from react-markdown or Streamdown: what maps one to one, what moves to CSS, and what has no
equivalent.

## From react-markdown

flowdown reads Markdown with its own parser (it passes every example of CommonMark and of
GitHub's extensions; see [Conformance](../conformance.md)) and takes the props react-markdown made
familiar, so most of a page carries over.

```tsx
// Before
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'

;<ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, rehypeSanitize]} components={components}>
  {text}
</ReactMarkdown>

// After
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

;<Markdown components={components}>{text}</Markdown>
```

| react-markdown                          | flowdown                                                         |
| --------------------------------------- | -------------------------------------------------------------------- |
| `children`                              | `children`                                                           |
| `components`                            | `components`, the same map. Keep it stable. `node` is the package's own node, not a hast element. |
| `remarkPlugins={[remarkGfm]}`           | Built in.                                                            |
| `rehypeRaw` + `rehypeSanitize`          | Built in, on by default (`html`).                                    |
| `skipHtml`                              | `html={false}`                                                       |
| `urlTransform`                          | `urlTransform`, the same function.                                   |
| `remark-math` + `rehype-katex`          | `math={() => import('@localix-ai/flowdown/math')}`                           |
| `rehype-highlight`                      | `highlight={highlight}` from `@localix-ai/flowdown/highlight`                |
| `className` on a wrapper                | `className`                                                          |
| `remarkPlugins`, `rehypePlugins` of your own | Not accepted: there is no unified pipeline inside. Write the syntax as an [extension](../remark.md#your-own-syntax-in-markdown), or keep react-markdown and add `remarkFlowdown` from `@localix-ai/flowdown/remark`; see [Extensions and remark](../remark.md#react-markdown-with-your-own-components). |
| `allowElement`, `disallowedElements`, `unwrapDisallowed` | Not accepted. Override the element in `components` to drop or unwrap it. |

What changes for the reader:

- A streaming reply is parsed block by block, so a long reply costs about the same per token as a
  short one. Pass `streaming` while it arrives.
- Quotes with `[!NOTE]`-style markers become callouts, and the forms (`[!STEPS]`, `[!TABS]`, …)
  render. Text that never used them looks as before.
- Fenced code has a language bar and a copy button, and tables scroll sideways in their own box.
- With raw HTML on, ids and names in a reply are prefixed `user-content-`, as on GitHub.

## From Streamdown

Streamdown and flowdown solve the same problem, a reply that renders while it streams, in a
similar way: both cut the reply into blocks, memoize them and complete the unfinished end. The
differences are the dialect, the styling and how features are added.

```tsx
// Before
import { Streamdown } from 'streamdown'

;<Streamdown isAnimating={isStreaming} caret="block">
  {text}
</Streamdown>

// After
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

;<Markdown streaming={isStreaming}>{text}</Markdown>
```

| Streamdown                                   | flowdown                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `children`                                   | `children`                                                                    |
| `isAnimating`                                | `streaming`                                                                   |
| `mode="static"`                              | `streaming={false}`, the default.                                             |
| `parseIncompleteMarkdown`                    | Always on while `streaming`, off for the finished text.                       |
| `caret="block"` / `"circle"`                 | `caret`, on by default while streaming. Its look is CSS: see [Styling](../styling.md). |
| `components`                                 | `components`                                                                  |
| `className`                                  | `className`                                                                   |
| `plugins.code` (Shiki), `shikiTheme`         | `highlight`, and the `--fd-code-*` tokens for colours. See [Highlighting](../highlighting.md). |
| `plugins.math`                               | `math`. See [Math](../math.md).                                               |
| `plugins.mermaid`, `mermaid.config`          | `mermaid={() => import('mermaid')}`, coloured from the page's tokens. See [Diagrams](../diagrams.md). |
| `controls`                                   | A copy button on each code block. Other buttons: override `pre` and wrap `CodeBlock`; see [Components](../components.md#wrap-a-built-in-component). |
| `codeBlockMaxHeight`, `tableMaxHeight`       | CSS on `.fd-code pre` and `.fd-table`.                                      |
| `linkSafety`                                 | Override `a` in `components`, and `urlTransform`.                             |
| `allowedTags`                                | No equivalent: the sanitizer's list is fixed. See [Security](../security.md). |
| `remarkPlugins`, `rehypePlugins`             | Not accepted; write an [extension](../remark.md#your-own-syntax-in-markdown). |
| `dir`                                        | Set `dir` on an element around `<Markdown>`.                                  |
| `animated`                                   | No equivalent. Animate in CSS if you want text to fade in.                    |
| `BlockComponent`, `parseMarkdownIntoBlocksFn` | No equivalent. `createBlockSplitter` from `@localix-ai/flowdown/remark` is the splitter `<Markdown>` uses. |
| `remend` options                             | No options. The healing rules are in `closePartialMarkdown`; see [Streaming](../streaming.md). |

### Styling

Streamdown draws with Tailwind classes. flowdown ships its own stylesheet driven by `--fd-*`
tokens, with no Tailwind needed. Remove the `@source` line Streamdown's setup added to your
Tailwind CSS, import `@localix-ai/flowdown/styles.css`, and set the tokens to your theme's colours; see
[Styling](../styling.md).

### Links and images

Streamdown's default hardening accepts links and images with any prefix and protocol. flowdown
keeps the stricter check react-markdown has: relative URLs and `http`, `https`, `mailto`, `irc`, `ircs`, `xmpp`.
A reply that linked to `tel:` or another app's scheme now gets an empty link; allow it with
`urlTransform`, as shown in [Security](../security.md#links-and-images).

### Prompt

Streamdown renders what the model writes. flowdown also gives the model the dialect to write:
add `answerFormatPrompt()` to the system prompt to get steps, tabs and callouts. See
[Prompting](../prompting.md).
---
title: Extensions and remark
description:
  Your own syntax in <Markdown>, and the dialect as a remark plugin without React — render HTML on
  a server, use another renderer, or cut a document into blocks yourself.
---

# Extensions and remark

flowdown reads Markdown with a parser of its own: `<Markdown>` has no dependencies. There are
two ways to go beyond what it draws:

- **An extension** adds your syntax to `<Markdown>`: an inline rule, a fence, a pass over the tree.
- **`@localix-ai/flowdown/remark`** is the dialect as a [unified](https://unifiedjs.com) plugin, for a
  pipeline that is not `<Markdown>`: HTML built on a server, in an email or in a static site, or
  another renderer with components of your own.

## Your own syntax in `<Markdown>`

An extension is a plain object. `<Markdown>` runs it on each block, not on the whole document: a
block is read once and kept while the text below it grows, so an extension costs a streaming reply
only its last block.

```tsx
import { Markdown, type Extension } from '@localix-ai/flowdown'

/** `@name` as a link to the person. */
const mentions: Extension = {
  name: 'mentions',
  inline: [
    {
      chars: '@',
      parse(state) {
        const match = /^@([a-z\d-]+)/i.exec(state.text.slice(state.pos))
        if (!match) return false
        state.push({
          type: 'element',
          data: { hName: 'a', hProperties: { href: `/people/${match[1]}`, className: 'mention' } },
          children: [{ type: 'text', value: match[0] }],
        })
        state.pos += match[0].length
        return true
      },
    },
  ],
}

// A module constant: a new list on every render reads every block again.
const extensions = [mentions]

<Markdown extensions={extensions}>{reply}</Markdown>
```

An extension has a `name` and any of three parts:

| Part        | What it does                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------ |
| `inline`    | Rules tried when the parser meets one of their `chars` in text (never inside code). `parse` reads from `state.pos` in `state.text`; on a match it calls `state.push(node)`, moves `state.pos` past what it read and returns `true`. Returning `false` leaves the character as text. |
| `fences`    | Fenced blocks by language: the rule gets the `code` node (`value` is the body, `meta` the rest of the opening line) and returns the node that replaces it. |
| `transform` | A pass over the finished tree of a block, with the block's text: how the dialect turns a quote into a callout. |

A node is `{ type, children?, value?, data? }`. Give a node `data.hName` and `data.hProperties`
and it is drawn as that element with those properties; a name you list in
[`components`](components.md) is drawn by your component. So a fence becomes a chart of your own:

```tsx
const charts: Extension = {
  name: 'charts',
  fences: {
    chart: (node) => ({
      type: 'element',
      data: { hName: 'my-chart', hProperties: { dataSpec: node.value ?? '' } },
    }),
  },
}

<Markdown extensions={[charts]} components={{ 'my-chart': Chart }}>{reply}</Markdown>
```

What to know:

- Your extensions run after the dialect's own pass and math, and before raw HTML is made into
  elements: a pass sees raw HTML as `html` nodes holding the text as written.
- `node.position` counts from the start of the block the node is in.
- A URL an extension writes in `href` or `src` passes [`urlTransform`](security.md#links-and-images)
  like any link's. Nothing else an extension makes is sanitized: it is your code, not the reply's.
- A page that passes extensions has its tables read whole, not row by row, so a pass sees all of a
  table; see [Streaming](streaming.md).

These examples are tests in the repository (`src/react/extensions.test.tsx`).

## HTML on a server

With React on the server, `<Markdown>` itself is the simplest way: it renders to a string like any
component, with every form drawn.

```tsx
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '@localix-ai/flowdown'
import { html } from '@localix-ai/flowdown/html'

const page = renderToStaticMarkup(<Markdown html={html}>{markdown}</Markdown>)
```

Without React, use the remark plugin in a unified pipeline of your own. The plugin is the dialect
only: GitHub's syntax is `remark-gfm`'s to read, before it.

```sh
bun add @localix-ai/flowdown unified remark-parse remark-gfm remark-rehype rehype-stringify
```

```ts
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { remarkFlowdown } from '@localix-ai/flowdown/remark'

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkFlowdown)
  .use(remarkRehype)
  .use(rehypeStringify)

const html = String(await processor.process(markdown))
```

`@localix-ai/flowdown/remark` does not depend on unified; these packages are your pipeline's. Wrap the
output in an element with the class `flowdown` and import the stylesheet:

```html
<link rel="stylesheet" href="/flowdown/styles.css" />
<div class="flowdown"><!-- html --></div>
```

What the static output does not have: tabs that switch (the variants are all shown, one after
another, until a script or your own component turns `answer-tabs` into tabs), the copy button,
drawn diagrams, and file trees that open and close. ` ```mermaid ` and ` ```tree ` stay code blocks
with `language-mermaid` and `language-tree` classes.

Raw HTML and math in such a pipeline are the pipeline's own: `rehype-raw` and `rehype-sanitize`
(with [the schema below](#the-sanitize-schema)), `remark-math` and `rehype-katex`. With math, escape
literal dollars first, as `<Markdown>` does: `processor.process(escapeLiteralDollars(markdown))`.
See [Math](math.md#dollar-signs-that-are-not-math) for the rules.

## react-markdown with your own components

```tsx
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { remarkFlowdown } from '@localix-ai/flowdown/remark'

const remarkPlugins = [remarkGfm, remarkFlowdown]

;<ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
  {text}
</ReactMarkdown>
```

This gives you the dialect without `<Markdown>`'s streaming, block memoization and built-in
components. Map `answer-tabs` and `answer-tab` in `components` to draw tabs; each `answer-tab` has
its label in `data-label`.

## What the dialect emits

| Form          | HTML                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Callout       | `<blockquote data-callout="warning" data-callout-title="…">`                                           |
| Steps         | `<ol class="fd-steps">`, each `<li>` holding `div.fd-step-head` (`span.fd-step-title`, `span.fd-step-meta`) and `div.fd-step-body` |
| Stats         | `<ul class="fd-stats">`, each `<li>` holding `div.fd-stat` (`span.fd-stat-value`, `span.fd-stat-label`) |
| Pros and cons | `<div class="fd-verdicts">` holding `aside.fd-verdict[data-verdict=pros]` and `[data-verdict=cons]`, each with `ul.fd-verdict-list` |
| Tabs          | `<answer-tabs>` holding `<answer-tab data-label="…">`                                                  |
| Folded section | `<details class="fd-details">` with a `<summary>` when the marker has a title                        |
| Sources       | `<ul class="fd-sources">`, each `<li>` holding `div.fd-source`: the link (`span.fd-source-title`, `span.fd-source-host`) and `span.fd-source-note` |
| Code file name | `<code class="language-ts" data-title="src/app.ts">` for a fence that names its file                  |
| A titled form | `<div class="fd-form">` with `p.fd-steps-title` (or `fd-tabs-title`, `fd-stats-title`, …) before the form |
| Quote source  | `<footer class="fd-quote-source">` inside the quote                                                   |
| Figure        | `<figure class="fd-figure">` with the `<img>` and a `<figcaption>`                                    |
| Section number | `<span class="fd-section-number">1.2</span>` at the start of a heading                               |

For example, this Markdown:

```markdown
> [!WARNING] Back up first
> This deletes the table.

> [!STATS]
- **42 ms** p95 update
```

becomes:

```html
<blockquote data-callout="warning" data-callout-title="Back up first">
<p>This deletes the table.</p>
</blockquote>
<ul class="fd-stats">
<li>
<div class="fd-stat"><span class="fd-stat-value">42 ms</span><span class="fd-stat-label">p95 update</span></div>
</li>
</ul>
```

A callout stays a `blockquote` in the HTML; `<Markdown>`'s `Callout` component draws it as an
`aside` with an icon. The stylesheet draws both.

## The sanitize schema

A pipeline of your own that sanitizes would strip the dialect's markup: it does not know the
classes and attributes above. `sanitizeSchemaFor` adds them to a schema:

```ts
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import { sanitizeSchemaFor } from '@localix-ai/flowdown/remark'

processor.use(rehypeSanitize, sanitizeSchemaFor(defaultSchema))
```

Only the dialect's own names pass: `fd-` classes, the forms' data attributes and the two tab
elements. `<Markdown>` does not need this: it has its own sanitizer, with the same rules.
[Security](security.md) lists what it allows.

## Heading ids

| Export                         | What it does                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `extractHeadings(markdown)`    | Every heading as `{ depth, text, id }`: an outline or table of contents.              |
| `remarkHeadingIds`             | A remark plugin that gives each heading the same id.                                  |
| `headingIdsByOffset(markdown)` | The ids as a map from where each heading starts in the text.                          |

Ids are made from the heading's text (`## Set up` is `set-up`), and a repeated heading is numbered
(`setup`, `setup-1`), so the outline from `extractHeadings` links to the ids `<Markdown headingIds>`
gives the page. `extractHeadings` is also exported from `@localix-ai/flowdown` itself.

## Cutting a document into blocks

`<Markdown>` parses a reply block by block. The same tools are exported:

```ts
import { createBlockSplitter, splitBlocks } from '@localix-ai/flowdown/remark'

splitBlocks('# A\n\nText\n')
// [{ source: '# A\n\n', offset: 0, line: 1 }, { source: 'Text\n', offset: 5, line: 3 }]
```

Each block is a top-level piece of the document: a paragraph, a list, a table, a fence, a form. Its
`offset` and `line` say where it starts.

`createBlockSplitter()` is the same for a text that grows at its end. `splitter.split(text)` returns
the same blocks as `splitBlocks`, and the blocks that did not change are the very same objects as
last time, so `React.memo` or a `WeakMap` can skip them. Each call scans only the end of the text;
a text that changed above its end is split afresh.

A text with link reference definitions (`[docs]: https://…`) comes back as one block: a reference
in one block finds a definition in another only through one parse of the whole. Both take
`{ refs: true }` from a caller that resolves them itself, and then cut such a text like any other;
`createDocument({ refs: true })` of `@localix-ai/flowdown/document` does, and hands each block the
`refs` to parse it with.

In `<Markdown>` every task-list checkbox carries `data-task-key`, where its `[ ]` starts in the
document: a stable key for storing a tick or rewriting the text it came from.

## More helpers

| Export                                     | What it does                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| `hasMathSyntax(markdown)`                  | Whether the text holds a formula, without counting prices, shell variables or code. |
| `hasHtmlSyntax(markdown)`                  | Whether the text holds raw HTML outside code.                                    |
| `escapeLiteralDollars(markdown)`           | The text with every `$` that is not a math delimiter escaped, so `remark-math` pairs what `<Markdown>` pairs. |
| `isLiteralDollar(text, index)`             | Whether the `$` at `index` is a price or a shell variable, by its look alone.    |
| `markdownProseWithoutCode(markdown)`       | The text with code blanked out, same length, code read as the parser reads it.   |
| `parseFileTree(source)`                    | The rows of a ` ```tree ` fence body, as `TreeRow` objects.                      |
| `parseCalloutMarker`, `parseContainerMarker` | Read a `[!WARNING]` or `[!STEPS]` marker at the start of a quote.              |
| `CALLOUT_KINDS`, `CONTAINER_KINDS`         | The marker kinds: `note`…`caution`, and `steps`, `tabs`, `stats`, `pros`, `cons`. |

`@localix-ai/flowdown/stream` holds the streaming helpers, also without React: see
[Streaming](streaming.md#without-react).
---
title: The Rust crate
description:
  The same dialect read into a tree by a Rust crate with no dependency — how to take it, what the
  tree holds, the prompt it teaches, and how it is held to the npm package.
---

# The Rust crate

flowdown is also a Rust crate: a parser that reads what a model writes into a tree, for a terminal,
a server or an agent written in Rust. It reads the same Markdown and the same forms as the npm
package, passes the same cases of the forms and teaches a model with the same prompt. It has no
dependency at all and does no I/O; how it is drawn is the program's.

## Taking it

The crate is taken from this repository by its tag; it is not on crates.io yet.

```toml
[dependencies]
flowdown = { git = "https://github.com/localixai/flowdown", tag = "rust-v0.1.0" }
```

It builds on Rust 1.89 and later, and for `wasm32-unknown-unknown`. Its versions are its own,
apart from the npm package's: [its changelog](https://github.com/localixai/flowdown/blob/main/crates/flowdown/CHANGELOG.md)
says what each holds.

## Reading a reply

```rust
use flowdown::{Callout, Kind, parse};

let doc = parse("> [!WARNING] Downtime\n> The table is locked.\n");
let callout = doc.blocks().next().unwrap();
assert_eq!(callout.kind(), Kind::Callout(Callout::Warning));
assert_eq!(callout.title(), "Downtime");
```

- `parse(text)` reads a reply: GitHub's Markdown, the forms and formulas. `parse_as(text,
  dialect)` takes `Dialect::CommonMark`, `Dialect::Github` or `Dialect::Reply`.
- Any text is a document: nothing fails, and a reply cut mid-stream reads as far as it goes. A
  program that draws a reply as it arrives reads the whole text again on every piece; the crate is
  built for that.
- A `Node` is a place in the tree, `Copy`: its `kind()`, its `text()`, `info()`, `dest()`,
  `title()` (a form's title and a tab's label too), `start()` and `aligns()`, then its
  `children()`.
- `Kind` is matched exhaustively: a renderer that forgets a node does not compile.

## The forms

The forms are in the tree as what they are: `Kind::Callout`, `Steps`, `Tabs` (its children are
`Kind::Tab`, each with its label), `Stats`, `Pros`, `Cons`, `Details` and `Sources`, each holding
what it took. The markers, what each takes and when a quote stays a quote are those of
[the syntax](syntax.md); `spec/forms/spec.txt` in the repository holds the cases both parsers
read alike.

## The prompt

`flowdown::prompt()` is the section that teaches a model the forms, for a system prompt: the same
text as `answerFormatPrompt({ math: true })` of [the prompt entry](prompting.md), written into the
crate from it. The crate's tests read every example in it into the form it shows.

## One dialect, two parsers

The npm package and the crate are two parsers, in two languages, of one dialect. They are held to
the same files, in the repository's `spec/`:

- CommonMark's 652 examples and GitHub's extensions, run by both test suites. Two differences
  are known and named in the crate's tests: it leaves a bare e-mail address as text (GitHub's
  three examples of one), and it does not filter raw HTML, which it never writes.
- `spec/forms/spec.txt`: the forms, the table of their markers, and cases whose expected result is
  the forms a text holds. Each suite prints its own tree that way and checks its list of markers
  against the table.
- The crate's prompt, its named references and its Unicode punctuation are written from the
  package's, and the package's tests fail when they differ.

## Speed

The crate is measured against `pulldown-cmark` and `comrak`, the Rust parsers a program would
otherwise take, on replies of 1 KB to 512 KB, pulldown-cmark's own benchmark text and the
CommonMark specification:

| Parser | Gives | Throughput | Allocations |
| --- | --- | ---: | ---: |
| `flowdown` | a tree | 414 MB/s | 89 |
| `pulldown-cmark` | events | 349 MB/s | 262 |
| `comrak` | a tree | 87 MB/s | 217,548 |

A 128 KB reply read again from its start as each of its 4,098 pieces arrives takes 446 ms in all,
against 682 ms and 2.85 s. Every figure, how it is taken and where the lead is small are in
[the crate's README](https://github.com/localixai/flowdown/tree/main/crates/flowdown#measured),
from `crates/flowdown/bench/results/`.
---
title: Security
description:
  What flowdown does with untrusted text by default — raw HTML, links, images, code, formulas
  and diagrams — and where to tighten it.
---

# Security

A model's reply is untrusted text: it repeats what it read on a web page, in a file or in another
user's message. flowdown renders it without running anything it contains. This page lists
exactly what the defaults let through, so you can decide what to tighten.

## Raw HTML

| `html`                         | What happens to `<b>`, `<details>`, `<img onerror=…>`                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `true` (the default)           | The HTML reader is fetched the first time a document holds HTML. Until it arrives, the tags are left out. Then they are parsed and sanitized. |
| `html` from `@localix-ai/flowdown/html` | Parsed and sanitized in the first render (for a server or a hydrating page).                                               |
| `false`                        | Every tag is dropped. The text between the tags stays.                                                                     |

HTML is never shown unsanitized: while the reader loads, tags are skipped, not printed or
inserted.

The sanitizer is the package's own. It keeps an allow-list: GitHub's schema, the rules github.com
applies to a README, extended for what flowdown itself draws. An element, attribute or URL
protocol that is not on the list does not reach the page:

- **Removed:** `<script>`, `<style>`, `<iframe>`, `<form>` and every other element the schema does
  not list; every `on…` attribute; `style`; any URL in `href` or `src` whose protocol is not allowed.
- **Allowed on top of GitHub's list:** `div`, `span`, `picture`, `source`, `aside`, `figure`,
  `figcaption`, `footer`, and the dialect's `answer-tabs` and `answer-tab`.
- **Attributes allowed on top of GitHub's list:** `align`, `width` and `height` everywhere; a class
  only when it starts with `fd-`; `data-callout`, `data-callout-title`, `data-verdict`,
  `data-label` and `data-title`; `target` and `rel` on links; `srcset`, `media` and `type` on `<source>`; the task
  list classes on lists.
- **Prefixed:** an `id` or `name` in the reply becomes `user-content-…`, so a reply cannot replace
  an element of your page that `document.getElementById` or a form looks up.

HTML never becomes a string that the browser parses: each allowed tag is made a React element
with its allowed attributes, so there is no markup for a reply to break out of. Formulas are
typeset after the sanitizer, so KaTeX's own markup is not stripped and nothing in a reply can
disguise itself as KaTeX's.

Turn HTML off where replies have no reason to contain it:

```tsx
<Markdown html={false}>{text}</Markdown>
```

## Links and images

Every link and image URL goes through `urlTransform`. The default, `defaultUrlTransform`, is the check
react-markdown made familiar: relative URLs, fragments and the protocols `http`, `https`, `mailto`, `irc`, `ircs` and `xmpp` are kept; any
other URL (`javascript:`, `data:`, `vbscript:`, but also `tel:`) is refused. A refused URL is
dropped, not left empty: the link keeps its text and has no `href`, the image has no `src`, and an
element an extension or raw HTML wrote loses that attribute. An empty `href` would link to the page
itself, and an empty `src` makes the browser fetch the page again.

Pass your own to allow more, or less:

```tsx
// Relative URLs, and absolute ones whose protocol is listed here.
const allowed = /^(https?|mailto|tel):/i
const hasProtocol = /^[a-z][a-z\d+.-]*:/i

const urlTransform = (url: string) => (!hasProtocol.test(url) || allowed.test(url) ? url : '')

;<Markdown urlTransform={urlTransform}>{text}</Markdown>
```

Your function refuses a URL by returning `''`, `null` or `undefined`. `urlTransform={null}` does not
turn the check off: the default is used. To accept
every URL, pass `(url) => url`, and do not do that for untrusted text.

Two things the defaults do not do:

- **Links open in the same tab**, with no `rel`. A page that opens them elsewhere overrides `a`; see
  [Components](components.md).
- **Images load from any `http` or `https` address.** A reply can show a remote image, and loading
  it tells that server the reader's address. Override `img` to proxy images or allow only your
  own hosts, or set a Content Security Policy (`img-src`).

## Code

Code is text. Fenced and inline code are printed as escaped text, and a highlighter's output is the
one place HTML from code reaches the page: the bundled `@localix-ai/flowdown/highlight` escapes the code
first. A [highlighter of your own](highlighting.md#your-own-highlighter) must do the same.

The copy button writes to the clipboard only when the reader presses it.

## Formulas

Formulas are typeset with KaTeX's defaults: `trust` is off, so `\href`, `\url`, `\includegraphics`
and `\htmlClass` do not produce links, images or classes. A formula that does not parse is shown as
source in KaTeX's error style.

## Diagrams

Mermaid runs with `securityLevel: 'strict'`: HTML in labels is encoded as text, and `click`
handlers are off. A diagram cannot run script or link anywhere. Mermaid is only loaded when you pass
a loader.

## What it does not replace

flowdown keeps a reply from running code in your page. It does not decide what a reply may say
or link to. For a page that shows replies to other people:

- send a **Content Security Policy** that forbids inline script and limits `img-src`;
- keep **auth tokens out of URLs** a reply could link to or repeat;
- treat a link in a reply as a link from a stranger: the URL check stops `javascript:`, not
  phishing.
---
title: Streaming
description:
  How flowdown renders a reply that is still arriving — block memoization, completing the
  unfinished end, the caret, and using the same tools outside React.
---

# Streaming

A model's reply arrives a few characters at a time. Rendering it naively has two problems: the whole
reply is parsed again on every token, and its unfinished end flashes raw syntax — `**bo` shows two
asterisks, an open code fence shows as text, `> [!STE` shows as a grey quote — until the model
closes it a moment later.

`<Markdown streaming>` solves both:

```tsx
<Markdown streaming={isStreaming}>{text}</Markdown>
```

Pass the **whole** text each time, not the new part, and set `streaming` to `false` when the reply
is complete.

## Only the last block is parsed again

The text is cut into its top-level blocks — paragraphs, lists, tables, fences, forms — and each
block is rendered on its own and remembered by its source. A token changes only the last block, so
only the last block is parsed and reconciled; everything above it is kept as it is. The cost of a
token stays the cost of one block, however long the reply grows.

The cut never changes the result. A block is kept together with its neighbours wherever one parse of
the whole document would read them together:

- a form's marker and the content it takes (`> [!STEPS]` and its list, `> [!TABS]` and its sections,
  `[!PROS]` and the `[!CONS]` after it);
- an image and the caption line under it;
- an HTML block whose closing tag comes further down;
- a `$$` formula with blank lines inside.

Link reference definitions (`[docs]: https://…`) resolve across the whole text, so each block is
parsed with the definitions of all of them: a paragraph of definitions is drawn with the block
above it, and when one arrives in a stream only the blocks that refer to it are drawn again. A
document with footnotes, which are numbered across the whole text, is rendered as one block. The
test suite renders a corpus both ways, and token by token, and requires the same markup.

Heading ids (`headingIds`) are the one feature that reads the whole document on each change, to
number repeated headings; leave it off for a reply that streams.

## The unfinished end is completed

While `streaming` is on, the end of the text is completed so it renders the way it will when it is
finished:

| Arriving                      | Renders as                                    |
| ----------------------------- | --------------------------------------------- |
| `**bo`                        | **bo**                                        |
| `**bold` and a line break     | **bold**, the line break after it             |
| `*ital`, `~~stri`             | _ital_, ~~stri~~                              |
| `` `cod ``                    | `cod`                                         |
| ` ```ts ` and lines of code   | a code block, growing                         |
| `[text](https://exa`          | the link text                                 |
| `![alt](https://exa`          | nothing until the URL is complete             |
| `$\frac{a}{`                  | nothing from the `$` until the formula closes |
| a half-typed table row        | the rows that are complete                    |
| `> [!WARN`                    | nothing until the `]`                         |
| `> [!STEPS]` with no list yet | nothing until the list starts                 |
| `-`, `##`, `1.` or `>` alone  | nothing until the first word after it         |
| a `-` under a paragraph       | the paragraph, not a heading, until the item  |

The completion is conservative: it closes what is clearly open and never guesses. A `*` in `*.ts` or
`a * b`, an `_` in `snake_case`, a `$` in `$5` or `$HOME` are not emphasis or math, and are left
alone. When `streaming` turns off, the final text is rendered exactly as written.

## Diagrams and code while streaming

- A Mermaid diagram above the end of the reply is complete, so it is drawn at once.
- The diagram still being written keeps showing its source, which grows, and is drawn when its fence
  closes. A diagram never re-renders on every token.
- Code is highlighted as it is written. A fence still being written is drawn in pieces of 40 lines:
  a token redraws and highlights only the last piece, so a file of a thousand lines streams as fast
  as a short one. When the fence closes, the block is highlighted whole.

## Tables while streaming

A table is one block, and a model that prints results row by row grows it to hundreds of rows. It is
drawn as its header and its rows in pieces of 16: a piece that is complete is parsed and drawn once,
and a token redraws only the last piece, so a table of 160 rows streams about seven times faster
than through one parse. Every piece is read with the table's own header, so the result is the table
one parse draws, element for element.

A page that passes its own `table`, `thead` or `tbody` element, or its own extensions, gets each
table whole, as its code expects.

## Lists and quotes while streaming

A list is one block too, and a reply that lists files, steps or findings grows it item by item. A
long list (more than 16 items) is read in pieces of 16 items: a complete piece is parsed once, its
items are drawn once and kept, and a token reads and draws only the last piece. Each piece is read
as the items one parse of the whole list makes, places and task boxes included, so the list is the
one one parse draws.

A list is cut so only where nothing in it reaches across its items: every line at the left edge
starts an item with the list's own marker, and no blank line, link definition or footnote is in it.
A loose list, or one with a lazy line, is read whole.

A long quote, a callout among them, is read the same way, in pieces of 8 of its blocks, cut where a
blank line of the quote is followed by a block at its left edge. A quote with a lazy line, raw
HTML, a form that takes what follows its marker (`[!STEPS]`, `[!TABS]`) or an attribution
(`— Name`) is read whole. So is every list and quote on a page that passes its own extensions.

In a terminal, a paragraph that grows is wrapped again from its last rows: the rows above the word
being written are the rows it had.

## The caret

A caret follows the text while it streams. It is drawn in CSS, after the last line, when the reply
ends in text — not inside a code block or a table. Turn it off with `caret={false}`, or restyle it:

```css
.flowdown[data-caret] {
  --fd-caret-color: var(--brand);
}
```

With `prefers-reduced-motion`, the caret stays still.

## Smoothing

A model's text reaches the page in uneven pieces: one network frame holds a word, the next holds
forty. Drawn as it lands, the reply jumps by a line and then stands still. `smooth` shows it at an
even pace instead:

```tsx
<Markdown streaming={!done} smooth>
  {reply}
</Markdown>
```

- **Even speed.** What has arrived and is not shown yet is shown over about 240 ms, and the speed
  changes gradually: a burst makes the flow faster, it does not land whole. `smooth={400}` sets the
  time.
- **Whole words.** A word typed letter by letter at the end of a line grows there and then jumps to
  the next line when it stops fitting. A word shown whole is placed once. The word still being
  typed is held back until it ends, or until the reply has stood still for a moment; a long token
  (a URL, a hash) is not waited for.
- **A soft end.** When `streaming` turns false, what is left is shown at the same pace, and the
  caret and the completed syntax stay until it is all there.
- **No replay.** Text that is there when streaming begins is shown at once; only growth is paced.
- **Nothing extra when idle.** The frame loop runs only while there is text to show, about 30
  steps a second, each of which parses the last block only.
- With `prefers-reduced-motion`, text is shown as it arrives.

Beside the pacing, the stylesheet brings the newest block in over a 200 ms fade, so the panel of a
code block or a table does not pop onto the page, and stops re-balancing the lines of the paragraph
that is still growing. Neither needs `smooth`.

`useSmoothText(text, streaming, catchUpMs?)` is the same pacing for text a page draws itself (a
tool's output, a title): it returns `[shown, behind]`.

## Without React

The same tools are in `@localix-ai/flowdown/stream`, with no React, for a renderer of your own or a server
that sends partial HTML:

```ts
import { closePartialMarkdown, splitBlocks } from '@localix-ai/flowdown/stream'

// Complete the end of a reply that is still arriving. Never apply it to the final text.
const stable = closePartialMarkdown(partialText)

// Cut a document into blocks you can render and cache one by one.
for (const block of splitBlocks(stable)) {
  console.log(block.offset, block.source)
}
```

| Export                         | What it does                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `closePartialMarkdown(text)`   | Completes or hides the constructs `text` ends inside.                        |
| `splitBlocks(text)`            | Top-level blocks: `{ source, offset, line }`, cut where one parse would cut. |
| `openFenceBody(text)`          | The body of the code fence `text` ends inside, or `null`.                    |
| `isGrowingFence(body, source)` | Whether a fence's source is that growing body.                               |

Blocks carry their `offset` and `line` in the document: add them to a position inside a block to
get the place in the whole text.
---
title: Styling
description: Recolour flowdown with CSS tokens, follow your page's light and dark mode, and restyle any element of the dialect.
---

# Styling

```ts
import '@localix-ai/flowdown/styles.css'
```

One stylesheet, about 4 KB compressed, with no framework behind it. Every rule is scoped to the
`.flowdown` element the renderer draws, so it touches nothing else on the page.

## Light and dark

The colours are written with CSS `light-dark()`, so the renderer follows the colour scheme of the
page around it:

| Your page has | The Markdown is |
| --- | --- |
| `color-scheme: dark` on an ancestor | dark |
| a `.dark` class or `data-theme="dark"` on an ancestor | dark |
| `:root { color-scheme: light dark }` | the reader's system setting |
| nothing | light |

A page with no dark mode stays light even on a dark system, as the rest of the page does. To pin
one block, give it a class and set `color-scheme` on it, or wrap it in an element with
`data-theme`:

```tsx
<Markdown className="preview">{text}</Markdown>

<div data-theme="dark">
  <Markdown>{text}</Markdown>
</div>
```

```css
.preview { color-scheme: dark; }
```

## Tokens

Every colour, font and radius is a custom property. Set them on `.flowdown`, or on any
ancestor, to match your design system:

```css
.flowdown {
  --fd-fg: var(--foreground);
  --fd-bg: var(--background);
  --fd-border: var(--border);
  --fd-link: var(--primary);
  --fd-radius: var(--radius);
}
```

The defaults sit at zero specificity, so any rule that sets a token wins. A token you set once
holds in both themes; to give each theme its own value, use `light-dark()` as well.

> [!TABS]
### Text and surfaces
| Token | Used for |
| --- | --- |
| `--fd-fg` | Body text; panels are mixed from it. |
| `--fd-fg-soft` | Secondary text: a step's body, a quote. |
| `--fd-fg-faint` | Annotations: a step's "when", a tree comment, a code language. |
| `--fd-bg` | The ground the Markdown sits on; diagrams mix their fills over it. |
| `--fd-bg-solid` | What shows through a translucent `--fd-bg` (a glass panel); white when unset. Set it when your ground has alpha, or a dark glass panel draws light diagrams. |
| `--fd-border`, `--fd-border-subtle`, `--fd-border-strong` | Table rules, tab underlines, tree guides. |
| `--fd-veil`, `--fd-veil-strong` | Panels: callouts, stats, code blocks. Mixed from `--fd-fg`. |
| `--fd-link` | Links. |
| `--fd-focus` | Focus rings on tabs, tree rows, the copy button. |

### Status
| Token | Used for |
| --- | --- |
| `--fd-info` | `NOTE` callouts. |
| `--fd-success` | `TIP` callouts, the pros' marks. |
| `--fd-important` | `IMPORTANT` callouts. |
| `--fd-warning` | `WARNING` callouts. |
| `--fd-danger` | `CAUTION` callouts, the cons' marks. |

These colour glyphs and marks only, never a fill.

### Code
| Token | Used for |
| --- | --- |
| `--fd-code-bg`, `--fd-code-fg` | Code blocks. |
| `--fd-code-comment` | Comments. |
| `--fd-code-keyword` | Keywords. |
| `--fd-code-string` | Strings. |
| `--fd-code-number` | Numbers and literals. |
| `--fd-code-function` | Function and class names. |
| `--fd-code-type` | Types and built-ins. |
| `--fd-code-tag` | Markup tags. |

### Diagrams
| Token | Used for |
| --- | --- |
| `--fd-chart-1` … `--fd-chart-8` | Diagram series, in order: pie slices, chart lines, git branches. |

Diagrams read these tokens when they are drawn, so a diagram matches the page it sits on.

### Shape and type
| Token | Used for |
| --- | --- |
| `--fd-font-heading` | Headings. Inherits the page's font by default. |
| `--fd-font-mono` | Code, trees. |
| `--fd-radius`, `--fd-radius-small` | Panels; buttons and inline code. |
| `--fd-duration` | Hover and focus transitions. |
| `--fd-caret-color` | The streaming caret. The text colour by default. |

---

Body text uses the font of the page around it.

## Restyling an element

Every element the dialect adds has a class. Restyle one with a selector that starts at
`.flowdown`, as the package's own rules do:

```css
.flowdown .fd-step-title { font-size: 1.05rem; }
.flowdown .fd-tab[aria-selected='true'] { color: var(--brand); }
```

| Form | Classes |
| --- | --- |
| Every form | `.fd-form`; a titled form has `.fd-steps-title`, `.fd-tabs-title`, `.fd-stats-title` or `.fd-sources-title` above it |
| Callout | `.fd-callout[data-callout="warning"]`, `.fd-callout-icon`, `.fd-callout-title`, `.fd-callout-body` |
| Steps | `.fd-steps`, `.fd-step-head`, `.fd-step-title`, `.fd-step-meta`, `.fd-step-body` |
| Tabs | `.fd-tabs`, `.fd-tab-list`, `.fd-tab`, `.fd-tab-panel` |
| Stats | `.fd-stats`, `.fd-stat`, `.fd-stat-value`, `.fd-stat-label` |
| Pros and cons | `.fd-verdicts`, `.fd-verdict[data-verdict="pros"]`, `.fd-verdict-title`, `.fd-verdict-list` |
| Folded section | `.fd-details` and its `summary` (a `<details>` written as HTML takes the same rules) |
| Sources | `.fd-sources`, `.fd-source`, `.fd-source-title`, `.fd-source-host`, `.fd-source-note` |
| File tree | `.fd-tree`, `.fd-tree-row`, `.fd-tree-name`, `.fd-tree-comment` |
| Diagram | `.fd-diagram`, `.fd-diagram-canvas`; its toolbar `.fd-diagram-actions` of `.fd-diagram-action` buttons; the viewer `dialog.fd-diagram-viewer`, `.fd-diagram-viewer-bar`, `.fd-diagram-stage`, `.fd-diagram-viewer-canvas` |
| Code block | `.fd-code`, `.fd-code-bar`, `.fd-code-title`, `.fd-code-language` (absent when the fence names none), `.fd-code-download`, `.fd-code-copy` |

The root carries `data-streaming` while a reply streams, and `data-caret` while its caret shows.

The stylesheet is not in a cascade layer on purpose: a page's own reset for `button` or `ul`, in
no layer, would then win over the tabs and the lists. To replace an element outright rather than
restyle it, see [Components](components.md).

## Without the stylesheet

You can leave `styles.css` out and style the classes yourself; the markup is the same. The tabs
and the tree still work, since their behaviour is in the components, but nothing lays out the
forms: steps are a plain list, stats a list of bold values.

## Copying a reply

A browser's own copy of rich text writes every element's computed style inline: copied from a dark
page, a reply pastes into a light document as grey text on white, in the page's font. A selection
inside a reply drawn by `<Markdown>`, `@localix-ai/flowdown/dom` or `<flow-down>` is copied as the
reply's own elements instead (paragraphs, lists, bold, links, code) with no class or style, so the
paste takes the style of the document it goes to. A word copied from inside bold text is still
bold, and a line copied from a code block is still code. The buttons, icons and labels of code
blocks, tabs and trees are left out. A link keeps its address only when it is an absolute web
address, and a task pastes as `☑` or `☐`. The plain text is the browser's own.

A selection that runs out of the reply onto the page is left to the browser, as is a copy that an
element inside the reply already handled (`event.preventDefault()`).
---
title: Syntax
description:
  Every form of the flowdown dialect — callouts, steps, tabs, stats, pros and cons, folded sections,
  sources, quotes, figures, section numbers, file trees, diagrams and math — with its source and
  its rules.
---

# Syntax

Everything GitHub Markdown has works: headings, emphasis, lists, task lists, tables, footnotes,
strikethrough, autolinks, code. On top of it, the dialect adds forms for what a plain list or
heading cannot show: stages in order, variants side by side, the case for and against.

Two rules hold for all of them:

- **A form is opt-in by its marker.** Nothing is guessed from the shape of the text: a list whose
  items start with bold stays a list until a `> [!STEPS]` marker says otherwise.
- **The source reads anywhere.** A marker is a one-line quote, the content is ordinary Markdown.
  Where the dialect is not rendered, the reader sees a quote line and a list.

## Where a form's content goes

Write the marker as a quote line of its own, then the content **unquoted** after it. This is how
models write these forms, and the renderer reads it by grammar:

- `[!STEPS]`, `[!STATS]`, `[!PROS]`, `[!CONS]` and `[!SOURCES]` take the **one list** right after
  the marker.
- `[!TABS]` takes the sections that start with the heading right after it, up to a shallower
  heading, a `---` line, or the end of the text.

```markdown
> [!STEPS]
1. **Back up**
2. **Switch**

This paragraph is after the steps, not in them.
```

The content may also be quoted along with the marker, the way GitHub's alerts are written. Both
forms render the same:

```markdown
> [!STEPS]
> 1. **Back up**
> 2. **Switch**
```

`[!DETAILS]` is the exception: it folds what is quoted with it and nothing after, since nothing
after a quote says where a folded section would end.

A marker with nothing it can take — no list after `[!STEPS]`, no heading after `[!TABS]` — stays the
quote it was written as.

> [!WARNING] Two lists in a row are one list
> In Markdown, two lists with the same bullet separated only by a blank line are a single list. Put
> a line of text between a form's list and an ordinary list after it, or use another bullet (`*`
> instead of `-`).

## Callouts

GitHub's alerts: `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`. Text after the marker is the
title.

```markdown
> [!WARNING] Downtime
> The migration locks the table for a few seconds.

> [!TIP]
> Run it at night.
```

> [!WARNING] Downtime
> The migration locks the table for a few seconds.

> [!TIP]
> Run it at night.

- Without a title, the callout prints no label: its kind is announced to screen readers only. A
  printed "Note" in English above a reply in another language read as foreign. The spoken names can
  be translated with [`labels`](components.md#labels).
- Formatting on the marker line (`> [!NOTE] **Do not** …`) is treated as the first line of the body,
  not as a title.
- An unknown kind (`> [!FOO]`) is an ordinary quote with its text intact, as on GitHub.

## Steps

A list of stages read in order becomes a timeline. Each item opens with its **bold title**; an
_italic line_ right after it is the quiet "when"; the rest is its text.

```markdown
> [!STEPS] Recovery
1. **Rest**
   *Day 1*
   Keep warm and drink water.
2. **Walk**
   *Days 2–3*
   Ten minutes, twice a day.
3. **Run**
   *Week 2*
   Easy pace, no hills.
```

> [!STEPS] Recovery
1. **Rest**
   *Day 1*
   Keep warm and drink water.
2. **Walk**
   *Days 2–3*
   Ten minutes, twice a day.
3. **Run**
   *Week 2*
   Easy pace, no hills.

The title, the "when" and the text may share a line (`1. **Rest** *Day 1* Keep warm.`). An item that
does not open with bold keeps its dot on the line and is otherwise left as written. Text after the
marker (`Recovery`) titles the timeline.

## Tabs

Variants of one thing — per operating system, per language, per option — become tabs. Each heading
opens a tab and names it.

````markdown
> [!TABS]
#### macOS

```sh
brew install llx
```

#### Linux

```sh
curl -fsSL https://example.com/install.sh | sh
```

---

Both put `llx` on your `PATH`.
````

> [!TABS]
#### macOS

```sh
brew install llx
```

#### Linux

```sh
curl -fsSL https://example.com/install.sh | sh
```

---

Both put `llx` on your `PATH`.

- The tabs use the level of the first heading after the marker; `####` is the convention, any level
  works. A heading of that level opens the next tab, a deeper one stays inside the tab.
- The tabs end at a shallower heading, a `---` line, or the end of the text.
- A label keeps the heading's text without its formatting: `` #### **macOS** `arm64` `` is labelled
  "macOS arm64".
- Every panel stays in the page, hidden but present, so find-in-page, copy and print reach it.
- The arrow keys, Home and End move between tabs; only the selected tab is a Tab stop.

## Stats

Headline figures: each item is a **bold value** followed by its label.

```markdown
> [!STATS]
- **3×** faster installs
- **−40%** memory
- **0** config files
```

> [!STATS]
- **3×** faster installs
- **−40%** memory
- **0** config files

## Pros and cons

The case for and the case against. Written one after the other, `PROS` then `CONS`, the two sit side
by side; on a narrow screen they stack.

```markdown
> [!PROS]
- typed APIs
- one build for every platform

> [!CONS] Costs
- a build step
```

> [!PROS]
- typed APIs
- one build for every platform

> [!CONS] Costs
- a build step

Either one also works alone. Text after the marker titles that side.

Forms nest where it reads well: a tab can hold its option's pros and cons, as in the
[introduction](introduction.md#what-it-looks-like).

## Folded sections

Long secondary material — a full log, raw output, a derivation — folded under its title, so the
reply stays short and the detail is one click away. The text after the marker is the title; the
content is **quoted** with it.

```markdown
> [!DETAILS] Timings from the last ten runs
> | Step  | Before | After |
> | ----- | -----: | ----: |
> | Build |  212 s |  47 s |
```

> [!DETAILS] Timings from the last ten runs
> | Step  | Before | After |
> | ----- | -----: | ----: |
> | Build |  212 s |  47 s |

- It is a native `<details>`: it opens with a click, Enter or Space, the browser's find-in-page
  opens it on a match, and it prints as the reader left it.
- Anything can go inside: paragraphs, lists, code, tables, a callout.
- Without a title the browser prints its own label ("Details"), in the reader's language.
- A `<details>` written as HTML gets the same look.

## Sources

The pages a reply draws on, as a numbered list of links: each shows its title and its site, and
whatever follows the link is its note.

```markdown
> [!SOURCES]
- [Bundler options](https://bun.sh/docs/bundler) — `typecheck` runs the compiler inside the build
- [Project references](https://www.typescriptlang.org/docs/handbook/project-references.html)
```

> [!SOURCES]
- [Bundler options](https://bun.sh/docs/bundler) — `typecheck` runs the compiler inside the build
- [Project references](https://www.typescriptlang.org/docs/handbook/project-references.html)

- The site is read from the link (`www.` dropped); a relative link shows none.
- A bare URL is named by its site instead of being printed in full.
- Text after the marker titles the list: `> [!SOURCES] Further reading`.
- An item that does not open with a link stays a plain line.

## Quotes with a source

A quote whose last line starts with an em dash (or `--`) and a space shows that line as its source.

```markdown
> Simplicity is prerequisite for reliability. — Edsger W. Dijkstra
```

> Simplicity is prerequisite for reliability. — Edsger W. Dijkstra

A dash inside a sentence, or a quote that is only a source line, is left alone.

## Figures

An image alone in its paragraph becomes a centred figure. Its title — or an italic line directly
beneath it — is the caption.

```markdown
![The request queue](https://example.com/queue.png 'Figure 1: the request queue')

![Espresso](https://example.com/espresso.jpg) _A double shot, 25 seconds_
```

An image inside a sentence stays inline.

## Section numbers

A number the author wrote at the start of a heading is set apart from the title. Nothing is ever
numbered automatically.

```markdown
## 1.2 Water temperature

## 3. Results
```

Only a section number counts: `## 2024` and `## 1.5x faster builds` are left as they are.

## File trees

A ` ```tree ` fence of a directory drawing becomes a tree you can fold.

````markdown
```tree
my-app/
├── src/
│   ├── main.ts      # entry point
│   └── routes/
│       └── index.ts
└── package.json
```
````

```tree
my-app/
├── src/
│   ├── main.ts      # entry point
│   └── routes/
│       └── index.ts
└── package.json
```

- Depth is read off the guides: `│` plus three spaces, or four spaces, per level, then `├──` or
  `└──`. ASCII drawings (`|--`, `` `-- ``, `+--`) work too.
- A name ending in `/`, or followed by deeper rows, is a folder.
- A comment after `#`, or after two or more spaces, is set apart from the name.
- A line that does not fit is kept as a plain row, so a slightly crooked drawing still reads.
- Click a folder, or use the arrow keys: Up and Down move, Right opens or enters, Left closes or
  goes to the parent, Home and End jump.

## Diagrams

A ` ```mermaid ` fence is drawn as a diagram, in the colours of the page around it, when the page
passes a Mermaid loader. Without one it is shown as code. See [Diagrams](diagrams.md).

````markdown
```mermaid
flowchart LR
  Text --> Blocks --> Page
```
````

```mermaid
flowchart LR
  Text --> Blocks --> Page
```

## Math

`$…$` inline, and `$$…$$` on lines of their own or a ` ```math ` fence for a display formula,
typeset with KaTeX when the page turns math on. See
[Math](math.md).

```markdown
The area is $\pi r^2$.

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$
```

The area is $\pi r^2$.

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

Prices and variables stay text: `$5 and $10`, `$HOME/bin` and `$PATH` are not formulas.

## Task lists

```markdown
- [x] write the plan
- [ ] tell the team
```

- [x] write the plan
- [ ] tell the team

The boxes show the source's state and are read-only. Each carries `data-task-key`, the offset of its
item in the source, so a page that stores ticks — or rewrites `[ ]` to `[x]` — can make them live.
[Wrapping a built-in component](components.md#wrap-a-built-in-component) is how.

## Code

A fenced block shows its language, a download button and a copy button. Download saves the code
under the fence's file name, or as `code.<ext>` from its language (`code.txt` without one). Code is
highlighted when the page passes a highlighter; see [Highlighting](highlighting.md).

A fence that names its file shows the name in its bar, the way an agent labels the file it writes.
Write `title="…"` (or `filename=`, `file=`) after the language, or the path alone:

````markdown
```ts title="src/routes/users.ts"
export const users = route('/users/:id', handler)
```

```ts src/routes/users.ts
export const users = route('/users/:id', handler)
```
````

```ts title="src/routes/users.ts"
export const users = route('/users/:id', handler)
```

Other words after the language (`{1,3}`, `showLineNumbers`) are not a title and are ignored.

A change reads best as a `diff` fence: with the package's highlighter the added lines are green and
the removed ones red.

````markdown
```diff title="build.config.ts"
-  typecheck: true,
+  typecheck: false,
```
````

```diff title="build.config.ts"
-  typecheck: true,
+  typecheck: false,
```

## Raw HTML

HTML in the text is parsed and sanitized: `<details>`, `<kbd>`, `<sup>`, a README's
`<p align="center">` and sized `<img>` work; scripts, styles, event handlers and unsafe URLs are
removed. See [Security](security.md).
---
title: Other targets
description:
  The same Markdown and dialect outside React — as HTML text on a server, on a page with no
  framework, as a custom element for Vue, Svelte, Solid or Angular, and as the rows of a terminal.
---

# Other targets

`<Markdown>` is one of five ways the package draws a reply. All of them read the same text with the
same parser and the same dialect, and all are in the one package: an import path picks the target,
and a page ships only the one it imports.

| Import                 | Draws                                              | Needs        |
| ---------------------- | -------------------------------------------------- | ------------ |
| `@localix-ai/flowdown` | React elements.                                    | `react`      |
| `@localix-ai/flowdown/static`  | HTML text: a server, an email, a static site.      |              |
| `@localix-ai/flowdown/dom`     | A page with no framework, kept up to date in place. | a browser    |
| `@localix-ai/flowdown/element` | A custom element, `<flow-down>`.                | a browser    |
| `@localix-ai/flowdown/tui`     | The rows of a terminal.                            |              |

None but the first imports React, and none imports any package. `/static` and `/tui` touch no page
either: they run on a server, in a worker and in a CLI.

## HTML text

```ts
import { renderToHtml } from '@localix-ai/flowdown/static'

const html = renderToHtml(reply, { headingIds: true })
```

The HTML is what `<Markdown>` draws, root element and all, so `@localix-ai/flowdown/styles.css` styles it.
Nothing in it runs: tabs show their first variant, and a code block's buttons are drawn but do
nothing until something on the page wires them. Pass `streaming: true` for a reply that is still
arriving.

Math, raw HTML and highlighting are passed in, the same engines `<Markdown>` takes:

```ts
import { html } from '@localix-ai/flowdown/html'
import { highlight } from '@localix-ai/flowdown/highlight'
import { math } from '@localix-ai/flowdown/math'

renderToHtml(reply, { html, math, highlight })
```

Without `html`, tags in the text are left out. With it they are parsed and sanitized, as in React.

## A page with no framework

```ts
import { mount } from '@localix-ai/flowdown/dom'
import '@localix-ai/flowdown/styles.css'

const reply = mount(document.querySelector('#reply')!)
for await (const text of stream) reply.update(text, { streaming: true })
reply.update(text)
```

`update` takes the whole text each time. A block that did not change is not touched, so a token
costs the last block, and the elements above it stay the very same nodes: a selection, a scroll
position and an open `<details>` survive the stream. Tabs switch, a file tree folds, a code block
copies and saves, and a wide table can be scrolled from the keyboard. `destroy()` takes the document
off the page.

This is also what a binding for a framework is made of: mount into the element the framework gives
you, call `update` when the text changes, and `destroy` when the element goes.

## A custom element

```ts
import { defineMarkdownElement } from '@localix-ai/flowdown/element'
import '@localix-ai/flowdown/styles.css'

defineMarkdownElement()
```

```html
<flow-down streaming></flow-down>
```

```ts
element.markdown = text
```

The text is the `markdown` property, and the `streaming` attribute says the reply is still arriving.
Text written inside the element is shown until the property is first set. The document is drawn in
the page, not in a shadow tree, so the page's stylesheet and theme reach it.
`defineMarkdownElement(name, options)` takes another name and the options every such element is
drawn with.

## A terminal

```ts
import { renderToAnsi } from '@localix-ai/flowdown/tui'

process.stdout.write(renderToAnsi(reply, { width: process.stdout.columns }) + '\n')
```

Words are wrapped by the columns they take (a CJK character or an emoji takes two) and no row is
wider than `width`. Escape sequences and other control characters in a reply are never passed on to
the terminal. `color: false` leaves the colours out, for a pipe or `NO_COLOR`.

Each form is drawn the way a terminal draws that kind of thing:

| In the reply         | In the terminal                                                                   |
| -------------------- | --------------------------------------------------------------------------------- |
| Headings             | By weight: underlined bold, bold, bold italic, then italic                        |
| Lists                | `•` and `◦` by depth; a task is `✓` or `☐`                                        |
| A callout            | Behind a bar in its kind's colour, its label and title on the first row           |
| `[!STEPS]`           | A chain: the numbers in one column, a rail from each step down to the next        |
| `[!STATS]`           | Side by side, each number over what it counts; a list when a row cannot hold them |
| `[!TABS]`            | One under another, each under a rule with its label                               |
| `[!PROS]`, `[!CONS]` | `+` in green, `-` in red                                                          |
| `[!SOURCES]`         | Numbered; the name and its note on a row, the address whole on the next           |
| A table              | In columns, aligned as written, cells wrapped inside their column                 |
| A `tree` fence       | With branches (`├─`, `└─`), folders bold, what is said of the names in one column |
| A `diff` fence       | Green where it adds, red where it removes, with or without a highlighter          |
| A `mermaid` fence    | With `/tui/diagram`, in boxes and lines, bars or rails; else its source            |

A Mermaid diagram is drawn once its fence is closed, when the terminal is given the drawer, an
entry of its own as a highlighter is:

```ts
import { renderToAnsi } from '@localix-ai/flowdown/tui'
import { drawDiagram } from '@localix-ai/flowdown/tui/diagram'

