// What a transcript says about the work in it, built one row at a time so the index can feed it only
// the rows appended since its last read (lib/index.mjs). Pure: rows in, a plain object out, nothing
// read or written here.
import { shellWrites } from './shell.mjs'
import { addWords as addTo, clip, trimBag } from './text.mjs'

const FIRST = 3 // the first tasks kept
const RECENT = 6 // the latest tasks kept
const BAG_SOFT = 4000 // a bag is trimmed back to BAG_KEEP when it grows past this
export const BAG_KEEP = 600
const TBAG_KEEP = 300
const PATHS_KEEP = 300
const STEPS = 80 // the latest distinct steps kept

/** An empty digest for a main session or a subagent. */
export function emptyDigest(kind) {
  return {
    kind,
    head: '', // the first row's uuid: a copy of a transcript starts with the same one
    titles: {}, // custom-title, agent-name, ai-title, summary: the latest of each
    home: '', // the folder the session started in: its project, where a resume runs
    cwd: '',
    branch: '',
    model: '',
    started: 0,
    last: 0,
    first: [],
    recent: [],
    bag: {},
    tbag: {}, // the words of what it was asked and what it reported: its tasks, not its tool talk
    steps: [], // what the agent set out to do, in its own words: command and delegation descriptions
    writes: {},
    reads: {},
    context: 0, // tokens the model saw on its last response
    compactions: 0,
    turns: 0,
    said: '', // the last thing the agent said
    report: '', // a subagent's last report (SubagentHandback)
  }
}

const TITLE_FIELDS = { 'custom-title': 'customTitle', 'agent-name': 'agentName', 'ai-title': 'aiTitle', summary: 'summary' }
const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

// The text a person or a parent wrote, less what the client wrapped around it: reminders,
// notifications, command echoes. A skill's arguments stay.
export function cleanPrompt(raw) {
  return String(raw)
    .replace(/<(system-reminder|task-notification|local-command-stdout|local-command-stderr|bash-stdout|bash-stderr)>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]{1,80}>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  if (content.some((b) => b?.type === 'tool_result')) return ''
  return content
    .filter((b) => b?.type === 'text')
    .map((b) => b.text)
    .join('\n')
}

// How many words each bag holds, kept up to date as words are added. Counting a bag's keys on every
// row (it holds up to BAG_SOFT) was most of an index build's time.
const sizes = new WeakMap()
function sizeOf(bag) {
  let n = sizes.get(bag)
  if (n === undefined) sizes.set(bag, (n = Object.keys(bag).length))
  return n
}
function addWords(bag, text, weight) {
  sizes.set(bag, sizeOf(bag) + addTo(bag, text, weight))
}

const bump = (map, key) => {
  map[key] = (map[key] || 0) + 1
  return map[key] === 1
}

// A path's last three parts: the folders above them (the home folder, the workspace) are on every
// path and say nothing about the work.
const pathWords = (path) => path.split('/').slice(-3).join(' ')

const COORDINATOR = /^The coordinator sent a message while you were working:\s*/
// The client's mark of a stopped turn, written as if the person typed it.
const INTERRUPTED = /^\[Request interrupted by user[^\]]*\]$/

function onUser(d, row) {
  // A message the parent sends a running or resumed subagent is a meta row from the coordinator.
  const kind = row.origin?.kind
  if (row.isMeta && kind !== 'coordinator') return
  const text = cleanPrompt(textOf(row.message?.content)).replace(COORDINATOR, '')
  if (!text || INTERRUPTED.test(text)) return
  if (row.isCompactSummary) {
    addWords(d.bag, text.slice(0, 4000), 1)
    return
  }
  // In a main session only what a person typed is a task; the client's own messages (finished
  // tasks, hand-backs, messages from other sessions) carry an origin of another kind.
  if (d.kind === 'main' && kind && kind !== 'human') return
  const task = clip(text, 300)
  addWords(d.tbag, text.slice(0, 600), 1)
  if (d.first.length < FIRST) d.first.push(task)
  d.recent.push(task)
  if (d.recent.length > RECENT) d.recent.shift()
  addWords(d.bag, text.slice(0, 2000), 2)
}

function step(d, text) {
  const s = clip(text, 100)
  if (!s || d.steps.includes(s)) return
  d.steps.push(s)
  if (d.steps.length > STEPS) d.steps.shift()
}

