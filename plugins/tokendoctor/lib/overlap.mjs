// Work the main conversation did again after a subagent: files a subagent read that the main
// conversation read itself once the subagent had returned. A file the main conversation went on to
// edit is left out, since Claude Code has a file read before it is edited. Paths, times and sizes
// only, never text. Pure: rows in, figures out.
import { fileRead } from './reads.mjs'
import { resultChars } from './transcript.mjs'

const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

/** The reads of one conversation (Read, or a Bash command that only prints files): time, files, output size. */
export function readsOf(rows) {
  const uses = {}
  // A slide writes the calls it keeps into the transcript again: each counts at its first place.
  const counted = new Set()
  const out = []
  for (const r of rows) {
    const content = r.message?.content
    if (!Array.isArray(content)) continue
    for (const c of content) {
      if (c.type === 'tool_use') {
        const files = c.name === 'Read' ? (c.input?.file_path ? [c.input.file_path] : null) : c.name === 'Bash' ? fileRead(c.input?.command ?? '') : null
        if (files?.length) uses[c.id] = files
      } else if (c.type === 'tool_result' && uses[c.tool_use_id] && !counted.has(c.tool_use_id)) {
        counted.add(c.tool_use_id)
        const at = Date.parse(r.timestamp)
        if (Number.isFinite(at)) out.push({ at, files: uses[c.tool_use_id], chars: c.chars ?? resultChars(c) })
      }
    }
  }
  return out
}

/** Files the conversation edited, by path. */
function editedOf(rows) {
  const out = new Set()
  for (const r of rows) for (const c of Array.isArray(r.message?.content) ? r.message.content : []) {
    if (c.type === 'tool_use' && EDITS.has(c.name) && c.input?.file_path) out.add(c.input.file_path)
  }
  return out
}

/** A blank tally: runs that read files, runs whose files were read again, the files, the output size. */
export const blankOverlap = () => ({ runs: 0, redone: 0, files: 0, chars: 0 })

/**
 * Adds to `t` what the main conversation (`mainRows`) read again of each subagent's reads.
 * `subagents` is [{ rows }]; a run counts from the time of its last row.
 */
export function overlap(mainRows, subagents, t = blankOverlap()) {
  const main = readsOf(mainRows)
  const edited = editedOf(mainRows)
  // A read of the main conversation counts its size once, however many subagents had read its files.
  const counted = new Set()
  for (const { rows } of subagents) {
    const files = new Set(readsOf(rows).flatMap((x) => x.files))
    if (!files.size) continue
    // A long run has too many rows to spread into Math.max.
    const end = rows.reduce((m, r) => { const at = Date.parse(r.timestamp); return at > m ? at : m }, -Infinity)
    if (!Number.isFinite(end)) continue
    t.runs++
    const again = new Set()
    for (const x of main) {
      if (x.at <= end) continue
      const hit = x.files.filter((f) => files.has(f) && !edited.has(f))
      if (!hit.length) continue
      for (const f of hit) again.add(f)
      if (!counted.has(x)) { counted.add(x); t.chars += x.chars }
    }
    if (again.size) { t.redone++; t.files += again.size }
  }
  return t
}

export function mergeOverlap(into, t) {
  for (const k of Object.keys(into)) into[k] += t?.[k] ?? 0
  return into
}
