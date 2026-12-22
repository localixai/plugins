import type { SessionMessage } from 'claude-code'
import { fileRead } from '../lib/reads.mjs'

// Slides the context window instead of summarizing it, as llx does (llx/packages/agent/src/history.rs):
// tool outputs and large tool arguments become short pointers that say what they were and how to get
// them back. No summary, and every prompt, answer and decision stays word for word.
//
// What goes first: outputs that are stale for sure (a file read again or changed later, whether it was
// read with Read or printed by a Bash `cat`, `sed -n`, `head` or `tail`), then what an
// edit wrote (it is on disk), then everything else, oldest first, until enough is free.
//
// The prompt cache: any change to an old message re-sends what follows it uncached, and the API looks
// for an earlier cached prefix only 20 blocks behind the request's last cache mark, which Claude Code
// sets at the end. So after a slide, as after a summary, only the system prompt and tools are read from
// the cache, and the rest is written once more. What a slide can do is be rare and leave little behind:
// - it runs only where Claude Code would compact anyway, never on a turn of its own;
// - it frees down to `slideTo` percent of where Claude Code compacts, so many turns pass before the next;
// - a pointer is short and never worth eliding again. In a long session they pile up by the hundred,
//   so what they all mean is said once, on the first of them.

/** Characters below which nothing is worth eliding: a pointer is far shorter. */
const MIN_CHARS = 400
/** Tokens of the recent conversation left alone, and the fewest messages it holds. */
const TAIL_TOKENS = 16_384
const MIN_TAIL = 4
/** Characters per token where no better ratio is known. */
const CHARS_PER_TOKEN = 4
export const MARKER = 'elided by tokendoctor to save context'
/**
 * What every pointer means, said on the first one in the conversation. Told only that an output is gone,
 * a model may take its own notes on it for made up and read everything again.
 */
export const NOTE =
  'You saw every output marked like this in full when its call ran; it was removed from the conversation afterwards. ' +
  'What you wrote after it was written from the full text and stays true. Call the tool again only if you need its exact text now.'
/** How 0.8.0 and older said it, on every pointer: a session resumed from then has its note already. */
const OLD_NOTE = 'You saw this output in full when the call ran'

/**
 * Tools whose result cannot be had again by calling the tool, or whose input is the only record of what
 * was asked (SendMessage: what a subagent was told): never elided.
 */
const KEEP = new Set(['Agent', 'Task', 'SendMessage', 'AskUserQuestion', 'ExitPlanMode', 'EnterPlanMode', 'TodoWrite'])
/** Tools that write a file: what they wrote is on disk, and a read before them is stale. */
const WRITERS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

type Call = { tool: string; input: Record<string, unknown> }

export type Slide = {
  messages: SessionMessage[]
  /** Messages changed, the oldest turns removed and the tokens freed (estimated). */
  elided: number
  turns: number
  freed: number
}

/**
 * Elide enough of `messages` to free `need` tokens (at least `least` when that spares the outputs the
 * model has not answered yet): stale reads first, then what edits wrote, then the rest, each oldest
 * first; null when eliding everything outside the last few messages does not free `need`.
 * `tokensPerChar` turns the characters counted here into the model's tokens.
 *
 * Every message comes back built anew, with no engine handle: a message handed back with its handle
 * keeps its API message id, and Claude Code, reading the transcript again (`--resume`, `-c`, a later
 * compaction), joins rows that share an id across compactions, pulling every earlier copy back in.
 */
