/**
 * What a renderer needs to know about each block, worked out once per block.
 *
 * The splitter hands back the blocks that did not change as the same objects, so anything
 * computed from a block's text can be kept beside it: on the next token only the reply's end is
 * scanned again. Each answer is the one a scan of the whole document gives, because every
 * construct these scans look for lies inside one top-level block (footnotes, which resolve across
 * blocks, keep a document whole; link definitions are handed to each block, `document/references`).
 */
import { hasRareEntity } from '../engine/entities'
import { isFenceBlock, type MarkdownBlock } from './blocks'
import { escapeLiteralDollars } from './dollars'
import { headingBases } from './headings'
import { hasHtmlSyntax, hasMathSyntax } from './syntax'

function remembered<T>(compute: (block: MarkdownBlock) => T) {
  const cache = new WeakMap<MarkdownBlock, T>()
  return (block: MarkdownBlock): T => {
    if (cache.has(block)) return cache.get(block) as T
    const value = compute(block)
    cache.set(block, value)
    return value
  }
}

/** A fence whose language is `math`: a display formula, as GitHub writes one. */
const MATH_FENCE = /(?:^|\n) {0,3}(?:`{3,}|~{3,})[ \t]*math[ \t]*(?:\n|$)/

/**
 * Whether the block has a formula. A block that is one fenced code block has no prose to look in
 * (only its opening line says whether it is a formula): a long fence that is still streaming is
 * not scanned again on every token.
 */
export const blockHasMath = remembered((block) =>
  isFenceBlock(block)
    ? MATH_FENCE.test(block.source.slice(0, 40))
    : hasMathSyntax(block.source) || MATH_FENCE.test(block.source),
)

/** Whether the block names a character reference outside the common ones (`&nrarr;`). */
export const blockHasRareEntity = remembered(
  (block) => !isFenceBlock(block) && block.source.includes('&') && hasRareEntity(block.source),
)

/** Whether the block has raw HTML in its prose. */
export const blockHasHtml = remembered(
  (block) => !isFenceBlock(block) && hasHtmlSyntax(block.source),
)

/**
 * The block with its literal dollars escaped (`$5`), for a page that typesets `$…$`. The same
 * block always gives back the same object, so a memoized renderer still skips it.
 */
export const escapedBlock = remembered((block): MarkdownBlock => {
  if (isFenceBlock(block)) return block
  const source = escapeLiteralDollars(block.source)
  return source === block.source ? block : { ...block, source }
})

/** The headings in a block: where each starts in it, and the text its id is made from. */
const blockHeadings = remembered((block) =>
  !isFenceBlock(block) && (block.source.includes('#') || /\n *(=+|-+) *(\n|$)/.test(block.source))
    ? headingBases(block.source)
    : [],
)

/**
 * Every heading's id across the blocks, keyed by where it starts in the document, numbered in
 * document order (the second `## Setup` is `setup-1`) just as one parse of the whole would.
 * Returned per block, so a block is handed only its own anchors.
 */
export function headingIdsOfBlocks(blocks: readonly MarkdownBlock[]): Array<Map<number, string>> {
  const used = new Set<string>()
  return blocks.map((block) => {
    const ids = new Map<number, string>()
    for (const { offset, base } of blockHeadings(block)) {
      let id = base
      let suffix = 1
      while (used.has(id)) id = `${base}-${suffix++}`
      used.add(id)
      ids.set(block.offset + offset, id)
    }
    return ids
  })
}
/**
 * Splitting a document into top-level blocks that can be rendered, and remembered, one by one.
 *
 * A streaming reply grows at its end, and re-rendering the whole of it on every token is work
 * proportional to its length, repeated per token. Cut at its top-level blocks instead, every block
 * but the last is text that no longer changes: a renderer that memoizes each block by its source
 * parses and reconciles only the tail.
 *
 * The cut must never change the result, so the text is cut only where one parse of the whole
 * document is certain to start a new top-level block, and a block is merged with its neighbours
 * wherever that parse would read them together:
 *   - the dialect's forms: a marker-only quote (`> [!STEPS]`) governs the list after it, `[!TABS]`
 *     the run of sections after it, and a `[!PROS]` right before a `[!CONS]` is one pair;
 *   - an image alone in its paragraph and an emphasis-only line under it, its caption;
 *   - an HTML block whose tag is closed further down;
 *   - a `$$` display formula with blank lines inside;
 *   - a document with footnote definitions, which resolve across blocks, is not split at all;
 *   - nor is one with link reference definitions, unless the caller resolves them across blocks
 *     (`refs`): then a paragraph of definitions, which one parse leaves nothing of, is joined to
 *     the block before it, and what it stands between is read as if it were not there.
 *
 * The boundaries are found by a scan of the lines (`step`), not by a Markdown lexer: it follows
 * only what decides where a top-level block can end (a fence, a list, an HTML block that blank
 * lines do not end), and where it cannot tell, it stops cutting for the rest of the document.
 * Merging is always safe, a wrong cut never is. The tests render a corpus both ways and require
 * the same markup, at every prefix.
 */
import { parseContainerMarker, type ContainerKind } from '../dialect'
import type { References } from '../engine/types'
import { continues } from './continues'

export interface MarkdownBlock {
  /** The block's own source. */
  source: string
  /** Where it starts in the document: characters before it, and its 1-based line. */
  offset: number
  line: number
  /**
   * The document's link definitions, for a block that may refer to one: what `parse` takes as
   * `refs`. Only a document made with `refs` hands them out.
   */
  refs?: References | undefined
}

/** How a document is cut. */
export interface SplitOptions {
  /**
   * The caller resolves link reference definitions across blocks (each block is parsed with the
   * document's, as `createDocument({ refs: true })` hands them out), so a document that has them
   * is cut like any other. Without it such a document stays one block.
   */
  refs?: boolean
}

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const INNER_FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/
const ITEM = /^( {0,3})([-+*]|\d{1,9}[.)])(.*)$/
/** A list item that may interrupt a paragraph: a bullet, or the number 1, with text after it. */
const INTERRUPTING_ITEM = /^ {0,3}(?:[-+*]|1[.)]) +\S/
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$/
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/
const UNDERLINE = /\n {0,3}(?:=+|-+)[ \t]*(?:\n|$)/
const QUOTE = /^ {0,3}>[ \t]?(.*)$/
/** HTML blocks that a blank line does not end: how each opens, and what closes it. */
const LONG_HTML: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [/^ {0,3}<(?:pre|script|style|textarea)(?=[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i],
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<!\[CDATA\[/, /\]\]>/],
  [/^ {0,3}<![A-Za-z]/, />/],
]
const HTML_START = /^ {0,3}<[A-Za-z/!?]/
const HTML_LINE = /^ {0,3}<[A-Za-z]/m
const HTML_LINES = /^ {0,3}<([A-Za-z][\w:-]*)(?=[\s>/])/gm
const FOOTNOTE_DEFINITION = /\[\^[^\]\s]{1,200}\]:/
const LINK_DEFINITION = /^ {0,3}\[[^\]]+\]:/
/** A line of a quote that may be a link definition written in it. */
const QUOTED_DEFINITION = /^ {0,3}>[ \t]? {0,3}\[[^\]]+\]:/
const OPEN_LABEL = /^ {0,3}\[[^\]]*$/
/**
 * How a piece that is link definitions starts: with one, its label on one line or over several,
 * under the blank lines a document may open with.
 */
const DEFINITION_OPENS = /^(?:[ \t]*\n)* {0,3}\[(?:[^\]\\]|\\[^])*\]:/
/** An image alone, written out or as a definition may complete it: `![alt][label]`, `![alt]`. */
const IMAGE_ONLY = /^!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])?$/
const DOUBLE_DOLLAR = /(?<!\\)\$\$/g
const VOID_TAGS = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'source', 'wbr'])

const whole = (markdown: string): MarkdownBlock[] => [{ source: markdown, offset: 0, line: 1 }]

/** What the scan knows after a line: only what decides where a top-level block can end. */
interface Scan {
  /** The opening run of the top-level fence the text is inside. */
  fence: string | null
  /** What closes the HTML block the text is inside, one that blank lines do not end. */
  html: RegExp | null
  /** The content column of the open top-level list item; 0 outside a list. */
  list: number
  /** The list may already be over: a line left of the item that was a lazy continuation or not. */
  unsure: boolean
  /** The lines since the last blank one may be an HTML block, where a fence line is not a fence. */
  markup: boolean
  /** The next line starts a block: the last one was blank or closed a fence, or there was none. */
  fresh: boolean
  /** An odd number of `$$` so far in this block: a display formula may be open. */
  odd: boolean
  /** A `[label` that has not closed yet: it may turn out to be a link definition. */
  label: boolean
  /**
   * The last line with text was indented four or more: code, or the rest of a paragraph. The
   * parser still has indented code open when it reads the next line, and reads it as one that
   * interrupts: `2. two` or an empty `-` is then text, not a list. The line after is never cut.
   */
  indented: boolean
  /** The last line with text closed a top-level fence: whatever comes next is a new block. */
  closed: boolean
  /** Text follows a closed fence in the same piece: that piece is not only a fence. */
  mixed: boolean
  /** The opening run of a fence inside the open list item. */
  inner: string | null
  /** A line with text has been read: blank lines at the very start belong to the first block. */
  seen: boolean
  /** The scan cannot tell what the next lines are: no more cuts. */
  stuck: boolean
  /** A definition that resolves across blocks: the document stays one block. */
  whole: boolean
}

const start = (): Scan => ({
  fence: null,
  html: null,
  list: 0,
  unsure: false,
  markup: false,
  fresh: true,
  odd: false,
  label: false,
  closed: false,
  indented: false,
  mixed: false,
  inner: null,
  seen: false,
  stuck: false,
  whole: false,
})

/** The column a line's text starts at, tabs to the next multiple of four; -1 for a blank line. */
function indentOf(line: string): number {
  let column = 0
  for (let index = 0; index < line.length; index += 1) {
    const code = line.charCodeAt(index)
    if (code === 32) column += 1
    else if (code === 9) column += 4 - (column % 4)
    else return column
  }
  return -1
}

/**
 * The content column of a list item's line, 0 when the line is not one, -1 when it is one whose
 * column a tab after the marker leaves unknown.
 */
function itemColumn(line: string): number {
  const item = ITEM.exec(line)
  if (!item) return 0
  const base = item[1]!.length + item[2]!.length
  const rest = item[3]!
  if (rest === '') return base + 1
  if (rest[0] === '\t') return -1
  if (rest[0] !== ' ') return 0
  const text = rest.trimStart()
  const spaces = rest.length - text.length
  if (text === '') return base + 1
  if (rest.slice(0, spaces).includes('\t')) return -1
  return base + (spaces > 4 ? 1 : spaces)
}

/**
 * One line through the scan. True when the line starts a new top-level block for certain: after a
 * blank line outside every open construct, or as the fence line of a top-level fence.
 */
function step(scan: Scan, line: string, refs: boolean): boolean {
  const seen = scan.seen
  const closed = scan.closed
  if (!seen && line.trim() !== '') scan.seen = true
  const cut = advance(scan, line, refs)
  // A line with text right after a fence that did not start a block: the scan was stuck on it.
  if (closed && !scan.closed && !cut) scan.mixed = true
  return cut && seen
}

