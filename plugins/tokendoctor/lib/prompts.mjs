// Instruction patterns that patched older models and cost more on current ones: words that shout
// for effort, rituals of checking one's own work again, a script for how to reason, and orders to
// delegate. Read from the text of a file that loads into every session (CLAUDE.md, AGENTS.md, rules)
// or into every run of a subagent (.claude/agents/*.md). Pure: text in, matches out.
//
// Each kind matches narrowly, so a line that names a concrete check ("run scripts/check before a
// commit") or explains when delegation pays is left alone: those are the guidance that still helps.

/** The kinds a line can be, each with the patterns that find it. */
export const PATTERNS = {
  // Capitals used as volume; current models read them as an uncalibrated push for effort.
  // A label ("IMPORTANT:") or a modal before a verb ("MUST run"); a severity named in capitals
  // ("CRITICAL (data loss)") is a name, not volume.
  booster: [
    /(^|[\s*_>#-])(IMPORTANT|CRITICAL|MANDATORY|REQUIRED)\s*[:!]/,
    /\b(MUST|NEVER|ALWAYS|SHOULD|DO NOT|DON'T)\s+(NOT\s+)?[a-z]/,
  ],
  // A generic order to look again at one's own work, with no criterion to check it against.
  ritual: [
    /\bdouble[- ]check\s+(your|everything|all\b|it\b|again|the\s+(work|answer|result|output))/i,
    /\b(re-?check|re-?verify|re-?read|re-?review|check|verify|review)\s+(all\s+of\s+)?your\s+(own\s+)?(work|answer|output|response|solution)s?\b/i,
    /\b(check|verify)\s+(it|everything|again)\s+(again|twice)\b/i,
    /\bcheck\s+twice\b/i,
  ],
  // A script for the reasoning the model now does on its own.
  reasoning: [
    /\bthink\s+(it\s+through\s+)?step[- ]by[- ]step\b/i,
    /<\/?(thinking|brainstorm|scratchpad|reasoning|inner_monologue)>/i,
    /\b(write|lay|spell)\s+out\s+your\s+(reasoning|thinking|thought\s+process)\b/i,
    /\bshow\s+your\s+(reasoning|thinking|thought\s+process)\b/i,
    /\bthink\s+(out\s+loud|aloud)\b/i,
  ],
  // An order to hand work to a subagent whatever the task.
  delegation: [
    /\b(always|must|mandatory|required\s+to|every\s+time)\b[^.\n]{0,60}\b(sub-?agents?|delegate|delegation)\b/i,
    /\b(sub-?agents?|delegate)\b[^.\n]{0,40}\b(always|for\s+every|for\s+all|for\s+each|every\s+time)\b/i,
    /\bnever\s+(search|read|look\s+up|explore|grep)\b[^.\n]{0,40}\byourself\b/i,
  ],
}

export const KINDS = Object.keys(PATTERNS)

/**
 * The lines of `text` that match a kind, outside fenced code, inline code and HTML comments (Claude
 * Code strips block comments before the text loads; code is quoted, not said). At most `limit` per kind.
 * @returns {{ kind: string, line: number, text: string }[]}
 */
export function scanPrompt(text, { limit = 5 } = {}) {
  const found = []
  const count = Object.fromEntries(KINDS.map((k) => [k, 0]))
  let fenced = false
  let comment = false
  const lines = String(text ?? '').split('\n')
  // A frontmatter block is settings, not instructions.
  let i = lines[0] === '---' ? lines.indexOf('---', 1) + 1 : 0
  for (; i < lines.length; i++) {
    const raw = lines[i]
    if (/^\s*(```|~~~)/.test(raw)) { fenced = !fenced; continue }
    if (fenced) continue
    let line = raw
    if (comment) {
      const end = line.indexOf('-->')
      if (end < 0) continue
      comment = false
      line = line.slice(end + 3)
    }
    line = line.replace(/<!--.*?-->/g, '')
    const open = line.indexOf('<!--')
    if (open >= 0) { comment = true; line = line.slice(0, open) }
    line = line.replace(/`[^`]*`/g, '')
    for (const kind of KINDS) {
      if (count[kind] >= limit) continue
      if (PATTERNS[kind].some((p) => p.test(line))) {
        count[kind]++
        found.push({ kind, line: i + 1, text: raw.trim().slice(0, 100) })
      }
    }
  }
  return found
}