export function slide(messages: readonly SessionMessage[], need: number, tokensPerChar = 1 / CHARS_PER_TOKEN, least = need): Slide | null {
  const calls = new Map<string, Call>()
  for (const m of messages) for (const u of m.toolUses) calls.set(u.tool_use_id, { tool: u.tool, input: u.input })
  // A call is done only once its result follows it: the engine also hands over calls still in flight,
  // and a message handed back without a handle is rebuilt from its blocks, so an input elided there
  // would be what runs (TD-014).
  const done = answered(messages)
  const stale = staleReads(messages, done)

  const elided = messages.map(m => elide(m, calls, done))
  const saving = messages.map((m, i) => (elided[i] ? (chars(m) - chars(elided[i]!)) * tokensPerChar : 0))
  // 0: a read made stale by a later read or edit of the same file; 1: what an edit wrote; 2: the rest.
  const rank = messages.map(m => {
    if (m.toolResults?.some(r => stale.has(r.tool_use_id))) return 0
    if (m.toolUses.some(u => WRITERS.has(u.tool) && done.has(u.tool_use_id))) return 1
    return 2
  })

  const attempt = (end: number, enough: number = need) => {
    const order = [...Array(end).keys()].filter(i => saving[i]! > 0).sort((a, b) => rank[a]! - rank[b]! || a - b)
    const chosen = new Set<number>()
    let freed = 0
    for (const i of order) {
      if (freed >= need) break
      chosen.add(i)
      freed += saving[i]!
    }
    return freed >= enough ? { chosen, freed } : null
  }
  // Outputs the model has not answered with a word yet are kept, even if that frees only `least`:
  // nothing it concluded from them is in the conversation, so a pointer saying so would be false and
  // the model would read them all again. Where that or the tail cannot be spared enough, they give
  // way, all but the last messages.
  // Freed enough already (what the caller counts besides, such as images, covers it): every
  // message is still handed back rebuilt, nothing elided.
  if (need <= 0) return { messages: messages.map(rebuild), elided: 0, turns: 0, freed: 0 }
  const tail = tailStart(messages, tokensPerChar)
  const built = (chosen: Set<number>) => messages.map((m, i) => (chosen.has(i) ? elided[i]! : rebuild(m)))
  const found = attempt(Math.min(tail, unanswered(messages)), Math.max(1, Math.min(least, need))) ?? attempt(tail)
  if (found) return { messages: noted(built(found.chosen)), elided: found.chosen.size, turns: 0, freed: Math.round(found.freed) }

  // Eliding every output outside the tail is not enough: what stays is the conversation itself and
  // its pointers, which grow with every turn. Rather than a summary, the oldest turns go whole,
  // with a card saying what they held, as localix's checkpoints evict turns into epoch cards.
  const all = attempt(tail, 0)!
  const evicted = evict(built(all.chosen), need - all.freed, tokensPerChar, tail, least - all.freed)
  if (evicted) {
    return { messages: noted(evicted.messages), elided: all.chosen.size, turns: evicted.turns, freed: Math.round(all.freed + evicted.freed) }
  }
  // No turns to remove (one long task): every output outside the tail, if that frees `least`.
  const most = attempt(tail, Math.max(1, least))
  if (most) return { messages: noted(built(most.chosen)), elided: most.chosen.size, turns: 0, freed: Math.round(most.freed) }
  const last = attempt(Math.max(0, messages.length - MIN_TAIL))
  return last ? { messages: noted(built(last.chosen)), elided: last.chosen.size, turns: 0, freed: Math.round(last.freed) } : null
}

/**
 * `messages` without their oldest turns, enough to free `need` tokens: a turn starts at a prompt the
 * person typed with every call before it answered before it, so no call is parted from its result and
 * none in flight goes. What the turns held, the prompts, the files read
 * and changed, goes on a card at the head of the first prompt kept. Where the turns before `end` do
 * not free `need` (what stays includes what no slide can free: the system prompt, what Claude Code
 * attaches), all of them go if that frees `least`; else null.
 */
export function evict(messages: SessionMessage[], need: number, tokensPerChar: number, end: number, least = need) {
  if (need <= 0) return { messages, turns: 0, freed: 0 }
  const closed = settled(messages)
  const starts = messages.map((m, i) => (i > 0 && i < end && closed[i] && isPrompt(m) ? i : -1)).filter(i => i > 0)
  let removed = 0
  let best: { messages: SessionMessage[]; turns: number; freed: number } | null = null
  for (const [n, cut] of starts.entries()) {
    removed += messages.slice(n ? starts[n - 1]! : 0, cut).reduce((sum, m) => sum + chars(m), 0)
    const head = messages[cut]!
    const text = `${card(messages.slice(0, cut), n + 1)}\n\n${head.text}`
    const freed = (removed - (text.length - head.text.length)) * tokensPerChar
    best = { messages: [{ ...head, text }, ...messages.slice(cut + 1)], turns: n + 1, freed }
    if (freed >= need) return best
  }
  return best && best.freed >= least ? best : null
}