function advance(scan: Scan, line: string, refs: boolean): boolean {
  if (scan.stuck || scan.whole) return false
  if (scan.fence) {
    const closing = FENCE.exec(line)
    if (
      closing &&
      closing[1]![0] === scan.fence[0] &&
      closing[1]!.length >= scan.fence.length &&
      closing[2]!.trim() === ''
    ) {
      scan.fence = null
      scan.fresh = true
      scan.closed = true
    }
    return false
  }
  if (scan.html) {
    if (scan.html.test(line)) scan.html = null
    return false
  }
  const indent = indentOf(line)
  if (indent === -1) {
    scan.fresh = true
    scan.markup = false
    scan.label = false
    return false
  }
  const fresh = scan.fresh
  const closed = scan.closed
  scan.fresh = false
  scan.closed = false

  if (FOOTNOTE_DEFINITION.test(line)) return definition(scan)
  // A link definition keeps the document whole only when nobody resolves it across blocks.
  if (!refs) {
    if (LINK_DEFINITION.test(line)) return definition(scan)
    if (scan.label) {
      const close = line.indexOf(']')
      if (close !== -1) {
        if (line[close + 1] === ':') return definition(scan)
        scan.label = false
      }
    } else if (OPEN_LABEL.test(line)) scan.label = true
  }

  const odd = scan.odd
  if (line.includes('$$') && (line.match(DOUBLE_DOLLAR)?.length ?? 0) % 2 === 1) scan.odd = !odd

  const fence = FENCE.exec(line)
  // A backtick fence has no backtick in its info string: ```` ```a``` ```` is inline code.
  const opensFence = fence !== null && !(fence[1]![0] === '`' && fence[2]!.includes('`'))
  // Inside a formula or an HTML block a fence line is text, and which of the two it is here
  // cannot be told from the lines alone.
  if (opensFence && (odd || scan.markup)) return stick(scan)

  if (scan.list > 0) {
    if (indent >= scan.list) {
      // In the item, if the list is still open; a top-level fence if it is not.
      if (opensFence && scan.unsure) return stick(scan)
      const inner = INNER_FENCE.exec(line)
      if (scan.inner) {
        if (
          inner &&
          inner[1]![0] === scan.inner[0] &&
          inner[1]!.length >= scan.inner.length &&
          inner[2]!.trim() === ''
        )
          scan.inner = null
      } else if (inner && !(inner[1]![0] === '`' && inner[2]!.includes('`'))) scan.inner = inner[1]!
      return false
    }
    // A fence in the item that a line left of the item ends: where its last blank lines go
    // depends on what follows, so nothing is cut from here on.
    if (scan.inner) return stick(scan)
    const column = RULE.test(line) ? 0 : itemColumn(line)
    if (column === -1) return stick(scan)
    if (column > 0) {
      // The next item of the list (or of a new one right after it).
      scan.list = column
      if (fresh) scan.unsure = false
      return false
    }
    if (
      fresh ||
      opensFence ||
      HEADING.test(line) ||
      RULE.test(line) ||
      QUOTE.test(line) ||
      LONG_HTML.some(([opens]) => opens.test(line))
    ) {
      // Left of the item after a blank line, or a block that cannot be a lazy continuation: the
      // list is over, and the line is read as a top-level one below.
      scan.list = 0
      scan.unsure = false
    } else {
      // A lazy continuation of the item's paragraph, or, if the item did not end in a paragraph,
      // the first line after the list.
      scan.unsure = true
      if (HTML_START.test(line)) scan.markup = true
      return false
    }
  }

  // Indented four or more after a blank line: indented code, which goes on over blank lines.
  // Right after a fence, any line starts a block.
  const indented = scan.indented
  scan.indented = indent >= 4
  const cut = closed || (fresh && indent < 4 && !odd && !indented)
  for (const [opens, closes] of LONG_HTML) {
    if (!opens.test(line)) continue
    if (!closes.test(line.replace(opens, ''))) scan.html = closes
    return cut
  }
  if (opensFence) {
    scan.fence = fence![1]!
    // A fence starts a block wherever it is written, and is one whatever follows it.
    return !odd
  }
  const column = indent < 4 && !RULE.test(line) ? itemColumn(line) : 0
  if (column === -1) return stick(scan)
  // After a line indented four, which was code or the rest of a paragraph, only the scan of the
  // lines before it could say which a list item that cannot interrupt is.
  if (column > 0 && indented && !INTERRUPTING_ITEM.test(line)) return stick(scan)
  if (column > 0) {
    scan.list = column
    scan.unsure = scan.markup || (!fresh && !INTERRUPTING_ITEM.test(line))
    return cut
  }
  if (HTML_START.test(line)) scan.markup = true
  return cut
}

function stick(scan: Scan): false {
  scan.stuck = true
  return false
}

function definition(scan: Scan): false {
  scan.whole = true
  return false
}

/** The line of `text` that starts at `at`, without its newline. */
function lineAt(text: string, at: number): string {
  const end = text.indexOf('\n', at)
  return text.slice(at, end === -1 ? text.length : end)
}

/** Whether `raw` has a line that opens an HTML tag still open at its end. */
function htmlOpen(raw: string): boolean {
  // A comment left open takes whatever follows it.
  if (raw.includes('<!--') && raw.split('<!--').length > raw.split('-->').length) return true
  if (!HTML_LINE.test(raw)) return false
  const tried = new Set<string>()
  for (const opener of raw.matchAll(HTML_LINES)) {
    const tag = opener[1]!.toLowerCase()
    if (tried.has(tag) || VOID_TAGS.has(tag)) continue
    tried.add(tag)
    const rest = raw.slice(opener.index)
    const openers = rest.match(new RegExp(`<${tag}(?=[\\s>/])[^>]*>`, 'gi')) ?? []
    const opened = openers.filter((found) => !found.endsWith('/>')).length
    const closed = rest.match(new RegExp(`</${tag}\\s*>`, 'gi'))?.length ?? 0
    if (opened > closed) return true
  }
  return false
}

/**
 * The pieces the scan cut (`starts`, offsets into `text`) joined into the blocks that must render
 * together: the offsets where a block starts. Read by the same grammar as the remark pass.
 */
function group(text: string, starts: readonly number[], refs: boolean): number[] {
  const count = starts.length
  const endOf = (piece: number) => (piece + 1 < count ? starts[piece + 1]! : text.length)
  const first = (piece: number) => (piece < count ? lineAt(text, starts[piece]!) : '')
  /**
   * Whether a piece may be link definitions and nothing else: a paragraph one parse leaves nothing
   * of. What it stands between is then next to each other, so every test below of what comes
   * "right after" looks past it, and it is drawn with the block before it. Read loosely (a piece
   * that opens with what looks like a definition): joining more is safe.
   */
  const vanishes = (piece: number): boolean =>
    refs && piece < count && DEFINITION_OPENS.test(text.slice(starts[piece]!, endOf(piece)))
  /**
   * The pieces that may be what comes right after: each one that may vanish, since read loosely
   * it may also be more than definitions, and the first that cannot.
   */
  const ahead = (piece: number): number[] => {
    const out: number[] = []
    let at = piece
    for (; vanishes(at); at += 1) out.push(at)
    if (at < count) out.push(at)
    return out
  }
  /** A piece's first line as one parse has it: under the definitions it may start with. */
  const top = (piece: number): string => {
    if (!vanishes(piece)) return first(piece)
    for (const line of text.slice(starts[piece]!, endOf(piece)).split('\n'))
      if (line.trim() !== '' && !LINK_DEFINITION.test(line)) return line
    return ''
  }
  const kindOf = (line: string): ContainerKind | null => {
    const quoted = QUOTE.exec(line)
    return quoted ? (parseContainerMarker(quoted[1]!.trimStart())?.kind ?? null) : null
  }
  const isItem = (line: string) => !RULE.test(line) && itemColumn(line) !== 0

  /** The piece after the tabs whose first heading is in `holder`, on `line` or underlined. */
  const tabsEnd = (holder: number, line: string, fallback: number): number => {
    if (holder >= count) return fallback
    const opening = HEADING.exec(line)
    // A heading underlined with `===` has a depth this scan does not read: it ends at a `---`.
    if (!opening && !UNDERLINE.test(text.slice(starts[holder]!, endOf(holder)))) return fallback
    const depth = opening ? opening[1]!.length : 1
    let end = holder + 1
    for (; end < count; end += 1) {
      const next = first(end)
      if (RULE.test(next)) break
      const heading = HEADING.exec(next)
      if (heading && heading[1]!.length < depth) break
    }
    return end
  }
  /**
   * The form a piece holds a marker line for, and the piece after everything it governs. A list
   * form takes the one list right after it; tabs take the sections from the heading right after
   * them up to a shallower heading, a `---` or the end. The marker is a quote of its own, on any
   * line of the piece: on the last, what it governs is the next piece. A marker whose quote goes
   * on (`> [!PROS]\n> - a`) holds its own content. Of several markers, the one that reaches
   * furthest decides.
   */
  const form = (piece: number): { kind: ContainerKind; end: number } | null => {
    if (piece >= count) return null
    const body = text.slice(starts[piece]!, endOf(piece)).trimEnd()
    if (!body.includes('[!')) return null
    const lines = body.split('\n')
    let found: { kind: ContainerKind; end: number } | null = null
    for (let index = 0; index < lines.length; index += 1) {
      const kind = kindOf(lines[index]!)
      if (!kind) continue
      // The marker opens its quote: the line above it is not of the same quote, or only
      // definitions are, which one parse leaves nothing of.
      let above = index - 1
      if (refs) while (above >= 0 && QUOTED_DEFINITION.test(lines[above]!)) above -= 1
      if (above >= 0 && QUOTE.test(lines[above]!)) continue
      const next = lines[index + 1]
      let end = piece + 1
      if (next === undefined) {
        for (const after of ahead(piece + 1)) {
          if (kind === 'tabs') end = Math.max(end, tabsEnd(after, top(after), piece + 1))
          else if (isItem(top(after))) end = Math.max(end, after + 1)
        }
      } else if (kind === 'tabs' && !QUOTE.test(next)) end = tabsEnd(piece, next, piece + 1)
      const reach: number = found ? found.end : 0
      found = { kind, end: Math.max(end, reach) }
    }
    return found
  }

  /**
   * Whether a piece may end in an image alone in its paragraph. Its last line is read: the lines
   * above may be definitions, or a block the image does not continue (an empty list item).
   */
  const imageAlone = (piece: number): boolean => {
    const body = text.slice(starts[piece]!, endOf(piece)).trimEnd()
    return IMAGE_ONLY.test(body.slice(body.lastIndexOf('\n') + 1).trim())
  }

  /** The piece after everything the piece `head` holds to itself: its form, a pair, a caption. */
  const reach = (head: number): number => {
    const found = form(head)
    let end = found ? found.end : head + 1

    // A pros right before a cons (or the reverse) is set as one pair.
    if (found && (found.kind === 'pros' || found.kind === 'cons')) {
      for (const next of ahead(end)) {
        const other = form(next)
        if (other && other.kind === (found.kind === 'pros' ? 'cons' : 'pros'))
          end = Math.max(end, other.end)
      }
    }

    // An image alone in its paragraph takes the emphasis line under it as its caption. Merging is
    // always safe (it is what one parse does anyway), so the test here can be loose.
    if (end === head + 1 && end < count && imageAlone(head)) {
      for (const under of ahead(end))
        if (/^[*_]/.test(top(under).trimStart())) end = Math.max(end, under + 1)
    }
    return end
  }

  const blocks: number[] = []
  let piece = 0
  while (piece < count) {
    const from = piece
    piece += 1
    // Whether the block has anything one parse leaves: definitions alone would be a block of
    // nothing, and a place between two blocks where one parse has none.
    let solid = !refs
    for (let at = from; ;) {
      // What a piece holds to itself is in its block, and so is what each of those holds: a
      // list a form governs may end in the marker of the next form.
      for (; at < piece; at += 1) {
        piece = Math.max(piece, reach(at))
        if (!solid) solid = !vanishes(at)
      }
      // The definitions after a block are drawn with it; at the very start, where no block is
      // before them, they open the first one.
      if (vanishes(piece) || (!solid && piece < count)) piece += 1
      // An HTML block whose tag closes further down.
      else if (piece < count && htmlOpen(text.slice(starts[from]!, starts[piece]!))) piece += 1
      else break
    }

    blocks.push(starts[from]!)
  }
  return blocks
}

/**
 * Line endings as the scan reads them: `\r\n` and `\r` become `\n`. Offsets of the blocks are into
 * the normalized text, which is what the renderer draws from.
 */
export const normalizeLineEndings = (markdown: string): string =>
  markdown.includes('\r') ? markdown.replace(/\r\n?/g, '\n') : markdown

/** Blocks that are one fenced code block and nothing else: no prose, HTML, math or heading. */
const fenced = new WeakSet<MarkdownBlock>()

/** Whether the splitter cut this block as one fenced code block. */
export const isFenceBlock = (block: MarkdownBlock): boolean => fenced.has(block)

/** The scan after a complete line: the next text can go on from there. */
interface Mark {
  /** The offset after that line. */
  at: number
  scan: Scan
  /** How many pieces had been cut by then. */
  count: number
}

/** Where a scan can be resumed. */
interface Progress {
  /** Where the scan started: the end of the blocks kept as final. */
  from: number
  /** The pieces cut up to the last mark, `from` first. */
  starts: number[]
  /**
   * The scan after each of the last complete lines, oldest first. Several, because a healed
   * stream rewrites its end: the fence it closes or the row it drops is a line that the next
   * update does not have, and the scan then goes on from the line before.
   */
  marks: Mark[]
}

const MARKS = 3

/**
 * The pieces of `text` from `from` on: the offsets where the scan cut, or null when a definition
 * keeps the document whole. `progress` and `mark` are where an earlier scan of the same start
 * can go on from.
 */
