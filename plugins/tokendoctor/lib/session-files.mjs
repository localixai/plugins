// Finding the transcripts under <config>/projects and keeping each response counted once: which files
// there are (oldest first), which of a file's lines an earlier file of the project gave already, and
// a session's subagent files at any depth.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { responseId } from './requests.mjs'
import { readOr } from './transcript.mjs'

/** The start of a period of `days` days back from now, in ms; 0 for all time. */
export const sinceOf = (days) => (days ? Date.now() - days * 864e5 : 0)

// The entries of a folder, or none where it is gone or cannot be read (Claude Code's cleanup removes
// folders while a report runs).
function entries(dir, options) {
  try {
    return readdirSync(dir, options)
  } catch {
    return []
  }
}

export function sessionFiles(configDir, { days, project } = {}) {
  const root = join(configDir, 'projects')
  if (!existsSync(root)) return []
  const since = sinceOf(days)
  const slug = project ? project.replace(/[^A-Za-z0-9]/g, '-') : null
  const files = []
  for (const dir of entries(root)) {
    if (slug && dir !== slug) continue
    const path = join(root, dir)
    // A broken link or a folder removed meanwhile is passed over.
    if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) continue
    const here = []
    for (const f of entries(path)) {
      if (!f.endsWith('.jsonl')) continue
      const file = join(path, f)
      // A file Claude Code removes meanwhile (cleanupPeriodDays) is passed over.
      const st = statSync(file, { throwIfNoEntry: false })
      if ((st?.mtimeMs ?? -1) >= since) here.push({ file, born: st.birthtimeMs || st.mtimeMs, mtime: st.mtimeMs })
    }
    // Oldest first, so that where a forked or resumed session copied another's lines, the file they
    // came from keeps them (`uncounted`). Birth time where the file system keeps one, else the last write;
    // where two were born together (a restore, a copy, a coarse clock), the one last written earlier.
    here.sort((a, b) => a.born - b.born || a.mtime - b.mtime || (a.file < b.file ? -1 : 1))
    for (const { file } of here) files.push({ file, project: dir })
  }
  return files
}

// The keys a row is counted by: its own line (uuid) and, for a response, the API response it belongs
// to, so a response counts once however many lines or files repeat it (lib/dashboard.mjs counts by the
// same id).
const keysOf = (r) => [r.uuid, r.type === 'assistant' && r.message?.usage ? responseId(r) : undefined].filter(Boolean)

/**
 * A transcript's rows less what is counted already: lines an earlier file of the project gave (a forked
 * or resumed session starts with a copy of the transcript it came from, uuids and all) and lines before
 * `since` (ms, 0 for none). Where any went, Claude Code's own total (its cost-state lines) covers more
 * than is left, so it goes too. `seen` holds the project's keys and takes this file's after it
 * (2026-11-19).
 */
export function uncounted(rows, seen, since = 0) {
  const out = []
  const mine = []
  let dropped = false
  for (const r of rows) {
    const keys = keysOf(r)
    if (keys.some((k) => seen.has(k))) {
      dropped = true
      continue
    }
    mine.push(...keys)
    if (since && r.timestamp && Date.parse(r.timestamp) < since) {
      dropped = true
      continue
    }
    out.push(r)
  }
  for (const k of mine) seen.add(k)
  return dropped ? out.filter((r) => r.type !== 'cost-state') : out
}

/** A session's subagent transcripts, at any depth under <session>/subagents, each with its agent type. */
export function subagentFiles(file) {
  const out = []
  const walk = (dir, depth) => {
    if (depth > 4 || !existsSync(dir)) return
    for (const f of entries(dir, { withFileTypes: true })) {
      const path = join(dir, f.name)
      if (f.isDirectory()) walk(path, depth + 1)
      else if (f.name.endsWith('.jsonl')) {
        let type = 'unknown'
        try {
          type = JSON.parse(readFileSync(path.replace(/\.jsonl$/, '.meta.json'), 'utf8')).agentType ?? type
        } catch {}
        out.push({ path, type })
      }
    }
  }
  walk(file.replace(/\.jsonl$/, '/subagents'), 0)
  return out
}

// A subagent transcript whose every line was counted already (a fork's copy) or fell before the
// period is no run here. `read` gives a transcript's rows (lib/row-cache.mjs).
export function loadSubagents(file, seen, since, read) {
  return subagentFiles(file).flatMap(({ path, type }) => {
    const all = readOr(path, read)
    if (!all) return []
    const rows = uncounted(all, seen, since)
    return rows.length || !all.length ? [{ type, rows }] : []
  })
}

// Each project's keys so far, for `uncounted`.
export const projectsSeen = () => {
  const byProject = new Map()
  return (project) => byProject.get(project) ?? byProject.set(project, new Set()).get(project)
}
