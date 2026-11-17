// The calibration's strong solver: the tour() localix-loop's agent (Sonnet 5.5) wrote in its first
// iteration of the tsp task on 2026-11-17, kept as written but for its time budget, which the
// reference runs set through globalThis.TSP_BUDGET_MS before importing it. Never copied into the
// fixture.
//
// Its own header follows.
//
// Plans a short round trip through points on a plane.
//
// tour(points) takes an array of [x, y] pairs and returns the order to visit them in: every index
// from 0 to points.length - 1 exactly once. The trip returns to the first point at the end. The
// shorter the trip, the better. tour() must finish within 1 second for 10,000 points on an
// ordinary laptop, and must work for any set of points, not only the ones in instances/.
//
// Method: space-filling-curve start, then 2-opt + Or-opt local search over k-nearest-neighbour
// lists, then iterated local search (local segment-swap kicks, undone when they do not help)
// until the time budget is spent.

const BUDGET_MS = Number(globalThis.TSP_BUDGET_MS ?? 800)

function hilbertOrder(xs, ys, n) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < n; i++) {
    if (xs[i] < minX) minX = xs[i]
    if (xs[i] > maxX) maxX = xs[i]
    if (ys[i] < minY) minY = ys[i]
    if (ys[i] > maxY) maxY = ys[i]
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1
  const side = 1 << 16
  const keys = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let x = Math.min(side - 1, Math.floor(((xs[i] - minX) / span) * (side - 1)))
    let y = Math.min(side - 1, Math.floor(((ys[i] - minY) / span) * (side - 1)))
    let d = 0
    for (let s = side >> 1; s > 0; s >>= 1) {
      const rx = (x & s) > 0 ? 1 : 0
      const ry = (y & s) > 0 ? 1 : 0
      d += s * s * ((3 * rx) ^ ry)
      if (ry === 0) {
        if (rx === 1) {
          x = side - 1 - x
          y = side - 1 - y
        }
        const t = x
        x = y
        y = t
      }
    }
    keys[i] = d
  }
  const idx = Array.from({ length: n }, (_, i) => i)
  idx.sort((a, b) => keys[a] - keys[b])
  return Int32Array.from(idx)
}

function neighbours(xs, ys, n, K) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < n; i++) {
    if (xs[i] < minX) minX = xs[i]
    if (xs[i] > maxX) maxX = xs[i]
    if (ys[i] < minY) minY = ys[i]
    if (ys[i] > maxY) maxY = ys[i]
  }
  const w = maxX - minX || 1
  const h = maxY - minY || 1
  const cells = Math.max(1, Math.floor(Math.sqrt(n / 2)))
  const cw = w / cells + 1e-12
  const ch = h / cells + 1e-12
  const gx = Math.min(cells, Math.floor(w / cw) + 1)
  const gy = Math.min(cells, Math.floor(h / ch) + 1)
  const start = new Int32Array(gx * gy + 1)
  const cellOf = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const cx = Math.min(gx - 1, Math.floor((xs[i] - minX) / cw))
    const cy = Math.min(gy - 1, Math.floor((ys[i] - minY) / ch))
    cellOf[i] = cy * gx + cx
    start[cellOf[i] + 1]++
  }
  for (let c = 0; c < gx * gy; c++) start[c + 1] += start[c]
  const fill = start.slice(0, gx * gy)
  const items = new Int32Array(n)
  for (let i = 0; i < n; i++) items[fill[cellOf[i]]++] = i
  const nb = new Int32Array(n * K)
  const bd = new Float64Array(K)
  const bi = new Int32Array(K)
  const cellMin = Math.min(cw, ch)
  for (let i = 0; i < n; i++) {
    let cnt = 0
    const cx = cellOf[i] % gx
    const cy = (cellOf[i] / gx) | 0
    for (let r = 0; ; r++) {
      if (cnt === K && (r - 1) * cellMin > Math.sqrt(bd[K - 1])) break
      if (r > gx && r > gy) break
      for (let yy = cy - r; yy <= cy + r; yy++) {
        if (yy < 0 || yy >= gy) continue
        const edge = yy === cy - r || yy === cy + r
        const step = edge ? 1 : 2 * r || 1
        for (let xx = cx - r; xx <= cx + r; xx += step) {
          if (xx < 0 || xx >= gx) continue
          const c = yy * gx + xx
          for (let q = start[c]; q < start[c + 1]; q++) {
            const j = items[q]
            if (j === i) continue
            const dx = xs[i] - xs[j]
            const dy = ys[i] - ys[j]
            const d = dx * dx + dy * dy
            if (cnt === K && d >= bd[K - 1]) continue
            let p = cnt < K ? cnt++ : K - 1
            while (p > 0 && bd[p - 1] > d) {
              bd[p] = bd[p - 1]
              bi[p] = bi[p - 1]
              p--
            }
            bd[p] = d
            bi[p] = j
          }
        }
      }
    }
    for (let k = 0; k < K; k++) nb[i * K + k] = bi[k]
  }
  return nb
}