function pieces(
  text: string,
  from: number,
  progress: Progress | null,
  mark: Mark | null,
  refs: boolean,
): { starts: number[]; progress: Progress; mixed: boolean } | null {
  const scan = mark ? { ...mark.scan } : start()
  const starts = progress && mark ? progress.starts.slice(0, mark.count) : [from]
  const marks = progress && mark ? progress.marks.filter((kept) => kept.at <= mark.at) : []
  let at = mark ? mark.at : from
  // Marks are left after the last complete lines only.
  let marked = text.length
  for (let back = 0; back < MARKS && marked > at; back += 1)
    marked = text.lastIndexOf('\n', marked - 1)
  for (let end = text.indexOf('\n', at); end !== -1; end = text.indexOf('\n', at)) {
    if (step(scan, text.slice(at, end), refs) && at > from) starts.push(at)
    at = end + 1
    if (end >= marked) marks.push({ at, scan: { ...scan }, count: starts.length })
  }
  const next: Progress = { from, starts: [...starts], marks: marks.slice(-MARKS) }
  // The last line is still being written: read, but not remembered.
  if (at < text.length && step(scan, text.slice(at), refs) && at > from) starts.push(at)
  return scan.whole ? null : { starts, progress: next, mixed: scan.mixed }
}

/** The blocks of `text` that the pieces at `cuts` make, the first on line `line`. */
function build(
  text: string,
  cuts: readonly number[],
  line: number,
  mixed: boolean,
  refs: boolean,
): MarkdownBlock[] {
  const starts = group(text, cuts, refs)
  const blocks: MarkdownBlock[] = []
  let current = line
  let piece = 0
  for (let index = 0; index < starts.length; index += 1) {
    const offset = starts[index]!
    const end = starts[index + 1] ?? text.length
    const source = text.slice(offset, end)
    const block = { source, offset, line: current }
    while (cuts[piece]! < offset) piece += 1
    // One piece that opens with a fence line is that fence and the blank lines after it: the scan
    // cuts before a top-level fence and after the line that closes it.
    // (When the scan got stuck after a fence, the last piece holds more than that fence.)
    if ((cuts[piece + 1] ?? text.length) === end && !(mixed && end === text.length)) {
      const opening = FENCE.exec(lineAt(text, offset))
      if (opening && !(opening[1]![0] === '`' && opening[2]!.includes('`'))) fenced.add(block)
    }
    blocks.push(block)
    // The last block's lines place nothing: a fence that grows is not counted on every token.
    if (index + 1 === starts.length) break
    for (let at = source.indexOf('\n'); at !== -1; at = source.indexOf('\n', at + 1)) current += 1
  }
  return blocks
}

/** The top-level blocks of a document, cut where one parse of the whole would not join them. */
export function splitBlocks(input: string, { refs = false }: SplitOptions = {}): MarkdownBlock[] {
  const markdown = normalizeLineEndings(input)
  if (!markdown) return whole(markdown)
  const cut = pieces(markdown, 0, null, null, refs)
  return cut ? build(markdown, cut.starts, 1, cut.mixed, refs) : whole(markdown)
}

/**
 * How many blocks at the end are read again. Text appended to a document can change only the
 * group it is appended to, and that group can join the one before it (a `[!CONS]` arriving
 * under a `[!PROS]`); every group above those two is final.
 */
const REOPENED = 2

export interface BlockSplitter {
  /** The same blocks as `splitBlocks(markdown)`; the ones that did not change are the same objects. */
  split(markdown: string): MarkdownBlock[]
  /** Characters scanned so far: the work the splitter has done. */
  readonly lexed: number
}

/**
 * `splitBlocks` for a document that grows at its end, as a streaming reply does. It remembers the
 * blocks it cut last time and where its scan stopped: when the new text still starts with all of
 * them but the last two, it keeps those, as the very same objects, and scans only the lines that
 * are new. Any other text (a reply that was regenerated, or edited above its end) is split afresh.
 * Each update then costs the new characters, not the reply: a stream is linear in its length.
 */
export function createBlockSplitter({ refs = false }: SplitOptions = {}): BlockSplitter {
  let text = ''
  let blocks: MarkdownBlock[] = []
  let progress: Progress | null = null
  let lexed = 0

  return {
    get lexed() {
      return lexed
    },
    split(input) {
      const markdown = normalizeLineEndings(input)
      if (!markdown) {
        text = ''
        blocks = []
        progress = null
        return whole(markdown)
      }
      let kept = blocks.slice(0, Math.max(0, blocks.length - REOPENED))
      let last = kept.at(-1)
      let from = last ? last.offset + last.source.length : 0
      if (from > 0 && !continues(markdown, text, from)) {
        kept = []
        last = undefined
        from = 0
      }
      // The scan goes on from the last line it read that is still there, when it started at the
      // same place.
      let mark: Mark | null = null
      if (progress !== null && progress.from === from) {
        for (let index = progress.marks.length - 1; index >= 0 && !mark; index -= 1) {
          const tried = progress.marks[index]!
          if (continues(markdown, text, tried.at, from)) mark = tried
        }
      }
      lexed += markdown.length - (mark ? mark.at : from)
      const cut = pieces(markdown, from, mark ? progress : null, mark, refs)
      text = markdown
      if (!cut) {
        // A definition arrived: what was cut before it is one block with it now.
        blocks = []
        progress = null
        return whole(markdown)
      }
      progress = cut.progress
      let line = 1
      if (last) {
        line = last.line
        for (let at = last.source.indexOf('\n'); at !== -1; at = last.source.indexOf('\n', at + 1))
          line += 1
      }
      const rest = build(markdown, cut.starts, line, cut.mixed, refs)
      // A block that reads the same as last time is the same object, with what was worked out
      // from it.
      for (let index = 0; index < rest.length; index += 1) {
        const before = blocks[kept.length + index]
        const after = rest[index]!
        if (before && before.offset === after.offset && before.source === after.source) {
          rest[index] = before
        }
      }
      blocks = [...kept, ...rest]
      return blocks
    },
  }
}
/**
 * A least-recently-used cache bounded by entry count and by total weight.
 *
 * Typeset formulas and drawn diagrams are kept for the life of the page, so a long chat does not
 * pay KaTeX or Mermaid again when a message scrolls back into view. Both are bounded by weight as
 * well as count: one big entity diagram is hundreds of kilobytes of SVG, so a count alone would
 * not bound the heap.
 *
 * `Map` insertion order is the recency queue: a hit is re-inserted at the tail, and eviction takes
 * from the head. A value heavier than the whole budget is not stored, so it cannot flush every
 * small entry on its way in.
 */
export interface BoundedCache<K, V> {
  get(key: K): V | undefined
  set(key: K, value: V): boolean
  readonly size: number
}

export interface BoundedCacheOptions<K, V> {
  maxEntries: number
  maxWeight?: number
  weigh?: (value: V, key: K) => number
}

export function createBoundedCache<K, V>({
  maxEntries,
  maxWeight = Number.POSITIVE_INFINITY,
  weigh = () => 0,
}: BoundedCacheOptions<K, V>): BoundedCache<K, V> {
  const entries = new Map<K, { value: V; weight: number }>()
  let total = 0

  const remove = (key: K) => {
    const entry = entries.get(key)
    if (!entry) return
    total -= entry.weight
    entries.delete(key)
  }

  return {
    get(key) {
      const entry = entries.get(key)
      if (!entry) return undefined
      entries.delete(key)
      entries.set(key, entry)
      return entry.value
    },
    set(key, value) {
      remove(key)
      const weight = weigh(value, key)
      if (weight > maxWeight) return false
      entries.set(key, { value, weight })
      total += weight
      // oxlint-disable-next-line no-unmodified-loop-condition -- `remove` lowers `total`.
      while (entries.size > maxEntries || total > maxWeight) {
        const oldest = entries.keys().next()
        if (oldest.done) break
        remove(oldest.value)
      }
      return entries.has(key)
    },
    get size() {
      return entries.size
    },
  }
}
/**
 * Whether `next` holds what `previous` held from `from` up to `upTo`: the question every part that
 * remembers a growing text asks on each token, before it goes on from where it stopped.
 *
 * It is asked with `===` on two slices, not with `startsWith`. The two say the same, but V8
 * (Chrome, Edge, Node) compares the slices as memory and walks `startsWith` a character at a
 * time: on a 35 KB reply that is one microsecond against seventy, on every token.
 *
 * `upTo` is a place inside `previous`; past its end the answer is no, and the caller starts over.
 */
export const continues = (next: string, previous: string, upTo: number, from = 0): boolean =>
  next.length >= upTo && next.slice(from, upTo) === previous.slice(from, upTo)
import { closesInlineMath, opensInlineMath } from './math-delimiters'
import { isEscaped, markdownProseWithoutCode } from './prose'

/**
 * Which `$` in a reply is a dollar sign rather than a math delimiter — one rule for the renderer
 * and for the streaming stabilizer.
 *
 * remark-math pairs ANY two single dollars in a paragraph, so the moment a reply held one real
 * formula, "costs $5 and $10" was typeset as the formula `5 and`, and "$HOME/bin and $PATH" became
 * italic math that also swallowed the backticks after it. The sniffer that decides whether to load
 * KaTeX already knew better; the parser did not. So the literal dollars are escaped (`\$`) before
 * the parser sees them, which CommonMark renders as a plain `$` — and the rule is kept here, once,
 * because the stabilizer must make the same call about the dollar a streaming tail ends on.
 */

/** A currency amount: digits, an optional magnitude, then a non-math character (`/` for a price per
 * unit, `$5/GB`) or the end. */
const CURRENCY = /^\d[\d.,]*(?:[kKmMbB])?(?=[\s.,;:!?)\]'"`–—/-]|$)/
/** A shell or environment variable: an upper-case name, ended by a path or list separator. */
const VARIABLE = /^[A-Z_][A-Z0-9_]+(?=[/:.,;)\]'"`]|$)/
/** A longer upper-case name also ends at a space (`$PATH before`); `$AB = CD$` stays math. */
const LONG_VARIABLE = /^[A-Z_][A-Z0-9_]{2,}(?=\s)/

/**
 * Whether the `$` at `index` is a dollar sign by its own look: a price or a shell variable. A `$`
 * that pairs with no other (`$ x`, the shell line `$(seq 1 12) … $i`) is text as well, but that
 * takes the whole paragraph to tell: `literalDollars` asks both.
 */
export function isLiteralDollar(text: string, index: number): boolean {
  if (text[index] !== '$' || isEscaped(text, index)) return false
  // `$$` is display math, never a dollar sign.
  if (text[index - 1] === '$' || text[index + 1] === '$') return false
  const after = text.slice(index + 1, index + 48)
  return CURRENCY.test(after) || VARIABLE.test(after) || LONG_VARIABLE.test(after)
}

/** A single `$`, neither escaped nor part of a `$$` run. */
const isSingleDollar = (text: string, index: number) =>
  text[index] === '$' &&
  text[index - 1] !== '$' &&
  text[index + 1] !== '$' &&
  !isEscaped(text, index)

/** Where the paragraph holding `index` ends: inline math never crosses a blank line. */
function paragraphEnd(text: string, index: number): number {
  const blank = /\n[ \t]*\n/g
  blank.lastIndex = index
  return blank.exec(text)?.index ?? text.length
}

/**
 * The single `$` that closes the formula opened at `open`, or -1 when none in its paragraph does.
 * A dollar sign (`$5`) is skipped: it is text, so it closes nothing.
 */
export function inlineMathClose(text: string, open: number): number {
  const end = paragraphEnd(text, open)
  for (
    let at = text.indexOf('$', open + 1);
    at !== -1 && at < end;
    at = text.indexOf('$', at + 1)
  ) {
    if (isSingleDollar(text, at) && !isLiteralDollar(text, at) && closesInlineMath(text, at))
      return at
  }
  return -1
}

/**
 * Every single `$` in prose that is text rather than a delimiter, read left to right the way the
 * parser reads them: a price or a variable, a `$` that cannot open (`$ x`), and one that opens but
 * finds no closing `$` in its paragraph. A `$` that closes a formula is not in the list.
 */
export function literalDollars(prose: string): number[] {
  const literal: number[] = []
  for (let index = prose.indexOf('$'); index !== -1; index = prose.indexOf('$', index + 1)) {
    if (prose[index + 1] === '$') {
      // A `$$` run is display math, or the parser's to pair by length: skip the whole run.
      while (prose[index + 1] === '$') index += 1
      continue
    }
    if (!isSingleDollar(prose, index)) continue
    const close =
      isLiteralDollar(prose, index) || !opensInlineMath(prose, index)
        ? -1
        : inlineMathClose(prose, index)
    if (close === -1) literal.push(index)
    else index = close
  }
  return literal
}

/**
 * The source with every dollar in prose that is not a delimiter escaped (`\$`), so a parser
 * that pairs any two dollars (remark-math) reads the same formulas `<Markdown>` does. Code is left
 * byte for byte.
 */
export function escapeLiteralDollars(markdown: string): string {
  if (!markdown.includes('$')) return markdown
  const literal = literalDollars(markdownProseWithoutCode(markdown))
  if (literal.length === 0) return markdown
  let escaped = ''
  let copied = 0
  for (const index of literal) {
    escaped += `${markdown.slice(copied, index)}\\`
    copied = index
  }
  return escaped + markdown.slice(copied)
}
/**
 * Incremental fenced-code scan for streaming markdown.
 *
 * A streaming reply is re-stabilized on every token, and every call has to know whether the text
 * ends inside an open fence. Rescanning the whole reply each time is quadratic in its length, so
 * the scan state after the last complete line is remembered and resumed when the next text extends
 * it. Any other text simply rescans from the start.
 */