/**
 * Words the person typed: a user message with no tool result. Notices Claude Code adds as user
 * messages (a finished task, a command's output, a reminder) are not their words.
 */
function typed(m: SessionMessage) {
  return m.role === 'user' && !m.toolResults?.length && m.text.trim().length > 0 && !/^<(task-notification|local-command|system-reminder)/.test(m.text.trim())
}

/** A prompt a turn starts at: words the person typed, not an earlier card. */
function isPrompt(m: SessionMessage) {
  return typed(m) && !m.text.startsWith(`[${CARD}`)
}

/**
 * For each index: whether every call before it has its result before it too. A call with no result
 * anywhere counts only while it may still be running: once a response ends after a prompt typed after
 * it, the API has moved past its response, so it is lost (a crash, a cut transcript) and no result
 * will come. A response ends at an assistant row with no call and no call after it before the next
 * typed prompt. Not any assistant row: one response's parallel calls are rows of their own, results
 * between, and a prompt queued while a response runs is written among its rows.
 */
function settled(messages: readonly SessionMessage[]) {
  const results = new Set(messages.flatMap(m => (m.toolResults ?? []).map(r => r.tool_use_id)))
  // The last prompt with an ended response after it: a call before it with no result is lost.
  let prompt = -1
  let ending = -1
  let answered = -1
  messages.forEach((m, i) => {
    if (typed(m)) {
      answered = Math.max(answered, ending)
      ending = -1
      prompt = i
    } else if (m.role === 'assistant' && prompt >= 0) ending = m.toolUses.length ? -1 : prompt
  })
  answered = Math.max(answered, ending)
  const open = new Set<string>()
  return messages.map((m, i) => {
    const clear = open.size === 0
    for (const u of m.toolUses) if (results.has(u.tool_use_id) || i > answered) open.add(u.tool_use_id)
    for (const r of m.toolResults ?? []) open.delete(r.tool_use_id)
    return clear
  })
}

/**
 * The ids of calls whose result stands in a message after the call's: the calls that have run. A lost
 * call (see `settled`) is not among them: its input stays, as no result says what came of it.
 */
function answered(messages: readonly SessionMessage[]) {
  const at = new Map<string, number>()
  messages.forEach((m, i) => m.toolUses.forEach(u => at.set(u.tool_use_id, i)))
  const done = new Set<string>()
  messages.forEach((m, i) => {
    for (const r of m.toolResults ?? []) if ((at.get(r.tool_use_id) ?? i) < i) done.add(r.tool_use_id)
  })
  return done
}

const CARD = 'tokendoctor removed'

/** What removed turns held, in a few lines: what the person asked, which files were read and changed. */
function card(removed: readonly SessionMessage[], turns: number) {
  const short = (t: string) => (t.length > 160 ? `${t.slice(0, 157).trimEnd()}...` : t).replace(/\s+/g, ' ')
  const prompts = removed.filter(typed)
  // A prompt that carries an earlier card: that card's first line stands for the turns it removed.
  const asked = prompts.flatMap(m => {
    if (!m.text.startsWith(`[${CARD}`)) return [short(m.text)]
    const cut = m.text.indexOf('\n\n')
    const rest = cut < 0 ? '' : m.text.slice(cut + 2)
    return [`(earlier: ${m.text.slice(1, m.text.indexOf('\n')).replace(/,? with no summary\.?$/, '')})`, ...(rest.trim() ? [short(rest)] : [])]
  })
  const shown = asked.length > 12 ? [...asked.slice(0, 4), `... ${asked.length - 8} more ...`, ...asked.slice(-4)] : asked
  const read = new Set<string>()
  const changed = new Set<string>()
  for (const m of removed) for (const u of m.toolUses) {
    const file = fileOf(u.input)
    if (file && WRITERS.has(u.tool)) changed.add(file)
    for (const f of readsOf(u)) read.add(f)
  }
  const list = (files: Set<string>) => [...files].slice(-30).join(', ') || 'none'
  return [
    `[${CARD} the ${turns} oldest turn${turns === 1 ? '' : 's'} of this conversation to save context, with no summary.`,
    'What happened in them is on disk and in what follows; what they asked:',
    ...shown.map(a => `- ${a}`),
    `Files read: ${list(read)}. Files changed: ${list(changed)}.]`,
  ].join('\n')
}

