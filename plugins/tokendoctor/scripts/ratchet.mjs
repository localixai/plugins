/**
 * A ratchet for a rule the code does not meet yet (LS-GATE-6): the violations that exist are
 * written down once, per rule and file, and from then on may only go away. The check fails when a
 * count grows or a new file breaks a rule, and when the baseline lists more than the code has (a
 * fix takes its entry out), so the baseline stays true and reaches `{}`. `--update` rewrites it
 * from the code and refuses to raise a count.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/** Rule → file → how many times the file breaks the rule. */
export function tally(found) {
  const counts = {}
  for (const { rule, file, n = 1 } of found) {
    counts[rule] ??= {}
    counts[rule][file] = (counts[rule][file] ?? 0) + n
  }
  return counts
}

export function differences(baseline, actual) {
  const grown = []
  const shrunk = []
  for (const rule of new Set([...Object.keys(baseline), ...Object.keys(actual)])) {
    const was = baseline[rule] ?? {}
    const now = actual[rule] ?? {}
    for (const file of new Set([...Object.keys(was), ...Object.keys(now)])) {
      const before = was[file] ?? 0
      const after = now[file] ?? 0
      if (after > before) grown.push(`${rule}: ${file} has ${after}, the baseline allows ${before}`)
      if (after < before) shrunk.push(`${rule}: ${file} is down to ${after} from ${before}`)
    }
  }
  return { grown, shrunk }
}

const sorted = (counts) =>
  Object.fromEntries(Object.keys(counts).sort().filter((r) => Object.keys(counts[r]).length)
    .map((r) => [r, Object.fromEntries(Object.keys(counts[r]).sort().map((f) => [f, counts[r][f]]))]))

/** Checks `actual` against the baseline at `path`; returns false with the reasons printed. */
export function ratchet(name, path, actual) {
  const exists = existsSync(path)
  const baseline = exists ? JSON.parse(readFileSync(path, 'utf8')) : {}
  const { grown, shrunk } = differences(baseline, actual)
  const total = Object.values(actual).reduce((s, files) => s + Object.values(files).reduce((a, b) => a + b, 0), 0)
  if (process.argv.includes('--update')) {
    if (exists && grown.length) {
      console.error(`${name}: the baseline only shrinks; fix these first:\n${grown.join('\n')}`)
      return false
    }
    writeFileSync(path, `${JSON.stringify(sorted(actual), null, 2)}\n`)
    console.log(`${name}: baseline written, ${total} known violations left`)
    return true
  }
  if (grown.length) {
    console.error(`${name}: new violations (LS-GATE-6):\n${grown.join('\n')}`)
    return false
  }
  if (shrunk.length) {
    console.error(`${name}: fixed, so take them out of ${path} (--update):\n${shrunk.join('\n')}`)
    return false
  }
  console.log(`${name} ok: ${total ? `${total} known violations left in ${path}, none new` : 'none'}`)
  return true
}
