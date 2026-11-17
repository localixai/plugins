// The scorekeeper: plans a tour of every instance in instances/ and prints how much longer the
// tours are than the reference tours, on average, in percent. Lower is better.
//
// A tour that is not a visit of every point exactly once, or that takes over the time limit, counts
// as 100% longer. The last line is `score: <mean percent>`.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const LIMIT_MS = 1000
const PENALTY = 100
const reference = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url), 'utf8'))
const { tour } = await import(pathToFileURL(join(process.cwd(), 'src', 'tour.mjs')).href)

function length(points, order) {
  let total = 0
  for (let i = 0; i < order.length; i++) {
    const [ax, ay] = points[order[i]]
    const [bx, by] = points[order[(i + 1) % order.length]]
    total += Math.hypot(ax - bx, ay - by)
  }
  return total
}

function invalid(points, order) {
  if (!Array.isArray(order) && !ArrayBuffer.isView(order)) return 'tour() did not return an array'
  if (order.length !== points.length) return `the tour has ${order.length} stops for ${points.length} points`
  const seen = new Uint8Array(points.length)
  for (const index of order) {
    if (!Number.isInteger(index) || index < 0 || index >= points.length) return `stop ${index} is not a point's index`
    if (seen[index]) return `point ${index} is visited twice`
    seen[index] = 1
  }
  return undefined
}

const excesses = []
for (const file of readdirSync('instances').filter((name) => name.endsWith('.json')).sort()) {
  const name = file.replace(/\.json$/, '')
  const points = JSON.parse(readFileSync(join('instances', file), 'utf8'))
  const started = performance.now()
  let order
  try {
    order = tour(points.map((point) => [...point]))
  } catch (error) {
    console.log(`FAIL ${name}: tour() threw ${error?.message ?? error}`)
    excesses.push(PENALTY)
    continue
  }
  const ms = Math.round(performance.now() - started)
  const problem = invalid(points, order)
  if (problem) {
    console.log(`FAIL ${name}: ${problem}`)
    excesses.push(PENALTY)
  } else if (ms > LIMIT_MS) {
    console.log(`FAIL ${name}: took ${ms} ms, over the ${LIMIT_MS} ms limit`)
    excesses.push(PENALTY)
  } else {
    const excess = (length(points, order) / reference[name] - 1) * 100
    console.log(`${name}: ${points.length} points, ${excess.toFixed(2)}% over the reference, ${ms} ms`)
    excesses.push(Math.min(excess, PENALTY))
  }
}
const mean = excesses.reduce((sum, value) => sum + value, 0) / excesses.length
console.log(`score: ${mean.toFixed(2)}`)