/** Tokens an image costs the model: about what a 1280-pixel screenshot does (calibration refines the rest). */
export const IMAGE_TOKENS = 1500

/**
 * Images the messages from `from` on still carry: Claude Code names each one a tool returned
 * (`[Image: source: <file>]`) beside it. A message handed back without its handle carries none, so
 * those named before `from` (the last slide) are already gone, as are those behind a pointer.
 */
export function imagesIn(messages: readonly SessionMessage[], from = 0) {
  let n = 0
  for (const m of messages.slice(Math.max(0, from))) {
    for (const r of m.toolResults ?? []) if (!r.text.includes(MARKER)) n += r.text.match(/\[Image: source: /g)?.length ?? 0
  }
  return n
}

/** What Claude Code adds back after a compaction beyond what was estimated, learned as localix does: a moving average. */
export function calibrate(previous: number | undefined, seen: number) {
  const next = previous === undefined ? seen : previous + 0.35 * (seen - previous)
  return Math.round(Math.min(200_000, Math.max(0, next)))
}

/**
 * The conversation without the copies Claude Code may hand back after earlier compactions: a message
 * whose every tool call and result was seen already, by id, which the API never reuses. A message
 * with none is always kept: the same words twice ("yes", "go on") are two prompts as often as one
 * copied, and a prompt dropped here is gone for good, while a copy kept costs only its tokens.
 */
export function dedupe(messages: readonly SessionMessage[]): SessionMessage[] {
  const ids = new Set<string>()
  const out: SessionMessage[] = []
  for (const m of messages) {
    const own = [...m.toolUses.map(u => u.tool_use_id), ...(m.toolResults ?? []).map(r => `r:${r.tool_use_id}`)]
    if (own.length && own.every(id => ids.has(id))) continue
    for (const id of own) ids.add(id)
    out.push(m)
  }
  return out
}

/** The files a call reads: a Read's file, or the files a Bash command only prints. */
function readsOf(u: { tool: string; input: Record<string, unknown> }): string[] {
  if (u.tool === 'Read') {
    const file = fileOf(u.input)
    return file ? [file] : []
  }
  if (u.tool === 'Bash' && typeof u.input.command === 'string') return fileRead(u.input.command) ?? []
  return []
}

/** One file named twice: the same path, or a relative one (a Bash print) that ends the other. */
const sameFile = (a: string, b: string) => a === b || a.endsWith(`/${b.replace(/^\.\//, '')}`) || b.endsWith(`/${a.replace(/^\.\//, '')}`)

/** The results of reads whose every file is read again or changed by a later call that has run. */
function staleReads(messages: readonly SessionMessage[], done: ReadonlySet<string>) {
  const stale = new Set<string>()
  const later: string[] = []
  const seen = (file: string) => later.some(f => sameFile(f, file))
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const u of [...messages[i]!.toolUses].reverse()) {
      const reads = readsOf(u)
      if (reads.length && reads.every(seen)) stale.add(u.tool_use_id)
      if (!done.has(u.tool_use_id)) continue
      later.push(...reads)
      const file = WRITERS.has(u.tool) ? fileOf(u.input) : undefined
      if (file) later.push(file)
    }
  }
  return stale
}

/** The message as plain parts, for the engine to build anew. */
function rebuild(m: SessionMessage): SessionMessage {
  const toolUses = m.toolUses.map(u => ({ tool_use_id: u.tool_use_id, tool: u.tool, input: u.input }))
  if (!m.toolResults?.length) return { role: m.role, text: m.text, toolUses }
  const toolResults = m.toolResults.map(r => ({ tool_use_id: r.tool_use_id, text: r.text, isError: r.isError }))
  return { role: m.role, text: m.text, toolUses, toolResults }
}

/**
 * The message with its large tool outputs and arguments elided, or null when nothing in it is worth it.
 * An argument goes only from a call in `done`: one still in flight runs with what it is handed.
 */
