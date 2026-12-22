// What the tools did in a conversation: calls and output size per tool, Bash calls that only printed
// files or waited in a loop, and how often each file was read. Sizes and names only, never text.
import { add } from './requests.mjs'
import { fileRead, waits } from './reads.mjs'
import { resultChars } from './transcript.mjs'

/** A blank tool tally: calls and output characters per tool, and what the Bash calls were. */
export const blankTools = () => ({ byTool: {}, bash: { calls: 0, chars: 0, fileReads: 0, fileReadChars: 0, waits: 0 }, files: {} })

// Tool use in one conversation's rows, added to `t`: calls and output size per tool, Bash calls that
// only printed files or waited in a loop, and how often each file was read (Read or a Bash print).
// A call and its result count once: a slide writes the ones it keeps into the transcript again.
export function tally(rows, t) {
  const uses = {}
  const answered = new Set()
  for (const r of rows) {
    const content = r.message?.content
    if (!Array.isArray(content)) continue
    for (const c of content) {
      if (c.type === 'tool_use') {
        if (uses[c.id]) continue
        const files = c.name === 'Bash' ? fileRead(c.input?.command ?? '') : undefined
        uses[c.id] = { name: c.name, files }
        const e = (t.byTool[c.name] ??= { calls: 0, chars: 0 })
        e.calls++
        if (c.name === 'Read' && c.input?.file_path) add(t.files, c.input.file_path, 1)
        if (c.name === 'Bash') {
          t.bash.calls++
          if (files) { t.bash.fileReads++; for (const f of files) add(t.files, f, 1) }
          if (waits(c.input?.command)) t.bash.waits++
        }
      } else if (c.type === 'tool_result' && uses[c.tool_use_id] && !answered.has(c.tool_use_id)) {
        answered.add(c.tool_use_id)
        const u = uses[c.tool_use_id]
        // A row read from disk carries the size only (lib/transcript.mjs).
        const n = c.chars ?? resultChars(c)
        t.byTool[u.name].chars += n
        if (u.name === 'Bash') { t.bash.chars += n; if (u.files) t.bash.fileReadChars += n }
      }
    }
  }
}

export function mergeTools(into, t) {
  for (const [k, e] of Object.entries(t.byTool)) {
    const x = (into.byTool[k] ??= { calls: 0, chars: 0 })
    x.calls += e.calls
    x.chars += e.chars
  }
  for (const k of Object.keys(t.bash)) into.bash[k] += t.bash[k]
  for (const [f, n] of Object.entries(t.files)) add(into.files, f, n)
}
