#!/usr/bin/env node
// Calibrates the tsp task: writes its instances, finds reference tours with long solver runs, and
// measures what simple and strong 2-second solutions reach, to set a target that one plain attempt
// misses and a loop can reach.
//
//   node e2e/calibrate/tsp.mjs [referenceSeconds=60]
//
// Writes e2e/fixtures/tsp/instances/*.json and prints the reference lengths for the scorekeepers.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { instance, solve, tourLength } from './tsp-lib.mjs'

const ROOT = new URL('../fixtures/', import.meta.url).pathname
const seconds = Number(process.argv[2] ?? 60)

export const VISIBLE = {
  'uniform-1000': { n: 1000, seed: 11 },
  'uniform-2000': { n: 2000, seed: 12 },
  'clustered-1500': { n: 1500, seed: 13, clusters: 12 },
}
export const HIDDEN = {
  'uniform-1200': { n: 1200, seed: 21 },
  'clustered-1800': { n: 1800, seed: 22, clusters: 20 },
  'uniform-2500': { n: 2500, seed: 23 },
}

function nearestNeighbour(points) {
  return solve(points, { ms: 0, search: false })
}

mkdirSync(join(ROOT, 'tsp', 'instances'), { recursive: true })
for (const [group, specs] of [['visible', VISIBLE], ['hidden', HIDDEN]]) {
  for (const [name, spec] of Object.entries(specs)) {
    const points = instance(spec)
    if (group === 'visible') writeFileSync(join(ROOT, 'tsp', 'instances', `${name}.json`), `${JSON.stringify(points)}\n`)
    let reference = Infinity
    for (const seed of [1, 2]) reference = Math.min(reference, tourLength(points, solve(points, { ms: (seconds * 1000) / 2, seed })))
    const pct = (order) => ((tourLength(points, order) / reference - 1) * 100).toFixed(2)
    const twoOpt = solve(points, { ms: 2000, kicks: false })
    const ils = solve(points, { ms: 1500, seed: 7 })
    console.log(`${group} ${name}: reference ${reference.toFixed(1)} · start ${pct(nearestNeighbour(points))}% · local search ${pct(twoOpt)}% · ILS 1.5 s ${pct(ils)}%`)
  }
}
