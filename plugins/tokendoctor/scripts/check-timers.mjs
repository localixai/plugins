/**
 * T8 (LS-EVT-1): nothing learns or repairs state by asking on a period. A `setInterval` fails
 * unless config/periodic-timers.json lists the file with its count and why; a listed file with
 * fewer fails too, so the list stays true and only shrinks. A timer for one known moment (the
 * keepalive's next ping) is a `setTimeout` and is fine.
 */
import { readFileSync } from 'node:fs'
import { codeLines, sources } from './files.mjs'

const LIST = 'config/periodic-timers.json'
const allowed = JSON.parse(readFileSync(LIST, 'utf8'))
const files = [...sources(), 'templates/dashboard.html']
const found = []
const seen = new Set()
for (const file of files) {
  const count = codeLines(readFileSync(file, 'utf8')).reduce((s, l) => s + (l.match(/\bsetInterval\s*\(/g)?.length ?? 0), 0)
  if (!count) continue
  seen.add(file)
  const entry = allowed[file]
  if (!entry) found.push(`${file}: ${count} setInterval, not listed`)
  else if (count !== entry.count) found.push(`${file}: ${count} setInterval, the list says ${entry.count}`)
}
for (const [file, entry] of Object.entries(allowed)) {
  if (!seen.has(file)) found.push(`${file}: no setInterval left, remove its entry`)
  else if (String(entry.why ?? '').trim().length < 20) found.push(`${file}: its entry does not say why`)
}
if (found.length) {
  console.error(`check-timers (LS-EVT-1, ${LIST}):\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-timers ok: ${seen.size} files with a periodic timer, each listed with its reason`)
