// The world: the parts at a moment, cut into solids, put in order and drawn as one SVG string.

const WALLS = {
  floor: (a, s, t) => [a, [s[0], s[1], t]],
  roof: (a, s, t) => [[a[0], a[1], a[2] + s[2] - t], [s[0], s[1], t]],
  back: (a, s, t) => [[a[0], a[1] + s[1] - t, a[2] + t], [s[0], t, s[2] - 2 * t]],
  front: (a, s, t) => [[a[0], a[1], a[2] + t], [s[0], t, s[2] - 2 * t]],
  left: (a, s, t) => [[a[0], a[1] + t, a[2] + t], [t, s[1] - 2 * t, s[2] - 2 * t]],
  right: (a, s, t) => [[a[0] + s[0] - t, a[1] + t, a[2] + t], [t, s[1] - 2 * t, s[2] - 2 * t]],
};

// A part with walls is a hollow case: each wall is a solid of its own, so what is inside is hidden rightly, and
// `cut` says how a wall opens with the slider ("low": down to a rim, "off": lifted away).
function solidsOf(parts) {
  return parts.flatMap((p) => {
    const base = { round: 0, axis: 'z', ...p };
    if (!p.walls) return [base];
    return p.walls.map((name) => {
      const [at, size] = WALLS[name](p.at, p.size, p.thick);
      const how = p.cut?.[name];
      const opens = how === 'low' ? { grow: [0, 0, 10 - size[2]] } : how === 'off' ? { move: [0, 0, 46], fade: 0 } : undefined;
      return { ...base, id: `${p.id}.${name}`, at, size, walls: undefined, wall: name, opens };
    });
  });
}

function pointAlong(path, f) {
  const legs = path.slice(1).map((p, i) => Math.hypot(...p.map((v, k) => v - path[i][k])));
  let left = clamp01(f) * legs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i] || i === legs.length - 1) return lerp(path[i], path[i + 1], legs[i] ? left / legs[i] : 0);
    left -= legs[i];
  }
  return path[0];
}

const corners = (lo, hi) => Array.from({ length: 8 }, (_, i) => [0, 1, 2].map((k) => (i >> k & 1 ? hi[k] : lo[k])));

// The solids at a moment, from the farthest to the nearest, with what each covers on the page.
function itemsAt(solids, story, cam, { t, open, focus, only }) {
  const items = [];
  for (const p of solids) {
    // What stands on a thing, such as an item in a row, is shown with it.
    if (only && !only.includes(p.thing) && !only.includes(p.on)) continue;
    const s = story.part(p, t, open);
    if (s.fade <= 0.01) continue;
    if (focus && focus !== p.thing && focus !== p.on && p.thing !== 'floor') s.fade *= 0.2;
    const flat = corners(s.lo, s.hi).map(cam.at);
    items.push({ s, lo: s.lo, hi: s.hi, flat, box: boundsOf(flat) });
  }
  return items;
}

function drawWorld(scene, solids, story, cam, state) {
  const { t, focus, only } = state;
  const items = itemsAt(solids, story, cam, state);
  const values = new Map();
  for (const item of items) {
    const { thing } = item.s;
    if (!values.has(thing)) values.set(thing, story.values(thing, t));
    item.svg = () => drawSolid(item.s, cam, values.get(thing));
  }
  const thin = (a, b, stroke, wide, alpha) => {
    const lo = a.map((v, i) => Math.min(v, b[i]));
    const hi = a.map((v, i) => Math.max(v, b[i]));
    const [p, q] = [cam.at(a), cam.at(b)];
    const svg = `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="${stroke}" stroke-width="${wide}" stroke-opacity="${alpha}" stroke-linecap="round"/>`;
    items.push({ lo, hi, box: boundsOf([p, q]), svg: () => svg });
  };
  if (!only) {
    // A soft shade under each thing, on what it stands on, paler as the thing is lifted.
    for (const f of scene.feet) {
      const up = story.moved(f.thing, t);
      const here = story.part({ id: `${f.thing}.`, thing: f.thing, at: f.at, size: f.size }, t, 0);
      const strength = LOOK.shade * here.fade * (focus ? 0.3 : 1) * Math.max(0, 1 - Math.hypot(...up) / 60);
      if (strength < 0.02) continue;
      const [x, y, z] = f.at;
      const [w, d] = f.size;
      const spread = [0, 4, 9].map((e) => {
        const ring = [[x - e, y - e], [x + w + e + 8, y - e], [x + w + e + 8, y + d + e], [x - e, y + d + e]].map(([u, v]) => cam.at([u, v, z]));
        return `<path d="${d2(ring)}Z" fill="#000" fill-opacity="${(strength / 3).toFixed(3)}" stroke="#000" stroke-opacity="${(strength / 3).toFixed(3)}" stroke-width="5" stroke-linejoin="round"/>`;
      });
      const lo = [x - 9, y - 9, z];
      const hi = [x + w + 17, y + d + 9, z];
      items.push({ lo, hi, box: boundsOf(corners(lo, hi).map(cam.at)), svg: () => spread.join('') });
    }
    for (const r of scene.routes) {
      const n = 26;
      for (let i = 0; i < n; i++) thin(pointAlong(r.path, i / n), pointAlong(r.path, (i + 1) / n), r.link ? LOOK.graphite.edge : LOOK.wire, r.link ? 2.4 : 1.4, focus ? 0.15 : r.link ? 1 : 0.75);
    }
    for (const pulse of story.pulses(t)) {
      const { path } = scene.routes.find((r) => r.id === pulse.route);
      const near = Math.min(1, pulse.along * 8, (1 - pulse.along) * 8);
      for (let k = 0; k < 9; k++) {
        const back = pulse.back ? 1 : -1;
        const from = pointAlong(path, pulse.along + back * (9 - k) * 0.018);
        const to = pointAlong(path, pulse.along + back * (8 - k) * 0.018);
        thin(from, to, pulse.warn ? LOOK.warn : blend(LOOK.light, LOOK.spark, k / 10), 1.6 + k * 0.32, ((near * (k + 1)) / 9).toFixed(2));
      }
    }
  }
  return sortByDepth(items, cam.eye).map((i) => i.svg()).join('');
}

// What the things in `ids` fill on the page at a moment; the floor of an empty list is everything.
function frameOf(solids, story, cam, ids, state) {
  const items = itemsAt(solids, story, cam, { ...state, focus: null, only: ids });
  return items.length ? boundsOf(items.flatMap((i) => i.flat)) : null;
}