function onTool(d, block) {
  const input = block.input || {}
  const name = block.name
  if (WRITE_TOOLS.has(name)) {
    const path = input.file_path || input.notebook_path
    if (typeof path === 'string' && bump(d.writes, path)) addWords(d.bag, pathWords(path), 2)
  } else if (name === 'Read') {
    if (typeof input.file_path === 'string' && bump(d.reads, input.file_path)) addWords(d.bag, pathWords(input.file_path), 1)
  } else if (name === 'Bash') {
    addWords(d.bag, input.description, 1)
    step(d, input.description)
    // A file written by `cat >`, `tee`, `cp`, `sed -i` is as much the agent's as one from Write.
    for (const path of shellWrites(input.command, d.cwd)) if (bump(d.writes, path)) addWords(d.bag, pathWords(path), 2)
  } else if (name === 'Agent' || name === 'Task') {
    addWords(d.bag, input.description, 1)
    addWords(d.bag, String(input.prompt || '').slice(0, 400), 1)
    step(d, input.description && `agent: ${input.description}`)
  } else if (name === 'SendMessage') {
    addWords(d.bag, input.summary, 1)
    step(d, input.summary && `to ${input.to}: ${input.summary}`)
  } else if (name === 'Skill') {
    addWords(d.bag, input.skill, 1)
    step(d, input.skill && `skill: ${input.skill}`)
  } else if (name === 'SubagentHandback' && input.message) {
    // A subagent's report: what it did, in its own words.
    d.report = clip(input.message, 600)
    addWords(d.bag, String(input.message).slice(0, 1500), 1)
    addWords(d.tbag, String(input.message).slice(0, 600), 1)
  }
}

function onAssistant(d, row) {
  const m = row.message || {}
  if (m.model && m.model !== '<synthetic>') d.model = m.model
  const u = m.usage
  if (u) d.context = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0)
  d.turns++
  for (const block of Array.isArray(m.content) ? m.content : []) {
    if (block?.type === 'text' && block.text?.trim()) {
      d.said = clip(block.text, 600)
      addWords(d.bag, block.text.slice(0, 400), 1)
    } else if (block?.type === 'tool_use') onTool(d, block)
  }
}

/** Takes one parsed row into the digest. */
export function feed(d, row) {
  if (!row || typeof row !== 'object') return d
  const field = TITLE_FIELDS[row.type]
  if (field) {
    if (row[field] && d.titles[row.type] !== clip(row[field], 120)) {
      d.titles[row.type] = clip(row[field], 120)
      addWords(d.tbag, row[field], 1)
    }
    return d
  }
  // A main transcript from an older client may hold its subagents' rows; they are theirs.
  if (d.kind === 'main' && row.isSidechain) return d
  if (row.uuid && !d.head) d.head = row.uuid
  const t = row.timestamp ? Date.parse(row.timestamp) : NaN
  if (Number.isFinite(t)) {
    if (!d.started || t < d.started) d.started = t
    if (t > d.last) d.last = t
  }
  if (row.cwd) {
    if (!d.home) d.home = row.cwd
    d.cwd = row.cwd
  }
  if (row.gitBranch) d.branch = row.gitBranch
  if (row.type === 'user') onUser(d, row)
  else if (row.type === 'assistant') onAssistant(d, row)
  else if (row.type === 'system' && row.subtype === 'compact_boundary') d.compactions++
  if (sizeOf(d.bag) > BAG_SOFT) d.bag = trimBag(d.bag, BAG_KEEP * 2)
  if (sizeOf(d.tbag) > BAG_SOFT) d.tbag = trimBag(d.tbag, TBAG_KEEP * 2)
  return d
}

/** The sum of a bag's weights: a transcript's length for the ranking. */
export function weightOf(bag) {
  let n = 0
  for (const v of Object.values(bag)) n += v
  return n
}

/**
 * The digest as it is stored: bags and path lists bounded, and the bag's weight, which the ranking
 * would otherwise sum on every search (most of its time).
 */
export function settle(d) {
  const bag = trimBag(d.bag, BAG_KEEP)
  return {
    ...d,
    bag,
    weight: weightOf(bag),
    tbag: trimBag(d.tbag, TBAG_KEEP),
    writes: trimBag(d.writes, PATHS_KEEP),
    reads: trimBag(d.reads, PATHS_KEEP),
  }
}

/** The name a digest goes by: a title it was given, else its first task. */
export function titleOf(d, meta) {
  const t = d.titles
  return t['custom-title'] || t['agent-name'] || meta?.description || t['ai-title'] || t.summary || clip(d.first[0] || '', 80) || '(untitled)'
}
