// Waking a transcript inside this session. SendMessage resumes a subagent only from a transcript in
// the session's own subagents folder, so a past one is copied there first: a subagent as it is, a
// main session as a subagent (its conversation rows marked as a side chain under a new agent id).
// The original is only read (D1); the copy is what goes on, so the past session stays as it was.
import { randomBytes } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { basename, join } from 'node:path'
import { lines, parse } from './transcript.mjs'

// A row up to this size is kept whole: an adopted chain must not lose a link.
const ROW_MAX = 512 << 20
const CONVERSATION = new Set(['user', 'assistant', 'system', 'attachment'])

const metaPath = (jsonl) => jsonl.replace(/\.jsonl$/, '.meta.json')

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

/**
 * Copies a subagent's transcript into `dest` (this session's subagents folder) under its own id.
 * Returns { id, reused } — reused when this session already holds it.
 */
export function adoptSubagent(src, dest, { title = '' } = {}) {
  const id = basename(src).replace(/^agent-/, '').replace(/\.jsonl$/, '')
  const target = join(dest, `agent-${id}.jsonl`)
  if (existsSync(target)) return { id, reused: true }
  mkdirSync(dest, { recursive: true })
  copyFileSync(src, target)
  const meta = readJson(metaPath(src)) || { agentType: 'general-purpose', description: title || `agent ${id}` }
  // It is not running here: a send resumes it.
  writeFileSync(metaPath(target), JSON.stringify({ ...meta, finished: true }))
  return { id, reused: false }
}

/**
 * Writes a main session's conversation into `dest` as a new subagent's transcript. Every
 * conversation row is kept, compaction boundaries included, so the resume builds the context as
 * Claude Code would for the session itself. Returns { id, rows }.
 */
export function adoptSession(src, dest, { title = '', model = '', session = '' } = {}) {
  const id = `a${randomBytes(8).toString('hex')}`
  mkdirSync(dest, { recursive: true })
  const target = join(dest, `agent-${id}.jsonl`)
  const fd = openSync(target, 'w')
  let rows = 0
  try {
    for (const line of lines(src, { max: ROW_MAX })) {
      const row = parse(line.text)
      if (!row || !CONVERSATION.has(row.type) || row.isSidechain) continue
      writeSync(fd, `${JSON.stringify({ ...row, isSidechain: true, agentId: id })}\n`)
      rows++
    }
  } finally {
    closeSync(fd)
  }
  const description = `${title || 'past session'} (session ${session.slice(0, 8)})`
  writeFileSync(metaPath(target), JSON.stringify({ agentType: 'general-purpose', description, ...(model ? { model } : {}), finished: true }))
  return { id, rows }
}