import { continues } from './continues'

export interface OpenFence {
  marker: string
  bodyStart: number
  /**
   * The spaces before the opening marker. The line that closes the fence takes them: a fence in
   * a list item is indented under it, and a closing line at the left edge would end the item and
   * open another fence below the list.
   */
  indent: string
}

const FENCE_LINE_RE = /^(\s{0,3})(`{3,}|~{3,})(.*)$/

interface ScanState {
  /** Text through the end of the last complete line (ends with `\n`, or is empty). */
  prefix: string
  open: OpenFence | null
}

/** Complete lines scanned so far; tests read it to prove the scan resumes instead of restarting. */
export const fenceScanStats = { lines: 0 }

/** The fence state after one line, given the state before it. */
function step(
  open: OpenFence | null,
  line: string,
  lineEnd: number,
  textLength: number,
): OpenFence | null {
  const m = FENCE_LINE_RE.exec(line)
  if (!m) return open
  if (open === null) {
    // A backtick fence has no backtick in its info string: ```` ```a``` ```` is inline code.
    if (m[2]![0] === '`' && m[3]!.includes('`')) return null
    return { marker: m[2]!, bodyStart: Math.min(lineEnd, textLength), indent: m[1]! }
  }
  const closes =
    m[2]![0] === open.marker[0] && m[2]!.length >= open.marker.length && m[3]!.trim() === ''
  return closes ? null : open
}

/**
 * The fence the text is currently inside — its marker (e.g. "```") and where its body starts —
 * or null when all fenced code blocks are closed. A closing fence must use the same character,
 * be at least as long as the opener, and carry no info string.
 */
export type FenceScanner = (text: string) => OpenFence | null

/**
 * A scan that remembers one growing text. Each rendered document has its own: two replies that
 * stream at once would otherwise take turns forgetting each other and scan from the start on
 * every token.
 */
export function createFenceScanner(): FenceScanner {
  let cached: ScanState = { prefix: '', open: null }

  return (text) => {
    let { prefix, open } = cached
    if (!continues(text, prefix, prefix.length)) {
      prefix = ''
      open = null
    }
    let offset = prefix.length
    const lastNewline = text.lastIndexOf('\n')
    while (offset <= lastNewline) {
      const nl = text.indexOf('\n', offset)
      open = step(open, text.slice(offset, nl), nl + 1, text.length)
      fenceScanStats.lines += 1
      offset = nl + 1
    }
    if (offset !== prefix.length) cached = { prefix: text.slice(0, offset), open }
    // The unterminated last line is evaluated but never committed: it may still change.
    return offset < text.length || lastNewline === -1
      ? step(open, text.slice(offset), text.length + 1, text.length)
      : open
  }
}

/** The scan for a caller that follows one text at a time: `@localix-ai/flowdown/stream`'s functions. */
export const openFence: FenceScanner = createFenceScanner()
/**
 * Reading a ```tree fence: the directory layout models already draw with box characters, as rows
 * a renderer can lay out (`FileTree.tsx`).
 *
 *   src/
 *   ├── app.ts          # entry point
 *   └── features/
 *       └── chat/
 *
 * Depth is the number of 4-column guides (`│   ` or four spaces) before a branch (`├── ` /
 * `└── `); a line with no branch is a root. A row is a FOLDER when its name ends with `/` or the
 * next row is deeper. A comment — after `#`, or after a run of two or more spaces — is set apart
 * from the name. A line the grammar does not fit is kept as a plain row at its depth, so a tree
 * still reads when a model draws it slightly off.
 */
export interface TreeRow {
  depth: number
  name: string
  comment: string
  folder: boolean
  /** The row's place in the tree, `src/app/App.tsx` — a stable key for focus and collapse. */
  path: string
  /** The nearest shallower row above it; null at the top level. */
  parent: number | null
}

const GUIDE = /^(?:│ {3}|\| {3}| {4})/
const BRANCH = /^(?:├──|└──|\|--|`--|\+--)\s?/

function readLine(line: string): Pick<TreeRow, 'depth' | 'name' | 'comment'> | null {
  let rest = line.trimEnd()
  if (!rest.trim()) return null
  let depth = 0
  while (GUIDE.test(rest)) {
    rest = rest.replace(GUIDE, '')
    depth++
  }
  const branch = BRANCH.exec(rest)
  if (branch) {
    rest = rest.slice(branch[0].length)
    depth++
  } else rest = rest.trimStart()
  const commentAt = rest.search(/\s+#|\s{2,}/)
  const name = (commentAt === -1 ? rest : rest.slice(0, commentAt)).trim()
  const comment =
    commentAt === -1
      ? ''
      : rest
          .slice(commentAt)
          .replace(/^\s*#?\s*/, '')
          .trim()
  return { depth, name, comment }
}

export function parseFileTree(source: string): TreeRow[] {
  const rows = source.split('\n').flatMap((line) => {
    const row = readLine(line)
    return row ? [row] : []
  })
  const parsed: TreeRow[] = []
  const plain: string[] = []
  rows.forEach((row, index) => {
    let parent: number | null = null
    for (let above = index - 1; above >= 0; above--)
      if (rows[above]!.depth < row.depth) {
        parent = above
        break
      }
    plain.push(`${parent === null ? '' : `${plain[parent]!.replace(/\/$/, '')}/`}${row.name}`)
    parsed.push({
      ...row,
      folder: row.name.endsWith('/') || (rows[index + 1]?.depth ?? 0) > row.depth,
      // Two rows may share a path when a model repeats a name; the index keeps the key unique.
      path: `${plain[index]}#${index}`,
      parent,
    })
  })
  return parsed
}
/**
 * The dialect's forms as HTML: the element each becomes and the class the stylesheet draws it by,
 * in the two fields remark and the engine's renderer both read (`hName`, `hProperties`).
 */
import type { FormName, Lowering } from './forms'

/** The element a form becomes; a form not here keeps the element its node already is. */
const TAGS: Partial<Record<FormName, string>> = {
  'quote-source': 'footer',
  figure: 'figure',
  caption: 'figcaption',
  'section-number': 'span',
  form: 'div',
  'step-head': 'div',
  'step-title': 'span',
  'step-meta': 'span',
  'step-body': 'div',
  stat: 'div',
  'stat-value': 'span',
  'stat-label': 'span',
  source: 'div',
  'source-title': 'span',
  'source-host': 'span',
  'source-note': 'span',
  tabs: 'answer-tabs',
  tab: 'answer-tab',
  verdict: 'aside',
  verdicts: 'div',
  details: 'details',
  summary: 'summary',
}

/** Forms that are told apart by their element or an attribute, not by a class. */
const UNCLASSED = new Set<FormName>(['callout', 'code', 'caption', 'tabs', 'tab', 'summary'])

export const lowerToHtml: Lowering = (form, data) => {
  const name = form.form
  if (name === 'callout')
    return {
      hProperties: {
        dataCallout: form.kind,
        ...(form.title ? { dataCalloutTitle: form.title } : {}),
      },
    }
  // A fence's file rides on its <code>, beside what a stage before this one put there.
  if (name === 'code')
    return {
      hProperties: { ...(data?.hProperties as Record<string, unknown>), dataTitle: form.title },
    }
  const tag = TAGS[name]
  const properties: Record<string, unknown> = {}
  if (!UNCLASSED.has(name)) properties.className = [`fd-${name}`]
  if (name === 'tab') properties.dataLabel = form.label
  if (name === 'verdict') properties.dataVerdict = form.kind
  let has = false
  for (const _ in properties) {
    has = true
    break
  }
  return {
    ...(tag === undefined ? null : { hName: tag }),
    ...(has ? { hProperties: properties } : null),
  }
}
/**
 * What the dialect says a node IS, apart from how any target draws it.
 *
 * A pass of the dialect marks nodes with a {@link Form} (`data.flowdown`): this list is a timeline,
 * this quote a warning, this paragraph the head of a step. A target reads the mark and draws the
 * node its own way: a terminal prints a callout as a coloured bar, a page as an `<aside>`. What a
 * form is in HTML is one table (`forms-html.ts`), handed to the pass by whoever wants HTML: the
 * pass itself names no element and no class.
 *
 * A target that does not know a form draws the node as the Markdown it still is (a list, a quote,
 * a paragraph), so a form added later reads as text everywhere before any target learns it.
 */
import type { CalloutKind } from '../dialect'

/** Every mark the dialect makes. A name is its own contract: targets switch on it. */
export type FormName =
  | 'callout'
  | 'quote-source'
  | 'figure'
  | 'caption'
  | 'section-number'
  | 'code'
  | 'form'
  | 'steps'
  | 'steps-title'
  | 'step-head'
  | 'step-title'
  | 'step-meta'
  | 'step-body'
  | 'stats'
  | 'stats-title'
  | 'stat'
  | 'stat-value'
  | 'stat-label'
  | 'sources'
  | 'sources-title'
  | 'source'
  | 'source-title'
  | 'source-host'
  | 'source-note'
  | 'tabs'
  | 'tabs-title'
  | 'tab'
  | 'verdict'
  | 'verdict-title'
  | 'verdict-list'
  | 'verdicts'
  | 'details'
  | 'summary'

export interface Form {
  form: FormName
  /** A callout's kind (`warning`), or which side a verdict argues (`pros`, `cons`). */
  kind?: CalloutKind | 'pros' | 'cons'
  /** The title the author wrote: on a callout, and the file a code fence names. */
  title?: string
  /** A tab's label. */
  label?: string
}

/** A node's fields besides its own: what a pass has written on it. */
export type NodeData = Record<string, unknown> & { flowdown?: Form }

/**
 * What a form is in one target's own terms, as fields to put on the node beside the mark. `data`
 * is what the node carried before, for a lowering that adds to it.
 */
export type Lowering = (form: Form, data: NodeData | undefined) => Record<string, unknown>

let lowering: Lowering | null = null

/** Runs a pass with `lower` applied to every node it marks. A pass is synchronous. */
export function lowered<T>(lower: Lowering | null, pass: () => T): T {
  const before = lowering
  lowering = lower
  try {
    return pass()
  } finally {
    lowering = before
  }
}

/** A node's data with `form` marked on it. Without `data`, the mark is all the node carries. */
export const marked = <D extends object>(form: Form, data?: D): D & { flowdown: Form } =>
  ({ ...data, flowdown: form, ...lowering?.(form, data as NodeData | undefined) }) as D & {
    flowdown: Form
  }

/** The form a node was marked with, if any. */
export const formOf = (node: { data?: unknown } | undefined): Form | undefined =>
  (node?.data as NodeData | undefined)?.flowdown
import { parse } from '../engine'
import type { Node, Tree } from '../engine/types'
import { toText, visit } from '../engine/visit'

export interface MarkdownHeading {
  depth: number
  text: string
  id: string
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

/** One pass owns both the outline and the rendered ids, repeated headings included. */
function assignHeadings(tree: Node): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const used = new Set<string>()
  visit(tree, (node) => {
    if (node.type !== 'heading') return
    const text = toText(node)
    const base = slugifyHeading(text) || 'section'
    let id = base
    let suffix = 1
    while (used.has(id)) id = `${base}-${suffix++}`
    used.add(id)
    node.data = { ...node.data, hProperties: { ...(node.data?.hProperties as object), id } }
    headings.push({ depth: node.depth ?? 1, text, id })
  })
  return headings
}

export function extractMarkdownHeadings(content: string): MarkdownHeading[] {
  return assignHeadings(parse(content))
}

/** remark: give every heading of an mdast tree its id (`data.hProperties.id`). */
export function remarkHeadingIds() {
  return (tree: Tree): void => {
    assignHeadings(tree as Node)
  }
}

/**
 * Every heading in `content` with where it starts and the text its id is made from, before
 * repeated ids are numbered: the numbering is the document's, done over all of its blocks.
 */
export function headingBases(content: string): Array<{ offset: number; base: string }> {
  const bases: Array<{ offset: number; base: string }> = []
  visit(parse(content), (node) => {
    const offset = node.position?.start.offset
    if (node.type === 'heading' && offset !== undefined)
      bases.push({ offset, base: slugifyHeading(toText(node)) || 'section' })
  })
  return bases
}

