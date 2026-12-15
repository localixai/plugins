// Reading a transcript a line at a time from a byte offset, without holding it whole. A long
// session's <session>.jsonl runs to hundreds of megabytes, and Claude Code only ever appends to it,
// so the index keeps the offset after the last complete line and reads only what came since.
// The reader follows tokendoctor's lib/transcript.mjs (copied, not imported: H3).
import { closeSync, openSync, readSync } from 'node:fs'

const CHUNK = 4 << 20

/**
 * Lines longer than this, in bytes, are passed over without being decoded: only a tool's output, a
 * pasted file or a recorded API request gets that long, and none of them says what a session was
 * about. Their offsets still advance.
 */
export const LINE_MAX = 1 << 20

// Bytes enough for HEAD characters of any UTF-8 text (a character takes at most four).
const HEAD = 2000
const HEAD_BYTES = HEAD * 4

/**
 * The complete lines of a file from byte `start`, each as { text, end } where `end` is the offset
 * just past its newline. A last line with no newline yet (Claude Code is still writing it) is not
 * given, so the next read starts at its beginning. `text` is null for a line over `max` bytes, and
 * for one `skip` passes over by its first HEAD characters: such a line is never decoded whole, which
 * spares an index build most of its work (tool output is most of a transcript's bytes).
 */
export function* lines(path, { start = 0, max = LINE_MAX, chunk = CHUNK, skip = null } = {}) {
  const fd = openSync(path, 'r')
  const buf = Buffer.allocUnsafe(chunk)
  let pos = start // the file offset of buf[0]
  let carry = [] // the start of a line that runs past the chunk
  let size = 0 // that line's length so far
  const decode = (line) => (skip?.(line.toString('utf8', 0, Math.min(line.length, HEAD_BYTES))) ? null : line.toString('utf8'))
  try {
    for (let n; (n = readSync(fd, buf, 0, chunk, pos)) > 0; pos += n) {
      const b = buf.subarray(0, n)
      let from = 0
      for (let nl; (nl = b.indexOf(10, from)) !== -1; from = nl + 1) {
        size += nl - from
        let text = null
        if (size <= max) text = decode(carry.length ? Buffer.concat([...carry, b.subarray(from, nl)]) : b.subarray(from, nl))
        carry = []
        size = 0
        yield { text, end: pos + nl + 1 }
      }
      size += n - from
      carry = size <= max ? [...carry, Buffer.from(b.subarray(from))] : []
    }
  } finally {
    closeSync(fd)
  }
}

/** The JSON of a line, or null where it does not parse (a torn write, a foreign line). */
export function parse(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// Rows the index never reads: recorded API traffic, file snapshots, attachments, bookkeeping and
// tool results. Telling them by the start of the line saves parsing most of a transcript's bytes.
const SKIP = new Set([
  'api-request', 'api-request-blob', 'api-request-route', 'api-request-shape', 'file-history-snapshot',
  'file-history-delta', 'data-flow-records', 'atis-latch', 'session-owner', 'mode', 'permission-mode',
  'cost-state', 'queue-operation', 'tools-used', 'attachment', 'progress',
])
const TYPE = /"type":"([a-z-]+)"/

/**
 * Whether a line can be passed over unparsed: an over-long line, a skipped row, a tool result. It
 * looks at the first HEAD characters only, so `lines` can ask it before decoding the rest.
 */
export function skippable(text) {
  if (text === null) return true
  const type = TYPE.exec(text.slice(0, 400))?.[1]
  if (!type || SKIP.has(type)) return true
  // A tool result is a user row whose content starts with a tool_use_id; a person's own text that
  // mentions the word has its quotes escaped and does not match.
  return type === 'user' && text.slice(0, HEAD).includes('"tool_use_id"')
}