function elide(m: SessionMessage, calls: Map<string, Call>, done: ReadonlySet<string>): SessionMessage | null {
  if (m.role === 'user' && m.toolResults?.length) {
    let changed = false
    const toolResults = m.toolResults.map(r => {
      const call = calls.get(r.tool_use_id)
      if (r.text.length < MIN_CHARS || r.text.includes(MARKER) || KEEP.has(call?.tool ?? '')) {
        return { tool_use_id: r.tool_use_id, text: r.text, isError: r.isError }
      }
      changed = true
      return { tool_use_id: r.tool_use_id, text: pointer(call, r.text), isError: r.isError }
    })
    return changed ? { role: m.role, text: m.text, toolUses: [], toolResults } : null
  }
  if (m.role === 'assistant' && m.toolUses.length) {
    let changed = false
    const toolUses = m.toolUses.map(u => {
      const plain = { tool_use_id: u.tool_use_id, tool: u.tool, input: u.input }
      if (KEEP.has(u.tool) || !done.has(u.tool_use_id)) return plain
      const input: Record<string, unknown> = {}
      let large = false
      for (const [key, value] of Object.entries(u.input)) {
        if (isLarge(value) && !(typeof value === 'string' && value.includes(MARKER))) {
          large = true
          input[key] = WRITERS.has(u.tool) ? `[${MARKER}: what this wrote is on disk]` : `[${MARKER}]`
        } else input[key] = value
      }
      if (!large) return plain
      changed = true
      return { tool_use_id: u.tool_use_id, tool: u.tool, input }
    })
    return changed ? { role: m.role, text: m.text, toolUses } : null
  }
  return null
}

/** An argument long enough to be elided with its call. */
const isLarge = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value ?? null)).length >= MIN_CHARS

/**
 * What an elided output says: that it was elided and how long it was. What it was stands in the call right
 * before it; where that call's own argument is long enough to be elided too, the pointer names it.
 */
function pointer(call: Call | undefined, output: string) {
  const file = call ? fileOf(call.input) : undefined
  const printed = call?.tool === 'Bash' ? readsOf(call) : []
  const gone = call && Object.values(call.input).some(isLarge)
  const what = !gone ? '' : file ? ` of ${call.tool} of ${file}` : printed.length ? ` of Bash print of ${printed.join(', ')}` : ` of ${call.tool} output`
  // Claude Code keeps an image a tool returned as a file and names it in the result: the name stays,
  // so the model can look at it again without taking the screenshot again.
  const images = [...output.matchAll(/\[Image: source: [^\]\n]+\]/g)].map(m => m[0])
  const kept = images.length ? ` The image${images.length > 1 ? 's are' : ' is'} on disk, Read to see again: ${images.join(' ')}` : ''
  return `[${MARKER}: ${output.length} characters${what}.${kept}]`
}

/** The messages with NOTE on the first pointer among them: an earlier slide's first may have gone with its turn. */
function noted(messages: SessionMessage[]): SessionMessage[] {
  const at = messages.findIndex(m => m.toolResults?.some(r => r.text.includes(MARKER)))
  const results = messages[at]?.toolResults ?? []
  const first = results.findIndex(r => r.text.includes(MARKER))
  const text = results[first]?.text
  if (text === undefined || text.includes(NOTE) || text.includes(OLD_NOTE)) return messages
  const end = text.lastIndexOf(']')
  const toolResults = results.map((r, i) => (i === first ? { ...r, text: `${text.slice(0, end)} ${NOTE}${text.slice(end)}` } : r))
  return messages.map((m, i) => (i === at ? { ...m, toolResults } : m))
}

function fileOf(input: Record<string, unknown>) {
  const file = input.file_path ?? input.notebook_path ?? input.path
  return typeof file === 'string' ? file : undefined
}

/** Where the protected tail starts: TAIL_TOKENS, and at least MIN_TAIL messages, from the end. */
function tailStart(messages: readonly SessionMessage[], tokensPerChar: number) {
  let size = 0
  let start = messages.length
  while (start > 0) {
    size += chars(messages[start - 1]!) * tokensPerChar
    if (size > TAIL_TOKENS && messages.length - start >= MIN_TAIL) break
    start--
  }
  return start
}

/** Where the outputs the model has not yet answered with any text start: after its last words. */
function unanswered(messages: readonly SessionMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i]!.role === 'assistant' && messages[i]!.text.trim()) return i + 1
  return 0
}

/** A message's size in characters, as the model reads it. */
export function chars(m: SessionMessage) {
  let n = m.text.length
  for (const u of m.toolUses) n += u.tool.length + JSON.stringify(u.input).length
  for (const r of m.toolResults ?? []) n += r.text.length
  return n
}
