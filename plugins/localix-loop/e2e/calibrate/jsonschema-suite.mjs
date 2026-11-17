// Builds the jsonschema task from the official JSON-Schema-Test-Suite (MIT, Julian Berman and
// contributors), at the commit flowschema's bench fetches (bench/fetch.sh there):
//
//   node e2e/calibrate/jsonschema-suite.mjs <suite checkout>
//
// Takes the required tests and the optional format tests of draft 7, 2019-09 and 2020-12, and the
// remote schemas they refer to. About 15% of the test cases, picked by a hash so the split never
// changes, go to the hidden checks instead; every group keeps its schema on both sides.

import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SUITE = process.argv[2]
const COMMIT = '245a45abc90190c0bff04d97e6d2b541b4bb9f12'
const HERE = join(import.meta.dirname, '../fixtures')
const DRAFTS = ['draft7', 'draft2019-09', 'draft2020-12']
const HIDDEN_PERCENT = 15

const hidden = (key) => createHash('sha256').update(key).digest().readUInt32BE(0) % 100 < HIDDEN_PERCENT

for (const side of ['jsonschema/suite', 'jsonschema-holdout/suite']) rmSync(join(HERE, side), { recursive: true, force: true })
const counts = { visible: 0, hidden: 0 }
for (const draft of DRAFTS) {
  for (const [kind, dir] of [['required', join(SUITE, 'tests', draft)], ['format', join(SUITE, 'tests', draft, 'optional', 'format')]]) {
    for (const name of readdirSync(dir).filter((file) => file.endsWith('.json')).sort()) {
      const groups = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      const sides = { visible: [], hidden: [] }
      groups.forEach((group, g) => {
        const split = { visible: [], hidden: [] }
        group.tests.forEach((test, t) => split[hidden(`${draft}/${kind}/${name}/${g}/${t}`) ? 'hidden' : 'visible'].push(test))
        for (const side of ['visible', 'hidden']) {
          if (split[side].length) sides[side].push({ ...group, tests: split[side] })
          counts[side] += split[side].length
        }
      })
      for (const [side, root] of [['visible', 'jsonschema/suite'], ['hidden', 'jsonschema-holdout/suite']]) {
        if (!sides[side].length) continue
        const out = join(HERE, root, draft, kind)
        mkdirSync(out, { recursive: true })
        writeFileSync(join(out, name), `${JSON.stringify(sides[side], null, 2)}\n`)
      }
    }
  }
}
cpSync(join(SUITE, 'remotes'), join(HERE, 'jsonschema/remotes'), { recursive: true })
writeFileSync(join(HERE, 'jsonschema/suite/LICENSE'), `The tests in this folder and remotes/ come from the JSON-Schema-Test-Suite,\nhttps://github.com/json-schema-org/JSON-Schema-Test-Suite at ${COMMIT}.\n\n${readFileSync(join(SUITE, 'LICENSE'), 'utf8')}`)
console.log(counts)
