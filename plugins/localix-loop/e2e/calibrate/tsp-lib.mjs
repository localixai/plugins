// Shared by the tsp task's instances, its reference tours and its calibration: seeded point sets,
// tour length, and a strong solver (2-opt and Or-opt on neighbour lists, then iterated local search
// with double-bridge kicks). Never copied into the task's fixture: the agent writes its own.

/** A small seeded generator (mulberry32), so an instance is the same on every machine. */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** `n` points in a 10,000 square: uniform, or in `clusters` gaussian clusters. */
export function instance({ n, seed, clusters = 0 }) {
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

export function tourLength(points, order) {
  let total = 0
  for (let i = 0; i < order.length; i++) {
    const [ax, ay] = points[order[i]]
    const [bx, by] = points[order[(i + 1) % order.length]]
    total += Math.hypot(ax - bx, ay - by)
  }
  return total
}

/** The solver. Stops after `ms` milliseconds; `seed` makes its kicks repeatable. */
export function solve(points, { ms, seed = 1, kicks = true, search = true, k = 10 } = {}) {
  const n = points.length
  const deadline = Date.now() + ms
  const X = Float64Array.from(points, (p) => p[0])
  const Y = Float64Array.from(points, (p) => p[1])
  const d = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b])

  // Neighbour lists: the k nearest points of each point.
  const near = []
  // A grid of about two points a cell; rings of cells are searched until the k-th nearest found
  // is closer than any unsearched cell can be.
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, X[i])
    minY = Math.min(minY, Y[i])
    maxX = Math.max(maxX, X[i])
    maxY = Math.max(maxY, Y[i])
  }
  const side = Math.max(1, Math.ceil(Math.sqrt(n / 2)))
  const cellW = Math.max(1e-9, (maxX - minX) / side)
  const cellH = Math.max(1e-9, (maxY - minY) / side)
  const cellOf = (i) => [Math.min(side - 1, Math.floor((X[i] - minX) / cellW)), Math.min(side - 1, Math.floor((Y[i] - minY) / cellH))]
  const cells = Array.from({ length: side * side }, () => [])
  for (let i = 0; i < n; i++) {
    const [cx, cy] = cellOf(i)
    cells[cy * side + cx].push(i)
  }
  const want = Math.min(k, n - 1)
  for (let i = 0; i < n; i++) {
    const [cx, cy] = cellOf(i)
    const found = []
    for (let ring = 0; ring < side; ring++) {
      for (let y = cy - ring; y <= cy + ring; y++) {
        if (y < 0 || y >= side) continue
        for (let x = cx - ring; x <= cx + ring; x++) {
          if (x < 0 || x >= side) continue
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== ring) continue
          for (const j of cells[y * side + x]) if (j !== i) found.push([d(i, j), j])
        }
      }
      if (found.length >= want) {
        found.sort((a, b) => a[0] - b[0])
        if (found[want - 1][0] <= ring * Math.min(cellW, cellH)) break
      }
    }
    found.sort((a, b) => a[0] - b[0])
    near.push(found.slice(0, want).map((pair) => pair[1]))
  }

  // Nearest-neighbour start.
  const tour = new Int32Array(n)
  const used = new Uint8Array(n)
  tour[0] = 0
  used[0] = 1
  for (let i = 1; i < n; i++) {
    const last = tour[i - 1]
    let best = -1
    let bestD = Infinity
    for (const j of near[last]) if (!used[j] && d(last, j) < bestD) [best, bestD] = [j, d(last, j)]
    if (best < 0) for (let j = 0; j < n; j++) if (!used[j] && d(last, j) < bestD) [best, bestD] = [j, d(last, j)]
    tour[i] = best
    used[best] = 1
  }
  const pos = new Int32Array(n)
  const sync = () => {
    for (let i = 0; i < n; i++) pos[tour[i]] = i
  }
  sync()
  const next = (a) => tour[(pos[a] + 1) % n]
  const prev = (a) => tour[(pos[a] - 1 + n) % n]

  /** Reverses the tour between positions i..j (inclusive, cyclic), the shorter way round. */
  function reverse(i, j) {
    let len = (j - i + n) % n + 1
    if (len * 2 > n) {
      const ni = (j + 1) % n
      const nj = (i - 1 + n) % n
      i = ni
      j = nj
      len = n - len
    }
    for (let s = 0; s < Math.floor(len / 2); s++) {
      const a = (i + s) % n
      const b = (j - s + n) % n
      const ta = tour[a]
      tour[a] = tour[b]
      tour[b] = ta
      pos[tour[a]] = a
      pos[tour[b]] = b
    }
  }

  const active = new Uint8Array(n).fill(1)
  const queue = Array.from({ length: n }, (_, i) => i)

  /** 2-opt and Or-opt moves around point `a`; true when one improved the tour. */
  function improveAround(a) {
    for (const dir of [0, 1]) {
      const a2 = dir === 0 ? next(a) : prev(a)
      const dA = d(a, a2)
      for (const c of near[a]) {
        const gain1 = dA - d(a, c)
        if (gain1 <= 0) break
        const c2 = dir === 0 ? next(c) : prev(c)
        const delta = gain1 + d(c, c2) - d(a2, c2)
        if (delta > 1e-9) {
          if (dir === 0) reverse(pos[a2], pos[c])
          else reverse(pos[a], pos[c2])
          for (const p of [a, a2, c, c2]) wake(p)
          return true
        }
      }
    }
    // Or-opt: move the segment starting at a (length 1..3) between c and next(c), either way round.
    for (let len = 1; len <= 3; len++) {
      const segEnd = tour[(pos[a] + len - 1) % n]
      const p = prev(a)
      const q = next(segEnd)
      if (len >= n - 2) break
      const removeGain = d(p, a) + d(segEnd, q) - d(p, q)
      if (removeGain <= 1e-9) continue
      for (const c of near[a].concat(near[segEnd])) {
        const offset = (pos[c] - pos[a] + n) % n
        if (offset < len) continue
        const c2 = next(c)
        if (c2 === a) continue
        const plain = d(c, a) + d(segEnd, c2) - d(c, c2)
        const flipped = d(c, segEnd) + d(a, c2) - d(c, c2)
        const insert = Math.min(plain, flipped)
        if (removeGain - insert > 1e-9) {
          const segment = []
          for (let s = 0; s < len; s++) segment.push(tour[(pos[a] + s) % n])
          if (flipped < plain) segment.reverse()
          const rest = []
          for (let s = 0; s < n; s++) {
            const v = tour[(pos[q] + s) % n]
            if (segment.includes(v)) continue
            rest.push(v)
            if (v === c) rest.push(...segment)
          }
          tour.set(rest)
          sync()
          for (const v of [p, q, c, c2, a, segEnd]) wake(v)
          return true
        }
      }
    }
    return false
  }

  function wake(p) {
    if (!active[p]) {
      active[p] = 1
      queue.push(p)
    }
  }

  function localSearch() {
    while (queue.length) {
      if (Date.now() > deadline) return
      const a = queue.pop()
      active[a] = 0
      if (improveAround(a)) wake(a)
    }
  }

  if (!search) return Array.from(tour)
  localSearch()
  if (!kicks) return Array.from(tour)

  const r = rng(seed)
  let best = Array.from(tour)
  let bestLength = tourLength(points, best)
  while (Date.now() < deadline) {
    // Double bridge on a local stretch: segments A B C D → A C B D.
    const start = Math.floor(r() * n)
    const span = Math.min(n - 1, 30 + Math.floor(r() * 50))
    const cuts = [1, 2, 3].map(() => 1 + Math.floor(r() * (span - 1))).sort((x, y) => x - y)
    if (cuts[0] === cuts[1] || cuts[1] === cuts[2]) continue
    const rotated = Array.from({ length: n }, (_, i) => tour[(start + i) % n])
    const kicked = [
      ...rotated.slice(0, cuts[0]),
      ...rotated.slice(cuts[1], cuts[2]),
      ...rotated.slice(cuts[0], cuts[1]),
      ...rotated.slice(cuts[2]),
    ]
    tour.set(kicked)
    sync()
    for (const i of [0, cuts[0] - 1, cuts[0], cuts[1] - 1, cuts[1], cuts[2] - 1, cuts[2], n - 1]) wake(tour[i])
    localSearch()
    const length = tourLength(points, tour)
    if (length < bestLength - 1e-9) {
      bestLength = length
      best = Array.from(tour)
    } else {
      tour.set(best)
      sync()
    }
  }
  return best
}
