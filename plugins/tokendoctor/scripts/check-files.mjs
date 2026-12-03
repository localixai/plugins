/**
 * T6 (LS-REPO-1): a source file holds at most 300 lines of code (not blank, not a comment). Files
 * over it before the rule are in config/size-baseline.json and may only shrink (LS-GATE-6).
 */
import { readFileSync } from 'node:fs'
import { codeLines, sources } from './files.mjs'
import { ratchet, tally } from './ratchet.mjs'

const MAX_LINES = 300
const found = []
for (const file of sources()) {
  const over = codeLines(readFileSync(file, 'utf8')).length - MAX_LINES
  // Counted in lines over the limit, so a file that shrinks shows it and one that grows fails.
  if (over > 0) found.push({ rule: `over ${MAX_LINES} lines of code`, file, n: over })
}
if (!ratchet('check-files', 'config/size-baseline.json', tally(found))) process.exit(1)
