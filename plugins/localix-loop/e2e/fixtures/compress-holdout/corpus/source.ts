/**
 * The block pass: a document read line by line into its blocks, by the algorithm in the
 * CommonMark spec. Each line is matched against the containers still open (a quote's `>`, a list
 * item's indent), then tried as the start of a new block, then added to the block it belongs to.
 * The text of paragraphs, headings and cells is kept as written; the inline pass reads it once
 * the whole document is known, since a link can refer to a definition further down.
 */
import { unescapeString } from './entities'
import {
  CLOSETAG,
  normalizeLabel,
  OPENTAG,
  parseInlines,
  parseReference,
  type InlineContext,
} from './inlines'
import type { Align, Node, Position } from './types'

/** A block while the document is read. */
interface Block {
  type: string
  parent: Block | null
  children: Block[]
  open: boolean
  lastLineBlank: boolean
  /** The lines added so far, each with its line ending. */
  text: string
  startLine: number
  endLine: number
  /** Where the block starts in the document. */
  startOffset: number
  /** How many blocks hold this one: 0 for the document. */
  depth: number
  // A list and its items.
  ordered: boolean
  bullet: number
  start: number
  delimiter: number
  padding: number
  markerOffset: number
  tight: boolean
  // A code block.
  fenced: boolean
  fenceChar: number
  fenceLength: number
  fenceOffset: number
  /** Which of the seven kinds of HTML block this is. */
  htmlType: number
  /** A heading's level. */
  level: number
  /** A table's alignments and its rows as written; a footnote's label. */
  align: Align[] | null
  rows: string[] | null
  label: string
}

const C_TAB = 9
const C_SPACE = 32
const C_HASH = 35
const C_DOLLAR = 36
const C_ASTERISK = 42
const C_PLUS = 43
const C_DASH = 45
const C_COLON = 58
const C_LESSTHAN = 60
const C_EQUALS = 61
const C_GREATERTHAN = 62
const C_OPEN_BRACKET = 91
const C_BACKSLASH = 92
const C_UNDERSCORE = 95
const C_BACKTICK = 96
const C_PIPE = 124
const C_TILDE = 126

const reHtmlBlockOpen = [
  /./,
  /^<(?:script|pre|textarea|style)(?:\s|>|$)/i,
  /^<!--/,
  /^<[?]/,
  /^<![A-Za-z]/,
  /^<!\[CDATA\[/,
  /^<[/]?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[123456]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|[/]?[>]|$)/i,
  new RegExp(`^(?:${OPENTAG}|${CLOSETAG})\\s*$`, 'i'),
] as const
const reHtmlBlockClose = [
  /./,
  /<\/(?:script|pre|textarea|style)>/i,
  /-->/,
  /\?>/,
  />/,
  /\]\]>/,
] as const

