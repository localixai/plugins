// Where the labels go. The page finds the largest drawing that still leaves every label a free place: no label over
// the drawing at any step, none over another, no two lines crossing, the lines as short as they can be. It is solved in
// the browser, for the size the page has there, so nobody writes a place and every window gets its own.

const CELL = 8;

// What the drawing covers at any moment it is asked about, as a grid whose sums answer "is this box free" at once.
function coverOf(w, h, hulls) {
  const [cw, ch] = [Math.ceil(w / CELL), Math.ceil(h / CELL)];
  const full = new Uint8Array(cw * ch);
  for (const { hull, box } of hulls) {
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(box[0] / CELL)), Math.max(0, Math.floor(box[1] / CELL)), Math.min(cw - 1, Math.ceil(box[2] / CELL)), Math.min(ch - 1, Math.ceil(box[3] / CELL))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!full[y * cw + x] && within(hull, (x + 0.5) * CELL, (y + 0.5) * CELL)) full[y * cw + x] = 1;
  }
  const sums = new Int32Array((cw + 1) * (ch + 1));
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) sums[(y + 1) * (cw + 1) + x + 1] = full[y * cw + x] + sums[y * (cw + 1) + x + 1] + sums[(y + 1) * (cw + 1) + x] - sums[y * (cw + 1) + x];
  // The same drawing moved by whole cells: only the question moves, the grid stays.
  const moved = (mx, my) => ({
    covered(x, y, bw, bh) {
      x -= mx;
      y -= my;
      const [a, b] = [Math.max(0, Math.floor(x / CELL)), Math.max(0, Math.floor(y / CELL))];
      const [c, d] = [Math.min(cw, Math.ceil((x + bw) / CELL)), Math.min(ch, Math.ceil((y + bh) / CELL))];
      if (c <= a || d <= b) return 0;
      return sums[d * (cw + 1) + c] - sums[b * (cw + 1) + c] - sums[d * (cw + 1) + a] + sums[b * (cw + 1) + a];
    },
    under(p, q) {
      const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / CELL);
      let sum = 0;
      for (let i = 0; i <= n; i++) {
        const [x, y] = [Math.floor((p[0] - mx + ((q[0] - p[0]) * i) / n) / CELL), Math.floor((p[1] - my + ((q[1] - p[1]) * i) / n) / CELL)];
        sum += x >= 0 && y >= 0 && x < cw && y < ch ? full[y * cw + x] : 0;
      }
      return sum * CELL;
    },
  });
  return { moved };
}

const crosses = (a, b, c, d) => {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
};
const overlap = (a, b, by) => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;
const cuts = (p, q, b) => {
  const [x0, y0, x1, y1] = b;
  if ([p, q].some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)) return true;
  return crosses(p, q, [x0, y0], [x1, y1]) || crosses(p, q, [x0, y1], [x1, y0]);
};

// The line from a label's box to a point: from its side at the first line of text, or from its top or bottom edge.
function lineFrom([x0, y0, x1, y1], p, line) {
  if (p[1] > y1 + 6 && p[0] > x0 - 30 && p[0] < x1 + 30) return [Math.max(x0 + 6, Math.min(x1 - 6, p[0])), y1 + 4];
  if (p[1] < y0 - 6 && p[0] > x0 - 30 && p[0] < x1 + 30) return [Math.max(x0 + 6, Math.min(x1 - 6, p[0])), y0 - 4];
  return [p[0] > x1 ? x1 + 7 : x0 - 7, y0 + line / 2];
}

// Every free place of one label, the shortest lines first, thinned so that the list holds different places.
function placesFor(label, area, cover, taken) {
  const all = [];
  for (const size of label.sizes) {
    for (let y = area.top; y + size.h <= area.bottom; y += 14) {
      for (let x = area.left; x + size.w <= area.right; x += 18) {
        if (cover.covered(x - 8, y - 5, size.w + 16, size.h + 10)) continue;
        const box = [x, y, x + size.w, y + size.h];
        if (taken.some((b) => overlap(box, b, 12))) continue;
        let best = null;
        for (const [pi, p] of label.points.entries()) {
          const from = lineFrom(box, p, area.line);
          const long = Math.hypot(p[0] - from[0], p[1] - from[1]);
          if (long < 14) continue;
          if (long > area.far || (best && long + size.cost >= best.cost)) continue;
          const cost = long + cover.under(from, p) * 0.9 + size.cost;
          if ((!best || cost < best.cost) && !taken.some((b) => cuts(from, p, b))) best = { box, from, to: p, pi, w: size.w, cost };
        }
        if (best) all.push(best);
      }
    }
  }
  all.sort((a, b) => a.cost - b.cost);
  const kept = [];
  for (const c of all) {
    if (kept.length >= 70) break;
    if (!kept.some((k) => Math.abs(k.box[0] - c.box[0]) < 30 && Math.abs(k.box[1] - c.box[1]) < 22)) kept.push(c);
  }
  return kept;
}

