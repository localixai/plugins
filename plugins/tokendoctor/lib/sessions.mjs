// Measures where tokens actually went, from the transcripts Claude Code keeps under
// <config>/projects/<project>/<session>.jsonl (subagents in <session>/subagents/agent-*.jsonl, and a
// workflow's agents one folder down, in <session>/subagents/workflows/<run>/agent-*.jsonl).
// Reads usage figures, timestamps, tool names, result sizes and file paths; never message text.
//
// Cost is in dollars at the Claude API's list price of each response's model (lib/prices.mjs), plus
// an estimate for each summary compaction's own request, which the transcript does not record. On a
// Pro or Max plan it is what the same work would cost on the API, not what it took from the plan.
//
// The work is split by what it does: lib/requests.mjs (what a request is), lib/session-files.mjs (which
// files, counted once), lib/analyze.mjs (one session), lib/summary.mjs (many sessions). This file loads
// the sessions and re-exports what the commands and tests import from here.
import { homedir } from 'node:os'
import { analyzeSession, withInline } from './analyze.mjs'
import { summaryTimes } from './compaction.mjs'
import { after, contextOf, cost, family, responses } from './requests.mjs'
import { loadSubagents, projectsSeen, sessionFiles, sinceOf, uncounted } from './session-files.mjs'
import { rowReader } from './row-cache.mjs'
import { readOr } from './transcript.mjs'

export { analyzeSession } from './analyze.mjs'
export { cost, family, localDay } from './requests.mjs'
export { sessionFiles, subagentFiles } from './session-files.mjs'
export { daily, summarize } from './summary.mjs'

export function loadSessions(configDir, options) {
  const since = sinceOf(options?.days)
  const seenIn = projectsSeen()
  const read = rowReader(configDir)
  const home = homedir().replace(/[^A-Za-z0-9]/g, '-') + '-'
  return sessionFiles(configDir, options)
    .flatMap(({ file, project }) => {
      const all = readOr(file, read)
      if (!all) return []
      const seen = seenIn(project)
      const rows = uncounted(all, seen, since)
      return [{ project: project.replace(home, ''), ...analyzeSession(rows, loadSubagents(file, seen, since, read), file) }]
    })
    .filter((s) => s.turns > 0)
}

/**
 * A session's main conversation as lib/replay.mjs reads it: its usage, request by request, and the
 * context each of its own summaries left.
 */
export function usageOf(rows) {
  const main = responses(rows).filter((r) => !r.isSidechain)
  const next = (at) => main[after(main, at, (m) => m.timestamp)]
  const left = summaryTimes(rows).map((at) => contextOf(next(at)?.message.usage ?? {})).filter((n) => n > 0)
  return { left, models: [...new Set(main.map((r) => family(r.message.model)))], usage: main.map((r) => ({ usage: r.message.usage, model: r.message.model })) }
}

// Per session: `usageOf`, and what its subagents cost, which a smaller window in the main conversation
// leaves as it was. For lib/replay.mjs.
export function loadUsage(configDir, options) {
  const since = sinceOf(options?.days)
  const seenIn = projectsSeen()
  const read = rowReader(configDir)
  return sessionFiles(configDir, options)
    .flatMap(({ file, project }) => {
      const all = readOr(file, read)
      if (!all) return []
      const seen = seenIn(project)
      const rows = uncounted(all, seen, since)
      // Subagents, with the sidechain lines the main file holds itself (a line a subagent file has too counts once).
      const agents = withInline(rows, loadSubagents(file, seen, since, read)).reduce((n, a) => n + responses(a.rows).reduce((m, r) => m + cost(r.message.usage, r.message.model), 0), 0)
      return [{ project, file, ...usageOf(rows), agents }]
    })
    .filter((s) => s.usage.length)
}
