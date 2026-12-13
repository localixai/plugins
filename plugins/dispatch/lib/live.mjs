// What is running now: the sessions Claude Code lists (`claude agents --json`, interactive and
// background) and this session's subagents with whether each is at work.
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { entries } from './paths.mjs'

/**
 * The running sessions, by session id: { name, status, kind, cwd, short }. Empty, with `note` set,
 * where `claude` cannot be asked (not on PATH, too slow): finding still works, with no one live.
 * `claude agents --json` lists interactive and background sessions alike, this one included.
 */
export function liveSessions(run = execFileSync, env = process.env) {
  const map = new Map()
  try {
    // DISPATCH_LIVE stands in for the list (the tests; a host without `claude` on PATH).
    const out = env.DISPATCH_LIVE ?? run('claude', ['agents', '--json'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] })
    for (const s of JSON.parse(out)) {
      if (!s?.sessionId) continue
      map.set(s.sessionId, { name: s.name || '', status: s.status || s.state || '', kind: s.kind || '', cwd: s.cwd || '', short: s.id || '' })
    }
  } catch (e) {
    map.note = `live sessions unknown (claude agents --json: ${e.code || e.message})`
  }
  return map
}

/** This session's subagents: { id, description, type, finished, mtime } from their meta files. */
export function ownSubagents(subagentsDir) {
  const out = []
  for (const f of entries(subagentsDir)) {
    if (!f.endsWith('.meta.json')) continue
    let meta = {}
    try {
      meta = JSON.parse(readFileSync(join(subagentsDir, f), 'utf8'))
    } catch {
      // a meta file being written: the agent is listed without its words
    }
    const mtime = statSync(join(subagentsDir, f), { throwIfNoEntry: false })?.mtimeMs ?? 0
    out.push({ id: f.slice('agent-'.length, -'.meta.json'.length), description: meta.description || '', type: meta.agentType || '', finished: meta.finished === true, mtime })
  }
  return out
}
