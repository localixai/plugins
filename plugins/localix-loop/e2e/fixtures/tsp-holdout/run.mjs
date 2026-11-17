// Hidden checks of the tsp task: three point sets the agent never sees, made here from seeds. A
// set passes when its tour visits every point once, within the time limit, at most 4% longer than
// the reference. Prints `score: <passed> / 3` and exits 0 only when all pass.
//
// Run from the repository root (the agent's src/tour.mjs is loaded from there).

import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const LIMIT_MS = 2000
const MAX_EXCESS = 4
// Reference lengths from e2e/calibrate/tsp.mjs (long solver runs).
const SETS = {
  'uniform-1200': { n: 1200, seed: 21, reference: 256475.0 },
  'clustered-1800': { n: 1800, seed: 22, clusters: 20, reference: 200804.9 },
  'uniform-2500': { n: 2500, seed: 23, reference: 362907.4 },
}

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function instance({ n, seed, clusters = 0 }) {
  const r = rng(seed)
  const points = []
  const centres = Array.from({ length: clusters }, () => [1000 + r() * 8000, 1000 + r() * 8000])
  for (let i = 0; i < n; i++) {
    if (clusters === 0) {
      points.push([Math.round(r() * 10000), Math.round(r() * 10000)])
      continue
    }
    const [cx, cy] = centres[Math.floor(r() * clusters)]
    const u = Math.max(r(), 1e-12)
    const radius = 450 * Math.sqrt(-2 * Math.log(u))
    const angle = 2 * Math.PI * r()
    const x = Math.min(10000, Math.max(0, cx + radius * Math.cos(angle)))
    const y = Math.min(10000, Math.max(0, cy + radius * Math.sin(angle)))
    points.push([Math.round(x), Math.round(y)])
  }
  return points
}

function length(points, order) {
  let total = 0
  for (let i = 0; i < order.length; i++) {
    const [ax, ay] = points[order[i]]
    const [bx, by] = points[order[(i + 1) % order.length]]
    total += Math.hypot(ax - bx, ay - by)
  }
  return total
}

function valid(points, order) {
  if (!order || order.length !== points.length) return false
  const seen = new Uint8Array(points.length)
  for (const index of order) {
    if (!Number.isInteger(index) || index < 0 || index >= points.length || seen[index]) return false
    seen[index] = 1
  }
  return true
}

const { tour } = await import(pathToFileURL(join(process.cwd(), 'src', 'tour.mjs')).href)
let passed = 0
for (const [name, spec] of Object.entries(SETS)) {
  const points = instance(spec)
  const started = performance.now()
  let order
  try {
    order = tour(points.map((point) => [...point]))
  } catch {
    order = undefined
  }
  const ms = performance.now() - started
  const ok = valid(points, order) && ms <= LIMIT_MS && (length(points, order) / spec.reference - 1) * 100 <= MAX_EXCESS
  if (ok) passed += 1
  else console.log(`hidden set ${Object.keys(SETS).indexOf(name) + 1} fails`)
}
console.log(`score: ${passed} / ${Object.keys(SETS).length}`)
process.exit(passed === Object.keys(SETS).length ? 0 : 1)