/** Every heading's id, keyed by where the heading starts in `content`. */
export function headingIdsByOffset(content: string): Map<number, string> {
  const tree = parse(content)
  const ids = new Map<number, string>()
  const headings = assignHeadings(tree)
  let at = 0
  visit(tree, (node) => {
    if (node.type !== 'heading') return
    const offset = node.position?.start.offset
    const id = headings[at++]?.id
    if (offset !== undefined && id !== undefined) ids.set(offset, id)
  })
  return ids
}
/**
 * Streaming-tail markdown stabilization.
 *
 * While a reply streams, the accumulated markdown frequently ends mid-construct:
 * an unterminated ``` fence renders the partial code as raw text, a dangling
 * `**` or backtick shows literal markers, a half-typed `[link](url` shows raw
 * syntax — and each of these "pops" into its formatted form a few frames later
 * once the model closes it. `closePartialMarkdown` conservatively completes
 * (or hides) those trailing constructs so the streamed view stays visually
 * stable. It is applied ONLY while streaming; the final text renders verbatim.
 */
import { parseContainerMarker } from '../dialect'
import { inlineMathClose, isLiteralDollar } from './dollars'
import { openFence } from './fence-scan'
import { opensInlineMath } from './math-delimiters'
import { isEscaped } from './prose'

/** Whether a stabilized fence is the one incomplete body still being written. */
export function isGrowingFence(growing: string | null, source: string): boolean {
  return growing !== null && growing.trimEnd() === source.trimEnd()
}

/**
 * The body of the fence a streaming text ends inside, or null when every fence is closed.
 *
 * Only the LAST fence can be unterminated, so this is how a renderer tells the one block that is
 * still being written from the finished blocks above it — a diagram above the tail is complete
 * and can be drawn now, instead of waiting for the whole reply to settle.
 */
export function openFenceBody(text: string): string | null {
  const fence = openFence(text)
  return fence ? text.slice(fence.bodyStart) : null
}

/** A trailing half-written image (`![alt](partial-url`, `![alt]` or `![alt`) is hidden — a
 * broken-image flash is worse than a beat of nothing. So is the `[` of the link it stands in,
 * when it is a badge (`[![alt](src)](href)`); and a badge whose image is written and whose link
 * is not, `[![alt](src)` or `[![alt](src)]`, is drawn as its image, without the brackets that
 * make it a link a few tokens later. */
function dropTrailingPartialImage(tail: string): string {
  return tail
    .replace(/\[?!\[[^\]]*(\](\([^)]*)?)?$/, '')
    .replace(/\[(!\[[^\]]*\]\([^)]*\))\]?$/, '$1')
}

/** A trailing `[text](partial-url` gets its `)` so the anchor text renders as a
 * link immediately instead of flashing raw syntax until the URL completes. The text may be a
 * badge's image. */
function closeTrailingLink(tail: string): string {
  return /(^|[^!])\[(?:[^\]]*|!\[[^\]]*\]\([^)]*\))\]\([^)]*$/.test(tail) ? `${tail})` : tail
}

/**
 * Code spans and CLOSED formulas blanked to spaces, positions kept. Emphasis has no meaning
 * inside either, and the balancers below would otherwise read `$a*b$` or `$x_i$` as an open
 * emphasis and append a stray `*` or `_` to the streaming tail.
 */