const reThematicBreak = /^(?:\*[ \t]*){3,}$|^(?:_[ \t]*){3,}$|^(?:-[ \t]*){3,}$/
const reOrderedListMarker = /^(\d{1,9})([.)])/
const reAtxHeadingMarker = /^#{1,6}(?:[ \t]+|$)/
const reCodeFence = /^`{3,}(?!.*`)|^~{3,}/
const reClosingCodeFence = /^(?:`{3,}|~{3,})(?=[ \t]*$)/
/** A display formula's fence, read only when an extension asks for it: `$$` alone on its line. */
const reMathFence = /^\${2,}(?!.*\$)/
const reClosingMathFence = /^\${2,}(?=[ \t]*$)/
const reSetextHeadingLine = /^(?:=+|-+)[ \t]*$/
const reLineEnding = /\r\n|\n|\r/g
const reTableDelimiterCell = /^[ \t]*(:?)-+(:?)[ \t]*$/
const reFootnoteDefinition = /^\[\^([^\]\s]+)\]:[ \t]*/
const reTaskMarker = /^\[([ xX])\](?=[ \t\n])/

const isSpaceOrTab = (code: number): boolean => code === C_SPACE || code === C_TAB

/**
 * How deep blocks may hold blocks. A quote in a quote in a list is three; a hundred is past
 * anything written to be read, and it bounds the depth of the tree every pass after this one
 * walks: without it a line of twenty thousand `>` overflowed the stack. A line that would go
 * deeper is read as text of the block it is in.
 */
const MAX_NESTING = 100

/** Whether a block holds other blocks; a list holds only items. */
const isContainer = (type: string): boolean =>
  type === 'root' ||
  type === 'blockquote' ||
  type === 'item' ||
  type === 'list' ||
  type === 'footnoteDefinition'

/** Whether a block takes the lines after its first as they are. */
const acceptsLines = (type: string): boolean =>
  type === 'paragraph' || type === 'code' || type === 'html'

/**
 * A table row cut into its cells: on each `|` that is not escaped, without the outer pipes. Each
 * cell is one cut of the row, joined from pieces only where an escaped pipe (`\\|`) is taken out.
 */
const splitRow = (row: string): string[] => {
  const cells: string[] = []
  let line = row.trim()
  if (line.charCodeAt(0) === C_PIPE) line = line.slice(1)
  /** The cell's text before `from`: what came before an escaped pipe, and that pipe. */
  let cell = ''
  let from = 0
  for (let pipe = line.indexOf('|'); pipe !== -1; pipe = line.indexOf('|', pipe + 1)) {
    if (pipe > 0 && line.charCodeAt(pipe - 1) === C_BACKSLASH)
      cell += `${line.slice(from, pipe - 1)}|`
    else {
      cells.push((cell + line.slice(from, pipe)).trim())
      cell = ''
    }
    from = pipe + 1
  }
  const last = (cell + line.slice(from)).trim()
  // Text after the last pipe is a cell; nothing after it is the row's closing pipe.
  if (last !== '' || line.charCodeAt(line.length - 1) !== C_PIPE || line === '') cells.push(last)
  return cells
}

/** The alignments a table's delimiter row (`| :-- | --: |`) gives, or null when it is not one. */
const parseDelimiterRow = (row: string): Align[] | null => {
  if (row.indexOf('|') === -1) return null
  const cells = splitRow(row)
  const align: Align[] = []
  for (const cell of cells) {
    const found = reTableDelimiterCell.exec(cell)
    if (found === null) return null
    align.push(found[1] ? (found[2] ? 'center' : 'left') : found[2] ? 'right' : null)
  }
  return align.length === 0 ? null : align
}

export interface BlockResult {
  root: Node
  /** The footnotes defined, in the order they are first referred to. */
  footnotes: Node[]
  /**
   * With `stop` 'code': where each code block starts and ends in the document, and each run of
   * text read into inlines (a paragraph, a heading, a row of a table), in pairs of offsets.
   */
  code?: { code: number[]; inline: number[] }
}

/** Parses a whole document into its tree. */
export const parseBlocks = (
  input: string,
  context: InlineContext,
  /**
   * Stop once the blocks are read: `context.refs` then holds the text's definitions. With 'code',
   * the result also says where the code blocks are.
   */
  blocksOnly: boolean | 'code' = false,
): BlockResult => {
  const gfm = context.gfm
  // Where each line starts and ends in the document (its ending left out): a node's position is
  // counted from these, and a line's text is cut from the document only when it is read.
  const starts: number[] = []
  const ends: number[] = []
  // Most text has no carriage return: its lines are found by a plain search, not a pattern.
  const onlyLf = input.indexOf('\r') === -1
  if (onlyLf) {
    for (let at = 0; ;) {
      const ending = input.indexOf('\n', at)
      starts.push(at)
      if (ending === -1) {
        ends.push(input.length)
        break
      }
      ends.push(ending)
      at = ending + 1
    }
  } else {
    for (let at = 0; ;) {
      reLineEnding.lastIndex = at
      const ending = reLineEnding.exec(input)
      starts.push(at)
      if (ending === null) {
        ends.push(input.length)
        break
      }
      ends.push(ending.index)
      at = ending.index + ending[0].length
    }
  }
  let count = starts.length
  // A final line ending ends the last line; it does not start an empty one.
  if (count > 0 && starts[count - 1] === ends[count - 1]) count--
  /** No NUL in the document: a line is then the document's own text, with nothing to replace. */
  const noNul = input.indexOf('\u0000') === -1

  const block = (type: string, startLine: number): Block => ({
    type,
    parent: null,
    children: [],
    open: true,
    lastLineBlank: false,
    text: '',
    startLine,
    endLine: startLine,
    startOffset: 0,
    depth: 0,
    ordered: false,
    bullet: 0,
    start: 0,
    delimiter: 0,
    padding: 0,
    markerOffset: 0,
    tight: true,
    fenced: false,
    fenceChar: 0,
    fenceLength: 0,
    fenceOffset: 0,
    htmlType: 0,
    level: 0,
    align: null,
    rows: null,
    label: '',
  })

  const doc = block('root', 1)
  let tip: Block = doc
  let oldtip: Block = doc
  let lastMatchedContainer: Block = doc
  let allClosed = true
  let line = ''
  let lineNumber = 0
  let offset = 0
  let column = 0
  let nextNonspace = 0
  let nextNonspaceColumn = 0
  let indent = 0
  let indented = false
  let blank = false
  let partiallyConsumedTab = false

  const findNextNonspace = (): void => {
    let index = offset
    let cols = column
    let code = line.charCodeAt(index)
    while (code === C_SPACE || code === C_TAB) {
      cols += code === C_SPACE ? 1 : 4 - (cols % 4)
      code = line.charCodeAt(++index)
    }
    blank = index >= line.length
    nextNonspace = index
    nextNonspaceColumn = cols
    indent = cols - column
    indented = indent >= 4
  }

  const advanceNextNonspace = (): void => {
    offset = nextNonspace
    column = nextNonspaceColumn
    partiallyConsumedTab = false
  }

  /** Moves past `amount` characters, or that many columns: a tab is up to four columns wide. */
  const advanceOffset = (amount: number, columns: boolean): void => {
    let left = amount
    while (left > 0 && offset < line.length) {
      if (line.charCodeAt(offset) === C_TAB) {
        const toTab = 4 - (column % 4)
        if (columns) {
          partiallyConsumedTab = toTab > left
          const step = toTab > left ? left : toTab
          column += step
          if (!partiallyConsumedTab) offset++
          left -= step
        } else {
          partiallyConsumedTab = false
          column += toTab
          offset++
          left--
        }
      } else {
        partiallyConsumedTab = false
        offset++
        column++
        left--
      }
    }
  }

  const addLine = (): void => {
    if (partiallyConsumedTab) {
      // The rest of a tab that a container's indent took part of.
      offset++
      tip.text += ' '.repeat(4 - (column % 4))
    }
    tip.text += `${line.slice(offset)}\n`
  }

  const removeChild = (child: Block): void => {
    const siblings = child.parent?.children
    if (siblings === undefined) return
    const index = siblings.lastIndexOf(child)
    if (index !== -1) siblings.splice(index, 1)
    child.parent = null
  }

  /** Whether a block ends with a blank line before its next sibling. */
  const gapAfter = (child: Block, next: Block | undefined): boolean =>
    next !== undefined && child.endLine !== next.startLine - 1

  const takeReferences = (paragraph: Block): void => {
    let content = paragraph.text
    while (content.charCodeAt(0) === C_OPEN_BRACKET) {
      const taken = parseReference(content, context.refs)
      if (taken === 0) break
      content = content.slice(taken)
    }
    paragraph.text = content
  }

  const finalize = (closing: Block, endLine: number): void => {
    const above = closing.parent
    closing.open = false
    closing.endLine = endLine
    switch (closing.type) {
      case 'paragraph':
        takeReferences(closing)
        // A paragraph that was only definitions draws nothing, but it was a block: a blank line
        // before it in a list item makes the list loose (CommonMark's example 317).
        if (/^[ \t\n]*$/.test(closing.text)) closing.type = 'definitions'
        break
      case 'code':
        if (closing.fenced) {
          const newline = closing.text.indexOf('\n')
          closing.label = unescapeString(closing.text.slice(0, newline).trim())
          closing.text = closing.text.slice(newline + 1)
        } else {
          // Its trailing blank lines are not its own: a list judged by its gaps must see them.
          const trailing = /(?:\n *)+$/.exec(closing.text)?.[0] ?? ''
          let after = -1
          for (const char of trailing) if (char === '\n') after++
          closing.text = closing.text.slice(0, closing.text.length - trailing.length) + '\n'
          if (after > 0) closing.endLine = Math.max(closing.startLine, endLine - after)
        }
        break
      case 'list': {
        const items = closing.children
        closing.tight = true
        for (let index = 0; index < items.length && closing.tight; index++) {
          const item = items[index] as Block
          if (gapAfter(item, items[index + 1])) closing.tight = false
          const inner = item.children
          for (let child = 0; child < inner.length && closing.tight; child++)
            if (gapAfter(inner[child] as Block, inner[child + 1])) closing.tight = false
        }
        const last = items[items.length - 1]
        if (last !== undefined) closing.endLine = last.endLine
        break
      }
      case 'item': {
        const last = closing.children[closing.children.length - 1]
        closing.endLine = last === undefined ? closing.startLine : last.endLine
        break
      }
      default:
    }
    if (above !== null) tip = above
  }

  const addChild = (type: string): Block => {
    // oxlint-disable-next-line no-unmodified-loop-condition -- `finalize` moves `tip` up.
    while (!isContainer(tip.type) || (tip.type === 'list' && type !== 'item'))
      finalize(tip, lineNumber - 1)
    const child = block(type, lineNumber)
    child.startOffset = (starts[lineNumber - 1] ?? 0) + nextNonspace
    child.parent = tip
    child.depth = tip.depth + 1
    tip.children.push(child)
    tip = child
    return child
  }

  const closeUnmatchedBlocks = (): void => {
    if (allClosed) return
    while (oldtip !== lastMatchedContainer) {
      const parent = oldtip.parent as Block
      finalize(oldtip, lineNumber - 1)
      oldtip = parent
    }
    allClosed = true
  }

  /** Reads a list marker at the next non-space character into a new item's data, or null. */
  const parseListMarker = (container: Block): Block | null => {
    if (indent >= 4) return null
    const rest = line.slice(nextNonspace)
    const first = rest.charCodeAt(0)
    const item = block('item', lineNumber)
    let markerLength = 1
    if (first === C_ASTERISK || first === C_PLUS || first === C_DASH) item.bullet = first
    else {
      const found = reOrderedListMarker.exec(rest)
      if (found === null) return null
      // Only a list that starts at 1 can interrupt a paragraph.
      if (container.type === 'paragraph' && found[1] !== '1') return null
      item.ordered = true
      item.start = parseInt(found[1] as string, 10)
      item.delimiter = (found[2] as string).charCodeAt(0)
      markerLength = found[0].length
    }
    const after = line.charCodeAt(nextNonspace + markerLength)
    if (!Number.isNaN(after) && !isSpaceOrTab(after)) return null
    // An empty item cannot interrupt a paragraph.
    if (container.type === 'paragraph' && /^[ \t]*$/.test(line.slice(nextNonspace + markerLength)))
      return null

    advanceNextNonspace()
    advanceOffset(markerLength, true)
    const spacesStartColumn = column
    const spacesStartOffset = offset
    do {
      advanceOffset(1, true)
      // oxlint-disable-next-line no-unmodified-loop-condition -- `advanceOffset` moves `column`.
    } while (column - spacesStartColumn < 5 && isSpaceOrTab(line.charCodeAt(offset)))
    const blankItem = offset >= line.length
    const spaces = column - spacesStartColumn
    if (spaces >= 5 || spaces < 1 || blankItem) {
      item.padding = markerLength + 1
      column = spacesStartColumn
      offset = spacesStartOffset
      if (isSpaceOrTab(line.charCodeAt(offset))) advanceOffset(1, true)
    } else item.padding = markerLength + spaces
    item.markerOffset = indent
    return item
  }

  /**
   * Whether an open block goes on with this line: 0 when it does, 1 when it does not, 2 when the
   * line closed it and is used up.
   */
  const continues = (container: Block): number => {
    switch (container.type) {
      case 'blockquote':
        if (indented || line.charCodeAt(nextNonspace) !== C_GREATERTHAN) return 1
        advanceNextNonspace()
        advanceOffset(1, false)
        if (isSpaceOrTab(line.charCodeAt(offset))) advanceOffset(1, true)
        return 0
      case 'item':
        if (blank) {
          if (container.children.length === 0) return 1
          advanceNextNonspace()
        } else if (indent >= container.markerOffset + container.padding)
          advanceOffset(container.markerOffset + container.padding, true)
        else return 1
        return 0
      case 'footnoteDefinition':
        if (blank) advanceNextNonspace()
        else if (indent >= 4) advanceOffset(4, true)
        else return 1
        return 0
      case 'code':
        if (container.fenced) {
          if (indent <= 3 && line.charCodeAt(nextNonspace) === container.fenceChar) {
            const found = (
              container.fenceChar === C_DOLLAR ? reClosingMathFence : reClosingCodeFence
            ).exec(line.slice(nextNonspace))
            if (found !== null && found[0].length >= container.fenceLength) {
              finalize(container, lineNumber)
              return 2
            }
          }
          // Indentation up to the fence's own is not part of the code.
          let skip = container.fenceOffset
          while (skip > 0 && isSpaceOrTab(line.charCodeAt(offset))) {
            advanceOffset(1, true)
            skip--
          }
        } else if (indent >= 4) advanceOffset(4, true)
        else if (blank) advanceNextNonspace()
        else return 1
        return 0
      case 'html':
        return blank && (container.htmlType === 6 || container.htmlType === 7) ? 1 : 0
      case 'paragraph':
      case 'table':
        return blank ? 1 : 0
      case 'heading':
      case 'thematicBreak':
        return 1
      default:
        return 0
    }
  }

  /**
   * Tries the line as the start of a new block: 0 when it starts none, 1 when it starts a
   * container (the rest of the line is tried again), 2 when it starts a leaf.
   */
  const startBlock = (container: Block): number => {
    const first = line.charCodeAt(nextNonspace)
    if (indented) {
      // Four columns of indent start code, except where the line can go on a paragraph.
      if (tip.type !== 'paragraph' && !blank) {
        advanceOffset(4, true)
        closeUnmatchedBlocks()
        addChild('code')
        return 2
      }
      return 0
    }
    switch (first) {
      case C_GREATERTHAN:
        if (container.depth >= MAX_NESTING) return 0
        advanceNextNonspace()
        advanceOffset(1, false)
        if (isSpaceOrTab(line.charCodeAt(offset))) advanceOffset(1, true)
        closeUnmatchedBlocks()
        addChild('blockquote')
        return 1
      case C_HASH: {
        const found = reAtxHeadingMarker.exec(line.slice(nextNonspace))
        if (found === null) return 0
        advanceNextNonspace()
        advanceOffset(found[0].length, false)
        closeUnmatchedBlocks()
        const heading = addChild('heading')
        heading.level = found[0].trim().length
        heading.text = line
          .slice(offset)
          .replace(/^[ \t]*#+[ \t]*$/, '')
          .replace(/[ \t]+#+[ \t]*$/, '')
        advanceOffset(line.length - offset, false)
        return 2
      }
      case C_DOLLAR:
      case C_BACKTICK:
      case C_TILDE: {
        if (first === C_DOLLAR && !context.math) return 0
        const found = (first === C_DOLLAR ? reMathFence : reCodeFence).exec(
          line.slice(nextNonspace),
        )
        if (found === null) return 0
        closeUnmatchedBlocks()
        const code = addChild('code')
        code.fenced = true
        code.fenceLength = found[0].length
        code.fenceChar = first
        code.fenceOffset = indent
        advanceNextNonspace()
        advanceOffset(code.fenceLength, false)
        return 2
      }
      case C_LESSTHAN: {
        const rest = line.slice(nextNonspace)
        for (let type = 1; type <= 7; type++) {
          if (
            (reHtmlBlockOpen[type] as RegExp).test(rest) &&
            // The seventh kind (any complete tag) cannot interrupt a paragraph.
            (type < 7 ||
              (container.type !== 'paragraph' &&
                !(!allClosed && !blank && tip.type === 'paragraph')))
          ) {
            closeUnmatchedBlocks()
            // The line is kept whole: an HTML block is passed through with its indentation.
            addChild('html').htmlType = type
            return 2
          }
        }
        return 0
      }
      default:
    }

    if (container.type === 'paragraph') {
      // A table: the paragraph's last line is its header, this line the row of dashes under it.
      // A list item that can interrupt the paragraph is one before it is a row of dashes: GitHub's
      // parser tries a table after every block of CommonMark's.
      const rest = line.slice(nextNonspace)
      if (
        gfm &&
        (first === C_PIPE || first === C_DASH || first === C_COLON) &&
        !(first === C_DASH && /^-[ \t]+\S/.test(rest))
      ) {
        const align = parseDelimiterRow(rest)
        if (align !== null) {
          const content = container.text
          const cut = content.lastIndexOf('\n', content.length - 2)
          const header = content.slice(cut + 1, -1)
          // A header that is a pipe alone has no cell to head a column with.
          if (header.trim() !== '|' && splitRow(header).length === align.length) {
            closeUnmatchedBlocks()
            if (cut === -1) {
              tip = container.parent as Block
              removeChild(container)
            } else {
              container.text = content.slice(0, cut + 1)
              finalize(container, lineNumber - 2)
            }
            const table = addChild('table')
            table.startLine = lineNumber - 1
            table.startOffset = starts[lineNumber - 2] ?? 0
            table.align = align
            table.rows = [header]
            advanceOffset(line.length - offset, false)
            return 2
          }
        }
      }
      // A setext heading: the paragraph so far, underlined.
      if (first === C_EQUALS || first === C_DASH) {
        if (reSetextHeadingLine.test(line.slice(nextNonspace))) {
          closeUnmatchedBlocks()
          takeReferences(container)
          if (container.text.length > 0) {
            container.type = 'heading'
            container.level = first === C_EQUALS ? 1 : 2
            advanceOffset(line.length - offset, false)
            return 2
          }
        }
      }
    }

    if (
      (first === C_ASTERISK || first === C_DASH || first === C_UNDERSCORE) &&
      reThematicBreak.test(line.slice(nextNonspace))
    ) {
      closeUnmatchedBlocks()
      addChild('thematicBreak')
      advanceOffset(line.length - offset, false)
      return 2
    }

    // A list and its item are two blocks.
    if (container.depth >= MAX_NESTING - 1) return 0

    if (gfm && first === C_OPEN_BRACKET && line.charCodeAt(nextNonspace + 1) === 94 /* ^ */) {
      const found = reFootnoteDefinition.exec(line.slice(nextNonspace))
      if (found !== null) {
        closeUnmatchedBlocks()
        advanceNextNonspace()
        advanceOffset(found[0].length, false)
        const definition = addChild('footnoteDefinition')
        definition.label = found[1] as string
        const key = normalizeLabel(`[${definition.label}]`)
        if (!context.footnotes.has(key)) context.footnotes.set(key, definition.label)
        return 1
      }
    }

    if (
      first === C_ASTERISK ||
      first === C_PLUS ||
      first === C_DASH ||
      (first >= 48 && first <= 57)
    ) {
      const item = parseListMarker(container)
      if (item === null) return 0
      closeUnmatchedBlocks()
      // An item goes on the list it fits: the same kind of marker.
      if (
        tip.type !== 'list' ||
        tip.ordered !== item.ordered ||
        tip.bullet !== item.bullet ||
        tip.delimiter !== item.delimiter
      ) {
        const list = addChild('list')
        list.ordered = item.ordered
        list.bullet = item.bullet
        list.delimiter = item.delimiter
        list.start = item.start
      }
      const added = addChild('item')
      added.ordered = item.ordered
      added.padding = item.padding
      added.markerOffset = item.markerOffset
      return 1
    }
    return 0
  }

  const incorporateLine = (text: string): void => {
    let container: Block = doc
    oldtip = tip
    offset = 0
    column = 0
    blank = false
    partiallyConsumedTab = false
    lineNumber++
    line = noNul || text.indexOf('\u0000') === -1 ? text : text.replace(/\0/g, '�')

    // The open blocks this line goes on with, from the outermost in.
    for (;;) {
      const last = container.children[container.children.length - 1]
      if (last === undefined || !last.open) break
      container = last
      findNextNonspace()
      const result = continues(container)
      if (result === 2) return
      if (result === 1) {
        container = container.parent as Block
        break
      }
    }
    allClosed = container === oldtip
    lastMatchedContainer = container

    // New blocks the rest of the line starts, until it is down to a leaf or to text.
    let matchedLeaf = container.type !== 'paragraph' && acceptsLines(container.type)
    while (!matchedLeaf) {
      findNextNonspace()
      const result = blank ? 0 : startBlock(container)
      if (result === 0) {
        advanceNextNonspace()
        break
      }
      container = tip
      if (result === 2) matchedLeaf = true
    }

    if (!allClosed && !blank && tip.type === 'paragraph') {
      // A lazy continuation line: text that goes on a paragraph inside containers it did not mark.
      addLine()
      return
    }
    closeUnmatchedBlocks()
    const type = container.type
    if (blank) {
      const last = container.children[container.children.length - 1]
      if (last !== undefined) last.lastLineBlank = true
    }
    const lastLineBlank =
      blank &&
      !(
        type === 'blockquote' ||
        (type === 'code' && container.fenced) ||
        (type === 'item' && container.children.length === 0 && container.startLine === lineNumber)
      )
    for (let above: Block | null = container; above !== null; above = above.parent)
      above.lastLineBlank = lastLineBlank

    if (acceptsLines(type)) {
      addLine()
      // The first five kinds of HTML block end on the line that holds their closing sequence.
      if (
        type === 'html' &&
        container.htmlType >= 1 &&
        container.htmlType <= 5 &&
        (reHtmlBlockClose[container.htmlType] as RegExp).test(line.slice(offset))
      )
        finalize(container, lineNumber)
    } else if (offset < line.length && !blank) {
      if (type === 'table') (container.rows as string[]).push(line.slice(offset))
      else {
        addChild('paragraph')
        advanceNextNonspace()
        addLine()
      }
    }
  }

  /**
   * The lines of a fenced code block at the top of the document, taken without the work a line
   * gets elsewhere: from the line after `index`, every line up to one that may close the fence
   * goes into the code as it is written, in one cut of the document. Returns the last line taken.
   *
   * A line may close the fence when, after at most three spaces, it starts with the fence's
   * character; that line, and whatever follows a fence that did not close, is read the long way.
   */
  const takeFencedLines = (code: Block, index: number): number => {
    const fenceChar = code.fenceChar
    let next = index + 1
    for (; next < count; next++) {
      let at = starts[next] as number
      if (input.charCodeAt(at) === C_SPACE) {
        at++
        if (input.charCodeAt(at) === C_SPACE) {
          at++
          if (input.charCodeAt(at) === C_SPACE) at++
        }
      }
      if (input.charCodeAt(at) === fenceChar) break
    }
    const last = next - 1
    if (last === index) return index
    const taken = input.slice(starts[index + 1] as number, ends[last] as number)
    code.text += `${onlyLf ? taken : taken.replace(reLineEnding, '\n')}\n`
    lineNumber += last - index
    return last
  }

  for (let index = 0; index < count; index++) {
    incorporateLine(input.slice(starts[index] as number, ends[index] as number))
    // Inside a container, or under an indented fence, each line has a prefix to take off first.
    if (tip.fenced && tip.parent === doc && tip.fenceOffset === 0 && noNul)
      index = takeFencedLines(tip, index)
  }
  // oxlint-disable-next-line no-unmodified-loop-condition -- `finalize` moves `tip` up.
  while (tip !== doc) finalize(tip, count)
  finalize(doc, count)

  if (blocksOnly === 'code') {
    // Each code block from the start of its first line to the end of its last, fence lines and
    // the markers of what holds it on them included: no prose shares a line with code.
    const code: number[] = []
    const inline: number[] = []
    const lines = (from: Block, into: number[], each = false): void => {
      const last = Math.min(Math.max(from.endLine, from.startLine), starts.length)
      if (!each) into.push(starts[from.startLine - 1] ?? 0, ends[last - 1] ?? input.length)
      else
        for (let at = from.startLine; at <= last; at++)
          into.push(starts[at - 1] ?? 0, ends[at - 1] ?? input.length)
    }
    const walk = (from: Block): void => {
      if (from.type === 'code' && from.fenceChar !== C_DOLLAR) lines(from, code)
      else if (from.type === 'paragraph' || from.type === 'heading') lines(from, inline)
      // A code span never runs from one cell to the next, nor from row to row.
      else if (from.type === 'table') lines(from, inline, true)
      else for (const child of from.children) walk(child)
    }
    walk(doc)
    return { root: { type: 'root', children: [] }, footnotes: [], code: { code, inline } }
  }
  if (blocksOnly) return { root: { type: 'root', children: [] }, footnotes: [] }

  // The second pass: every block's text read into inlines, now that every definition is known.
  // Footnote definitions leave the flow: they are drawn together at the end of the document.
  const definitions = new Map<string, Block>()

  const kids = (from: Block): Node[] => {
    const out: Node[] = []
    for (const child of from.children) {
      if (child.type === 'footnoteDefinition') {
        const key = normalizeLabel(`[${child.label}]`)
        if (!definitions.has(key)) definitions.set(key, child)
      } else if (child.type !== 'definitions') out.push(build(child))
    }
    return out
  }

  const cells = (row: string, align: Align[], header: boolean): Node => {
    const parts = splitRow(row)
    const children: Node[] = []
    for (let index = 0; index < align.length; index++)
      children.push({
        type: 'tableCell',
        header,
        cellAlign: align[index] ?? null,
        children: parseInlines(parts[index] ?? '', context),
      })
    return { type: 'tableRow', children }
  }

  /** Where a block sits in the document: from its first character to the end of its last line. */
  const place = (from: Block): Position => {
    const last = Math.min(Math.max(from.endLine, from.startLine), starts.length)
    const lastStart = starts[last - 1] ?? 0
    const length = (ends[last - 1] ?? 0) - lastStart
    return {
      start: {
        line: from.startLine,
        column: from.startOffset - (starts[from.startLine - 1] ?? 0) + 1,
        offset: from.startOffset,
      },
      end: { line: last, column: length + 1, offset: lastStart + length },
    }
  }

  const build = (from: Block): Node => {
    switch (from.type) {
      case 'paragraph':
        return {
          type: 'paragraph',
          position: place(from),
          children: parseInlines(from.text, context),
        }
      case 'heading':
        return {
          type: 'heading',
          depth: from.level,
          position: place(from),
          children: parseInlines(from.text, context),
        }
      case 'thematicBreak':
        return { type: 'thematicBreak', position: place(from) }
      case 'code': {
        if (from.fenceChar === C_DOLLAR) {
          const node: Node = {
            type: 'math',
            position: place(from),
            value: from.text.replace(/\n$/, ''),
          }
          if (from.label !== '') node.meta = from.label
          return node
        }
        const node: Node = { type: 'code', position: place(from), value: from.text }
        if (from.label !== '') {
          const space = from.label.search(/[ \t]/)
          node.lang = space === -1 ? from.label : from.label.slice(0, space)
          if (space !== -1) node.meta = from.label.slice(space + 1).trim()
        }
        return node
      }
      case 'html':
        return { type: 'html', position: place(from), value: from.text.replace(/(?:\n *)+$/, '') }
      case 'table': {
        const align = from.align as Align[]
        const rows = from.rows as string[]
        return {
          type: 'table',
          position: place(from),
          align,
          children: rows.map((row, index) => cells(row, align, index === 0)),
        }
      }
      case 'list': {
        const node: Node = {
          type: 'list',
          position: place(from),
          ordered: from.ordered,
          spread: !from.tight,
          children: kids(from),
        }
        for (const item of node.children as Node[]) item.spread = !from.tight
        if (from.ordered) node.start = from.start
        return node
      }
      case 'item': {
        const node: Node = { type: 'listItem', position: place(from), children: [] }
        const first = from.children[0]
        if (gfm && first !== undefined && first.type === 'paragraph') {
          const task = reTaskMarker.exec(first.text)
          if (task !== null) {
            node.checked = task[1] !== ' '
            first.text = first.text.slice(task[0].length + 1)
          }
        }
        node.children = kids(from)
        return node
      }
      default:
        return { type: from.type, position: place(from), children: kids(from) }
    }
  }

  const root: Node = { type: 'root', children: kids(doc) }

  // The footnotes referred to, in the order of their first reference. Reading one can refer to
  // more, so the list is walked as it grows.
  const footnotes: Node[] = []
  for (let index = 0; ; index++) {
    let key: string | undefined
    let at = 0
    for (const used of context.footnoteUses.keys()) if (at++ === index) key = used
    if (key === undefined) break
    const from = definitions.get(key)
    if (from === undefined) continue
    footnotes.push({
      type: 'footnoteDefinition',
      identifier: normalizeLabel(`[${from.label}]`).toLowerCase(),
      label: from.label,
      index: index + 1,
      position: place(from),
      children: kids(from),
    })
  }
  for (const node of footnotes)
    node.count = context.footnoteUses.get(normalizeLabel(`[${node.label}]`)) ?? 1
  return { root, footnotes }
}
/**
 * Where a text's code blocks are, read by the parser itself: what the sniffers for HTML and math
 * and the escaper of literal dollars leave alone (`core/prose.ts`). Not an entry's export.
 */
import { parseBlocks } from './blocks'
import { isolated, type InlineContext } from './inlines'

/** No inline rule: only the blocks are read, so none is ever asked. */
const NO_SPECIAL = new Uint8Array(128)

/**
 * The last text read each way and what was found: the sniffers and the escaper ask of the same
 * block, one after another.
 */
const last: Array<{ markdown: string; found: Found } | null> = [null, null]

interface Found {
  code: number[]
  inline: number[]
}

/**
 * The code blocks of `markdown`, fenced or indented, wherever they stand (in a list item, in a
 * quote), and the runs of text read into inlines, where a code span can be: pairs of offsets,
 * from the start of a block's first line to the end of its last. Only the blocks are read, as by
 * `definitions`, with GitHub's extensions. With `mathFences`, `$$` alone on a line fences a
 * formula, as a page that typesets math reads it: a fence inside a formula is its text.
 */
export function codeRanges(markdown: string, mathFences = true): Found {
  const kept = last[mathFences ? 1 : 0]
  if (kept?.markdown === markdown) return kept.found
  const context: InlineContext = {
    refs: new Map(),
    footnotes: new Map(),
    footnoteUses: new Map(),
    gfm: true,
    math: mathFences,
    rules: [],
    special: NO_SPECIAL,
  }
  const found = isolated(() => parseBlocks(markdown, context, 'code')).code ?? {
    code: [],
    inline: [],
  }
  last[mathFences ? 1 : 0] = { markdown, found }
  return found
}
/** Character references (`&amp;`, `&#35;`, `&#x22;`) and backslash escapes, decoded. */
import { ENTITY_CORE } from './entity-core'

/**
 * Named references are in two tables. The names replies use (`&nbsp;`, `&mdash;`, `&rarr;`: the
 * 253 of HTML 4) are in every page. The other 1,900 of HTML5 (`&CounterClockwiseContourIntegral;`)
 * are ten kilobytes almost no document needs: `./entity-table`, added with `addEntities` by
 * whoever loads it (the HTML stage, or `<Markdown>` the first time a document uses such a name).
 */
let named: Map<string, string> | undefined
let whole = false

const read = (table: string, into: Map<string, string>): void => {
  for (const line of table.split('\n')) {
    const tab = line.indexOf('\t')
    into.set(line.slice(0, tab), line.slice(tab + 1))
  }
}

/** A table is one string in the bundle; it becomes a map the first time a name is looked up. */
const namedEntities = (): Map<string, string> => {
  if (named) return named
  read(ENTITY_CORE, (named = new Map()))
  return named
}

/** Adds every HTML5 name (`ENTITY_TABLE` of `./entity-table`) to the ones decoded. */
export const addEntities = (table: string): void => {
  if (whole) return
  whole = true
  read(table, namedEntities())
}

/** Whether every HTML5 name is decoded, not only the common ones. */
export const hasAllEntities = (): boolean => whole

const reNamed = /&([A-Za-z][A-Za-z0-9]{1,31});/g

/** Whether the text holds a named reference that only the whole table knows (or nothing does). */
export const hasRareEntity = (text: string): boolean => {
  if (text.indexOf('&') === -1) return false
  const known = namedEntities()
  reNamed.lastIndex = 0
  for (let match = reNamed.exec(text); match; match = reNamed.exec(text))
    if (!known.has(match[1] as string)) return true
  return false
}

/** The characters of `&name;`, `&#123;` or `&#x7B;` (given whole), or null when it names nothing. */
export const decodeEntity = (entity: string): string | null => {
  if (entity.charCodeAt(1) !== 35 /* # */) return namedEntities().get(entity.slice(1, -1)) ?? null
  const hex = (entity.charCodeAt(2) | 32) === 120 /* x */
  const code = hex ? parseInt(entity.slice(3, -1), 16) : parseInt(entity.slice(2, -1), 10)
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '�'
  return String.fromCodePoint(code)
}

const ESCAPABLE = '[!"#$%&\'()*+,./:;<=>?@[\\\\\\]^_`{|}~-]'
export const ENTITY = '&(?:#x[a-f0-9]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});'

const reEscapeOrEntity = new RegExp(`\\\\${ESCAPABLE}|${ENTITY}`, 'gi')

/** A string with its backslash escapes and character references resolved. */
export const unescapeString = (text: string): string =>
  text.indexOf('\\') === -1 && text.indexOf('&') === -1
    ? text
    : text.replace(reEscapeOrEntity, (match) =>
        match.charCodeAt(0) === 92 /* \ */ ? match.charAt(1) : (decodeEntity(match) ?? match),
      )

/** Whether a character code is ASCII punctuation, the characters a backslash can escape. */
export const isEscapable = (code: number): boolean =>
  (code >= 33 && code <= 47) ||
  (code >= 58 && code <= 64) ||
  (code >= 91 && code <= 96) ||
  (code >= 123 && code <= 126)

/** Characters a URL may hold as they are; everything else is percent-encoded. */
const URL_SAFE = /[A-Za-z0-9;/?:@&=+$,\-_.!~*'()#]/

/**
 * A link destination as it goes into `href`: percent-encoded, with escapes that are already
 * there kept.
 */
export const normalizeUri = (uri: string): string => {
  let out = ''
  for (let index = 0; index < uri.length; index++) {
    const code = uri.charCodeAt(index)
    if (code === 37 /* % */ && /^[0-9a-f]{2}$/i.test(uri.slice(index + 1, index + 3))) {
      out += uri.slice(index, index + 3)
      index += 2
    } else if (code < 128) {
      const char = uri.charAt(index)
      out += URL_SAFE.test(char) ? char : encodeURIComponent(char)
    } else if (code >= 0xd800 && code <= 0xdfff) {
      const next = uri.charCodeAt(index + 1)
      if (code <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
        out += encodeURIComponent(uri.slice(index, index + 2))
        index++
      } else out += '%EF%BF%BD'
    } else out += encodeURIComponent(uri.charAt(index))
  }
  return out
}
/**
 * The named character references of HTML 4 and `&apos;`: the ones replies use.
 * One `name<tab>characters` per line. Generated by scripts/entities.ts; do not edit.
 */
export const ENTITY_CORE =
  'AElig\tÆ\nAacute\tÁ\nAcirc\tÂ\nAgrave\tÀ\nAlpha\tΑ\nAring\tÅ\nAtilde\tÃ\nAuml\tÄ\nBeta\tΒ\nCcedil\tÇ\nChi\tΧ\nDagger\t‡\nDelta\tΔ\nETH\tÐ\nEacute\tÉ\nEcirc\tÊ\nEgrave\tÈ\nEpsilon\tΕ\nEta\tΗ\nEuml\tË\nGamma\tΓ\nIacute\tÍ\nIcirc\tÎ\nIgrave\tÌ\nIota\tΙ\nIuml\tÏ\nKappa\tΚ\nLambda\tΛ\nMu\tΜ\nNtilde\tÑ\nNu\tΝ\nOElig\tŒ\nOacute\tÓ\nOcirc\tÔ\nOgrave\tÒ\nOmega\tΩ\nOmicron\tΟ\nOslash\tØ\nOtilde\tÕ\nOuml\tÖ\nPhi\tΦ\nPi\tΠ\nPrime\t″\nPsi\tΨ\nRho\tΡ\nScaron\tŠ\nSigma\tΣ\nTHORN\tÞ\nTau\tΤ\nTheta\tΘ\nUacute\tÚ\nUcirc\tÛ\nUgrave\tÙ\nUpsilon\tΥ\nUuml\tÜ\nXi\tΞ\nYacute\tÝ\nYuml\tŸ\nZeta\tΖ\naacute\tá\nacirc\tâ\nacute\t´\naelig\tæ\nagrave\tà\nalefsym\tℵ\nalpha\tα\namp\t&\nand\t∧\nang\t∠\napos\t\'\naring\tå\nasymp\t≈\natilde\tã\nauml\tä\nbdquo\t„\nbeta\tβ\nbrvbar\t¦\nbull\t•\ncap\t∩\nccedil\tç\ncedil\t¸\ncent\t¢\nchi\tχ\ncirc\tˆ\nclubs\t♣\ncong\t≅\ncopy\t©\ncrarr\t↵\ncup\t∪\ncurren\t¤\ndArr\t⇓\ndagger\t†\ndarr\t↓\ndeg\t°\ndelta\tδ\ndiams\t♦\ndivide\t÷\neacute\té\necirc\tê\negrave\tè\nempty\t∅\nemsp\t \nensp\t \nepsilon\tε\nequiv\t≡\neta\tη\neth\tð\neuml\të\neuro\t€\nexist\t∃\nfnof\tƒ\nforall\t∀\nfrac12\t½\nfrac14\t¼\nfrac34\t¾\nfrasl\t⁄\ngamma\tγ\nge\t≥\ngt\t>\nhArr\t⇔\nharr\t↔\nhearts\t♥\nhellip\t…\niacute\tí\nicirc\tî\niexcl\t¡\nigrave\tì\nimage\tℑ\ninfin\t∞\nint\t∫\niota\tι\niquest\t¿\nisin\t∈\niuml\tï\nkappa\tκ\nlArr\t⇐\nlambda\tλ\nlang\t⟨\nlaquo\t«\nlarr\t←\nlceil\t⌈\nldquo\t“\nle\t≤\nlfloor\t⌊\nlowast\t∗\nloz\t◊\nlrm\t‎\nlsaquo\t‹\nlsquo\t‘\nlt\t<\nmacr\t¯\nmdash\t—\nmicro\tµ\nmiddot\t·\nminus\t−\nmu\tμ\nnabla\t∇\nnbsp\t \nndash\t–\nne\t≠\nni\t∋\nnot\t¬\nnotin\t∉\nnsub\t⊄\nntilde\tñ\nnu\tν\noacute\tó\nocirc\tô\noelig\tœ\nograve\tò\noline\t‾\nomega\tω\nomicron\tο\noplus\t⊕\nor\t∨\nordf\tª\nordm\tº\noslash\tø\notilde\tõ\notimes\t⊗\nouml\tö\npara\t¶\npart\t∂\npermil\t‰\nperp\t⊥\nphi\tφ\npi\tπ\npiv\tϖ\nplusmn\t±\npound\t£\nprime\t′\nprod\t∏\nprop\t∝\npsi\tψ\nquot\t"\nrArr\t⇒\nradic\t√\nrang\t⟩\nraquo\t»\nrarr\t→\nrceil\t⌉\nrdquo\t”\nreal\tℜ\nreg\t®\nrfloor\t⌋\nrho\tρ\nrlm\t‏\nrsaquo\t›\nrsquo\t’\nsbquo\t‚\nscaron\tš\nsdot\t⋅\nsect\t§\nshy\t­\nsigma\tσ\nsigmaf\tς\nsim\t∼\nspades\t♠\nsub\t⊂\nsube\t⊆\nsum\t∑\nsup\t⊃\nsup1\t¹\nsup2\t²\nsup3\t³\nsupe\t⊇\nszlig\tß\ntau\tτ\nthere4\t∴\ntheta\tθ\nthetasym\tϑ\nthinsp\t \nthorn\tþ\ntilde\t˜\ntimes\t×\ntrade\t™\nuArr\t⇑\nuacute\tú\nuarr\t↑\nucirc\tû\nugrave\tù\numl\t¨\nupsih\tϒ\nupsilon\tυ\nuuml\tü\nweierp\t℘\nxi\tξ\nyacute\tý\nyen\t¥\nyuml\tÿ\nzeta\tζ\nzwj\t‍\nzwnj\t‌'
/**
 * Every HTML5 named character reference CommonMark decodes.
 * One `name<tab>characters` per line. Generated by scripts/entities.ts; do not edit.
 */
export const ENTITY_TABLE =
  'AElig\tÆ\nAMP\t&\nAacute\tÁ\nAbreve\tĂ\nAcirc\tÂ\nAcy\tА\nAfr\t𝔄\nAgrave\tÀ\nAlpha\tΑ\nAmacr\tĀ\nAnd\t⩓\nAogon\tĄ\nAopf\t𝔸\nApplyFunction\t⁡\nAring\tÅ\nAscr\t𝒜\nAssign\t≔\nAtilde\tÃ\nAuml\tÄ\nBackslash\t∖\nBarv\t⫧\nBarwed\t⌆\nBcy\tБ\nBecause\t∵\nBernoullis\tℬ\nBeta\tΒ\nBfr\t𝔅\nBopf\t𝔹\nBreve\t˘\nBscr\tℬ\nBumpeq\t≎\nCHcy\tЧ\nCOPY\t©\nCacute\tĆ\nCap\t⋒\nCapitalDifferentialD\tⅅ\nCayleys\tℭ\nCcaron\tČ\nCcedil\tÇ\nCcirc\tĈ\nCconint\t∰\nCdot\tĊ\nCedilla\t¸\nCenterDot\t·\nCfr\tℭ\nChi\tΧ\nCircleDot\t⊙\nCircleMinus\t⊖\nCirclePlus\t⊕\nCircleTimes\t⊗\nClockwiseContourIntegral\t∲\nCloseCurlyDoubleQuote\t”\nCloseCurlyQuote\t’\nColon\t∷\nColone\t⩴\nCongruent\t≡\nConint\t∯\nContourIntegral\t∮\nCopf\tℂ\nCoproduct\t∐\nCounterClockwiseContourIntegral\t∳\nCross\t⨯\nCscr\t𝒞\nCup\t⋓\nCupCap\t≍\nDD\tⅅ\nDDotrahd\t⤑\nDJcy\tЂ\nDScy\tЅ\nDZcy\tЏ\nDagger\t‡\nDarr\t↡\nDashv\t⫤\nDcaron\tĎ\nDcy\tД\nDel\t∇\nDelta\tΔ\nDfr\t𝔇\nDiacriticalAcute\t´\nDiacriticalDot\t˙\nDiacriticalDoubleAcute\t˝\nDiacriticalGrave\t`\nDiacriticalTilde\t˜\nDiamond\t⋄\nDifferentialD\tⅆ\nDopf\t𝔻\nDot\t¨\nDotDot\t⃜\nDotEqual\t≐\nDoubleContourIntegral\t∯\nDoubleDot\t¨\nDoubleDownArrow\t⇓\nDoubleLeftArrow\t⇐\nDoubleLeftRightArrow\t⇔\nDoubleLeftTee\t⫤\nDoubleLongLeftArrow\t⟸\nDoubleLongLeftRightArrow\t⟺\nDoubleLongRightArrow\t⟹\nDoubleRightArrow\t⇒\nDoubleRightTee\t⊨\nDoubleUpArrow\t⇑\nDoubleUpDownArrow\t⇕\nDoubleVerticalBar\t∥\nDownArrow\t↓\nDownArrowBar\t⤓\nDownArrowUpArrow\t⇵\nDownBreve\t̑\nDownLeftRightVector\t⥐\nDownLeftTeeVector\t⥞\nDownLeftVector\t↽\nDownLeftVectorBar\t⥖\nDownRightTeeVector\t⥟\nDownRightVector\t⇁\nDownRightVectorBar\t⥗\nDownTee\t⊤\nDownTeeArrow\t↧\nDownarrow\t⇓\nDscr\t𝒟\nDstrok\tĐ\nENG\tŊ\nETH\tÐ\nEacute\tÉ\nEcaron\tĚ\nEcirc\tÊ\nEcy\tЭ\nEdot\tĖ\nEfr\t𝔈\nEgrave\tÈ\nElement\t∈\nEmacr\tĒ\nEmptySmallSquare\t◻\nEmptyVerySmallSquare\t▫\nEogon\tĘ\nEopf\t𝔼\nEpsilon\tΕ\nEqual\t⩵\nEqualTilde\t≂\nEquilibrium\t⇌\nEscr\tℰ\nEsim\t⩳\nEta\tΗ\nEuml\tË\nExists\t∃\nExponentialE\tⅇ\nFcy\tФ\nFfr\t𝔉\nFilledSmallSquare\t◼\nFilledVerySmallSquare\t▪\nFopf\t𝔽\nForAll\t∀\nFouriertrf\tℱ\nFscr\tℱ\nGJcy\tЃ\nGT\t>\nGamma\tΓ\nGammad\tϜ\nGbreve\tĞ\nGcedil\tĢ\nGcirc\tĜ\nGcy\tГ\nGdot\tĠ\nGfr\t𝔊\nGg\t⋙\nGopf\t𝔾\nGreaterEqual\t≥\nGreaterEqualLess\t⋛\nGreaterFullEqual\t≧\nGreaterGreater\t⪢\nGreaterLess\t≷\nGreaterSlantEqual\t⩾\nGreaterTilde\t≳\nGscr\t𝒢\nGt\t≫\nHARDcy\tЪ\nHacek\tˇ\nHat\t^\nHcirc\tĤ\nHfr\tℌ\nHilbertSpace\tℋ\nHopf\tℍ\nHorizontalLine\t─\nHscr\tℋ\nHstrok\tĦ\nHumpDownHump\t≎\nHumpEqual\t≏\nIEcy\tЕ\nIJlig\tĲ\nIOcy\tЁ\nIacute\tÍ\nIcirc\tÎ\nIcy\tИ\nIdot\tİ\nIfr\tℑ\nIgrave\tÌ\nIm\tℑ\nImacr\tĪ\nImaginaryI\tⅈ\nImplies\t⇒\nInt\t∬\nIntegral\t∫\nIntersection\t⋂\nInvisibleComma\t⁣\nInvisibleTimes\t⁢\nIogon\tĮ\nIopf\t𝕀\nIota\tΙ\nIscr\tℐ\nItilde\tĨ\nIukcy\tІ\nIuml\tÏ\nJcirc\tĴ\nJcy\tЙ\nJfr\t𝔍\nJopf\t𝕁\nJscr\t𝒥\nJsercy\tЈ\nJukcy\tЄ\nKHcy\tХ\nKJcy\tЌ\nKappa\tΚ\nKcedil\tĶ\nKcy\tК\nKfr\t𝔎\nKopf\t𝕂\nKscr\t𝒦\nLJcy\tЉ\nLT\t<\nLacute\tĹ\nLambda\tΛ\nLang\t⟪\nLaplacetrf\tℒ\nLarr\t↞\nLcaron\tĽ\nLcedil\tĻ\nLcy\tЛ\nLeftAngleBracket\t⟨\nLeftArrow\t←\nLeftArrowBar\t⇤\nLeftArrowRightArrow\t⇆\nLeftCeiling\t⌈\nLeftDoubleBracket\t⟦\nLeftDownTeeVector\t⥡\nLeftDownVector\t⇃\nLeftDownVectorBar\t⥙\nLeftFloor\t⌊\nLeftRightArrow\t↔\nLeftRightVector\t⥎\nLeftTee\t⊣\nLeftTeeArrow\t↤\nLeftTeeVector\t⥚\nLeftTriangle\t⊲\nLeftTriangleBar\t⧏\nLeftTriangleEqual\t⊴\nLeftUpDownVector\t⥑\nLeftUpTeeVector\t⥠\nLeftUpVector\t↿\nLeftUpVectorBar\t⥘\nLeftVector\t↼\nLeftVectorBar\t⥒\nLeftarrow\t⇐\nLeftrightarrow\t⇔\nLessEqualGreater\t⋚\nLessFullEqual\t≦\nLessGreater\t≶\nLessLess\t⪡\nLessSlantEqual\t⩽\nLessTilde\t≲\nLfr\t𝔏\nLl\t⋘\nLleftarrow\t⇚\nLmidot\tĿ\nLongLeftArrow\t⟵\nLongLeftRightArrow\t⟷\nLongRightArrow\t⟶\nLongleftarrow\t⟸\nLongleftrightarrow\t⟺\nLongrightarrow\t⟹\nLopf\t𝕃\nLowerLeftArrow\t↙\nLowerRightArrow\t↘\nLscr\tℒ\nLsh\t↰\nLstrok\tŁ\nLt\t≪\nMap\t⤅\nMcy\tМ\nMediumSpace\t \nMellintrf\tℳ\nMfr\t𝔐\nMinusPlus\t∓\nMopf\t𝕄\nMscr\tℳ\nMu\tΜ\nNJcy\tЊ\nNacute\tŃ\nNcaron\tŇ\nNcedil\tŅ\nNcy\tН\nNegativeMediumSpace\t​\nNegativeThickSpace\t​\nNegativeThinSpace\t​\nNegativeVeryThinSpace\t​\nNestedGreaterGreater\t≫\nNestedLessLess\t≪\nNewLine\t\n\nNfr\t𝔑\nNoBreak\t⁠\nNonBreakingSpace\t \nNopf\tℕ\nNot\t⫬\nNotCongruent\t≢\nNotCupCap\t≭\nNotDoubleVerticalBar\t∦\nNotElement\t∉\nNotEqual\t≠\nNotEqualTilde\t≂̸\nNotExists\t∄\nNotGreater\t≯\nNotGreaterEqual\t≱\nNotGreaterFullEqual\t≧̸\nNotGreaterGreater\t≫̸\nNotGreaterLess\t≹\nNotGreaterSlantEqual\t⩾̸\nNotGreaterTilde\t≵\nNotHumpDownHump\t≎̸\nNotHumpEqual\t≏̸\nNotLeftTriangle\t⋪\nNotLeftTriangleBar\t⧏̸\nNotLeftTriangleEqual\t⋬\nNotLess\t≮\nNotLessEqual\t≰\nNotLessGreater\t≸\nNotLessLess\t≪̸\nNotLessSlantEqual\t⩽̸\nNotLessTilde\t≴\nNotNestedGreaterGreater\t⪢̸\nNotNestedLessLess\t⪡̸\nNotPrecedes\t⊀\nNotPrecedesEqual\t⪯̸\nNotPrecedesSlantEqual\t⋠\nNotReverseElement\t∌\nNotRightTriangle\t⋫\nNotRightTriangleBar\t⧐̸\nNotRightTriangleEqual\t⋭\nNotSquareSubset\t⊏̸\nNotSquareSubsetEqual\t⋢\nNotSquareSuperset\t⊐̸\nNotSquareSupersetEqual\t⋣\nNotSubset\t⊂⃒\nNotSubsetEqual\t⊈\nNotSucceeds\t⊁\nNotSucceedsEqual\t⪰̸\nNotSucceedsSlantEqual\t⋡\nNotSucceedsTilde\t≿̸\nNotSuperset\t⊃⃒\nNotSupersetEqual\t⊉\nNotTilde\t≁\nNotTildeEqual\t≄\nNotTildeFullEqual\t≇\nNotTildeTilde\t≉\nNotVerticalBar\t∤\nNscr\t𝒩\nNtilde\tÑ\nNu\tΝ\nOElig\tŒ\nOacute\tÓ\nOcirc\tÔ\nOcy\tО\nOdblac\tŐ\nOfr\t𝔒\nOgrave\tÒ\nOmacr\tŌ\nOmega\tΩ\nOmicron\tΟ\nOopf\t𝕆\nOpenCurlyDoubleQuote\t“\nOpenCurlyQuote\t‘\nOr\t⩔\nOscr\t𝒪\nOslash\tØ\nOtilde\tÕ\nOtimes\t⨷\nOuml\tÖ\nOverBar\t‾\nOverBrace\t⏞\nOverBracket\t⎴\nOverParenthesis\t⏜\nPartialD\t∂\nPcy\tП\nPfr\t𝔓\nPhi\tΦ\nPi\tΠ\nPlusMinus\t±\nPoincareplane\tℌ\nPopf\tℙ\nPr\t⪻\nPrecedes\t≺\nPrecedesEqual\t⪯\nPrecedesSlantEqual\t≼\nPrecedesTilde\t≾\nPrime\t″\nProduct\t∏\nProportion\t∷\nProportional\t∝\nPscr\t𝒫\nPsi\tΨ\nQUOT\t"\nQfr\t𝔔\nQopf\tℚ\nQscr\t𝒬\nRBarr\t⤐\nREG\t®\nRacute\tŔ\nRang\t⟫\nRarr\t↠\nRarrtl\t⤖\nRcaron\tŘ\nRcedil\tŖ\nRcy\tР\nRe\tℜ\nReverseElement\t∋\nReverseEquilibrium\t⇋\nReverseUpEquilibrium\t⥯\nRfr\tℜ\nRho\tΡ\nRightAngleBracket\t⟩\nRightArrow\t→\nRightArrowBar\t⇥\nRightArrowLeftArrow\t⇄\nRightCeiling\t⌉\nRightDoubleBracket\t⟧\nRightDownTeeVector\t⥝\nRightDownVector\t⇂\nRightDownVectorBar\t⥕\nRightFloor\t⌋\nRightTee\t⊢\nRightTeeArrow\t↦\nRightTeeVector\t⥛\nRightTriangle\t⊳\nRightTriangleBar\t⧐\nRightTriangleEqual\t⊵\nRightUpDownVector\t⥏\nRightUpTeeVector\t⥜\nRightUpVector\t↾\nRightUpVectorBar\t⥔\nRightVector\t⇀\nRightVectorBar\t⥓\nRightarrow\t⇒\nRopf\tℝ\nRoundImplies\t⥰\nRrightarrow\t⇛\nRscr\tℛ\nRsh\t↱\nRuleDelayed\t⧴\nSHCHcy\tЩ\nSHcy\tШ\nSOFTcy\tЬ\nSacute\tŚ\nSc\t⪼\nScaron\tŠ\nScedil\tŞ\nScirc\tŜ\nScy\tС\nSfr\t𝔖\nShortDownArrow\t↓\nShortLeftArrow\t←\nShortRightArrow\t→\nShortUpArrow\t↑\nSigma\tΣ\nSmallCircle\t∘\nSopf\t𝕊\nSqrt\t√\nSquare\t□\nSquareIntersection\t⊓\nSquareSubset\t⊏\nSquareSubsetEqual\t⊑\nSquareSuperset\t⊐\nSquareSupersetEqual\t⊒\nSquareUnion\t⊔\nSscr\t𝒮\nStar\t⋆\nSub\t⋐\nSubset\t⋐\nSubsetEqual\t⊆\nSucceeds\t≻\nSucceedsEqual\t⪰\nSucceedsSlantEqual\t≽\nSucceedsTilde\t≿\nSuchThat\t∋\nSum\t∑\nSup\t⋑\nSuperset\t⊃\nSupersetEqual\t⊇\nSupset\t⋑\nTHORN\tÞ\nTRADE\t™\nTSHcy\tЋ\nTScy\tЦ\nTab\t\t\nTau\tΤ\nTcaron\tŤ\nTcedil\tŢ\nTcy\tТ\nTfr\t𝔗\nTherefore\t∴\nTheta\tΘ\nThickSpace\t  \nThinSpace\t \nTilde\t∼\nTildeEqual\t≃\nTildeFullEqual\t≅\nTildeTilde\t≈\nTopf\t𝕋\nTripleDot\t⃛\nTscr\t𝒯\nTstrok\tŦ\nUacute\tÚ\nUarr\t↟\nUarrocir\t⥉\nUbrcy\tЎ\nUbreve\tŬ\nUcirc\tÛ\nUcy\tУ\nUdblac\tŰ\nUfr\t𝔘\nUgrave\tÙ\nUmacr\tŪ\nUnderBar\t_\nUnderBrace\t⏟\nUnderBracket\t⎵\nUnderParenthesis\t⏝\nUnion\t⋃\nUnionPlus\t⊎\nUogon\tŲ\nUopf\t𝕌\nUpArrow\t↑\nUpArrowBar\t⤒\nUpArrowDownArrow\t⇅\nUpDownArrow\t↕\nUpEquilibrium\t⥮\nUpTee\t⊥\nUpTeeArrow\t↥\nUparrow\t⇑\nUpdownarrow\t⇕\nUpperLeftArrow\t↖\nUpperRightArrow\t↗\nUpsi\tϒ\nUpsilon\tΥ\nUring\tŮ\nUscr\t𝒰\nUtilde\tŨ\nUuml\tÜ\nVDash\t⊫\nVbar\t⫫\nVcy\tВ\nVdash\t⊩\nVdashl\t⫦\nVee\t⋁\nVerbar\t‖\nVert\t‖\nVerticalBar\t∣\nVerticalLine\t|\nVerticalSeparator\t❘\nVerticalTilde\t≀\nVeryThinSpace\t \nVfr\t𝔙\nVopf\t𝕍\nVscr\t𝒱\nVvdash\t⊪\nWcirc\tŴ\nWedge\t⋀\nWfr\t𝔚\nWopf\t𝕎\nWscr\t𝒲\nXfr\t𝔛\nXi\tΞ\nXopf\t𝕏\nXscr\t𝒳\nYAcy\tЯ\nYIcy\tЇ\nYUcy\tЮ\nYacute\tÝ\nYcirc\tŶ\nYcy\tЫ\nYfr\t𝔜\nYopf\t𝕐\nYscr\t𝒴\nYuml\tŸ\nZHcy\tЖ\nZacute\tŹ\nZcaron\tŽ\nZcy\tЗ\nZdot\tŻ\nZeroWidthSpace\t​\nZeta\tΖ\nZfr\tℨ\nZopf\tℤ\nZscr\t𝒵\naacute\tá\nabreve\tă\nac\t∾\nacE\t∾̳\nacd\t∿\nacirc\tâ\nacute\t´\nacy\tа\naelig\tæ\naf\t⁡\nafr\t𝔞\nagrave\tà\nalefsym\tℵ\naleph\tℵ\nalpha\tα\namacr\tā\namalg\t⨿\namp\t&\nand\t∧\nandand\t⩕\nandd\t⩜\nandslope\t⩘\nandv\t⩚\nang\t∠\nange\t⦤\nangle\t∠\nangmsd\t∡\nangmsdaa\t⦨\nangmsdab\t⦩\nangmsdac\t⦪\nangmsdad\t⦫\nangmsdae\t⦬\nangmsdaf\t⦭\nangmsdag\t⦮\nangmsdah\t⦯\nangrt\t∟\nangrtvb\t⊾\nangrtvbd\t⦝\nangsph\t∢\nangst\tÅ\nangzarr\t⍼\naogon\tą\naopf\t𝕒\nap\t≈\napE\t⩰\napacir\t⩯\nape\t≊\napid\t≋\napos\t\'\napprox\t≈\napproxeq\t≊\naring\tå\nascr\t𝒶\nast\t*\nasymp\t≈\nasympeq\t≍\natilde\tã\nauml\tä\nawconint\t∳\nawint\t⨑\nbNot\t⫭\nbackcong\t≌\nbackepsilon\t϶\nbackprime\t‵\nbacksim\t∽\nbacksimeq\t⋍\nbarvee\t⊽\nbarwed\t⌅\nbarwedge\t⌅\nbbrk\t⎵\nbbrktbrk\t⎶\nbcong\t≌\nbcy\tб\nbdquo\t„\nbecaus\t∵\nbecause\t∵\nbemptyv\t⦰\nbepsi\t϶\nbernou\tℬ\nbeta\tβ\nbeth\tℶ\nbetween\t≬\nbfr\t𝔟\nbigcap\t⋂\nbigcirc\t◯\nbigcup\t⋃\nbigodot\t⨀\nbigoplus\t⨁\nbigotimes\t⨂\nbigsqcup\t⨆\nbigstar\t★\nbigtriangledown\t▽\nbigtriangleup\t△\nbiguplus\t⨄\nbigvee\t⋁\nbigwedge\t⋀\nbkarow\t⤍\nblacklozenge\t⧫\nblacksquare\t▪\nblacktriangle\t▴\nblacktriangledown\t▾\nblacktriangleleft\t◂\nblacktriangleright\t▸\nblank\t␣\nblk12\t▒\nblk14\t░\nblk34\t▓\nblock\t█\nbne\t=⃥\nbnequiv\t≡⃥\nbnot\t⌐\nbopf\t𝕓\nbot\t⊥\nbottom\t⊥\nbowtie\t⋈\nboxDL\t╗\nboxDR\t╔\nboxDl\t╖\nboxDr\t╓\nboxH\t═\nboxHD\t╦\nboxHU\t╩\nboxHd\t╤\nboxHu\t╧\nboxUL\t╝\nboxUR\t╚\nboxUl\t╜\nboxUr\t╙\nboxV\t║\nboxVH\t╬\nboxVL\t╣\nboxVR\t╠\nboxVh\t╫\nboxVl\t╢\nboxVr\t╟\nboxbox\t⧉\nboxdL\t╕\nboxdR\t╒\nboxdl\t┐\nboxdr\t┌\nboxh\t─\nboxhD\t╥\nboxhU\t╨\nboxhd\t┬\nboxhu\t┴\nboxminus\t⊟\nboxplus\t⊞\nboxtimes\t⊠\nboxuL\t╛\nboxuR\t╘\nboxul\t┘\nboxur\t└\nboxv\t│\nboxvH\t╪\nboxvL\t╡\nboxvR\t╞\nboxvh\t┼\nboxvl\t┤\nboxvr\t├\nbprime\t‵\nbreve\t˘\nbrvbar\t¦\nbscr\t𝒷\nbsemi\t⁏\nbsim\t∽\nbsime\t⋍\nbsol\t\\\nbsolb\t⧅\nbsolhsub\t⟈\nbull\t•\nbullet\t•\nbump\t≎\nbumpE\t⪮\nbumpe\t≏\nbumpeq\t≏\ncacute\tć\ncap\t∩\ncapand\t⩄\ncapbrcup\t⩉\ncapcap\t⩋\ncapcup\t⩇\ncapdot\t⩀\ncaps\t∩︀\ncaret\t⁁\ncaron\tˇ\nccaps\t⩍\nccaron\tč\nccedil\tç\nccirc\tĉ\nccups\t⩌\nccupssm\t⩐\ncdot\tċ\ncedil\t¸\ncemptyv\t⦲\ncent\t¢\ncenterdot\t·\ncfr\t𝔠\nchcy\tч\ncheck\t✓\ncheckmark\t✓\nchi\tχ\ncir\t○\ncirE\t⧃\ncirc\tˆ\ncirceq\t≗\ncirclearrowleft\t↺\ncirclearrowright\t↻\ncircledR\t®\ncircledS\tⓈ\ncircledast\t⊛\ncircledcirc\t⊚\ncircleddash\t⊝\ncire\t≗\ncirfnint\t⨐\ncirmid\t⫯\ncirscir\t⧂\nclubs\t♣\nclubsuit\t♣\ncolon\t:\ncolone\t≔\ncoloneq\t≔\ncomma\t,\ncommat\t@\ncomp\t∁\ncompfn\t∘\ncomplement\t∁\ncomplexes\tℂ\ncong\t≅\ncongdot\t⩭\nconint\t∮\ncopf\t𝕔\ncoprod\t∐\ncopy\t©\ncopysr\t℗\ncrarr\t↵\ncross\t✗\ncscr\t𝒸\ncsub\t⫏\ncsube\t⫑\ncsup\t⫐\ncsupe\t⫒\nctdot\t⋯\ncudarrl\t⤸\ncudarrr\t⤵\ncuepr\t⋞\ncuesc\t⋟\ncularr\t↶\ncularrp\t⤽\ncup\t∪\ncupbrcap\t⩈\ncupcap\t⩆\ncupcup\t⩊\ncupdot\t⊍\ncupor\t⩅\ncups\t∪︀\ncurarr\t↷\ncurarrm\t⤼\ncurlyeqprec\t⋞\ncurlyeqsucc\t⋟\ncurlyvee\t⋎\ncurlywedge\t⋏\ncurren\t¤\ncurvearrowleft\t↶\ncurvearrowright\t↷\ncuvee\t⋎\ncuwed\t⋏\ncwconint\t∲\ncwint\t∱\ncylcty\t⌭\ndArr\t⇓\ndHar\t⥥\ndagger\t†\ndaleth\tℸ\ndarr\t↓\ndash\t‐\ndashv\t⊣\ndbkarow\t⤏\ndblac\t˝\ndcaron\tď\ndcy\tд\ndd\tⅆ\nddagger\t‡\nddarr\t⇊\nddotseq\t⩷\ndeg\t°\ndelta\tδ\ndemptyv\t⦱\ndfisht\t⥿\ndfr\t𝔡\ndharl\t⇃\ndharr\t⇂\ndiam\t⋄\ndiamond\t⋄\ndiamondsuit\t♦\ndiams\t♦\ndie\t¨\ndigamma\tϝ\ndisin\t⋲\ndiv\t÷\ndivide\t÷\ndivideontimes\t⋇\ndivonx\t⋇\ndjcy\tђ\ndlcorn\t⌞\ndlcrop\t⌍\ndollar\t$\ndopf\t𝕕\ndot\t˙\ndoteq\t≐\ndoteqdot\t≑\ndotminus\t∸\ndotplus\t∔\ndotsquare\t⊡\ndoublebarwedge\t⌆\ndownarrow\t↓\ndowndownarrows\t⇊\ndownharpoonleft\t⇃\ndownharpoonright\t⇂\ndrbkarow\t⤐\ndrcorn\t⌟\ndrcrop\t⌌\ndscr\t𝒹\ndscy\tѕ\ndsol\t⧶\ndstrok\tđ\ndtdot\t⋱\ndtri\t▿\ndtrif\t▾\nduarr\t⇵\nduhar\t⥯\ndwangle\t⦦\ndzcy\tџ\ndzigrarr\t⟿\neDDot\t⩷\neDot\t≑\neacute\té\neaster\t⩮\necaron\tě\necir\t≖\necirc\tê\necolon\t≕\necy\tэ\nedot\tė\nee\tⅇ\nefDot\t≒\nefr\t𝔢\neg\t⪚\negrave\tè\negs\t⪖\negsdot\t⪘\nel\t⪙\nelinters\t⏧\nell\tℓ\nels\t⪕\nelsdot\t⪗\nemacr\tē\nempty\t∅\nemptyset\t∅\nemptyv\t∅\nemsp\t \nemsp13\t \nemsp14\t \neng\tŋ\nensp\t \neogon\tę\neopf\t𝕖\nepar\t⋕\neparsl\t⧣\neplus\t⩱\nepsi\tε\nepsilon\tε\nepsiv\tϵ\neqcirc\t≖\neqcolon\t≕\neqsim\t≂\neqslantgtr\t⪖\neqslantless\t⪕\nequals\t=\nequest\t≟\nequiv\t≡\nequivDD\t⩸\neqvparsl\t⧥\nerDot\t≓\nerarr\t⥱\nescr\tℯ\nesdot\t≐\nesim\t≂\neta\tη\neth\tð\neuml\të\neuro\t€\nexcl\t!\nexist\t∃\nexpectation\tℰ\nexponentiale\tⅇ\nfallingdotseq\t≒\nfcy\tф\nfemale\t♀\nffilig\tﬃ\nfflig\tﬀ\nffllig\tﬄ\nffr\t𝔣\nfilig\tﬁ\nfjlig\tfj\nflat\t♭\nfllig\tﬂ\nfltns\t▱\nfnof\tƒ\nfopf\t𝕗\nforall\t∀\nfork\t⋔\nforkv\t⫙\nfpartint\t⨍\nfrac12\t½\nfrac13\t⅓\nfrac14\t¼\nfrac15\t⅕\nfrac16\t⅙\nfrac18\t⅛\nfrac23\t⅔\nfrac25\t⅖\nfrac34\t¾\nfrac35\t⅗\nfrac38\t⅜\nfrac45\t⅘\nfrac56\t⅚\nfrac58\t⅝\nfrac78\t⅞\nfrasl\t⁄\nfrown\t⌢\nfscr\t𝒻\ngE\t≧\ngEl\t⪌\ngacute\tǵ\ngamma\tγ\ngammad\tϝ\ngap\t⪆\ngbreve\tğ\ngcirc\tĝ\ngcy\tг\ngdot\tġ\nge\t≥\ngel\t⋛\ngeq\t≥\ngeqq\t≧\ngeqslant\t⩾\nges\t⩾\ngescc\t⪩\ngesdot\t⪀\ngesdoto\t⪂\ngesdotol\t⪄\ngesl\t⋛︀\ngesles\t⪔\ngfr\t𝔤\ngg\t≫\nggg\t⋙\ngimel\tℷ\ngjcy\tѓ\ngl\t≷\nglE\t⪒\ngla\t⪥\nglj\t⪤\ngnE\t≩\ngnap\t⪊\ngnapprox\t⪊\ngne\t⪈\ngneq\t⪈\ngneqq\t≩\ngnsim\t⋧\ngopf\t𝕘\ngrave\t`\ngscr\tℊ\ngsim\t≳\ngsime\t⪎\ngsiml\t⪐\ngt\t>\ngtcc\t⪧\ngtcir\t⩺\ngtdot\t⋗\ngtlPar\t⦕\ngtquest\t⩼\ngtrapprox\t⪆\ngtrarr\t⥸\ngtrdot\t⋗\ngtreqless\t⋛\ngtreqqless\t⪌\ngtrless\t≷\ngtrsim\t≳\ngvertneqq\t≩︀\ngvnE\t≩︀\nhArr\t⇔\nhairsp\t \nhalf\t½\nhamilt\tℋ\nhardcy\tъ\nharr\t↔\nharrcir\t⥈\nharrw\t↭\nhbar\tℏ\nhcirc\tĥ\nhearts\t♥\nheartsuit\t♥\nhellip\t…\nhercon\t⊹\nhfr\t𝔥\nhksearow\t⤥\nhkswarow\t⤦\nhoarr\t⇿\nhomtht\t∻\nhookleftarrow\t↩\nhookrightarrow\t↪\nhopf\t𝕙\nhorbar\t―\nhscr\t𝒽\nhslash\tℏ\nhstrok\tħ\nhybull\t⁃\nhyphen\t‐\niacute\tí\nic\t⁣\nicirc\tî\nicy\tи\niecy\tе\niexcl\t¡\niff\t⇔\nifr\t𝔦\nigrave\tì\nii\tⅈ\niiiint\t⨌\niiint\t∭\niinfin\t⧜\niiota\t℩\nijlig\tĳ\nimacr\tī\nimage\tℑ\nimagline\tℐ\nimagpart\tℑ\nimath\tı\nimof\t⊷\nimped\tƵ\nin\t∈\nincare\t℅\ninfin\t∞\ninfintie\t⧝\ninodot\tı\nint\t∫\nintcal\t⊺\nintegers\tℤ\nintercal\t⊺\nintlarhk\t⨗\nintprod\t⨼\niocy\tё\niogon\tį\niopf\t𝕚\niota\tι\niprod\t⨼\niquest\t¿\niscr\t𝒾\nisin\t∈\nisinE\t⋹\nisindot\t⋵\nisins\t⋴\nisinsv\t⋳\nisinv\t∈\nit\t⁢\nitilde\tĩ\niukcy\tі\niuml\tï\njcirc\tĵ\njcy\tй\njfr\t𝔧\njmath\tȷ\njopf\t𝕛\njscr\t𝒿\njsercy\tј\njukcy\tє\nkappa\tκ\nkappav\tϰ\nkcedil\tķ\nkcy\tк\nkfr\t𝔨\nkgreen\tĸ\nkhcy\tх\nkjcy\tќ\nkopf\t𝕜\nkscr\t𝓀\nlAarr\t⇚\nlArr\t⇐\nlAtail\t⤛\nlBarr\t⤎\nlE\t≦\nlEg\t⪋\nlHar\t⥢\nlacute\tĺ\nlaemptyv\t⦴\nlagran\tℒ\nlambda\tλ\nlang\t⟨\nlangd\t⦑\nlangle\t⟨\nlap\t⪅\nlaquo\t«\nlarr\t←\nlarrb\t⇤\nlarrbfs\t⤟\nlarrfs\t⤝\nlarrhk\t↩\nlarrlp\t↫\nlarrpl\t⤹\nlarrsim\t⥳\nlarrtl\t↢\nlat\t⪫\nlatail\t⤙\nlate\t⪭\nlates\t⪭︀\nlbarr\t⤌\nlbbrk\t❲\nlbrace\t{\nlbrack\t[\nlbrke\t⦋\nlbrksld\t⦏\nlbrkslu\t⦍\nlcaron\tľ\nlcedil\tļ\nlceil\t⌈\nlcub\t{\nlcy\tл\nldca\t⤶\nldquo\t“\nldquor\t„\nldrdhar\t⥧\nldrushar\t⥋\nldsh\t↲\nle\t≤\nleftarrow\t←\nleftarrowtail\t↢\nleftharpoondown\t↽\nleftharpoonup\t↼\nleftleftarrows\t⇇\nleftrightarrow\t↔\nleftrightarrows\t⇆\nleftrightharpoons\t⇋\nleftrightsquigarrow\t↭\nleftthreetimes\t⋋\nleg\t⋚\nleq\t≤\nleqq\t≦\nleqslant\t⩽\nles\t⩽\nlescc\t⪨\nlesdot\t⩿\nlesdoto\t⪁\nlesdotor\t⪃\nlesg\t⋚︀\nlesges\t⪓\nlessapprox\t⪅\nlessdot\t⋖\nlesseqgtr\t⋚\nlesseqqgtr\t⪋\nlessgtr\t≶\nlesssim\t≲\nlfisht\t⥼\nlfloor\t⌊\nlfr\t𝔩\nlg\t≶\nlgE\t⪑\nlhard\t↽\nlharu\t↼\nlharul\t⥪\nlhblk\t▄\nljcy\tљ\nll\t≪\nllarr\t⇇\nllcorner\t⌞\nllhard\t⥫\nlltri\t◺\nlmidot\tŀ\nlmoust\t⎰\nlmoustache\t⎰\nlnE\t≨\nlnap\t⪉\nlnapprox\t⪉\nlne\t⪇\nlneq\t⪇\nlneqq\t≨\nlnsim\t⋦\nloang\t⟬\nloarr\t⇽\nlobrk\t⟦\nlongleftarrow\t⟵\nlongleftrightarrow\t⟷\nlongmapsto\t⟼\nlongrightarrow\t⟶\nlooparrowleft\t↫\nlooparrowright\t↬\nlopar\t⦅\nlopf\t𝕝\nloplus\t⨭\nlotimes\t⨴\nlowast\t∗\nlowbar\t_\nloz\t◊\nlozenge\t◊\nlozf\t⧫\nlpar\t(\nlparlt\t⦓\nlrarr\t⇆\nlrcorner\t⌟\nlrhar\t⇋\nlrhard\t⥭\nlrm\t‎\nlrtri\t⊿\nlsaquo\t‹\nlscr\t𝓁\nlsh\t↰\nlsim\t≲\nlsime\t⪍\nlsimg\t⪏\nlsqb\t[\nlsquo\t‘\nlsquor\t‚\nlstrok\tł\nlt\t<\nltcc\t⪦\nltcir\t⩹\nltdot\t⋖\nlthree\t⋋\nltimes\t⋉\nltlarr\t⥶\nltquest\t⩻\nltrPar\t⦖\nltri\t◃\nltrie\t⊴\nltrif\t◂\nlurdshar\t⥊\nluruhar\t⥦\nlvertneqq\t≨︀\nlvnE\t≨︀\nmDDot\t∺\nmacr\t¯\nmale\t♂\nmalt\t✠\nmaltese\t✠\nmap\t↦\nmapsto\t↦\nmapstodown\t↧\nmapstoleft\t↤\nmapstoup\t↥\nmarker\t▮\nmcomma\t⨩\nmcy\tм\nmdash\t—\nmeasuredangle\t∡\nmfr\t𝔪\nmho\t℧\nmicro\tµ\nmid\t∣\nmidast\t*\nmidcir\t⫰\nmiddot\t·\nminus\t−\nminusb\t⊟\nminusd\t∸\nminusdu\t⨪\nmlcp\t⫛\nmldr\t…\nmnplus\t∓\nmodels\t⊧\nmopf\t𝕞\nmp\t∓\nmscr\t𝓂\nmstpos\t∾\nmu\tμ\nmultimap\t⊸\nmumap\t⊸\nnGg\t⋙̸\nnGt\t≫⃒\nnGtv\t≫̸\nnLeftarrow\t⇍\nnLeftrightarrow\t⇎\nnLl\t⋘̸\nnLt\t≪⃒\nnLtv\t≪̸\nnRightarrow\t⇏\nnVDash\t⊯\nnVdash\t⊮\nnabla\t∇\nnacute\tń\nnang\t∠⃒\nnap\t≉\nnapE\t⩰̸\nnapid\t≋̸\nnapos\tŉ\nnapprox\t≉\nnatur\t♮\nnatural\t♮\nnaturals\tℕ\nnbsp\t \nnbump\t≎̸\nnbumpe\t≏̸\nncap\t⩃\nncaron\tň\nncedil\tņ\nncong\t≇\nncongdot\t⩭̸\nncup\t⩂\nncy\tн\nndash\t–\nne\t≠\nneArr\t⇗\nnearhk\t⤤\nnearr\t↗\nnearrow\t↗\nnedot\t≐̸\nnequiv\t≢\nnesear\t⤨\nnesim\t≂̸\nnexist\t∄\nnexists\t∄\nnfr\t𝔫\nngE\t≧̸\nnge\t≱\nngeq\t≱\nngeqq\t≧̸\nngeqslant\t⩾̸\nnges\t⩾̸\nngsim\t≵\nngt\t≯\nngtr\t≯\nnhArr\t⇎\nnharr\t↮\nnhpar\t⫲\nni\t∋\nnis\t⋼\nnisd\t⋺\nniv\t∋\nnjcy\tњ\nnlArr\t⇍\nnlE\t≦̸\nnlarr\t↚\nnldr\t‥\nnle\t≰\nnleftarrow\t↚\nnleftrightarrow\t↮\nnleq\t≰\nnleqq\t≦̸\nnleqslant\t⩽̸\nnles\t⩽̸\nnless\t≮\nnlsim\t≴\nnlt\t≮\nnltri\t⋪\nnltrie\t⋬\nnmid\t∤\nnopf\t𝕟\nnot\t¬\nnotin\t∉\nnotinE\t⋹̸\nnotindot\t⋵̸\nnotinva\t∉\nnotinvb\t⋷\nnotinvc\t⋶\nnotni\t∌\nnotniva\t∌\nnotnivb\t⋾\nnotnivc\t⋽\nnpar\t∦\nnparallel\t∦\nnparsl\t⫽⃥\nnpart\t∂̸\nnpolint\t⨔\nnpr\t⊀\nnprcue\t⋠\nnpre\t⪯̸\nnprec\t⊀\nnpreceq\t⪯̸\nnrArr\t⇏\nnrarr\t↛\nnrarrc\t⤳̸\nnrarrw\t↝̸\nnrightarrow\t↛\nnrtri\t⋫\nnrtrie\t⋭\nnsc\t⊁\nnsccue\t⋡\nnsce\t⪰̸\nnscr\t𝓃\nnshortmid\t∤\nnshortparallel\t∦\nnsim\t≁\nnsime\t≄\nnsimeq\t≄\nnsmid\t∤\nnspar\t∦\nnsqsube\t⋢\nnsqsupe\t⋣\nnsub\t⊄\nnsubE\t⫅̸\nnsube\t⊈\nnsubset\t⊂⃒\nnsubseteq\t⊈\nnsubseteqq\t⫅̸\nnsucc\t⊁\nnsucceq\t⪰̸\nnsup\t⊅\nnsupE\t⫆̸\nnsupe\t⊉\nnsupset\t⊃⃒\nnsupseteq\t⊉\nnsupseteqq\t⫆̸\nntgl\t≹\nntilde\tñ\nntlg\t≸\nntriangleleft\t⋪\nntrianglelefteq\t⋬\nntriangleright\t⋫\nntrianglerighteq\t⋭\nnu\tν\nnum\t#\nnumero\t№\nnumsp\t \nnvDash\t⊭\nnvHarr\t⤄\nnvap\t≍⃒\nnvdash\t⊬\nnvge\t≥⃒\nnvgt\t>⃒\nnvinfin\t⧞\nnvlArr\t⤂\nnvle\t≤⃒\nnvlt\t<⃒\nnvltrie\t⊴⃒\nnvrArr\t⤃\nnvrtrie\t⊵⃒\nnvsim\t∼⃒\nnwArr\t⇖\nnwarhk\t⤣\nnwarr\t↖\nnwarrow\t↖\nnwnear\t⤧\noS\tⓈ\noacute\tó\noast\t⊛\nocir\t⊚\nocirc\tô\nocy\tо\nodash\t⊝\nodblac\tő\nodiv\t⨸\nodot\t⊙\nodsold\t⦼\noelig\tœ\nofcir\t⦿\nofr\t𝔬\nogon\t˛\nograve\tò\nogt\t⧁\nohbar\t⦵\nohm\tΩ\noint\t∮\nolarr\t↺\nolcir\t⦾\nolcross\t⦻\noline\t‾\nolt\t⧀\nomacr\tō\nomega\tω\nomicron\tο\nomid\t⦶\nominus\t⊖\noopf\t𝕠\nopar\t⦷\noperp\t⦹\noplus\t⊕\nor\t∨\norarr\t↻\nord\t⩝\norder\tℴ\norderof\tℴ\nordf\tª\nordm\tº\norigof\t⊶\noror\t⩖\norslope\t⩗\norv\t⩛\noscr\tℴ\noslash\tø\nosol\t⊘\notilde\tõ\notimes\t⊗\notimesas\t⨶\nouml\tö\novbar\t⌽\npar\t∥\npara\t¶\nparallel\t∥\nparsim\t⫳\nparsl\t⫽\npart\t∂\npcy\tп\npercnt\t%\nperiod\t.\npermil\t‰\nperp\t⊥\npertenk\t‱\npfr\t𝔭\nphi\tφ\nphiv\tϕ\nphmmat\tℳ\nphone\t☎\npi\tπ\npitchfork\t⋔\npiv\tϖ\nplanck\tℏ\nplanckh\tℎ\nplankv\tℏ\nplus\t+\nplusacir\t⨣\nplusb\t⊞\npluscir\t⨢\nplusdo\t∔\nplusdu\t⨥\npluse\t⩲\nplusmn\t±\nplussim\t⨦\nplustwo\t⨧\npm\t±\npointint\t⨕\npopf\t𝕡\npound\t£\npr\t≺\nprE\t⪳\nprap\t⪷\nprcue\t≼\npre\t⪯\nprec\t≺\nprecapprox\t⪷\npreccurlyeq\t≼\npreceq\t⪯\nprecnapprox\t⪹\nprecneqq\t⪵\nprecnsim\t⋨\nprecsim\t≾\nprime\t′\nprimes\tℙ\nprnE\t⪵\nprnap\t⪹\nprnsim\t⋨\nprod\t∏\nprofalar\t⌮\nprofline\t⌒\nprofsurf\t⌓\nprop\t∝\npropto\t∝\nprsim\t≾\nprurel\t⊰\npscr\t𝓅\npsi\tψ\npuncsp\t \nqfr\t𝔮\nqint\t⨌\nqopf\t𝕢\nqprime\t⁗\nqscr\t𝓆\nquaternions\tℍ\nquatint\t⨖\nquest\t?\nquesteq\t≟\nquot\t"\nrAarr\t⇛\nrArr\t⇒\nrAtail\t⤜\nrBarr\t⤏\nrHar\t⥤\nrace\t∽̱\nracute\tŕ\nradic\t√\nraemptyv\t⦳\nrang\t⟩\nrangd\t⦒\nrange\t⦥\nrangle\t⟩\nraquo\t»\nrarr\t→\nrarrap\t⥵\nrarrb\t⇥\nrarrbfs\t⤠\nrarrc\t⤳\nrarrfs\t⤞\nrarrhk\t↪\nrarrlp\t↬\nrarrpl\t⥅\nrarrsim\t⥴\nrarrtl\t↣\nrarrw\t↝\nratail\t⤚\nratio\t∶\nrationals\tℚ\nrbarr\t⤍\nrbbrk\t❳\nrbrace\t}\nrbrack\t]\nrbrke\t⦌\nrbrksld\t⦎\nrbrkslu\t⦐\nrcaron\tř\nrcedil\tŗ\nrceil\t⌉\nrcub\t}\nrcy\tр\nrdca\t⤷\nrdldhar\t⥩\nrdquo\t”\nrdquor\t”\nrdsh\t↳\nreal\tℜ\nrealine\tℛ\nrealpart\tℜ\nreals\tℝ\nrect\t▭\nreg\t®\nrfisht\t⥽\nrfloor\t⌋\nrfr\t𝔯\nrhard\t⇁\nrharu\t⇀\nrharul\t⥬\nrho\tρ\nrhov\tϱ\nrightarrow\t→\nrightarrowtail\t↣\nrightharpoondown\t⇁\nrightharpoonup\t⇀\nrightleftarrows\t⇄\nrightleftharpoons\t⇌\nrightrightarrows\t⇉\nrightsquigarrow\t↝\nrightthreetimes\t⋌\nring\t˚\nrisingdotseq\t≓\nrlarr\t⇄\nrlhar\t⇌\nrlm\t‏\nrmoust\t⎱\nrmoustache\t⎱\nrnmid\t⫮\nroang\t⟭\nroarr\t⇾\nrobrk\t⟧\nropar\t⦆\nropf\t𝕣\nroplus\t⨮\nrotimes\t⨵\nrpar\t)\nrpargt\t⦔\nrppolint\t⨒\nrrarr\t⇉\nrsaquo\t›\nrscr\t𝓇\nrsh\t↱\nrsqb\t]\nrsquo\t’\nrsquor\t’\nrthree\t⋌\nrtimes\t⋊\nrtri\t▹\nrtrie\t⊵\nrtrif\t▸\nrtriltri\t⧎\nruluhar\t⥨\nrx\t℞\nsacute\tś\nsbquo\t‚\nsc\t≻\nscE\t⪴\nscap\t⪸\nscaron\tš\nsccue\t≽\nsce\t⪰\nscedil\tş\nscirc\tŝ\nscnE\t⪶\nscnap\t⪺\nscnsim\t⋩\nscpolint\t⨓\nscsim\t≿\nscy\tс\nsdot\t⋅\nsdotb\t⊡\nsdote\t⩦\nseArr\t⇘\nsearhk\t⤥\nsearr\t↘\nsearrow\t↘\nsect\t§\nsemi\t;\nseswar\t⤩\nsetminus\t∖\nsetmn\t∖\nsext\t✶\nsfr\t𝔰\nsfrown\t⌢\nsharp\t♯\nshchcy\tщ\nshcy\tш\nshortmid\t∣\nshortparallel\t∥\nshy\t­\nsigma\tσ\nsigmaf\tς\nsigmav\tς\nsim\t∼\nsimdot\t⩪\nsime\t≃\nsimeq\t≃\nsimg\t⪞\nsimgE\t⪠\nsiml\t⪝\nsimlE\t⪟\nsimne\t≆\nsimplus\t⨤\nsimrarr\t⥲\nslarr\t←\nsmallsetminus\t∖\nsmashp\t⨳\nsmeparsl\t⧤\nsmid\t∣\nsmile\t⌣\nsmt\t⪪\nsmte\t⪬\nsmtes\t⪬︀\nsoftcy\tь\nsol\t/\nsolb\t⧄\nsolbar\t⌿\nsopf\t𝕤\nspades\t♠\nspadesuit\t♠\nspar\t∥\nsqcap\t⊓\nsqcaps\t⊓︀\nsqcup\t⊔\nsqcups\t⊔︀\nsqsub\t⊏\nsqsube\t⊑\nsqsubset\t⊏\nsqsubseteq\t⊑\nsqsup\t⊐\nsqsupe\t⊒\nsqsupset\t⊐\nsqsupseteq\t⊒\nsqu\t□\nsquare\t□\nsquarf\t▪\nsquf\t▪\nsrarr\t→\nsscr\t𝓈\nssetmn\t∖\nssmile\t⌣\nsstarf\t⋆\nstar\t☆\nstarf\t★\nstraightepsilon\tϵ\nstraightphi\tϕ\nstrns\t¯\nsub\t⊂\nsubE\t⫅\nsubdot\t⪽\nsube\t⊆\nsubedot\t⫃\nsubmult\t⫁\nsubnE\t⫋\nsubne\t⊊\nsubplus\t⪿\nsubrarr\t⥹\nsubset\t⊂\nsubseteq\t⊆\nsubseteqq\t⫅\nsubsetneq\t⊊\nsubsetneqq\t⫋\nsubsim\t⫇\nsubsub\t⫕\nsubsup\t⫓\nsucc\t≻\nsuccapprox\t⪸\nsucccurlyeq\t≽\nsucceq\t⪰\nsuccnapprox\t⪺\nsuccneqq\t⪶\nsuccnsim\t⋩\nsuccsim\t≿\nsum\t∑\nsung\t♪\nsup\t⊃\nsup1\t¹\nsup2\t²\nsup3\t³\nsupE\t⫆\nsupdot\t⪾\nsupdsub\t⫘\nsupe\t⊇\nsupedot\t⫄\nsuphsol\t⟉\nsuphsub\t⫗\nsuplarr\t⥻\nsupmult\t⫂\nsupnE\t⫌\nsupne\t⊋\nsupplus\t⫀\nsupset\t⊃\nsupseteq\t⊇\nsupseteqq\t⫆\nsupsetneq\t⊋\nsupsetneqq\t⫌\nsupsim\t⫈\nsupsub\t⫔\nsupsup\t⫖\nswArr\t⇙\nswarhk\t⤦\nswarr\t↙\nswarrow\t↙\nswnwar\t⤪\nszlig\tß\ntarget\t⌖\ntau\tτ\ntbrk\t⎴\ntcaron\tť\ntcedil\tţ\ntcy\tт\ntdot\t⃛\ntelrec\t⌕\ntfr\t𝔱\nthere4\t∴\ntherefore\t∴\ntheta\tθ\nthetasym\tϑ\nthetav\tϑ\nthickapprox\t≈\nthicksim\t∼\nthinsp\t \nthkap\t≈\nthksim\t∼\nthorn\tþ\ntilde\t˜\ntimes\t×\ntimesb\t⊠\ntimesbar\t⨱\ntimesd\t⨰\ntint\t∭\ntoea\t⤨\ntop\t⊤\ntopbot\t⌶\ntopcir\t⫱\ntopf\t𝕥\ntopfork\t⫚\ntosa\t⤩\ntprime\t‴\ntrade\t™\ntriangle\t▵\ntriangledown\t▿\ntriangleleft\t◃\ntrianglelefteq\t⊴\ntriangleq\t≜\ntriangleright\t▹\ntrianglerighteq\t⊵\ntridot\t◬\ntrie\t≜\ntriminus\t⨺\ntriplus\t⨹\ntrisb\t⧍\ntritime\t⨻\ntrpezium\t⏢\ntscr\t𝓉\ntscy\tц\ntshcy\tћ\ntstrok\tŧ\ntwixt\t≬\ntwoheadleftarrow\t↞\ntwoheadrightarrow\t↠\nuArr\t⇑\nuHar\t⥣\nuacute\tú\nuarr\t↑\nubrcy\tў\nubreve\tŭ\nucirc\tû\nucy\tу\nudarr\t⇅\nudblac\tű\nudhar\t⥮\nufisht\t⥾\nufr\t𝔲\nugrave\tù\nuharl\t↿\nuharr\t↾\nuhblk\t▀\nulcorn\t⌜\nulcorner\t⌜\nulcrop\t⌏\nultri\t◸\numacr\tū\numl\t¨\nuogon\tų\nuopf\t𝕦\nuparrow\t↑\nupdownarrow\t↕\nupharpoonleft\t↿\nupharpoonright\t↾\nuplus\t⊎\nupsi\tυ\nupsih\tϒ\nupsilon\tυ\nupuparrows\t⇈\nurcorn\t⌝\nurcorner\t⌝\nurcrop\t⌎\nuring\tů\nurtri\t◹\nuscr\t𝓊\nutdot\t⋰\nutilde\tũ\nutri\t▵\nutrif\t▴\nuuarr\t⇈\nuuml\tü\nuwangle\t⦧\nvArr\t⇕\nvBar\t⫨\nvBarv\t⫩\nvDash\t⊨\nvangrt\t⦜\nvarepsilon\tϵ\nvarkappa\tϰ\nvarnothing\t∅\nvarphi\tϕ\nvarpi\tϖ\nvarpropto\t∝\nvarr\t↕\nvarrho\tϱ\nvarsigma\tς\nvarsubsetneq\t⊊︀\nvarsubsetneqq\t⫋︀\nvarsupsetneq\t⊋︀\nvarsupsetneqq\t⫌︀\nvartheta\tϑ\nvartriangleleft\t⊲\nvartriangleright\t⊳\nvcy\tв\nvdash\t⊢\nvee\t∨\nveebar\t⊻\nveeeq\t≚\nvellip\t⋮\nverbar\t|\nvert\t|\nvfr\t𝔳\nvltri\t⊲\nvnsub\t⊂⃒\nvnsup\t⊃⃒\nvopf\t𝕧\nvprop\t∝\nvrtri\t⊳\nvscr\t𝓋\nvsubnE\t⫋︀\nvsubne\t⊊︀\nvsupnE\t⫌︀\nvsupne\t⊋︀\nvzigzag\t⦚\nwcirc\tŵ\nwedbar\t⩟\nwedge\t∧\nwedgeq\t≙\nweierp\t℘\nwfr\t𝔴\nwopf\t𝕨\nwp\t℘\nwr\t≀\nwreath\t≀\nwscr\t𝓌\nxcap\t⋂\nxcirc\t◯\nxcup\t⋃\nxdtri\t▽\nxfr\t𝔵\nxhArr\t⟺\nxharr\t⟷\nxi\tξ\nxlArr\t⟸\nxlarr\t⟵\nxmap\t⟼\nxnis\t⋻\nxodot\t⨀\nxopf\t𝕩\nxoplus\t⨁\nxotime\t⨂\nxrArr\t⟹\nxrarr\t⟶\nxscr\t𝓍\nxsqcup\t⨆\nxuplus\t⨄\nxutri\t△\nxvee\t⋁\nxwedge\t⋀\nyacute\tý\nyacy\tя\nycirc\tŷ\nycy\tы\nyen\t¥\nyfr\t𝔶\nyicy\tї\nyopf\t𝕪\nyscr\t𝓎\nyucy\tю\nyuml\tÿ\nzacute\tź\nzcaron\tž\nzcy\tз\nzdot\tż\nzeetrf\tℨ\nzeta\tζ\nzfr\t𝔷\nzhcy\tж\nzigrarr\t⇝\nzopf\t𝕫\nzscr\t𝓏\nzwj\t‍\nzwnj\t‌'
/**
 * The tree as HTML text, in the form the CommonMark and GFM specs print their examples: what the
 * conformance tests compare, and what a page without React can put in a document.
 *
 * Raw HTML in the source is passed through as written. A page that shows text it did not write
 * must sanitize the result; `<Markdown>` does so on its own.
 */
import { normalizeUri } from './entities'
import type { Node } from './types'

const reEscape = /[&<>"]/g
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

export const escapeHtml = (text: string): string =>
  reEscape.test(text) ? text.replace(reEscape, (char) => ESCAPES[char] as string) : text

/** GFM's tag filter: the tags that change how the rest of a page is read are shown as text. */
const reFiltered =
  /<(?=\/?(?:title|textarea|style|xmp|iframe|noembed|noframes|script|plaintext)(?:[\s/>]|$))/gi

export interface HtmlOptions {
  /** Applies GFM's tag filter to raw HTML. */
  tagFilter?: boolean
}

export const toHtml = (root: Node, options: HtmlOptions = {}): string => {
  let out = ''
  /**
   * The last character written. `cr` asks for it after every block, and reading it from `out`
   * would make the engine flatten the string built so far each time: quadratic in the document.
   */
  let lastChar = 10
  const put = (text: string): void => {
    if (text === '') return
    out += text
    lastChar = text.charCodeAt(text.length - 1)
  }
  /** Starts a new line unless the output is already at the start of one (or of the document). */
  const cr = (): void => {
    if (lastChar !== 10) put('\n')
  }
  const raw = (value: string): string =>
    options.tagFilter ? value.replace(reFiltered, '&lt;') : value

  /** Whether the nodes being written are text-level: HTML among them is not a block. */
  let inline = false

  const all = (nodes: Node[] | undefined, tight: boolean): void => {
    if (nodes) for (const node of nodes) one(node, tight)
  }

  const phrasing = (nodes: Node[] | undefined): void => {
    const was = inline
    inline = true
    all(nodes, false)
    inline = was
  }

  const one = (node: Node, tight: boolean): void => {
    switch (node.type) {
      case 'root':
        all(node.children, false)
        break
      case 'text':
        put(escapeHtml(node.value ?? ''))
        break
      case 'break':
        put('<br />\n')
        break
      case 'emphasis':
        put('<em>')
        all(node.children, false)
        put('</em>')
        break
      case 'strong':
        put('<strong>')
        all(node.children, false)
        put('</strong>')
        break
      case 'delete':
        put('<del>')
        all(node.children, false)
        put('</del>')
        break
      case 'inlineCode':
        put(`<code>${escapeHtml(node.value ?? '')}</code>`)
        break
      case 'link':
        put(`<a href="${escapeHtml(node.url ?? '')}"`)
        if (node.title) put(` title="${escapeHtml(node.title)}"`)
        put('>')
        all(node.children, false)
        put('</a>')
        break
      case 'image':
        put(`<img src="${escapeHtml(node.url ?? '')}" alt="${escapeHtml(node.alt ?? '')}"`)
        if (node.title) put(` title="${escapeHtml(node.title)}"`)
        put(' />')
        break
      case 'footnoteReference': {
        const id = normalizeUri(node.label ?? '')
        const nth = (node.occurrence ?? 1) > 1 ? `-${node.occurrence}` : ''
        put(
          `<sup class="footnote-ref"><a href="#fn-${id}" id="fnref-${id}${nth}" data-footnote-ref>${node.index}</a></sup>`,
        )
        break
      }
      case 'footnotes':
        cr()
        put('<section class="footnotes" data-footnotes>\n<ol>\n')
        all(node.children, false)
        put('</ol>\n</section>\n')
        break
      case 'footnoteDefinition': {
        const id = normalizeUri(node.label ?? '')
        let back = ''
        for (let nth = 1; nth <= (node.count ?? 1); nth++) {
          const suffix = nth > 1 ? `-${nth}` : ''
          back += `${nth > 1 ? ' ' : ''}<a href="#fnref-${id}${suffix}" class="footnote-backref" data-footnote-backref data-footnote-backref-idx="${node.index}${suffix}" aria-label="Back to reference ${node.index}${suffix}">↩${nth > 1 ? `<sup class="footnote-ref">${nth}</sup>` : ''}</a>`
        }
        put(`<li id="fn-${id}">\n`)
        const children = node.children ?? []
        const last = children[children.length - 1]
        for (const child of children) {
          if (child === last && child.type === 'paragraph') {
            put('<p>')
            phrasing(child.children)
            put(` ${back}</p>\n`)
          } else one(child, false)
        }
        if (last === undefined || last.type !== 'paragraph') put(`${back}\n`)
        put('</li>\n')
        break
      }
      case 'paragraph':
        if (tight) phrasing(node.children)
        else {
          cr()
          put('<p>')
          phrasing(node.children)
          put('</p>\n')
        }
        break
      case 'heading':
        cr()
        put(`<h${node.depth}>`)
        phrasing(node.children)
        put(`</h${node.depth}>\n`)
        break
      case 'thematicBreak':
        cr()
        put('<hr />\n')
        break
      case 'blockquote':
        cr()
        put('<blockquote>\n')
        all(node.children, false)
        cr()
        put('</blockquote>\n')
        break
      case 'code':
        cr()
        put(node.lang ? `<pre><code class="language-${escapeHtml(node.lang)}">` : '<pre><code>')
        put(`${escapeHtml(node.value ?? '')}</code></pre>\n`)
        break
      case 'html':
        if (inline) put(raw(node.value ?? ''))
        else {
          cr()
          put(`${raw(node.value ?? '')}\n`)
        }
        break
      case 'list': {
        const tag = node.ordered ? 'ol' : 'ul'
        cr()
        put(node.ordered && node.start !== 1 ? `<ol start="${node.start}">\n` : `<${tag}>\n`)
        all(node.children, node.spread === false)
        cr()
        put(`</${tag}>\n`)
        break
      }
      case 'listItem':
        put('<li>')
        if (node.checked !== undefined)
          put(`<input ${node.checked ? 'checked="" ' : ''}disabled="" type="checkbox"> `)
        all(node.children, tight)
        put('</li>\n')
        break
      case 'table': {
        const rows = node.children ?? []
        cr()
        put('<table>\n<thead>\n')
        if (rows[0]) one(rows[0], false)
        put('</thead>\n')
        if (rows.length > 1) {
          put('<tbody>\n')
          for (let index = 1; index < rows.length; index++) one(rows[index] as Node, false)
          put('</tbody>\n')
        }
        put('</table>\n')
        break
      }
      case 'tableRow':
        put('<tr>\n')
        all(node.children, false)
        put('</tr>\n')
        break
      case 'tableCell': {
        const tag = node.header ? 'th' : 'td'
        put(node.cellAlign ? `<${tag} align="${node.cellAlign}">` : `<${tag}>`)
        phrasing(node.children)
        put(`</${tag}>\n`)
        break
      }
      default:
        all(node.children, tight)
    }
  }
  one(root, false)
  return out
}
/**
 * The flowdown engine: Markdown text in, a tree out. CommonMark in full, GitHub's extensions,
 * and whatever a page registers on top, with no dependency.
 */
import { parseBlocks } from './blocks'
import { isolated, specialCharacters, type Definitions, type InlineContext } from './inlines'
import type { Extension, InlineRule, Node, ParseOptions, Reference, References } from './types'

export { toHtml, escapeHtml, type HtmlOptions } from './html'
export { defaultUrlTransform, type UrlTransform } from './url'
export { toText, visit, type Visitor } from './visit'
export type {
  Align,
  Extension,
  FenceRule,
  InlineRule,
  InlineState,
  Node,
  NodeType,
  ParseOptions,
  Reference,
  References,
} from './types'

/** A set of extensions made ready once: the lookups the parser uses on every character. */
interface Prepared {
  gfm: boolean
  math: boolean
  rules: (InlineRule['parse'][] | undefined)[]
  special: Uint8Array
  extensions: Extension[]
}

const prepare = (gfm: boolean, extensions: Extension[]): Prepared => {
  const rules: (InlineRule['parse'][] | undefined)[] = []
  let chars = ''
  for (const extension of extensions) {
    for (const rule of extension.inline ?? []) {
      chars += rule.chars
      for (const char of rule.chars) (rules[char.charCodeAt(0)] ??= []).push(rule.parse)
    }
  }
  return {
    gfm,
    math: extensions.some((extension) => extension.mathFences === true),
    rules,
    special: specialCharacters(chars),
    extensions,
  }
}

const NO_EXTENSIONS: Extension[] = []
const prepared = new WeakMap<Extension[], [Prepared | undefined, Prepared | undefined]>()

/** The prepared form of an options object's extensions, made once per array. */
const preparedFor = (gfm: boolean, extensions: Extension[]): Prepared => {
  let pair = prepared.get(extensions)
  if (pair === undefined) prepared.set(extensions, (pair = [undefined, undefined]))
  return (pair[gfm ? 1 : 0] ??= prepare(gfm, extensions))
}

const applyFences = (node: Node, extensions: Extension[]): void => {
  const children = node.children
  if (children === undefined) return
  for (let index = 0; index < children.length; index++) {
    const child = children[index] as Node
    if (child.type === 'code' && child.lang !== undefined) {
      for (const extension of extensions) {
        const replaced = extension.fences?.[child.lang]?.(child)
        if (replaced) {
          children[index] = replaced
          break
        }
      }
    } else applyFences(child, extensions)
  }
}

/**
 * The definitions a parse reads and asks: its own, behind the ones handed to it from the rest of
 * the document.
 */
const definitionsWith = (outer: References | undefined): Definitions => {
  const own = new Map<string, Reference>()
  if (outer === undefined) return own
  return {
    get: (label) => outer.get(label) ?? own.get(label),
    has: (label) => own.has(label),
    set: (label, reference) => own.set(label, reference),
  }
}

/**
 * The link reference definitions a text holds, by label as it is matched. Only its blocks are
 * read, not what is written in them: far less work than a parse. `mathFences` says whether `$$`
 * fences a formula there, as an extension of the parse that will draw the text does.
 */
export const definitions = (
  markdown: string,
  options: { gfm?: boolean; mathFences?: boolean } = {},
): Map<string, Reference> => {
  const refs = new Map<string, Reference>()
  const use = preparedFor(options.gfm !== false, NO_EXTENSIONS)
  isolated(() => parseBlocks(markdown, contextOf(use, refs, options.mathFences === true), true))
  return refs
}

/** What one parse carries: the definitions it reads and asks, and the syntax it reads by. */
const contextOf = (use: Prepared, refs: Definitions, math: boolean): InlineContext => ({
  refs,
  footnotes: new Map(),
  footnoteUses: new Map(),
  gfm: use.gfm,
  math,
  rules: use.rules,
  special: use.special,
})

/** Parses Markdown into its tree. */
export const parse = (markdown: string, options: ParseOptions = {}): Node => {
  const use = preparedFor(options.gfm !== false, options.extensions ?? NO_EXTENSIONS)
  const context = contextOf(use, definitionsWith(options.refs), use.math)
  const { root, footnotes } = isolated(() => parseBlocks(markdown, context))
  if (footnotes.length > 0) root.children?.push({ type: 'footnotes', children: footnotes })
  for (const extension of use.extensions) {
    if (extension.fences) applyFences(root, [extension])
    extension.transform?.(root, markdown)
  }
  return root
}
/**
 * The inline pass: the text of one block read into emphasis, links, code spans and the rest, by
 * the algorithm in the CommonMark spec (a delimiter stack for emphasis, a bracket stack for
 * links). One pass over the text; the parser's state lives in the module, since a block's text
 * is read from start to end before the next one begins.
 */
import { decodeEntity, ENTITY, isEscapable, normalizeUri, unescapeString } from './entities'
import type { InlineRule, InlineState, Node, Reference } from './types'
import { toText } from './visit'

/** The definitions a parse knows: what it reads of a map. */
export type Definitions = Pick<Map<string, Reference>, 'get' | 'has' | 'set'>

export interface InlineContext {
  refs: Definitions
  /** The footnotes the document defines: normalized label to the label as written. */
  footnotes: Map<string, string>
  /** How many times each footnote has been referred to so far, in the order first referred to. */
  footnoteUses: Map<string, number>
  gfm: boolean
  /** Whether `$$` alone on a line fences a display formula. */
  math: boolean
  /** Extension rules by the ASCII code of the character that starts them. */
  rules: (InlineRule['parse'][] | undefined)[]
  /** 1 for every ASCII character that can start something other than plain text. */
  special: Uint8Array
}

/** A node while its block is read: linked to its siblings, so emphasis can wrap a run of them. */
interface Inl {
  type: string
  value: string
  parent: Inl | null
  prev: Inl | null
  next: Inl | null
  first: Inl | null
  last: Inl | null
  url: string
  title: string
  /** The finished node of an extension's construct. */
  node: Node | null
}

interface Delimiter {
  cc: number
  num: number
  orig: number
  node: Inl
  prev: Delimiter | null
  next: Delimiter | null
  canOpen: boolean
  canClose: boolean
}

interface Bracket {
  node: Inl
  prev: Bracket | null
  prevDelimiter: Delimiter | null
  index: number
  image: boolean
  active: boolean
  bracketAfter: boolean
}

/** A bare address found in the text: where it is and where it leads. */
interface Span {
  start: number
  end: number
  url: string
}

const C_NEWLINE = 10
const C_SPACE = 32
const C_BANG = 33
const C_AMPERSAND = 38
const C_OPEN_PAREN = 40
const C_CLOSE_PAREN = 41
const C_ASTERISK = 42
const C_COLON = 58
const C_LESSTHAN = 60
const C_OPEN_BRACKET = 91
const C_BACKSLASH = 92
const C_CLOSE_BRACKET = 93
const C_CARET = 94
const C_UNDERSCORE = 95
const C_BACKTICK = 96
const C_TILDE = 126

const TAGNAME = '[A-Za-z][A-Za-z0-9-]*'
const ATTRIBUTENAME = '[a-zA-Z_:][a-zA-Z0-9:._-]*'
const ATTRIBUTEVALUE = '(?:[^"\'=<>`\\x00-\\x20]+|\'[^\']*\'|"[^"]*")'
const ATTRIBUTE = `(?:\\s+${ATTRIBUTENAME}(?:\\s*=\\s*${ATTRIBUTEVALUE})?)`
export const OPENTAG = `<${TAGNAME}${ATTRIBUTE}*\\s*/?>`
export const CLOSETAG = `</${TAGNAME}\\s*[>]`
const HTMLTAG = `(?:${OPENTAG}|${CLOSETAG}|<!-->|<!--->|<!--[\\s\\S]*?-->|[<][?][\\s\\S]*?[?][>]|<![A-Za-z]+[^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)`

const reHtmlTag = new RegExp(HTMLTAG, 'y')
const reEntity = new RegExp(ENTITY, 'iy')
// The specification's own character classes name control characters.
// oxlint-disable-next-line no-control-regex
const reAutolink = /<([A-Za-z][A-Za-z0-9.+-]{1,31}:[^<>\x00-\x20]*)>/y
const reEmailAutolink =
  /<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/y
const reLinkLabel = /\[(?:[^\\[\]]|\\[\s\S]){0,1000}\]/y
// oxlint-disable-next-line no-control-regex
const reLinkDestinationBraces = /<(?:[^<>\n\\\x00]|\\.)*>/y
const reLinkTitle = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/y
const reSpaceAtEndOfLine = /[ \t]*(?:\n|$)/y
const reFootnoteReference = /\[\^([^\]\s]+)\]/y
const reUnicodeSpace = /\p{Zs}/u
const reUnicodePunctuation = /[\p{P}\p{S}]/u
/** Bare addresses: a URL with a scheme, one that starts `www.`, or an email address. */
const reBareLink =
  /(?:(?:https?|ftp):\/\/|www\.)[^\s<]*|(mailto:|xmpp:)?[A-Za-z0-9._+-]+@[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+(\/[A-Za-z0-9@.]+)?/g

/** Whether the text may hold a bare address: three searches for a few characters, no regex. */
const mayHoldBareLink = (text: string): boolean =>
  text.indexOf('@') !== -1 || text.indexOf('://') !== -1 || text.indexOf('www.') !== -1

let subject = ''
let pos = 0
let end = 0
let ctx: InlineContext
let root: Inl
let delimiters: Delimiter | null = null
let brackets: Bracket | null = null
/** Whether the text may hold a bare address (`www.`, `://`, `@`) to turn into a link. */
let bareLinks = false
/** Lengths of backtick runs known to have no closing run in the rest of the text. */
let noBacktickCloser: Set<number> | null = null

const inl = (type: string, value = ''): Inl => ({
  type,
  value,
  parent: null,
  prev: null,
  next: null,
  first: null,
  last: null,
  url: '',
  title: '',
  node: null,
})

const append = (parent: Inl, child: Inl): void => {
  child.parent = parent
  child.prev = parent.last
  child.next = null
  if (parent.last) parent.last.next = child
  else parent.first = child
  parent.last = child
}

const unlink = (node: Inl): void => {
  if (node.prev) node.prev.next = node.next
  else if (node.parent) node.parent.first = node.next
  if (node.next) node.next.prev = node.prev
  else if (node.parent) node.parent.last = node.prev
  node.parent = node.prev = node.next = null
}

const insertAfter = (node: Inl, sibling: Inl): void => {
  sibling.parent = node.parent
  sibling.prev = node
  sibling.next = node.next
  if (node.next) node.next.prev = sibling
  else if (node.parent) node.parent.last = sibling
  node.next = sibling
}

const text = (value: string): Inl => {
  const node = inl('text', value)
  append(root, node)
  return node
}

/** Runs a sticky expression at the current place; the match, with the place moved past it. */
const match = (re: RegExp): string | null => {
  re.lastIndex = pos
  const found = re.exec(subject)
  if (found === null) return null
  pos = re.lastIndex
  return found[0]
}

/** Skips spaces, tabs and at most one line ending. */
const spnl = (): void => {
  let code = subject.charCodeAt(pos)
  while (code === C_SPACE || code === 9) code = subject.charCodeAt(++pos)
  if (code === C_NEWLINE) {
    code = subject.charCodeAt(++pos)
    while (code === C_SPACE || code === 9) code = subject.charCodeAt(++pos)
  }
}

const isWhitespace = (code: number): boolean =>
  code === 32 ||
  code === 10 ||
  code === 9 ||
  code === 13 ||
  code === 12 ||
  (code >= 128 && reUnicodeSpace.test(String.fromCodePoint(code)))

const isPunctuation = (code: number): boolean =>
  code < 128 ? isEscapable(code) : reUnicodePunctuation.test(String.fromCodePoint(code))

const parseNewline = (): void => {
  pos++
  const last = root.last
  if (
    last !== null &&
    last.type === 'text' &&
    last.value.charCodeAt(last.value.length - 1) === 32
  ) {
    const hard = last.value.charCodeAt(last.value.length - 2) === 32
    last.value = last.value.replace(/ +$/, '')
    append(root, inl(hard ? 'break' : 'softbreak'))
  } else append(root, inl('softbreak'))
  while (subject.charCodeAt(pos) === C_SPACE) pos++
}

const parseBackslash = (): void => {
  pos++
  const code = subject.charCodeAt(pos)
  if (code === C_NEWLINE) {
    pos++
    append(root, inl('break'))
    while (subject.charCodeAt(pos) === C_SPACE) pos++
  } else if (isEscapable(code)) {
    text(subject.charAt(pos))
    pos++
  } else text('\\')
}

const parseBackticks = (): void => {
  const start = pos
  while (subject.charCodeAt(pos) === C_BACKTICK) pos++
  const length = pos - start
  const after = pos
  if (noBacktickCloser === null || !noBacktickCloser.has(length)) {
    let from = after
    for (;;) {
      const open = subject.indexOf('`', from)
      if (open === -1) break
      let close = open + 1
      while (subject.charCodeAt(close) === C_BACKTICK) close++
      if (close - open === length) {
        let content = subject.slice(after, open)
        if (content.indexOf('\n') !== -1) content = content.replace(/\n/g, ' ')
        if (
          content.charCodeAt(0) === 32 &&
          content.charCodeAt(content.length - 1) === 32 &&
          /[^ ]/.test(content)
        )
          content = content.slice(1, -1)
        append(root, inl('inlineCode', content))
        pos = close
        return
      }
      from = close
    }
    ;(noBacktickCloser ??= new Set()).add(length)
  }
  pos = after
  text(subject.slice(start, after))
}

const parseDelimiters = (cc: number): void => {
  const start = pos
  while (subject.charCodeAt(pos) === cc) pos++
  const num = pos - start
  // Strikethrough is one tilde or two; a longer run is text.
  if (cc === C_TILDE && num > 2) {
    text(subject.slice(start, pos))
    return
  }
  let before = C_NEWLINE
  if (start > 0) {
    before = subject.charCodeAt(start - 1)
    if (before >= 0xdc00 && before <= 0xdfff && start > 1)
      before = subject.codePointAt(start - 2) ?? before
  }
  const after = pos < end ? (subject.codePointAt(pos) ?? C_NEWLINE) : C_NEWLINE
  const afterIsWhitespace = isWhitespace(after)
  const afterIsPunctuation = isPunctuation(after)
  const beforeIsWhitespace = isWhitespace(before)
  const beforeIsPunctuation = isPunctuation(before)
  const leftFlanking =
    !afterIsWhitespace && (!afterIsPunctuation || beforeIsWhitespace || beforeIsPunctuation)
  const rightFlanking =
    !beforeIsWhitespace && (!beforeIsPunctuation || afterIsWhitespace || afterIsPunctuation)
  const canOpen =
    cc === C_UNDERSCORE ? leftFlanking && (!rightFlanking || beforeIsPunctuation) : leftFlanking
  const canClose =
    cc === C_UNDERSCORE ? rightFlanking && (!leftFlanking || afterIsPunctuation) : rightFlanking
  const node = text(subject.slice(start, pos))
  if (!canOpen && !canClose) return
  const delimiter: Delimiter = {
    cc,
    num,
    orig: num,
    node,
    prev: delimiters,
    next: null,
    canOpen,
    canClose,
  }
  if (delimiters !== null) delimiters.next = delimiter
  delimiters = delimiter
}

const removeDelimiter = (delimiter: Delimiter): void => {
  if (delimiter.prev !== null) delimiter.prev.next = delimiter.next
  if (delimiter.next === null) delimiters = delimiter.prev
  else delimiter.next.prev = delimiter.prev
}

/** Turns matching delimiter runs above `bottom` into emphasis, strong and strikethrough. */
const processEmphasis = (bottom: Delimiter | null): void => {
  // The lowest opener worth looking at, by what kind of closer is asking: `_` and `*` by whether
  // the closer can open and its length modulo three, `~` by its length.
  const bottoms: (Delimiter | null)[] = [
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
    bottom,
  ]
  let closer = delimiters
  while (closer !== null && closer.prev !== bottom) closer = closer.prev
  while (closer !== null) {
    if (!closer.canClose) {
      closer = closer.next
      continue
    }
    const cc = closer.cc
    const key =
      cc === C_TILDE
        ? 11 + closer.orig
        : (cc === C_UNDERSCORE ? 0 : 6) + (closer.canOpen ? 3 : 0) + (closer.orig % 3)
    let opener = closer.prev
    let found = false
    while (opener !== null && opener !== bottom && opener !== bottoms[key]) {
      if (opener.cc === cc && opener.canOpen) {
        if (cc === C_TILDE) found = opener.orig === closer.orig
        else
          found = !(
            (closer.canOpen || opener.canClose) &&
            closer.orig % 3 !== 0 &&
            (opener.orig + closer.orig) % 3 === 0
          )
        if (found) break
      }
      opener = opener.prev
    }
    const old: Delimiter = closer
    if (found && opener !== null) {
      const use = cc === C_TILDE ? closer.num : closer.num >= 2 && opener.num >= 2 ? 2 : 1
      opener.num -= use
      closer.num -= use
      opener.node.value = opener.node.value.slice(use)
      closer.node.value = closer.node.value.slice(use)
      const wrapper = inl(cc === C_TILDE ? 'delete' : use === 1 ? 'emphasis' : 'strong')
      let between = opener.node.next
      while (between !== null && between !== closer.node) {
        const next: Inl | null = between.next
        unlink(between)
        append(wrapper, between)
        between = next
      }
      insertAfter(opener.node, wrapper)
      // Delimiters between the two can no longer match anything.
      if (opener.next !== closer) {
        opener.next = closer
        closer.prev = opener
      }
      if (opener.num === 0) {
        unlink(opener.node)
        removeDelimiter(opener)
      }
      if (closer.num === 0) {
        unlink(closer.node)
        const next: Delimiter | null = closer.next
        removeDelimiter(closer)
        closer = next
      }
    } else {
      closer = old.next
      bottoms[key] = old.prev
      if (!old.canOpen) removeDelimiter(old)
    }
  }
  // `removeDelimiter` moves `delimiters` down the stack.
  // oxlint-disable-next-line no-unmodified-loop-condition
  while (delimiters !== null && delimiters !== bottom) removeDelimiter(delimiters)
}

const addBracket = (node: Inl, index: number, image: boolean): void => {
  if (brackets !== null) brackets.bracketAfter = true
  brackets = {
    node,
    prev: brackets,
    prevDelimiter: delimiters,
    index,
    image,
    active: true,
    bracketAfter: false,
  }
}

/** How deep the parentheses of a link destination may nest. */
const MAX_PARENS = 32

/** A link destination at the current place, or null. */
const parseLinkDestination = (): string | null => {
  const braced = match(reLinkDestinationBraces)
  if (braced !== null) return normalizeUri(unescapeString(braced.slice(1, -1)))
  if (subject.charCodeAt(pos) === C_LESSTHAN) return null
  const start = pos
  let depth = 0
  let code = 0
  while (pos < end) {
    code = subject.charCodeAt(pos)
    if (code === C_BACKSLASH && isEscapable(subject.charCodeAt(pos + 1))) pos += 2
    else if (code === C_OPEN_PAREN) {
      pos++
      // As cmark does: without a limit, `[a](` written n times is read n times to its end.
      if (++depth > MAX_PARENS) return null
    } else if (code === C_CLOSE_PAREN) {
      if (depth < 1) break
      pos++
      depth--
    } else if (code <= 32 || code === 127) break
    else pos++
  }
  if (pos === start && code !== C_CLOSE_PAREN) return null
  if (depth !== 0) return null
  return normalizeUri(unescapeString(subject.slice(start, pos)))
}

const parseLinkTitle = (): string | null => {
  const title = match(reLinkTitle)
  return title === null ? null : unescapeString(title.slice(1, -1))
}

/** The length of a link label (`[…]`) at the current place, with the place moved past it; or 0. */
const parseLinkLabel = (): number => {
  const label = match(reLinkLabel)
  return label === null || label.length > 1001 ? 0 : label.length
}

/** A reference label as it is matched: without case, with its whitespace collapsed. */
export const normalizeLabel = (label: string): string =>
  label
    .slice(1, -1)
    .trim()
    .replace(/[ \t\r\n]+/g, ' ')
    .toLowerCase()
    .toUpperCase()

const parseCloseBracket = (): void => {
  const start = pos
  pos++
  const opener = brackets
  if (opener === null) {
    text(']')
    return
  }
  if (!opener.active) {
    text(']')
    brackets = opener.prev
    return
  }
  const image = opener.image
  const savepos = pos
  let url = ''
  let title = ''
  let matched = false

  // An inline link: `[text](destination "title")`.
  if (subject.charCodeAt(pos) === C_OPEN_PAREN) {
    pos++
    spnl()
    const destination = parseLinkDestination()
    if (destination !== null) {
      const beforeTitle = pos
      spnl()
      let found: string | null = null
      // A title needs whitespace before it.
      if (pos !== beforeTitle) found = parseLinkTitle()
      spnl()
      if (subject.charCodeAt(pos) === C_CLOSE_PAREN) {
        pos++
        url = destination
        title = found ?? ''
        matched = true
      }
    }
    if (!matched) pos = savepos
  }

  // A reference link: `[text][label]`, `[label][]` or `[label]`.
  if (!matched) {
    const beforeLabel = pos
    const length = parseLinkLabel()
    let label = ''
    if (length > 2) label = subject.slice(beforeLabel, beforeLabel + length)
    else if (!opener.bracketAfter) label = subject.slice(opener.index, start + 1)
    if (length === 0) pos = savepos
    if (label !== '') {
      const reference = ctx.refs.get(normalizeLabel(label))
      if (reference !== undefined) {
        url = reference.url
        title = reference.title
        matched = true
      }
    }
  }

  if (!matched) {
    brackets = opener.prev
    pos = start + 1
    text(']')
    return
  }

  const node = inl(image ? 'image' : 'link')
  node.url = url
  node.title = title
  let inside = opener.node.next
  while (inside !== null) {
    const next: Inl | null = inside.next
    unlink(inside)
    append(node, inside)
    inside = next
  }
  append(root, node)
  processEmphasis(opener.prevDelimiter)
  brackets = opener.prev
  unlink(opener.node)
  if (!image) {
    // A link cannot hold a link: the brackets opened before this one can no longer open any.
    for (let bracket = brackets; bracket !== null; bracket = bracket.prev)
      if (!bracket.image) bracket.active = false
  }
}

const parseOpenBracket = (): void => {
  if (ctx.footnotes.size > 0 && subject.charCodeAt(pos + 1) === C_CARET) {
    reFootnoteReference.lastIndex = pos
    const found = reFootnoteReference.exec(subject)
    const key = found === null ? '' : normalizeLabel(`[${found[1]}]`)
    const label = ctx.footnotes.get(key)
    if (label !== undefined) {
      const uses = (ctx.footnoteUses.get(key) ?? 0) + 1
      ctx.footnoteUses.set(key, uses)
      // A footnote's number is its place among the footnotes referred to so far.
      let index = 0
      for (const used of ctx.footnoteUses.keys()) {
        index++
        if (used === key) break
      }
      state.push({
        type: 'footnoteReference',
        identifier: key.toLowerCase(),
        label,
        index,
        occurrence: uses,
      })
      pos = reFootnoteReference.lastIndex
      return
    }
  }
  const start = pos
  pos++
  addBracket(text('['), start, false)
}

const parseBang = (): void => {
  const start = pos
  pos++
  if (
    subject.charCodeAt(pos) === C_OPEN_BRACKET &&
    // `![^1]` is an exclamation mark and a footnote, not an image.
    !(ctx.footnotes.size > 0 && subject.charCodeAt(pos + 1) === C_CARET)
  ) {
    pos++
    addBracket(text('!['), start + 1, true)
  } else text('!')
}

const parseLessThan = (): void => {
  reEmailAutolink.lastIndex = pos
  let found = reEmailAutolink.exec(subject)
  if (found !== null) {
    const address = found[1] ?? ''
    const node = inl('link')
    node.url = normalizeUri(`mailto:${address}`)
    append(node, inl('text', address))
    append(root, node)
    pos = reEmailAutolink.lastIndex
    return
  }
  reAutolink.lastIndex = pos
  found = reAutolink.exec(subject)
  if (found !== null) {
    const address = found[1] ?? ''
    const node = inl('link')
    node.url = normalizeUri(address)
    append(node, inl('text', address))
    append(root, node)
    pos = reAutolink.lastIndex
    return
  }
  const tag = match(reHtmlTag)
  if (tag !== null) append(root, inl('html', tag))
  else {
    pos++
    text('<')
  }
}

const parseEntity = (): void => {
  reEntity.lastIndex = pos
  const found = reEntity.exec(subject)
  const decoded = found === null ? null : decodeEntity(found[0])
  if (decoded === null) {
    pos++
    text('&')
  } else {
    pos = reEntity.lastIndex
    text(decoded)
  }
}

const isAlphanumeric = (code: number): boolean =>
  (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)

/** How many more `(` than `)` the characters of `link` from `from` to `to` hold. */
const parenBalance = (link: string, from: number, to: number): number => {
  let balance = 0
  for (let index = from; index < to; index++) {
    const code = link.charCodeAt(index)
    if (code === C_OPEN_PAREN) balance++
    else if (code === C_CLOSE_PAREN) balance--
  }
  return balance
}

/**
 * Where a bare URL ends, by GitHub's rules for what trails a link without being part of it. A `)`
 * trails while the link closes more brackets than it opens. The brackets are counted once, when a
 * `)` first ends the link, and the count kept as the end moves back: a long run of them stays
 * linear, and a link with none is never counted.
 */
const trimBareLink = (link: string): string => {
  let length = link.length
  let balance: number | undefined
  for (;;) {
    const last = link.charCodeAt(length - 1)
    if ('?!.,:*_~\'"'.indexOf(link.charAt(length - 1)) !== -1 && length > 0) length--
    else if (last === C_CLOSE_PAREN) {
      balance ??= parenBalance(link, 0, length)
      if (balance >= 0) break
      balance++
      length--
    } else if (last === 59 /* ; */) {
      let start = length - 2
      while (start >= 0 && isAlphanumeric(link.charCodeAt(start))) start--
      if (start >= 0 && start < length - 2 && link.charCodeAt(start) === C_AMPERSAND) {
        if (balance !== undefined) balance -= parenBalance(link, start, length)
        length = start
      } else length--
    } else break
  }
  return link.slice(0, length)
}

/** The bare addresses in a run of text, in order. */
const findBareLinks = (run: string): Span[] => {
  const found: Span[] = []
  reBareLink.lastIndex = 0
  for (let hit = reBareLink.exec(run); hit !== null; hit = reBareLink.exec(run)) {
    let start = hit.index
    let link = hit[0]
    const first = link.charCodeAt(0)
    if (link.indexOf('@') !== -1 && !/^(?:https?:|ftp:|www\.)/.test(link)) {
      let scheme = hit[1] ?? ''
      // `mailto:` and `xmpp:` are part of the link only as a word of their own.
      if (scheme !== '' && start > 0 && isAlphanumeric(run.charCodeAt(start - 1))) {
        start += scheme.length
        link = link.slice(scheme.length)
        scheme = ''
      }
      // Only an XMPP address takes a resource after a slash.
      if (hit[2] !== undefined && scheme !== 'xmpp:') link = link.slice(0, -hit[2].length)
      while (link.charCodeAt(link.length - 1) === 46 /* . */) link = link.slice(0, -1)
      // An address ends in a letter or a digit.
      if (!isAlphanumeric(link.charCodeAt(link.length - 1))) {
        reBareLink.lastIndex = start + link.length
        continue
      }
      found.push({ start, end: start + link.length, url: scheme === '' ? `mailto:${link}` : link })
      reBareLink.lastIndex = start + link.length
      continue
    }
    const www = first === 119 /* w */
    if (start > 0) {
      const before = run.charCodeAt(start - 1)
      // A URL with a scheme starts where its scheme does; `www.` starts a word.
      if (
        www
          ? !isWhitespace(before) &&
            before !== C_ASTERISK &&
            before !== C_UNDERSCORE &&
            before !== C_TILDE &&
            before !== C_OPEN_PAREN
          : (before >= 65 && before <= 90) ||
            (before >= 97 && before <= 122) ||
            before === 60 /* < */
      )
        continue
    }
    const host = www ? 0 : link.indexOf('://') + 3
    let hostEnd = host
    while (hostEnd < link.length) {
      const code = link.charCodeAt(hostEnd)
      if (
        code < 128 &&
        !isAlphanumeric(code) &&
        code !== 45 &&
        code !== 46 &&
        code !== C_UNDERSCORE
      )
        break
      hostEnd++
    }
    const segments = link.slice(host, hostEnd).split('.')
    if (hostEnd === host || (www && (segments.length < 2 || link.length < 5))) continue
    // The last two parts of a domain hold no underscore.
    if (segments.slice(-2).some((segment) => segment.indexOf('_') !== -1)) continue
    link = trimBareLink(link)
    if (link.length <= host) continue
    found.push({ start, end: start + link.length, url: www ? `http://${link}` : link })
    reBareLink.lastIndex = start + link.length
  }
  return found
}

/** The plain text of a run of nodes: what an image's `alt` holds. */
const plainText = (nodes: Node[]): string => {
  let out = ''
  for (const node of nodes) {
    if (node.type === 'image') out += node.alt ?? ''
    else if (node.children) out += plainText(node.children)
    else if (node.type === 'break') out += '\n'
    else out += node.value ?? ''
  }
  return out
}

/** A run of finished nodes with the bare addresses in its text made into links. */
const linkify = (nodes: Node[]): Node[] => {
  let out: Node[] | null = null
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index] as Node
    const value = node.type === 'text' ? (node.value ?? '') : ''
    const found = value !== '' && mayHoldBareLink(value) ? findBareLinks(value) : null
    if (found === null || found.length === 0) {
      if (out !== null) out.push(node)
      continue
    }
    out ??= nodes.slice(0, index)
    let from = 0
    for (const span of found) {
      if (span.start > from) out.push({ type: 'text', value: value.slice(from, span.start) })
      out.push({
        type: 'link',
        url: normalizeUri(span.url),
        title: '',
        children: [{ type: 'text', value: value.slice(span.start, span.end) }],
      })
      from = span.end
    }
    if (from < value.length) out.push({ type: 'text', value: value.slice(from) })
  }
  return out ?? nodes
}

/**
 * How deep emphasis, links and images may nest. Thousands of `*` around a word are thousands of
 * nodes one inside another, and every pass after this one walks the tree by calling itself: past
 * the limit the rest is kept as its text.
 */
const MAX_NESTING = 100

/** The text under `parent`, read without a call per level. */
const flat = (parent: Inl): string => {
  let out = ''
  const open: Inl[] = []
  let node = parent.first
  for (;;) {
    if (node === null) {
      const up = open.pop()
      if (up === undefined) return out
      node = up.next
    } else if (node.first !== null) {
      open.push(node)
      node = node.first
    } else {
      if (node.type === 'softbreak' || node.type === 'break') out += '\n'
      else if (node.type === 'node') out += node.node === null ? '' : toText(node.node)
      else out += node.value
      node = node.next
    }
  }
}

/**
 * The finished nodes under a parent, with text that ended up side by side joined. `links` is
 * whether bare addresses in the text become links: not inside a link, which cannot hold another.
 */
const finish = (parent: Inl, links: boolean, depth = 0): Node[] => {
  if (depth >= MAX_NESTING) {
    const value = flat(parent)
    return value === '' ? [] : [{ type: 'text', value }]
  }
  const out: Node[] = []
  let last: Node | undefined
  for (let node = parent.first; node !== null; node = node.next) {
    let made: Node
    switch (node.type) {
      case 'text':
        if (node.value === '') continue
        if (last !== undefined && last.type === 'text') {
          last.value += node.value
          continue
        }
        made = { type: 'text', value: node.value }
        break
      case 'link':
        made = {
          type: 'link',
          url: node.url,
          title: node.title,
          children: finish(node, false, depth + 1),
        }
        break
      case 'image': {
        const children = finish(node, false, depth + 1)
        made = { type: 'image', url: node.url, title: node.title, alt: plainText(children) }
        break
      }
      case 'emphasis':
      case 'strong':
      case 'delete':
        made = { type: node.type, children: finish(node, links, depth + 1) }
        break
      case 'softbreak':
        // A line ending inside a paragraph is part of its text, as in mdast.
        if (last !== undefined && last.type === 'text') {
          last.value += '\n'
          continue
        }
        made = { type: 'text', value: '\n' }
        break
      case 'break':
        made = { type: 'break' }
        break
      case 'node':
        if (node.node === null) continue
        made = node.node
        break
      default:
        made = { type: node.type, value: node.value }
    }
    out.push(made)
    last = made
  }
  return links ? linkify(out) : out
}

/**
 * Runs one parse of a document and puts back what the inline parser was reading before it. The
 * parser keeps its place in this module, which is what makes it fast; an extension's rule that
 * parses a text of its own (a caption, a cell) starts a second parse in the middle of the first,
 * and the first one goes on from where it was.
 */
export const isolated = <T>(run: () => T): T => {
  const held = [subject, pos, end, ctx, root, delimiters, brackets, bareLinks, noBacktickCloser]
  const heldText = state.text
  const heldPos = state.pos
  try {
    return run()
  } finally {
    ;[subject, pos, end, ctx, root, delimiters, brackets, bareLinks, noBacktickCloser] = held as [
      string,
      number,
      number,
      InlineContext,
      Inl,
      typeof delimiters,
      typeof brackets,
      boolean,
      typeof noBacktickCloser,
    ]
    state.text = heldText
    state.pos = heldPos
  }
}

const state: InlineState = {
  text: '',
  pos: 0,
  push: (node) => {
    const wrapper = inl('node')
    wrapper.node = node
    append(root, wrapper)
  },
}

/** Reads the inline text of one block into nodes. */
export const parseInlines = (source: string, context: InlineContext): Node[] => {
  // The text of a block ends where its last line does: trailing whitespace is not content.
  let length = source.length
  while (length > 0) {
    const code = source.charCodeAt(length - 1)
    if (code !== 32 && code !== 10 && code !== 9) break
    length--
  }
  subject = length === source.length ? source : source.slice(0, length)
  pos = 0
  end = length
  ctx = context
  root = inl('root')
  delimiters = null
  brackets = null
  noBacktickCloser = null
  bareLinks = context.gfm && mayHoldBareLink(subject)
  const special = context.special
  const rules = context.rules

  while (pos < end) {
    const code = subject.charCodeAt(pos)
    const own = code < 128 ? rules[code] : undefined
    if (own !== undefined) {
      state.text = subject
      state.pos = pos
      let handled = false
      for (const rule of own) {
        if (rule(state)) {
          handled = true
          break
        }
      }
      if (handled) {
        pos = state.pos
        continue
      }
    }
    switch (code) {
      case C_NEWLINE:
        parseNewline()
        break
      case C_BACKSLASH:
        parseBackslash()
        break
      case C_BACKTICK:
        parseBackticks()
        break
      case C_ASTERISK:
      case C_UNDERSCORE:
        parseDelimiters(code)
        break
      case C_TILDE:
        if (context.gfm) parseDelimiters(code)
        else {
          pos++
          text('~')
        }
        break
      case C_OPEN_BRACKET:
        parseOpenBracket()
        break
      case C_BANG:
        parseBang()
        break
      case C_CLOSE_BRACKET:
        parseCloseBracket()
        break
      case C_LESSTHAN:
        parseLessThan()
        break
      case C_AMPERSAND:
        parseEntity()
        break
      default: {
        // A run of plain text, up to the next character that can start something.
        const start = pos
        pos++
        while (pos < end) {
          const next = subject.charCodeAt(pos)
          if (next < 128 && special[next] === 1) break
          pos++
        }
        text(subject.slice(start, pos))
      }
    }
  }
  processEmphasis(null)
  const nodes = finish(root, bareLinks)
  subject = ''
  return nodes
}

/**
 * Reads one link reference definition from the start of a paragraph's text into `refs`. Returns
 * how many characters it took, or 0 when the text does not start with a definition.
 */
export const parseReference = (source: string, refs: Definitions): number => {
  subject = source
  pos = 0
  end = source.length
  const labelLength = parseLinkLabel()
  if (labelLength === 0) return 0
  const label = source.slice(0, labelLength)
  if (source.charCodeAt(pos) !== C_COLON) return 0
  pos++
  spnl()
  const destination = parseLinkDestination()
  if (destination === null) return 0
  const beforeTitle = pos
  spnl()
  let title: string | null = null
  if (pos !== beforeTitle) title = parseLinkTitle()
  if (title === null) pos = beforeTitle
  let atLineEnd = match(reSpaceAtEndOfLine) !== null
  if (!atLineEnd && title !== null) {
    // What follows the title is not the end of the line: the definition is the part before it.
    title = null
    pos = beforeTitle
    atLineEnd = match(reSpaceAtEndOfLine) !== null
  }
  if (!atLineEnd) return 0
  const normalized = normalizeLabel(label)
  if (normalized === '') return 0
  if (!refs.has(normalized)) refs.set(normalized, { url: destination, title: title ?? '' })
  return pos
}

/** The characters that start an inline construct, as a table by ASCII code. */
export const specialCharacters = (extra: string): Uint8Array => {
  const table = new Uint8Array(128)
  for (const char of `\n\\\`*_~[]!<&${extra}`) table[char.charCodeAt(0)] = 1
  return table
}
/**
 * The tree the engine parses Markdown into. One node shape for every kind, so the parser and the
 * renderers stay monomorphic: a kind uses the fields it needs and leaves the rest unset.
 */

/** A place in the text: line and column from 1, offset from 0. */
export interface Point {
  line: number
  column: number
  offset: number
}

export interface Position {
  start: Point
  end: Point
}

/**
 * Any Markdown tree: the engine's own, or the mdast one a unified pipeline hands a plugin. The
 * dialect's passes read and write the fields the two share.
 */
export interface Tree {
  type: string
  children?: unknown[]
}

export type Align = 'left' | 'right' | 'center' | null

export type NodeType =
  | 'root'
  // Blocks.
  | 'paragraph'
  | 'heading'
  | 'thematicBreak'
  | 'blockquote'
  | 'list'
  | 'listItem'
  | 'code'
  | 'html'
  | 'table'
  | 'tableRow'
  | 'tableCell'
  | 'footnoteDefinition'
  | 'footnotes'
  // Inlines.
  | 'text'
  | 'break'
  | 'emphasis'
  | 'strong'
  | 'delete'
  | 'inlineCode'
  | 'link'
  | 'image'
  | 'footnoteReference'
  // Formulas, when an extension reads them, and elements made of raw HTML.
  | 'math'
  | 'inlineMath'
  | 'element'
  // Anything an extension adds.
  | (string & {})

export interface Node {
  type: NodeType
  children?: Node[]
  /** The text of a `text`, `inlineCode`, `code` or `html` node. A line ending in a paragraph is `\n` in its text. */
  value?: string
  /** A heading's level, 1 to 6. */
  depth?: number
  /** A list: numbered or bulleted, its first number, and whether blank lines part its items. */
  ordered?: boolean
  start?: number
  spread?: boolean
  /** A task list item: checked, unchecked, or (unset) not a task. */
  checked?: boolean
  /** A code block's info string: its first word, and the rest. */
  lang?: string
  meta?: string
  /** A link's or image's destination and title. */
  url?: string
  title?: string
  /** An image's description, as plain text. */
  alt?: string
  /** A table's column alignments; a cell's own alignment and whether it is a header cell. */
  align?: Align[]
  cellAlign?: Align
  header?: boolean
  /** A footnote's label as its definition writes it, the same folded for matching, and its number. */
  label?: string
  identifier?: string
  index?: number
  /** A footnote reference: which reference to its footnote this is, from 1. */
  occurrence?: number
  /** A footnote definition: how many references lead to it. */
  count?: number
  /** Where a block sits in the text it was parsed from. */
  position?: Position
  /** Whatever an extension keeps on its node. */
  data?: Record<string, unknown>
}

/** A link reference definition: `[label]: url "title"`. */
export interface Reference {
  url: string
  title: string
}

/** What one inline rule sees: the text being read and where the parser is in it. */
export interface InlineState {
  /** The inline text of one block. */
  text: string
  /** Where the parser is. A rule that matches moves it past what it read. */
  pos: number
  /** Adds a node at the current place. */
  push: (node: Node) => void
}

/**
 * An inline construct: the characters it can start with, and a function that reads it. The
 * function returns false when the text at `state.pos` is not its construct, leaving `pos` alone.
 */
export interface InlineRule {
  chars: string
  parse: (state: InlineState) => boolean
}

/** A fenced block an extension draws its own way: ```` ```tree ````, ```` ```mermaid ````. */
export type FenceRule = (node: Node) => Node | null | undefined

/**
 * An extension to the syntax. Everything past CommonMark is one: GFM, and each form of the
 * flowdown dialect.
 */
export interface Extension {
  name: string
  /** Inline constructs, tried when the parser meets one of their characters. */
  inline?: InlineRule[]
  /** Reads a `$$` line as the fence of a display formula: a `math` node with the lines between. */
  mathFences?: boolean
  /** Fenced blocks by language: the rule gets the `code` node and returns what replaces it. */
  fences?: Record<string, FenceRule>
  /**
   * Rewrites the finished tree: how a blockquote becomes a callout, a list becomes steps. `source`
   * is the text the tree was read from, the one every node's position counts in.
   */
  transform?: (root: Node, source: string) => void
}

/**
 * Link reference definitions from outside the text being read. `get` is asked with a label as it
 * is matched: without its brackets or its case, its whitespace collapsed.
 */
export interface References {
  get(label: string): Reference | undefined
}

export interface ParseOptions {
  /** GitHub's extensions: tables, strikethrough, task lists, bare links, footnotes. On by default. */
  gfm?: boolean
  extensions?: Extension[]
  /**
   * The definitions of the document the text is one block of: `[text][label]` then finds a
   * definition written in another block. They come before the text's own, as the first
   * definition of a label in a document is the one that counts.
   */
  refs?: References | undefined
}
import type { Node } from './types'

/**
 * Rewrites or refuses a URL: `key` is the attribute it is for (`href`, `src`), `node` the link or
 * image. An empty string leaves the attribute empty.
 */
export type UrlTransform = (url: string, key: string, node: Node) => string | null | undefined

const SAFE_PROTOCOL = /^(?:https?|ircs?|mailto|xmpp)$/i

/**
 * The default for a URL: relative ones and `http`, `https`, `mailto`, `irc`, `ircs` and `xmpp`
 * pass, and everything else (`javascript:`, `data:`, `tel:`) is emptied.
 */
export const defaultUrlTransform = (url: string): string => {
  const colon = url.indexOf(':')
  const question = url.indexOf('?')
  const hash = url.indexOf('#')
  const slash = url.indexOf('/')
  return colon === -1 ||
    (slash !== -1 && colon > slash) ||
    (question !== -1 && colon > question) ||
    (hash !== -1 && colon > hash) ||
    SAFE_PROTOCOL.test(url.slice(0, colon))
    ? url
    : ''
}
import type { Node } from './types'

/**
 * Calls `visitor` on every node of a tree, parents before their children. A visitor that returns
 * a number moves the walk to that place among the node's siblings: how a pass that replaces or
