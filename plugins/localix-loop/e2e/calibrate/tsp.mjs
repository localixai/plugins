#!/usr/bin/env node
// Calibrates the tsp task: writes its instances, finds reference tours with long solver runs, and
// measures what simple and strong 1-second solutions reach, so the task has room above what one
// plain attempt gets.
//
//   node e2e/calibrate/tsp.mjs [referenceSeconds=120]
//
// Writes e2e/fixtures/tsp/instances/*.json and prints the reference lengths for the scorekeepers.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { instance, solve, tourLength } from './tsp-lib.mjs'

const ROOT = new URL('../fixtures/', import.meta.url).pathname
const seconds = Number(process.argv[2] ?? 120)
const BUDGET_MS = 900 // the task's limit is 1 s; what a careful solution leaves itself

export const VISIBLE = {
  'uniform-5000': { n: 5000, seed: 31 },
  'clustered-8000': { n: 8000, seed: 33, clusters: 40 },
  'uniform-10000': { n: 10000, seed: 32 },
}
export const HIDDEN = {
  'uniform-6000': { n: 6000, seed: 41 },
  'uniform-7500': { n: 7500, seed: 43 },
  'clustered-10000': { n: 10000, seed: 42, clusters: 60 },
}

mkdirSync(join(ROOT, 'tsp', 'instances'), { recursive: true })
for (const [group, specs] of [['visible', VISIBLE], ['hidden', HIDDEN]]) {
  for (const [name, spec] of Object.entries(specs)) {
    const points = instance(spec)
    if (group === 'visible') writeFileSync(join(ROOT, 'tsp', 'instances', `${name}.json`), `${JSON.stringify(points)}\n`)
    let reference = Infinity
    for (const seed of [1, 2]) reference = Math.min(reference, tourLength(points, solve(points, { ms: (seconds * 1000) / 2, seed })))
    const pct = (order) => ((tourLength(points, order) / reference - 1) * 100).toFixed(2)
    const timed = (options) => {
      const started = Date.now()
      const order = solve(points, options)
      return `${pct(order)}% (${Date.now() - started} ms)`
    }
    console.log(
      `${group} ${name}: reference ${reference.toFixed(1)} · start ${timed({ ms: 0, search: false })} · local search ${timed({ ms: BUDGET_MS, kicks: false })} · ILS ${timed({ ms: BUDGET_MS, seed: 7 })}`,
    )
  }
}