// One place for each label with the least cost in all, under `limit`: the hardest label first, and no branch that
// cannot win. A drawing for which nothing turns up in 9000 tries gives way to a slightly smaller one.
function choose(lists, limit) {
  const order = lists.map((_, i) => i).sort((a, b) => lists[a].length - lists[b].length);
  const least = order.map((_, k) => order.slice(k).reduce((sum, i) => sum + (lists[i][0]?.cost ?? 0), 0));
  let best = { cost: limit, picks: null };
  let tries = 0;
  const go = (k, cost, picks) => {
    if (cost + (least[k] ?? 0) >= best.cost || tries > 9000) return;
    if (k === order.length) return void (best = { cost, picks: [...picks] });
    for (const c of lists[order[k]]) {
      tries++;
      if (cost + c.cost + (least[k + 1] ?? 0) >= best.cost) break;
      if (picks.some((p) => overlap(p.c.box, c.box, 14) || crosses(p.c.from, p.c.to, c.from, c.to) || cuts(c.from, c.to, p.c.box) || cuts(p.c.from, p.c.to, c.box))) continue;
      picks.push({ i: order[k], c });
      go(k + 1, cost + c.cost, picks);
      picks.pop();
    }
  };
  go(0, 0, []);
  if (!best.picks) return null;
  const out = [];
  for (const { i, c } of best.picks) out[i] = c;
  return { cost: best.cost, places: out };
}

// `shapes(scale)` gives the hulls and the labels' points for a drawing of that size with its corner at 0, 0.
function solveLabels({ width, height, labels, shapes, bounds, lens, line }) {
  const area = { left: 4, top: 4, right: width - 4, bottom: height - 4, line, far: Math.max(260, width * 0.3) };
  const [bw, bh] = [bounds[2] - bounds[0], bounds[3] - bounds[1]];
  const most = Math.min((width * 0.97) / bw, (height * 0.98) / bh, 2.2);
  let found = null;
  let largest = null;
  for (let s = most; s > most * 0.42; s *= 0.95) {
    const { hulls, points: at } = shapes(s, -bounds[0] * s, -bounds[1] * s);
    const cover = coverOf(bw * s, bh * s, hulls);
    for (const fx of [0.5, 0.42, 0.58, 0.34, 0.66]) {
      for (const fy of [0.55, 0.45, 0.68, 0.32]) {
        const [mx, my] = [(width - bw * s) * fx, (height - bh * s) * fy].map((v) => Math.round(v / CELL) * CELL);
        const here = cover.moved(mx, my);
        const points = at.map((list) => list.map(([a, b]) => [a + mx, b + my]));
        const r = lens.r;
        // Its caption is wider than the circle.
        const half = r * 1.25;
        const spots = [[width - half, r + 6], [width - half, height - r - 34], [half, r + 6], [half, height - r - 34]];
        const eye = spots.map(([cx, cy]) => ({ cx, cy, box: [cx - half, cy - r - 4, cx + half, cy + r + 30] })).find(({ box }) => !here.covered(box[0], box[1], box[2] - box[0], box[3] - box[1]));
        if (!eye && largest) continue;
        const lists = labels.map((l, i) => placesFor({ sizes: l.sizes, points: points[i] }, area, here, eye ? [eye.box] : []));
        if (lists.some((l) => !l.length)) continue;
        const got = choose(lists, found && Boolean(found.lens) === Boolean(eye) ? found.cost : Infinity);
        if (got && (!found || (eye && !found.lens) || (Boolean(eye) === Boolean(found.lens) && got.cost < found.cost))) found = { ...got, scale: s, x: mx - bounds[0] * s, y: my - bounds[1] * s, lens: eye };
      }
    }
    // The close-up is worth a somewhat smaller drawing, not a small one.
    if (found && !largest) largest = found;
    if (found?.lens || (largest && s < largest.scale * 0.84)) return found?.lens ? found : largest;
    found = null;
  }
  return largest;
}
