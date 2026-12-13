// A past session's dispatching, as of each moment: the events (every SendMessage the main session
// sent one of its subagents, every Agent call that started one) and, for any moment, the
// transcripts that existed then: the session's subagents read only up to it, and every other
// transcript that had ended by then. No later word leaks in. Used by replay.mjs and organic.mjs.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyDigest, feed, settle } from '../lib/digest.mjs'
import { refresh } from '../lib/index.mjs'
import { configDir, entries, sessionFile, subagentsDir } from '../lib/paths.mjs'
import { lines, parse } from '../lib/transcript.mjs'

export function history(sid, data) {
  const cfg = configDir()
  const main = sessionFile(cfg, sid)
  if (!main) throw new Error(`no session ${sid}`)
  const rows = (path) => [...lines(path, { max: 64 << 20 })].map((l) => parse(l.text)).filter(Boolean)

  // The session's own events, in order.
  const events = []
  let cwd = ''
  for (const r of rows(main)) {
    if (r.cwd && !cwd) cwd = r.cwd
    if (r.type !== 'assistant' || r.isSidechain) continue
    for (const b of r.message?.content || []) {
      if (b.type !== 'tool_use') continue
      const t = Date.parse(r.timestamp)
      if (b.name === 'SendMessage' && /^a[0-9a-f]{16}$/.test(b.input?.to || '')) events.push({ t, kind: 'send', to: b.input.to, what: b.input.summary, text: b.input.message })
      if (b.name === 'Agent') events.push({ t, kind: 'spawn', useId: b.id, what: b.input?.description, input: b.input })
    }
  }

  // The session's subagents, all rows kept with their times, to be cut at each moment.
  const subDir = subagentsDir(main)
  const subs = entries(subDir)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => {
      const path = join(subDir, f)
      const agent = f.slice(6, -6)
      let meta = null
      try {
        meta = JSON.parse(readFileSync(path.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
      } catch {
        // no meta file: the agent is listed without its description
      }
      const all = rows(path)
      return { agent, path, meta, all, born: Math.min(...all.map((r) => Date.parse(r.timestamp)).filter(Number.isFinite)) }
    })

  const others = refresh(cfg, data, { since: 0 }).filter((e) => e.session !== sid)

  function poolAt(t) {
    const own = subs
      .filter((s) => s.born < t)
      .map((s) => {
        const d = emptyDigest('sub')
        for (const r of s.all) if (!r.timestamp || Date.parse(r.timestamp) < t) feed(d, r)
        return { kind: 'sub', session: sid, agent: s.agent, path: s.path, meta: s.meta, d: settle(d) }
      })
    return [...own, ...others.filter((e) => e.d.last && e.d.last < t)]
  }

  return { events, cwd, poolAt }
}
