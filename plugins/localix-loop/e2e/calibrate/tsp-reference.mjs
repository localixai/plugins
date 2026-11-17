#!/usr/bin/env node
// The tsp task's reference tours: the strong solver (tsp-strong.mjs) given a long budget on every
// point set, the shortest of its runs kept. Also measures where its own 0.8-second runs land
// against those references, and how much they vary, to set the task's noise threshold.
//
//   node e2e/calibrate/tsp-reference.mjs [seconds=180] [shortRuns=5]
//
// Each solve runs in its own process: the solver reads its budget once, when it is imported.

import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { instance, tourLength } from './tsp-lib.mjs'
import { HIDDEN, VISIBLE } from './tsp-sets.mjs'

const here = fileURLToPath(import.meta.url)

if (process.argv[2] === '--solve') {
  const [, , , name, budget] = process.argv
  globalThis.TSP_BUDGET_MS = Number(budget)
  const spec = { ...VISIBLE, ...HIDDEN }[name]
  const points = instance(spec)
  const { tour } = await import('./tsp-strong.mjs')
  console.log(tourLength(points, tour(points)))
  process.exit(0)
}

const seconds = Number(process.argv[2] ?? 180)
const shortRuns = Number(process.argv[3] ?? 5)
const solveOnce = (name, ms) => Number(spawnSync(process.execPath, [here, '--solve', name, String(ms)], { encoding: 'utf8' }).stdout.trim())

for (const [group, specs] of [['visible', VISIBLE], ['hidden', HIDDEN]]) {
  for (const name of Object.keys(specs)) {
    const reference = solveOnce(name, seconds * 1000)
    const short = Array.from({ length: shortRuns }, () => ((solveOnce(name, 800) / reference - 1) * 100))
    const mean = short.reduce((a, b) => a + b, 0) / short.length
    const spread = Math.max(...short) - Math.min(...short)
    console.log(`${group} ${name}: reference ${reference.toFixed(1)} · 0.8 s runs ${mean.toFixed(2)}% (spread ${spread.toFixed(2)}) · ${short.map((v) => v.toFixed(2)).join(' ')}`)
  }
}
