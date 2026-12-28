// Space: a point of the drawing to a point of the page, and which solid stands in front of which.
// World axes: x to the right, y away from the reader, z up. The view is orthographic, so a face of
// a solid stays a parallelogram and a flat drawing can be laid on it with one matrix.

function camera(view) {
  const a = (view.yaw * Math.PI) / 180;
  const p = (view.pitch * Math.PI) / 180;
  const [ca, sa, cp, sp] = [Math.cos(a), Math.sin(a), Math.cos(p), Math.sin(p)];
  const [ox, oy, oz] = view.look;
  const s = view.scale;
  return {
    scale: s,
    // From the drawing towards the reader's eye: a face shows when its normal has a part of it.
    eye: [sa * cp, -ca * cp, sp],
    at([x, y, z]) {
      const dx = x - ox;
      const dy = y - oy;
      const away = -dx * sa + dy * ca;
      return [view.centre[0] + s * (dx * ca + dy * sa), view.centre[1] - s * ((z - oz) * cp + away * sp)];
    },
  };
}

const EPS = 0.01;

// 1 when solid a hides b, -1 when b hides a, 0 when neither can. Two solids apart along an axis have a
// plane between them, and the one on the reader's side of it is never hidden by the other.
function inFront(a, b, eye) {
  for (let i = 0; i < 3; i++) {
    if (Math.abs(eye[i]) < 1e-6) continue;
    if (a.lo[i] >= b.hi[i] - EPS) return eye[i] > 0 ? 1 : -1;
    if (b.lo[i] >= a.hi[i] - EPS) return eye[i] > 0 ? -1 : 1;
  }
  // One inside the other: what holds it is glass, and glass is drawn over what it holds.
  const holds = (p, q) => [0, 1, 2].every((i) => p.lo[i] <= q.lo[i] + EPS && p.hi[i] >= q.hi[i] - EPS);
  if (holds(a, b)) return 1;
  if (holds(b, a)) return -1;
  return 0;
}

const apart = (a, b) => a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1];

// Items from the farthest to the nearest. Each has lo and hi in the world and `box` on the page.
function sortByDepth(items, eye) {
  const behind = items.map(() => []);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (apart(items[i].box, items[j].box)) continue;
      const order = inFront(items[i], items[j], eye);
      if (order > 0) behind[i].push(j);
      if (order < 0) behind[j].push(i);
    }
  }
  const done = new Uint8Array(items.length);
  const sorted = [];
  const visit = (i) => {
    if (done[i]) return;
    done[i] = 1;
    for (const j of behind[i]) visit(j);
    sorted.push(items[i]);
  };
  for (let i = 0; i < items.length; i++) visit(i);
  return sorted;
}

// The outline of a cloud of points, for what a solid covers on the page.
function hullOf(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}
const within = (hull, x, y) => hull.every((a, i) => {
  const b = hull[(i + 1) % hull.length];
  return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= -0.01;
});

function boundsOf(points) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
}