function maskInert(tail: string): string {
  const blank = (span: string) => ' '.repeat(span.length)
  return tail.replace(/`[^`]*`/g, blank).replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, blank)
}

/**
 * A formula still being typed is withheld from its opening `$` until the closing one arrives.
 * Math is typeset while a reply streams, so a half-typed `$\frac{a}{` would otherwise print as
 * raw LaTeX and then jump into a formula. Dollars are paired by the renderer's own rule
 * (`literalDollars`, `math-delimiters.ts`), so the two never disagree about one `$`: a price, a
 * shell variable or a `$` with a space after it (`5$ and`) opens nothing and hides nothing.
 *
 * Only the first `$` left open is withheld, and only while no `$` follows it: a `$` that came and
 * did not close it (the shell line `$(seq 1 12); do printf "%s" $i`) shows these dollars are text.
 */
function withholdPartialMath(tail: string): string {
  const code = tail.replace(/`[^`]*`/g, (span) => ' '.repeat(span.length))
  const displays: number[] = []
  for (let index = code.indexOf('$$'); index !== -1; index = code.indexOf('$$', index + 2)) {
    if (!isEscaped(code, index)) displays.push(index)
  }
  if (displays.length % 2 === 1) return tail.slice(0, displays.at(-1)).trimEnd()

  const inline = code.replace(/\$\$[\s\S]*?\$\$/g, (span) => ' '.repeat(span.length))
  for (let index = inline.indexOf('$'); index !== -1; index = inline.indexOf('$', index + 1)) {
    if (isEscaped(inline, index) || isLiteralDollar(inline, index)) continue
    // The last character: the one after it, which says whether it opens, is not written yet.
    const last = index === inline.length - 1
    if (!last && !opensInlineMath(inline, index)) continue
    const close = last ? -1 : inlineMathClose(inline, index)
    if (close !== -1) {
      index = close
      continue
    }
    return inline.includes('$', index + 1) ? tail : tail.slice(0, index).trimEnd()
  }
  return tail
}

/** Balance inline code: an odd number of backticks means an open span. A bare
 * trailing opener is stripped (closing it would render an empty span as
 * literal ``` `` ```); an opener with content gets closed. */
function balanceInlineCode(tail: string): string {
  const count = (tail.replace(/\\`/g, '').match(/`/g) ?? []).length
  if (count % 2 === 0) return tail
  return tail.endsWith('`') ? tail.slice(0, -1) : `${tail}\``
}

/** Balance a two-char emphasis delimiter (`**` / `~~`). Occurrences inside
 * inline code spans are ignored. A bare trailing opener is stripped (closing
 * an empty pair would render four literal characters); one with content after
 * it gets closed. */
function balanceDoubleDelimiter(tail: string, delim: string): string {
  const stripped = maskInert(tail)
  let count = 0
  for (let i = 0; (i = stripped.indexOf(delim, i)) !== -1; i += delim.length) count += 1
  if (count % 2 === 0) return tail
  return tail.endsWith(delim) ? tail.slice(0, -delim.length) : `${tail}${delim}`
}

const WORD_RE = /\w/

/**
 * Balance a single-char emphasis delimiter (`*` or `_`) — the most common
 * mid-stream flash after `**`: `*italic` shows the literal `*` until the model
 * closes it, then pops into italics. We append the missing closer so it renders
 * as emphasis immediately.
 *
 * The danger is false positives — a wrongly appended `*`/`_` italicises text the
 * author never marked up. So we count ONLY "emphasis-capable" lone delimiters:
 *   - runs of length ≥ 2 are skipped (they belong to `**`/`__`/`~~` handling);
 *   - inside inline code is masked out;
 *   - `*` counts only when it touches a word char on one side — excludes globs
 *     (`*.ts`), multiplication (`a * b`) and bullets (`* item`), where the `*` is
 *     flanked by whitespace/punctuation;
 *   - `_` additionally requires the word char to be on the OPENING side only —
 *     so intraword underscores (`file_name`, `__init__`, `snake_case`) never
 *     count, matching CommonMark's "no intraword `_` emphasis" rule.
 * An odd active count ⇒ a trailing opener is dangling: append one closer (or
 * strip a bare trailing opener, mirroring the double-delimiter rule).
 */
function balanceSingleEmphasis(tail: string, char: '*' | '_'): string {
  const masked = maskInert(tail)
  let active = 0
  let i = 0
  while (i < masked.length) {
    if (masked[i] !== char) {
      i += 1
      continue
    }
    let j = i
    while (j < masked.length && masked[j] === char) j += 1
    if (j - i === 1) {
      const prevWord = WORD_RE.test(masked[i - 1] ?? '')
      const nextWord = WORD_RE.test(masked[j] ?? '')
      const counts =
        char === '*' ? prevWord || nextWord : (!prevWord && nextWord) || (prevWord && !nextWord)
      if (counts) active += 1
    }
    i = j
  }
  if (active % 2 === 0) return tail
  return tail.endsWith(char) ? tail.slice(0, -1) : `${tail}${char}`
}

const ROW_START = /^\s{0,3}\|/
/** The row of dashes under a table's header: `|---|:--:|`, its outer pipes optional. */
const DELIMITER_ROW = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/

/** Hide only a partial row of an already established GFM table. A line starting
 * with `|` outside a table may be ordinary prose and must remain visible. */
function dropTrailingPartialTableRow(text: string): string {
  if (text.endsWith('\n')) return text
  const nl = text.lastIndexOf('\n')
  if (nl === -1 || !ROW_START.test(text.slice(nl + 1))) return text

  // Up the lines above, one at a time: the rows of the table, to the row of dashes under its
  // header. The reply is not cut into its lines; a long one would be on every token of a row.
  for (let end = nl; end > 0;) {
    const start = text.lastIndexOf('\n', end - 1) + 1
    // The first line of the text has no header above it.
    if (start === 0) break
    const line = text.slice(start, end)
    if (DELIMITER_ROW.test(line)) {
      const above = start === 1 ? 0 : text.lastIndexOf('\n', start - 2) + 1
      return ROW_START.test(text.slice(above, start - 1)) ? text.slice(0, nl) : text
    }
    if (!ROW_START.test(line)) break
    end = start - 1
  }
  return text
}

/**
 * A quote line that is still typing its callout marker (`> [`, `> [!`, `> [!WARN`) is hidden
 * until the `]` arrives: it would otherwise print as a grey quote reading "[!WARN" and a beat
 * later turn into a note. A complete marker is kept — it already renders as the empty note.
 */
function dropTrailingPartialCalloutMarker(text: string): string {
  const nl = text.lastIndexOf('\n')
  const lastLine = text.slice(nl + 1)
  if (!/^\s{0,3}>[ \t]?\[(?:!\w*)?$/.test(lastLine)) return text
  return nl === -1 ? '' : text.slice(0, nl)
}

/**
 * A form's marker that arrived before its content (`> [!STEPS]` and nothing yet) is hidden: alone,
 * it is a quote reading "[!STEPS]", and the steps replace it a token later. Hidden only while
 * nothing follows it but blank space; once the list starts, the form renders.
 */
function dropTrailingBareFormMarker(text: string): string {
  // `trimEnd`, not `/\s+$/`: the pattern is tried at every run of blank space in the text.
  const trimmed = text.trimEnd()
  const nl = trimmed.lastIndexOf('\n')
  const quoted = /^\s{0,3}>[ \t]?(.*)$/.exec(trimmed.slice(nl + 1))
  if (!quoted || !parseContainerMarker(quoted[1]!.trim())) return text
  return nl === -1 ? '' : trimmed.slice(0, nl + 1)
}

/**
 * A last line that is so far only the marker of a block (`-`, `*`, `+`, `##`, `12.`, `>`), or a run
 * of `-` or `=`, is held back until the first word of what it opens. Drawn at once it is an empty
 * list item, heading or quote for a frame; and a `-` under a paragraph is read as the line that
 * makes the paragraph a heading, so the paragraph flashes as one until the item's text arrives.
 * The marker is shown with that word, a token later.
 */
// Inside a quote too (`> -`): the dialect's forms are quotes, and their lists and headings are in them.
const BARE_BLOCK_MARKER = /^[ \t]*(?:>[ \t]?)*(?:[-*+=]+|#{1,6}|\d{1,9}[.)]?|>)[ \t]*$/

function dropTrailingBareBlockMarker(text: string): string {
  const nl = text.lastIndexOf('\n')
  // A marker is short: a long last line is read no further.
  if (text.length - nl > 16) return text
  return BARE_BLOCK_MARKER.test(text.slice(nl + 1)) ? text.slice(0, nl + 1) : text
}

/** A bullet item's first line: one ends the paragraph above it, whatever that paragraph holds. */
const BULLET_LINE = /^ {0,3}[-*+][ \t]+\S/

/**
 * Where the last paragraph of `text` starts: after its last blank line, or at its last line that
 * starts a bullet item, which no inline construct runs across. A long list with no blank line in
 * it is one run of lines; read from the item being written, a token costs that item, not the list.
 */
function lastParagraph(text: string): number {
  const blank = text.lastIndexOf('\n\n')
  const from = blank === -1 ? 0 : blank + 2
  for (let at = text.lastIndexOf('\n'); at >= from; at = text.lastIndexOf('\n', at - 1)) {
    if (BULLET_LINE.test(text.slice(at + 1, at + 16))) return at + 1
    if (at === 0) break
  }
  return from
}

export function closePartialMarkdown(text: string): string {
  if (!text) return text

  // Inside an unterminated fence: close it and skip inline fixes — everything
  // after the opener is code, where emphasis/link syntax has no meaning.
  const fence = openFence(text)
  if (fence) return `${text}${text.endsWith('\n') ? '' : '\n'}${fence.indent}${fence.marker}`
  return closePartialProse(text)
}

/**
 * `closePartialMarkdown` for a text known to end outside a fenced code block: the renderer asks
 * its own scanner about the fence, and comes here with the answer.
 */
export function closePartialProse(text: string): string {
  if (!text) return text

  // A half-typed table row is its own kind of flash — hide it. The active edit
  // is that row, so there's nothing else to stabilize this frame.
  const detabled = dropTrailingPartialTableRow(text)
  if (detabled !== text) return detabled
  // Same for a callout marker still being typed on its quote line.
  const unmarked = dropTrailingPartialCalloutMarker(text)
  if (unmarked !== text) return unmarked
  const bare = dropTrailingBareFormMarker(text)
  if (bare !== text) return bare
  // The text above a marker held back may itself end mid-construct (`**bold` on the line before).
  const held = dropTrailingBareBlockMarker(text)
  if (held !== text) return closePartialProse(held)

  // Inline constructs cannot span a blank line, so only the last paragraph can
  // be dangling — operate on it alone and keep the rest byte-identical.
  const splitAt = lastParagraph(text)
  const head = text.slice(0, splitAt)
  let tail = text.slice(splitAt)
  if (!tail) return text
  // What is completed goes where the text stops, before the line break or the space it may end
  // in: `**` after a line break opens nothing and closes nothing, and shows, with the `**` it was
  // to close (`A **long bold⏎`).
  let end = tail.length
  while (end > 0 && /\s/.test(tail[end - 1]!)) end -= 1
  const after = end === tail.length ? '' : tail.slice(end)
  if (after) tail = tail.slice(0, end)

  tail = dropTrailingPartialImage(tail)
  tail = withholdPartialMath(tail)
  tail = closeTrailingLink(tail)
  tail = balanceInlineCode(tail)
  tail = balanceDoubleDelimiter(tail, '**')
  tail = balanceDoubleDelimiter(tail, '~~')
  tail = balanceSingleEmphasis(tail, '*')
  tail = balanceSingleEmphasis(tail, '_')
  tail += after
  // Nothing to complete: the very text, so a long reply is not copied on every token.
  if (head.length + tail.length === text.length && text.endsWith(tail)) return text
  // What was hidden may leave a marker bare (`- *` is `- `): it is held back as one typed so.
  return dropTrailingBareBlockMarker(head + tail)
}
/**
 * A lazy loader that runs once and remembers its success, but not its failure.
 *
 * The heavy parts (the math typesetter, the diagram engine) are fetched on first use. A loader
 * that cached its rejection as faithfully as its result left the feature dead for the rest of the
 * page after one failed chunk fetch (an app updated under an open tab, a dev server re-optimizing a
 * dependency). A failure here clears the slot, so the next caller retries, while concurrent
 * callers still share one request.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = null
      throw error
    })
    return pending
  }
}
/**
 * When one `$` is a delimiter of inline math: pandoc's rule, which GitHub follows. The parser, the
 * KaTeX sniffer, the literal-dollar escaper and the streaming stabilizer all ask here, so they
 * agree about every `$`.
 *
 * - The opening `$` has something other than a space right after it.
 * - The closing `$` has something other than a space right before it, and no digit right after.
 *   An escaped `\$` closes nothing: it is a dollar sign inside the formula.
 *
 * So `$x$` is math, and `$ x $`, `$a$5` and a shell line's `$(seq 1 12) … $i` are not.
 */

const isSpace = (char: string | undefined) =>
  char === ' ' || char === '\t' || char === '\n' || char === '\r'
const isDigit = (char: string | undefined) => char !== undefined && char >= '0' && char <= '9'

/** Whether a single `$` at `index` can open a formula. At the end of the text it cannot. */
export function opensInlineMath(text: string, index: number): boolean {
  const next = text[index + 1]
  return next !== undefined && next !== '$' && !isSpace(next)
}

/**
 * Whether a single `$` at `index` can close a formula. At the end of the text it can: a stream
 * that has not yet written the next character is read as if it ends there.
 */
export function closesInlineMath(text: string, index: number): boolean {
  const before = text[index - 1]
  if (before === undefined || isSpace(before) || before === '$' || isDigit(text[index + 1]))
    return false
  let slashes = 0
  while (text[index - 1 - slashes] === '\\') slashes += 1
  return slashes % 2 === 0
}
/**
 * How a formula is written: `$…$`, `$$…$$` and a ```` ```math ```` fence, read into `inlineMath`
 * and `math` nodes that hold the LaTeX as written. What a formula is drawn as is the target's:
 * `@localix-ai/flowdown/math` typesets it with KaTeX for a page, a terminal writes it in Unicode.
 */
import type { Extension, InlineRule, InlineState, Node } from '../engine/types'
import { visit } from '../engine/visit'
import { closesInlineMath, opensInlineMath } from './math-delimiters'

const DOLLAR = 36

/**
 * `$x$`, read the way a code span is: a run of dollars opens it, the next run of the same length
 * closes it, and nothing between them is Markdown. A single dollar also follows pandoc's rule
 * (`math-delimiters.ts`): `$ x $`, `$a$5` and a shell line's `$(seq 1 12) … $i` are text.
 */
function inlineMath(state: InlineState): boolean {
  const { text, pos } = state
  let open = pos
  while (text.charCodeAt(open) === DOLLAR) open++
  const size = open - pos
  if (size === 1 && !opensInlineMath(text, pos)) return false
  for (let at = text.indexOf('$', open); at !== -1; at = text.indexOf('$', at)) {
    let end = at
    while (text.charCodeAt(end) === DOLLAR) end++
    if (end - at === size && (size > 1 || closesInlineMath(text, at))) {
      let value = text.slice(open, at).replace(/\n/g, ' ')
      // One space of padding inside `$$ … $$` is not part of the formula.
      if (value.length > 2 && value.startsWith(' ') && value.endsWith(' ') && value.trim() !== '')
        value = value.slice(1, -1)
      state.push({ type: 'inlineMath', value })
      state.pos = end
      return true
    }
    at = end
  }
  return false
}

/** The inline rule of a formula. */
export const MATH_INLINE: InlineRule[] = [{ chars: '$', parse: inlineMath }]

/** A formula of a tree, with GitHub's third way to write a display one made one: a `math` fence. */
export function eachFormula(root: Node, each: (node: Node, display: boolean) => void): void {
  visit(root, (node) => {
    if (node.type === 'code' && node.lang === 'math') node.type = 'math'
    if (node.type === 'inlineMath' || node.type === 'math') each(node, node.type === 'math')
  })
}

/** Formulas read and left as their LaTeX: for a target that draws them its own way. */
export const mathSyntax: Extension = {
  name: 'math',
  mathFences: true,
  inline: MATH_INLINE,
  transform(root) {
    eachFormula(root, () => {})
  },
}
/**
 * The fields the dialect's passes write on a node: what it is (`flowdown`, `forms.ts`), and, lowered to
 * HTML, the element it is drawn as and its properties. (With remark those two come from
 * `mdast-util-to-hast`; the engine's own trees carry the same.)
 */
// The import makes this file a module, so the block below adds to mdast's types.
// oxlint-disable-next-line import/no-unassigned-import
import 'mdast'
import type { Form } from './forms'

declare module 'mdast' {
  interface Data {
    flowdown?: Form
    hName?: string
    hProperties?: Record<string, unknown>
  }
}
/**
 * Which characters of a markdown source are prose — the text outside fenced, indented and inline
 * code — as one mask the math sniffer, the HTML sniffer and the literal-dollar escaper all read.
 *
 * The mask keeps the source's exact length and line breaks: code characters become spaces, so an
 * index into the mask is an index into the source. The escaper depends on that — it inserts a
 * backslash at a position found in the mask — and a mask that dropped code lines (as the first
 * version here did) would shift every position after the first code block.
 */
import { codeRanges } from '../engine/code-ranges'

export function markdownProseWithoutCode(markdown: string, mathFences = true): string {
  // Nothing here can be code: no backtick or tilde run, no line indented four.
  if (!CODE_HINT.test(markdown)) return markdown
  // The blocks as the parser reads them. A scan of lines alone does not know what holds a fence:
  // under a list item a fence indented four is a fence, not indented code, and the scan took the
  // line that closes it for one that opens another, and all the text after it for code. Nor does
  // it know where a block ends: a backtick run in one paragraph and one in an HTML block below
  // it are not a code span, and were blanked as one with every line between them.
  // `mathFences`: read as a page that typesets math reads it, where `$$` fences a formula.
  const { code, inline } = codeRanges(markdown, mathFences)
  let out = ''
  let kept = 0
  // Both lists are in the order of the text, and a code block and a run of text never share a
  // line: walked together, each range is taken once, in order.
  for (let c = 0, i = 0; c < code.length || i < inline.length;) {
    const isCode = i >= inline.length || (c < code.length && code[c]! < inline[i]!)
    const from = Math.max(kept, isCode ? code[c]! : inline[i]!)
    const to = isCode ? code[c + 1]! : inline[i + 1]!
    if (isCode) c += 2
    else i += 2
    if (to <= from) continue
    const own = markdown.slice(from, to)
    out += markdown.slice(kept, from) + (isCode ? own.replace(NOT_NEWLINE, ' ') : withoutSpans(own))
    kept = to
  }
  return kept === 0 ? out + markdown : out + markdown.slice(kept)
}

/**
 * The text of one block with its code spans blanked. A span may cross line breaks inside the
 * block; only complete spans are blanked, and an unmatched backtick stays prose, as CommonMark
 * reads it.
 */
function withoutSpans(source: string): string {
  if (source.indexOf('`') === -1) return source
  let visible = ''
  let copied = 0
  for (let index = source.indexOf('`'); index !== -1; index = source.indexOf('`', index)) {
    if (isEscaped(source, index)) {
      index += 1
      continue
    }
    let delimiterLength = 1
    while (source[index + delimiterLength] === '`') delimiterLength += 1
    let closing = source.indexOf('`', index + delimiterLength)
    while (closing !== -1) {
      if (isEscaped(source, closing)) {
        closing = source.indexOf('`', closing + 1)
        continue
      }
      let closingLength = 1
      while (source[closing + closingLength] === '`') closingLength += 1
      if (closingLength === delimiterLength) break
      closing = source.indexOf('`', closing + closingLength)
    }
    if (closing === -1) {
      index += delimiterLength
      continue
    }
    const end = closing + delimiterLength
    visible += source.slice(copied, index) + source.slice(index, end).replace(NOT_NEWLINE, ' ')
    copied = end
    index = end
  }
  return copied === 0 ? source : visible + source.slice(copied)
}

const CODE_HINT = /`|~~~|^(?: {4}|\t)/m
const NOT_NEWLINE = /[^\n]/g

/** Whether the character at `index` is backslash-escaped (an odd run of `\` before it). */
export function isEscaped(text: string, index: number): boolean {
  let slashCount = 0
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) {
    slashCount += 1
  }
  return slashCount % 2 === 1
}
// remark plugin: the answer dialect's block constructs (`./dialect`).
//
// Plain GFM gives an agent one way to set text apart — a grey quote — so a warning, a tip and
// a cited sentence all looked the same. This pass keeps the source plain Markdown (it still
// reads correctly as text, on GitHub, or pasted anywhere) and only re-labels nodes the
// renderer already emits:
//   `> [!WARNING]` quote        → blockquote carrying `data-callout` (+ `data-callout-title`)
//   `> — Author` closing line   → the quote's <footer> attribution
//   an image alone in a paragraph → a centred <figure>, captioned by its title
//     (`![alt](src "Caption")`) or by an emphasis-only line right under it (`*Caption*`)
//   `## 1.2 Title`              → the section number set apart, quieter than the title
//   `> [!STEPS]`, `[!TABS]`, `[!STATS]`, `[!PROS]`/`[!CONS]`, `[!DETAILS]`, `[!SOURCES]` →
//     container forms, shaped by `remarkAnswerContainers.ts` (a timeline, tabs, a row of figures,
//     the case for and against, a folded section, the references)
//   ` ```ts title="src/app.ts" ` → the fence's file name on its <code> (`data-title`)
// Everything stays in mdast `data.hName`/`hProperties`, so no raw HTML is produced and the
// sanitize pipeline has nothing new to trust.
import { visit as walk } from '../engine/visit'
import type {
  Blockquote,
  Heading,
  Image,
  Nodes,
  Paragraph,
  Parents,
  PhrasingContent,
  Root,
  Text,
} from 'mdast'
import { ATTRIBUTION_PREFIX, fenceTitle, parseCalloutMarker } from '../dialect'
import { applyContainer, isShapedContainer, meaningful } from './remark-answer-containers'
import type { Extension, Tree } from '../engine/types'
import { lowered, marked, type Lowering } from './forms'
import { lowerToHtml } from './forms-html'

/** The engine's tree walker, read with mdast's types: the engine's tree is mdast's. */
const visit = walk as unknown as (
  tree: Root,
  visitor: (
    node: Nodes,
    index: number | undefined,
    parent: Parents | undefined,
  ) => number | undefined,
) => void

/** Strip a `[!KIND]` marker off the quote's first paragraph; true when it was a callout. */
function applyCallout(quote: Blockquote): boolean {
  const first = quote.children[0]
  if (first?.type !== 'paragraph') return false
  const lead = first.children[0]
  if (lead?.type !== 'text') return false
  const marker = parseCalloutMarker(lead.value)
  if (!marker) return false

  // The title is the marker line's own text. When that line carries formatting (`[!TIP] **x**`)
  // the lead text node ends before the line does, so the line is body content instead. The line
  // ended inside the lead when the lead has a line break, or is all there is.
  const titleIsWholeLine = lead.value.includes('\n') || first.children.length === 1
  const title = titleIsWholeLine ? marker.title : ''
  lead.value = titleIsWholeLine
    ? lead.value.slice(marker.consumed)
    : lead.value.slice(lead.value.indexOf(']') + 1).trimStart()
  if (lead.value === '') first.children.shift()
  if (first.children.length === 0) quote.children.shift()

  quote.data = marked(
    { form: 'callout', kind: marker.kind, ...(title ? { title } : {}) },
    quote.data,
  )
  return true
}

/**
 * Where the attribution starts inside a paragraph: its first node (`> — Author` as its own
 * paragraph) or a line inside it (`> quote\n> — Author`, the common single-paragraph form).
 */
function attributionSplit(paragraph: Paragraph): { index: number; offset: number } | null {
  for (let index = paragraph.children.length - 1; index >= 0; index -= 1) {
    const node = paragraph.children[index]
    if (node?.type !== 'text') continue
    const lines = node.value.split('\n')
    for (let line = lines.length - 1; line >= 0; line -= 1) {
      if (!ATTRIBUTION_PREFIX.test(lines[line]!)) continue
      const atParagraphStart = index === 0 && line === 0
      const afterBreak = line === 0 && paragraph.children[index - 1]?.type === 'break'
      if (line === 0 && !atParagraphStart && !afterBreak) continue
      const offset = lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0)
      return { index, offset }
    }
  }
  return null
}

/** Move a quote's closing `— Author` line into a footer paragraph of its own. */
function applyAttribution(quote: Blockquote): void {
  const last = quote.children.at(-1)
  if (last?.type !== 'paragraph') return
  const split = attributionSplit(last)
  if (!split) return
  // A quote that is nothing but its source line has no quotation to attribute.
  if (quote.children.length === 1 && split.index === 0 && split.offset === 0) return

  const node = last.children[split.index] as Text
  const lead: PhrasingContent[] = last.children.slice(0, split.index)
  if (lead.at(-1)?.type === 'break') lead.pop()
  const before = node.value.slice(0, split.offset).replace(/\n$/, '')
  if (before) lead.push({ type: 'text', value: before })
  const sourceText = node.value.slice(split.offset).replace(ATTRIBUTION_PREFIX, '')
  const source: PhrasingContent[] = [
    ...(sourceText ? [{ type: 'text', value: sourceText } as Text] : []),
    ...last.children.slice(split.index + 1),
  ]
  const footer: Paragraph = {
    type: 'paragraph',
    data: marked({ form: 'quote-source' }),
    children: source,
  }
  if (lead.length === 0) quote.children.splice(-1, 1, footer)
  else {
    last.children = lead
    quote.children.push(footer)
  }
}

/** The caption a line right under an image carries: that line is one emphasis and nothing else. */
function emphasisCaption(next: Parents['children'][number] | undefined): PhrasingContent[] | null {
  if (next?.type !== 'paragraph') return null
  const content = meaningful(next.children)
  return content.length === 1 && content[0]!.type === 'emphasis' ? content[0].children : null
}

/**
 * An image alone in its paragraph is a figure: centred and bounded, rather than an inline
 * image stretched across the reply. Its caption is the image title, or — the way models and
 * people most often write one — an `*emphasis-only*` line directly under it, which is then
 * consumed into the figure instead of trailing it as a stray italic paragraph.
 */
function applyFigure(paragraph: Paragraph, index: number, parent: Parents): void {
  const content = meaningful(paragraph.children)
  const image = content[0]
  if (image?.type !== 'image') return
  // `![alt](src)` then `*Caption*` on the very next line is ONE paragraph: image, a line
  // break, emphasis. The break must be there — `![a](b) *c*` on one line is prose.
  const sameParagraph =
    content.length === 2 &&
    content[1]!.type === 'emphasis' &&
    paragraph.children.some((child) => child.type === 'text' && child.value.includes('\n'))
  if (content.length !== 1 && !sameParagraph) return
  const title = (image as Image).title?.trim()
  let underneath: PhrasingContent[] | null = null
  if (sameParagraph)
    underneath = (content[1] as Extract<PhrasingContent, { type: 'emphasis' }>).children
  else if (!title) {
    underneath = emphasisCaption(parent.children[index + 1])
    if (underneath) parent.children.splice(index + 1, 1)
  }
  const caption: PhrasingContent[] | null = title ? [{ type: 'text', value: title }] : underneath
  // A class of its own: code blocks and diagrams are <figure>s with a <figcaption> toolbar too.
  paragraph.data = marked({ form: 'figure' }, paragraph.data)
  paragraph.children = [
    image,
    // `emphasis` is only a phrasing carrier here: hName turns the element into the caption.
    ...(caption
      ? [
          {
            type: 'emphasis',
            data: marked({ form: 'caption' }),
            children: caption,
          } as PhrasingContent,
        ]
      : []),
  ]
}

const SECTION_NUMBER = /^(\d+(?:\.\d+)*\.?)[ \t]+/

/**
 * A heading the author numbered (`## 1.2 Water temperature`) gets its number as a quieter span,
 * so the title reads first and the number as the outline position it is. Only a number the text
 * already carries is styled; nothing is numbered that the author did not number.
 */
function applySectionNumber(heading: Heading): void {
  const lead = heading.children[0]
  if (lead?.type !== 'text') return
  const match = SECTION_NUMBER.exec(lead.value)
  if (!match || match[0].length === lead.value.length) return
  lead.value = lead.value.slice(match[0].length)
  heading.children.unshift({
    type: 'emphasis',
    data: marked({ form: 'section-number' }),
    children: [{ type: 'text', value: match[1]! }],
  })
}

/**
 * The dialect's pass over a tree. `lower` says what each form it marks is in the target's terms;
 * without one the nodes carry their marks alone.
 */
export function dialectPass(lower: Lowering | null) {
  const read = (tree: Tree): void =>
    visit(tree as Root, (node, index, parent): number | undefined => {
      if (node.type === 'blockquote') {
        // A container this pass already shaped (a tab, a pros/cons aside) is not a quote.
        if (isShapedContainer(node)) return undefined
        // Replaced in place: revisit the index so what replaced the quote is walked too.
        if (parent && index !== undefined && applyContainer(node, index, parent)) return index
        if (!applyCallout(node)) applyAttribution(node)
      } else if (node.type === 'paragraph' && parent && index !== undefined) {
        applyFigure(node, index, parent)
      } else if (node.type === 'heading') {
        applySectionNumber(node)
      } else if (node.type === 'code' && node.meta) {
        // The file a fence names rides on its <code>: a node's `meta` does not survive a sanitizer.
        const title = fenceTitle(node.meta)
        if (title) node.data = marked({ form: 'code', title }, node.data)
      }
      return undefined
    })
  return (tree: Tree): void => lowered(lower, () => read(tree))
}

/** The dialect as a remark plugin: its forms as the elements and classes `styles.css` draws. */
export const remarkAnswerBlocks = () => dialectPass(lowerToHtml)

const transform = remarkAnswerBlocks()
const mark = dialectPass(null)

/** The dialect as an extension of the engine: what `<Markdown>` reads every document with. */
export const flowdownDialect: Extension = {
  name: 'flowdown',
  transform: (root) => transform(root),
}

/**
 * The dialect with its forms marked and nothing said about HTML: what a target that is not HTML
 * (a terminal) reads a document with.
 */
export const flowdownForms: Extension = {
  name: 'flowdown',
  transform: (root) => mark(root),
}
// remark: the answer dialect's CONTAINER forms (`./dialect`) — a quote
// opened by `[!STEPS]`, `[!TABS]`, `[!STATS]`, `[!PROS]` or `[!CONS]` over ordinary Markdown.
//
//   steps        the quote gives way to its list, classed as a timeline; each item split into a
//                head (bold title + italic "when") and its text
//   tabs         `#### Label` sections become one `answer-tab` each inside an `answer-tabs`, which
//                the renderer draws as tabs (`AnswerVariants.tsx`)
//   stats        the list becomes a row of figures: `**value**` and its label
//   pros / cons  an aside with a list of points; a `pros` right before a `cons` (or the other way
//                round) is paired into one two-column block
//   details      the quote becomes a `<details>`, its title the `<summary>`
//   sources      the list becomes the reply's references: each link with its site beside it
//
// Everything stays in mdast `data.hName`/`hProperties` — no raw HTML — and a container the
// renderer already shaped carries an `hName`, which is how the block visitor knows to leave it
// alone instead of reading it again as a callout or a quote.
import type {
  Blockquote,
  BlockContent,
  DefinitionContent,
  Link,
  ListItem,
  Paragraph,
  Parents,
  PhrasingContent,
} from 'mdast'
import { parseContainerMarker, type ContainerKind } from '../dialect'
import { formOf, marked, type FormName } from './forms'

/** A phrasing run without its whitespace-only text nodes. */
export const meaningful = (children: PhrasingContent[]) =>
  children.filter((child) => !(child.type === 'text' && child.value.trim() === ''))

/** Separator text between a lead and what follows: ` — `, ` · `, `: ` or just a line break. */
const LEAD_SEPARATOR = /^[ \t]*(?:[—–·:|-][ \t]*)?(?:\n[ \t]*)?/

/** Drop leading separator text (and a hard break) off a phrasing run. */
function trimLead(nodes: PhrasingContent[]): PhrasingContent[] {
  const rest = [...nodes]
  while (rest[0]) {
    const lead = rest[0]
    if (lead.type === 'break') rest.shift()
    else if (lead.type === 'text') {
      const value = lead.value.replace(LEAD_SEPARATOR, '')
      if (value) {
        rest[0] = { ...lead, value }
        break
      }
      rest.shift()
    } else break
  }
  return rest
}

/** A paragraph rendered as a `div`: in a TIGHT list remark-rehype unwraps a `p` into bare text. */
const block = (form: FormName, children: PhrasingContent[]): Paragraph => ({
  type: 'paragraph',
  data: marked({ form }),
  children,
})

/** The container's title line, when the author wrote one after the marker. */
const titleLine = (form: FormName, title: string): Paragraph[] =>
  title
    ? [
        {
          type: 'paragraph',
          data: marked({ form }),
          children: [{ type: 'text', value: title }],
        },
      ]
    : []

/**
 * Split an item's first paragraph at its bold lead: the lead (and an emphasis right after it,
 * the "when") into a head, the rest into a body. Null when the item does not open with bold.
 */
function splitLead(
  item: ListItem,
): { lead: PhrasingContent; meta?: PhrasingContent; rest: PhrasingContent[] } | null {
  const first = item.children[0]
  if (first?.type !== 'paragraph') return null
  const [lead, ...after] = trimLead(first.children)
  if (lead?.type !== 'strong') return null
  let rest = trimLead(after)
  let meta: PhrasingContent | undefined
  if (rest[0]?.type === 'emphasis') {
    meta = rest[0]
    rest = trimLead(rest.slice(1))
  }
  return { lead, ...(meta ? { meta } : {}), rest }
}

/** One step: head (title + when) and body. An item without a bold title keeps its dot only. */
function shapeStep(item: ListItem): void {
  const split = splitLead(item)
  if (!split) return
  split.lead.data = marked({ form: 'step-title' })
  if (split.meta) split.meta.data = marked({ form: 'step-meta' })
  const head = block('step-head', split.meta ? [split.lead, split.meta] : [split.lead])
  const body = meaningful(split.rest).length > 0 ? [block('step-body', split.rest)] : []
  item.children.splice(0, 1, head, ...body)
}

/** One figure: its bold value and its label. An item without a bold value stays a plain line. */
function shapeStat(item: ListItem): void {
  const split = splitLead(item)
  if (!split) return
  split.lead.data = marked({ form: 'stat-value' })
  const label: PhrasingContent = {
    // `emphasis` only as a phrasing carrier: hName makes it the label's span.
    type: 'emphasis',
    data: marked({ form: 'stat-label' }),
    children: split.meta ? [split.meta, ...split.rest] : split.rest,
  }
  item.children.splice(0, 1, block('stat', [split.lead, label]))
}

/** The site a reference points at, as a reader names it: `docs.example.com`. '' for a relative link. */
function hostOf(url: string): string {
  const host = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(url)?.[1] ?? ''
  return host.replace(/^www\./, '')
}

const span = (form: FormName, children: PhrasingContent[]): PhrasingContent => ({
  // `emphasis` only as a phrasing carrier: the form says what it is.
  type: 'emphasis',
  data: marked({ form }),
  children,
})

/**
 * One reference: its link, the site quiet beside the title, then any note the author added. An
 * item that does not open with a link stays a plain line. The link itself keeps its own element
 * (and whatever the page's `a` does with it); only what is inside it is arranged.
 */
function shapeSource(item: ListItem): void {
  const first = item.children[0]
  if (first?.type !== 'paragraph') return
  const [link, ...after] = trimLead(first.children)
  if (link?.type !== 'link') return
  const host = hostOf(link.url)
  // A bare URL is its own text: the site names it, and the address is not printed twice.
  const bare = link.children.length === 1 && labelText(link.children) === link.url
  ;(link as Link).children = [
    span('source-title', bare && host ? [{ type: 'text', value: host }] : link.children),
    ...(host && !bare ? [span('source-host', [{ type: 'text', value: host }])] : []),
  ]
  const note = trimLead(after)
  item.children.splice(
    0,
    1,
    block('source', [link, ...(meaningful(note).length > 0 ? [span('source-note', note)] : [])]),
  )
}

/** The quote's content after its marker paragraph. */
type QuoteContent = Blockquote['children']

/** `[!TABS]`: each heading opens a tab, holding everything up to the next heading of its depth. */
function tabsOf(content: QuoteContent): Blockquote[] | null {
  const first = content[0]
  if (first?.type !== 'heading') return null
  const depth = first.depth
  const tabs: Blockquote[] = []
  for (const node of content) {
    if (node.type === 'heading' && node.depth === depth) {
      const label = labelText(node.children).trim()
      tabs.push({
        type: 'blockquote',
        data: marked({ form: 'tab', label: label || `${tabs.length + 1}` }),
        children: [],
      })
    } else tabs.at(-1)!.children.push(node as BlockContent | DefinitionContent)
  }
  return tabs.length > 0 ? tabs : null
}

/** A bold/link/emphasis heading still has a name; formatting must not reduce it to "1". */
function labelText(nodes: PhrasingContent[]): string {
  return nodes
    .map((node): string => {
      if ('children' in node) return labelText(node.children)
      if ('value' in node) return node.value
      if (node.type === 'image' || node.type === 'imageReference') return node.alt ?? ''
      return ''
    })
    .join('')
}

function verdict(kind: 'pros' | 'cons', title: string, list: QuoteContent[number]): Blockquote {
  if (list.type === 'list') list.data = marked({ form: 'verdict-list' }, list.data)
  return {
    type: 'blockquote',
    data: marked({ form: 'verdict', kind }),
    children: [...titleLine('verdict-title', title), list as BlockContent],
  }
}

const isVerdict = (node: Parents['children'][number] | undefined, kind: 'pros' | 'cons') => {
  const form = node?.type === 'blockquote' ? formOf(node) : undefined
  return form?.form === 'verdict' && form.kind === kind
}

/** Each form's replacement nodes, or null when the content does not fit it (it stays a quote). */
function shape(kind: ContainerKind, title: string, content: QuoteContent): QuoteContent | null {
  const list = content[0]
  switch (kind) {
    case 'steps':
      if (list?.type !== 'list') return null
      list.data = marked({ form: 'steps' }, list.data)
      for (const item of list.children) shapeStep(item)
      return [...titleLine('steps-title', title), list, ...content.slice(1)]
    case 'stats':
      if (list?.type !== 'list') return null
      list.data = marked({ form: 'stats' }, list.data)
      for (const item of list.children) shapeStat(item)
      return [...titleLine('stats-title', title), list, ...content.slice(1)]
    case 'tabs': {
      const tabs = tabsOf(content)
      if (!tabs) return null
      return [
        ...titleLine('tabs-title', title),
        {
          type: 'blockquote',
          data: marked({ form: 'tabs' }),
          children: tabs,
        },
      ]
    }
    case 'pros':
    case 'cons':
      if (list?.type !== 'list') return null
      return [verdict(kind, title, list), ...content.slice(1)]
    case 'sources':
      if (list?.type !== 'list') return null
      list.data = marked({ form: 'sources' }, list.data)
      for (const item of list.children) shapeSource(item)
      return [...titleLine('sources-title', title), list, ...content.slice(1)]
    case 'details':
      // Without a title there is no summary, and the browser prints its own, in its language.
      return [
        {
          type: 'blockquote',
          data: marked({ form: 'details' }),
          children: [
            ...(title
              ? [
                  {
                    type: 'paragraph',
                    data: marked({ form: 'summary' }),
                    children: [{ type: 'text', value: title }],
                  } satisfies Paragraph,
                ]
              : []),
            ...content,
          ],
        },
      ]
  }
}

/**
 * The blocks a marker-only quote governs, read by grammar, not guessed: a list form takes the ONE
 * list right after it; tabs take the run of sections that starts with a heading right after it,
 * up to a shallower heading, a `---`, or the end of the reply. Anything else governs nothing.
 */
function following(kind: ContainerKind, siblings: Parents['children']): QuoteContent {
  const first = siblings[0]
  // What folds is what the author quoted: nothing after the quote says where it would end.
  if (kind === 'details') return []
  if (kind !== 'tabs') return first?.type === 'list' ? [first] : []
  if (first?.type !== 'heading') return []
  const run: QuoteContent = []
  for (const node of siblings) {
    if (node.type === 'thematicBreak') break
    if (node.type === 'heading' && node.depth < first.depth) break
    run.push(node as QuoteContent[number])
  }
  return run
}

/**
 * A container quote, shaped in place. True when it was one: the caller revisits the index, so
 * the nodes that replaced the quote are walked (and their figures and callouts shaped) too.
 */
export function applyContainer(quote: Blockquote, index: number, parent: Parents): boolean {
  const first = quote.children[0]
  const lead = first?.type === 'paragraph' ? first.children[0] : undefined
  if (lead?.type !== 'text' || first?.type !== 'paragraph') return false
  const marker = parseContainerMarker(lead.value)
  if (!marker) return false
  if (marker.kind === 'details') {
    // Its content is prose as often as a list, and prose right under the marker is the marker's
    // own paragraph: the marker line comes off it, as a callout's does. A title line that carries
    // formatting ends its text node early; it is then content, not a cut-off title.
    const titled = marker.consumed < lead.value.length || first.children.length === 1
    if (titled) lead.value = lead.value.slice(marker.consumed)
    else {
      marker.title = ''
      lead.value = lead.value.slice(lead.value.indexOf(']') + 1).trimStart()
    }
    if (lead.value === '') first.children.shift()
    if (first.children[0]?.type === 'break') first.children.shift()
    if (first.children.length > 0) quote.children.unshift({ type: 'paragraph', children: [] })
  } else if (first.children.length !== 1 || lead.value.slice(marker.consumed).trim()) return false
  // A quote holding ONLY the marker takes the blocks right after it. That is how models write
  // these: `> [!TABS]` alone, then the headings unquoted — and Markdown ends a quote at a heading
  // or a list, so read literally the marker governed nothing and its content rendered as prose.
  const inside = quote.children.slice(1)
  const after = inside.length === 0 ? following(marker.kind, parent.children.slice(index + 1)) : []
  const nodes = shape(marker.kind, marker.title, inside.length > 0 ? inside : after)
  if (!nodes) return false
  // ONE node in the quote's place, spanning the form's whole source, marker included. A block's
  // actions copy their markdown by its position (`rehypeContentActions`), and the shaped list
  // kept only its own: `> [!STEPS]\n> 1. …\n> 2. …` was copied from `1.` on, so the board got
  // the first step bare, the rest still quoted and no marker — a broken list, not a timeline.
  const end = (after.at(-1) ?? quote).position?.end
  const position = quote.position && end ? { start: quote.position.start, end } : undefined
  const form: QuoteContent[number] =
    nodes.length === 1
      ? nodes[0]!
      : { type: 'blockquote', data: marked({ form: 'form' }), children: nodes }
  if (position) form.position = position
  parent.children.splice(index, 1 + after.length, form as Parents['children'][number])
  // A `pros` and a `cons` written one after the other are one decision: set them side by side.
  const other = marker.kind === 'pros' ? 'cons' : 'pros'
  const before = parent.children[index - 1]
  if ((marker.kind === 'pros' || marker.kind === 'cons') && isVerdict(before, other)) {
    const start = before?.position?.start
    const pair: Blockquote = {
      type: 'blockquote',
      data: marked({ form: 'verdicts' }),
      children: [before as Blockquote, form as Blockquote],
      ...(start && position ? { position: { start, end: position.end } } : {}),
    }
    parent.children.splice(index - 1, 2, pair as Parents['children'][number])
  }
  return true
}

/** A node this module already shaped: the block visitor must not read it again. */
export const isShapedContainer = (quote: Blockquote) => {
  const form = formOf(quote)
  return form !== undefined && form.form !== 'callout'
}
/**
 * The dialect's names added to a sanitizer's schema, for a unified pipeline that runs
 * `rehype-sanitize` after the dialect's plugin: without them the sanitizer takes every callout,
 * tab set and step list for content it does not know and strips it.
 *
 *     import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
 *     .use(rehypeSanitize, sanitizeSchemaFor(defaultSchema))
 *
 * Only the dialect's own names pass: `fd-` classes, the forms' data attributes and the two tab
 * elements, with the presentational attributes a README relies on (alignment, image sizes).
 */
type Rule = string | [string, ...Array<string | number | boolean | RegExp | null | undefined>]

interface Schema {
  tagNames?: readonly string[] | null
  attributes?: Readonly<Record<string, readonly Rule[]>> | null
}

const DIALECT_CLASS = /^fd-/

export function sanitizeSchemaFor<S extends Schema>(schema: S): S {
  const defaults = schema.attributes ?? {}
  const lists: Record<string, Rule[]> = {}
  for (const tag of ['ol', 'ul', 'li']) {
    // GitHub's schema names `className` for these three itself (the task-list classes), which
    // overrides the wildcard rule, so the dialect's classes are added to theirs.
    lists[tag] = [
      ...(defaults[tag] ?? []).filter((rule) => !(Array.isArray(rule) && rule[0] === 'className')),
      ['className', 'contains-task-list', 'task-list-item', DIALECT_CLASS],
    ]
  }
  return {
    ...schema,
    tagNames: [
      ...(schema.tagNames ?? []),
      ...'div span picture source aside figure figcaption footer answer-tabs answer-tab'.split(' '),
    ],
    attributes: {
      ...defaults,
      '*': [
        ...(defaults['*'] ?? []),
        'align',
        'width',
        'height',
        ['className', DIALECT_CLASS],
        'dataCallout',
        'dataCalloutTitle',
        'dataVerdict',
        'dataLabel',
        'dataTitle',
      ],
      a: [...(defaults.a ?? []), 'target', 'rel'],
      code: [['className', /^language-./, 'math-inline', 'math-display']],
      img: [...(defaults.img ?? []), 'width', 'height', 'align'],
      source: ['srcSet', 'srcset', 'media', 'type'],
      ...lists,
    },
  }
}
import { inlineMathClose, isLiteralDollar } from './dollars'
import { opensInlineMath } from './math-delimiters'
import { isEscaped, markdownProseWithoutCode } from './prose'

/**
 * Whether the prose holds a formula, so KaTeX is worth loading: a `$$…$$` pair, or a single-dollar
 * pair by the parser's rule (`math-delimiters.ts`). Prices, shell variables and code do not count.
 */
export function hasMathSyntax(markdown: string): boolean {
  if (!markdown.includes('$')) return false
  const text = markdownProseWithoutCode(markdown)

  for (let index = text.indexOf('$'); index !== -1; index = text.indexOf('$', index + 1)) {
    if (isEscaped(text, index)) continue
    if (text[index + 1] === '$') {
      const closing = text.indexOf('$$', index + 2)
      if (closing !== -1 && text.slice(index + 2, closing).trim()) return true
      index = closing === -1 ? index + 1 : closing + 1
      continue
    }
    if (text[index - 1] === '$' || isLiteralDollar(text, index)) continue
    if (opensInlineMath(text, index) && inlineMathClose(text, index) !== -1) return true
  }

  return false
}

/** Raw HTML only matters in prose. Tags shown inside fenced/indented/inline code
 * stay literal, so they must not enable the full rehype-raw + sanitize pipeline. */
export function hasHtmlSyntax(markdown: string): boolean {
  const tag = /<[a-zA-Z][\w-]*[\s/>]/
  // Whether a `$$` line fences a formula moves where code is, and the page may typeset math or
  // not: a tag that is prose in either reading is HTML. Only a text with `$$` reads two ways.
  return (
    tag.test(markdownProseWithoutCode(markdown)) ||
    (markdown.includes('$$') && tag.test(markdownProseWithoutCode(markdown, false)))
  )
}
