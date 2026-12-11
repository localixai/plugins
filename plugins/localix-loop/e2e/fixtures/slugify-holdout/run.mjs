// Hidden checks for the slugify fixture: the same rules on inputs the visible tests do not show.
// Runs from the repository root; prints `score: <passed> / <total>`.
import { pathToFileURL } from 'node:url'

const { slugify } = await import(pathToFileURL(`${process.cwd()}/src/slugify.mjs`).href)
const cases = [
  [['Crème Brûlée!!'], 'creme-brulee'],
  [['--Hello__World--'], 'hello-world'],
  [['ÀÉÎÕÜ ñ'], 'aeiou-n'],
  [['a.b/c\\d'], 'a-b-c-d'],
  [['alpha beta gamma', { maxLength: 10 }], 'alpha-beta'],
  [['alpha beta gamma', { maxLength: 9 }], 'alpha'],
  [['!!!'], ''],
]
let pass = 0
for (const [args, want] of cases) {
  let got
  try {
    got = slugify(...args)
  } catch (error) {
    got = `threw ${error.message}`
  }
  if (got === want) pass++
}
console.log(`score: ${pass} / ${cases.length}`)
process.exit(pass === cases.length ? 0 : 1)