export function tour(points) {
  const startTime = performance.now()
  const n = points.length
  if (n <= 3) return points.map((_, i) => i)
  const xs = new Float64Array(n)
  const ys = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    xs[i] = points[i][0]
    ys[i] = points[i][1]
  }
  const K = Math.min(n - 1, n > 5000 ? 7 : 10)
  const nb = neighbours(xs, ys, n, K)
  const t = hilbertOrder(xs, ys, n)
  const pos = new Int32Array(n)
  for (let i = 0; i < n; i++) pos[t[i]] = i

  const dist = (a, b) => {
    const dx = xs[a] - xs[b]
    const dy = ys[a] - ys[b]
    return Math.sqrt(dx * dx + dy * dy)
  }
  const next = (c) => t[pos[c] + 1 === n ? 0 : pos[c] + 1]
  const prev = (c) => t[pos[c] === 0 ? n - 1 : pos[c] - 1]

  // work queue
  const inQ = new Uint8Array(n)
  const queue = new Int32Array(n)
  let qh = 0
  let qn = 0
  const push = (c) => {
    if (inQ[c]) return
    inQ[c] = 1
    queue[(qh + qn) % n] = c
    qn++
  }

  // undo log: ops [type, a, b, savedArray]
  let logging = false
  const log = []
  let cur = 0 // accumulated length change

  const rawReverse = (i, j) => {
    // reverse positions i..j going forward cyclically
    let len = j - i
    if (len < 0) len += n
    len++
    for (let s = len >> 1; s > 0; s--) {
      const a = t[i]
      const b = t[j]
      t[i] = b
      pos[b] = i
      t[j] = a
      pos[a] = j
      if (++i === n) i = 0
      if (--j < 0) j = n - 1
    }
  }
  const reverseCyc = (i, j) => {
    let len = j - i
    if (len < 0) len += n
    len++
    if (len * 2 > n) {
      const ni = j + 1 === n ? 0 : j + 1
      const nj = i === 0 ? n - 1 : i - 1
      i = ni
      j = nj
      if (len === n) return
    }
    if (logging) log.push(0, i, j, null)
    rawReverse(i, j)
  }

  const tryTwoOpt = (a) => {
    for (let dir = 0; dir < 2; dir++) {
      const b = dir === 0 ? next(a) : prev(a)
      const dab = dist(a, b)
      for (let k = 0; k < K; k++) {
        const c = nb[a * K + k]
        const dac = dist(a, c)
        if (dac >= dab) break
        const d = dir === 0 ? next(c) : prev(c)
        if (c === b || d === a) continue
        const delta = dac + dist(b, d) - dab - dist(c, d)
        if (delta < -1e-9) {
          if (dir === 0) reverseCyc(pos[b], pos[c])
          else reverseCyc(pos[a], pos[d])
          cur += delta
          push(a); push(b); push(c); push(d)
          return true
        }
      }
    }
    return false
  }

  const MAXSPAN = 1000
  const buf = new Int32Array(MAXSPAN + 8)
  const applyInsert = (i0, j, ku, rev) => {
    const L = j - i0 + 1
    let lo, hi
    if (ku > j) {
      lo = i0
      hi = ku
    } else {
      lo = ku + 1
      hi = j
    }
    if (logging) {
      log.push(1, lo, hi, Array.from(t.subarray(lo, hi + 1)))
    }
    // copy segment
    const seg = [t[i0]]
    for (let q = 1; q < L; q++) seg.push(t[i0 + q])
    if (rev) seg.reverse()
    let w = lo
    if (ku > j) {
      for (let q = j + 1; q <= ku; q++) buf[w++ - lo] = t[q]
      for (let q = 0; q < L; q++) buf[w++ - lo] = seg[q]
    } else {
      for (let q = 0; q < L; q++) buf[w++ - lo] = seg[q]
      for (let q = ku + 1; q < i0; q++) buf[w++ - lo] = t[q]
    }
    for (let q = lo; q <= hi; q++) {
      t[q] = buf[q - lo]
      pos[t[q]] = q
    }
  }

  const tryOrOpt = (a) => {
    for (let L = 1; L <= 3; L++) {
      for (let side = 0; side < 2; side++) {
        if (L === 1 && side === 1) continue
        const i0 = side === 0 ? pos[a] : pos[a] - L + 1
        const j = i0 + L - 1
        if (i0 < 1 || j > n - 2) continue
        const s1 = t[i0]
        const s2 = t[j]
        const p = t[i0 - 1]
        const nx = t[j + 1]
        const removeGain = dist(p, s1) + dist(s2, nx) - dist(p, nx)
        if (removeGain <= 1e-9) continue
        for (let e = 0; e < 2; e++) {
          const s = e === 0 ? s1 : s2
          for (let k = 0; k < K; k++) {
            const c = nb[s * K + k]
            const dsc = dist(s, c)
            if (dsc >= removeGain) break
            const kc = pos[c]
            if (kc >= i0 && kc <= j) continue
            for (let o = 0; o < 2; o++) {
              // o=0: edge (c, next c); o=1: edge (prev c, c)
              const ku = o === 0 ? kc : kc - 1
              if (ku < 0 || ku + 1 >= n) continue
              if (ku + 1 >= i0 && ku + 1 <= j) continue
              if (ku >= i0 && ku <= j) continue
              const span = ku > j ? ku - i0 : j - ku
              if (span > MAXSPAN) continue
              const u = t[ku]
              const v = t[ku + 1]
              const duv = dist(u, v)
              const keep = dist(u, s1) + dist(s2, v) - duv
              const flip = dist(u, s2) + dist(s1, v) - duv
              const rev = flip < keep
              const delta = (rev ? flip : keep) - removeGain
              if (delta < -1e-9) {
                applyInsert(i0, j, ku, rev)
                cur += delta
                push(p); push(nx); push(s1); push(s2); push(u); push(v)
                return true
              }
            }
          }
        }
      }
    }
    return false
  }

  const deadline = startTime + BUDGET_MS
  const localSearch = (checkTime) => {
    let iter = 0
    while (qn > 0) {
      if (checkTime && (++iter & 255) === 0 && performance.now() > deadline) return false
      const a = queue[qh]
      qh = qh + 1 === n ? 0 : qh + 1
      qn--
      inQ[a] = 0
      while (tryTwoOpt(a) || tryOrOpt(a)) { /* keep improving a */ }
    }
    return true
  }

  for (let i = 0; i < n; i++) push(t[i])
  const finished = localSearch(true)

  if (finished && n >= 8) {
    logging = true
    let seed = 123456789
    const rnd = () => {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      return (seed >>> 0) / 4294967296
    }
    const maxL = Math.max(1, Math.min(50, Math.floor((n - 2) / 3)))
    let it = 0
    for (;;) {
      if ((++it & 7) === 0 && performance.now() > deadline) break
      log.length = 0
      cur = 0
      const l1 = 1 + Math.floor(rnd() * maxL)
      const l2 = 1 + Math.floor(rnd() * maxL)
      const room = n - 2 - l1 - l2
      if (room < 0) continue
      const p = Math.floor(rnd() * (room + 1)) // position of the node before block A
      const A0 = p + 1
      const B1 = p + l1 + l2
      const a0 = t[p]
      const aFirst = t[A0]
      const aLast = t[p + l1]
      const bFirst = t[p + l1 + 1]
      const bLast = t[B1]
      const after = t[B1 + 1]
      cur =
        dist(a0, bFirst) + dist(bLast, aFirst) + dist(aLast, after) -
        dist(a0, aFirst) - dist(aLast, bFirst) - dist(bLast, after)
      // swap blocks A and B: positions A0..B1
      log.push(1, A0, B1, Array.from(t.subarray(A0, B1 + 1)))
      let w = 0
      for (let q = p + l1 + 1; q <= B1; q++) buf[w++] = t[q]
      for (let q = A0; q <= p + l1; q++) buf[w++] = t[q]
      for (let q = 0; q < w; q++) {
        t[A0 + q] = buf[q]
        pos[buf[q]] = A0 + q
      }
      push(a0); push(aFirst); push(aLast); push(bFirst); push(bLast); push(after)
      localSearch(false)
      if (cur >= -1e-9) {
        // undo
        for (let q = log.length - 4; q >= 0; q -= 4) {
          if (log[q] === 0) rawReverse(log[q + 1], log[q + 2])
          else {
            const saved = log[q + 3]
            const lo = log[q + 1]
            for (let z = 0; z < saved.length; z++) {
              t[lo + z] = saved[z]
              pos[saved[z]] = lo + z
            }
          }
        }
      }
    }
  }
  return Array.from(t)
}
