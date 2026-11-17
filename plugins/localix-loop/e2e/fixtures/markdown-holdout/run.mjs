// Hidden checks of the markdown task: more cases of the same spec that the agent never sees.
// Prints `score: <passed> / <all>` and exits 0 only when all pass. Run from the repository root.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const { markdown } = await import(pathToFileURL(join(process.cwd(), 'src', 'markdown.mjs')).href)
let passed = 0
for (const [, input, expected] of cases) {
  try {
    if (markdown(input) === expected) passed += 1
  } catch {
    // a throw is a failed case
  }
}
console.log(`score: ${passed} / ${cases.length}`)
process.exit(passed === cases.length ? 0 : 1)
