// The index of every transcript: a digest per main session and per subagent, kept in
// <data>/index.json with the byte offset each was read to. Claude Code only appends to a
// transcript, so a file that grew is read from that offset on; one that shrank or was replaced is
// read again from the start. The first run reads everything once; later ones read seconds' worth.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyDigest, feed, settle } from './digest.mjs'
import { entries, statOf, subagentOf } from './paths.mjs'
import { lines, parse, skippable } from './transcript.mjs'

const VERSION = 10 // a change to the digest's shape or content rebuilds the index

// A few lines appended to known transcripts are cheaper to read again than the whole index (megabytes)
// to write, which a hook would otherwise do before every Agent call: what was read is saved when a
// transcript came or went, when more than this was read, or when the caller asks.
const SAVE_READ = 8e6

/** Every transcript under <config>/projects written to since `since` (ms; 0 for all). */
export function transcripts(cfg, since = 0) {
  const root = join(cfg, 'projects')
  const out = []
  const add = (path, kind, project) => {
    const st = statOf(path)
    if (!st?.isFile() || st.mtimeMs < since) return
    const who = kind === 'sub' ? subagentOf(path) : { session: path.slice(path.lastIndexOf('/') + 1, -6), agent: '' }
    out.push({ path, kind, project, size: st.size, mtime: st.mtimeMs, ...who })
  }
  for (const project of entries(root)) {
    const dir = join(root, project)
    for (const f of entries(dir, { withFileTypes: true })) {
      if (f.isFile() && f.name.endsWith('.jsonl')) add(join(dir, f.name), 'main', project)
      else if (f.isDirectory()) {
        const subs = join(dir, f.name, 'subagents')
        for (const s of entries(subs)) if (s.endsWith('.jsonl')) add(join(subs, s), 'sub', project)
      }
    }
  }
  return out
}

function readMeta(path) {
  try {
    return JSON.parse(readFileSync(path.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
  } catch {
    return null
  }
}

/** Reads a transcript from `offset` into digest `d`; the offset after the last complete line. */
export function readInto(path, d, offset = 0) {
  let end = offset
  for (const line of lines(path, { start: offset, skip: skippable })) {
    end = line.end
    if (!skippable(line.text)) feed(d, parse(line.text))
  }
  return end
}

function load(file) {
  try {
    const idx = JSON.parse(readFileSync(file, 'utf8'))
    if (idx.version === VERSION) return idx
  } catch {
    // none yet, or torn: build anew
  }
  return { version: VERSION, files: {} }
}

function save(file, idx) {
  mkdirSync(join(file, '..'), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(idx))
  renameSync(tmp, file)
}

/**
 * The index brought up to date: every transcript since `since`, each entry
 * { path, kind, session, agent, project, size, mtime, meta, d }. `stats` counts what was read.
 * `save` writes the index even when only a little was appended (SAVE_READ).
 */
export function refresh(cfg, data, { since = 0, stats = {}, maxBytes = Infinity, save: always = false } = {}) {
  const file = join(data, 'index.json')
  const idx = load(file)
  const list = transcripts(cfg)
  // What a refresh would read; over `maxBytes` it reads nothing and returns null (the hook's
  // budget: a big catch-up runs in the background instead).
  let pending = 0
  for (const t of list) {
    const e = idx.files[t.path]
    if (t.mtime < since || (e && e.size === t.size && e.mtime === t.mtime)) continue
    pending += e && t.size >= e.offset ? t.size - e.offset : t.size
  }
  stats.pending = pending
  if (pending > maxBytes) return null
  const files = {}
  const out = []
  let added = false
  stats.read = 0
  stats.bytes = 0
  stats.fresh = new Set() // the paths read this time
  for (const t of list) {
    let e = idx.files[t.path]
    const fresh = e && e.size === t.size && e.mtime === t.mtime
    // A file outside the period keeps the entry it has and is not read now.
    if (fresh || t.mtime < since) {
      if (e) files[t.path] = e
      if (fresh && t.mtime >= since) out.push(e)
      continue
    }
    added ||= !e
    const grew = e && t.size >= e.offset
    const d = grew ? e.d : emptyDigest(t.kind)
    const from = grew ? e.offset : 0
    const offset = readInto(t.path, d, from)
    stats.read++
    stats.bytes += offset - from
    stats.fresh.add(t.path)
    e = { ...t, offset, meta: t.kind === 'sub' ? readMeta(t.path) : null, d: settle(d) }
    files[t.path] = e
    out.push(e)
  }
  // Entries of files that are gone are dropped.
  const gone = Object.keys(idx.files).some((path) => !files[path])
  if (added || gone || stats.bytes > SAVE_READ || (always && stats.read)) save(file, { version: VERSION, files })
  return out
}
