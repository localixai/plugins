// Solids: every part is a flat outline pushed along one axis, so one routine draws a box, a rounded case, a
// disc and an upright screen. Light is an edge, never a fill.

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixed = (parts) => {
  const sum = [0, 0, 0];
  for (const [c, w] of parts) hex(c).forEach((v, i) => (sum[i] += v * w));
  return `#${sum.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
};
const blend = (a, b, t) => (t <= 0 ? a : mixed([[a, 1 - t], [b, t]]));

// A rectangle's outline with round corners, counter-clockwise, as [u, v, smooth]: smooth says that the wall
// from this point to the next is part of a curve, so no line is drawn between them.
function outline(w, h, r) {
  const round = Math.min(r, w / 2, h / 2);
  if (round <= 0) return [[0, 0], [w, 0], [w, h], [0, h]].map((p) => [...p, false]);
  const n = round > 12 ? 12 : 5;
  const points = [];
  const corners = [[w - round, round, -90], [w - round, h - round, 0], [round, h - round, 90], [round, round, 180]];
  for (const [cu, cv, from] of corners) {
    for (let i = 0; i <= n; i++) {
      const a = ((from + (90 * i) / n) * Math.PI) / 180;
      points.push([cu + round * Math.cos(a), cv + round * Math.sin(a), true]);
    }
  }
  // A full circle's corners meet in the same point: a wall of no length has no side to face.
  return points.filter((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6;
  });
}

// The two axes an outline lies in, for the axis it is pushed along; the order keeps the walls' normals outward.
const PLANES = { z: [0, 1, 2], y: [2, 0, 1], x: [1, 2, 0] };
const put = (plane, u, v, d) => {
  const p = [0, 0, 0];
  p[plane[0]] = u;
  p[plane[1]] = v;
  p[plane[2]] = d;
  return p;
};
const d2 = (points) => `M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;

// One solid as SVG. `s` is the part with its state applied: lo, hi, round, axis, mat, lit, warn, fade, art.
function drawSolid(s, cam, values) {
  const m = LOOK[s.mat];
  const plane = PLANES[s.axis];
  const [pu, pv, pd] = plane;
  const poly = outline(s.hi[pu] - s.lo[pu], s.hi[pv] - s.lo[pv], s.round).map(([u, v, c]) => [u + s.lo[pu], v + s.lo[pv], c]);
  const near = cam.eye[pd] > 0 ? s.hi[pd] : s.lo[pd];
  const far = cam.eye[pd] > 0 ? s.lo[pd] : s.hi[pd];
  const edge = blend(blend(m.edge, LOOK.light, s.lit), LOOK.warn, s.warn);
  const wide = (1 + 0.9 * Math.max(s.lit, s.warn)).toFixed(2);
  const on = (p, d) => cam.at(put(plane, p[0], p[1], d));
  const tone = (n) => mixed([[m.top, n[2] ** 2], [m.front, n[1] ** 2], [m.side, n[0] ** 2]]);
  const seen = (n) => n[0] * cam.eye[0] + n[1] * cam.eye[1] + n[2] * cam.eye[2] > 1e-6;
  const filled = (n) => {
    if (!m.clear) return `fill="${tone(n)}"`;
    const alpha = m.clear[0] * n[2] ** 2 + m.clear[1] * n[1] ** 2 + m.clear[2] * n[0] ** 2;
    return `fill="${m.top}" fill-opacity="${alpha.toFixed(3)}"`;
  };

  let walls = '';
  let lines = '';
  const count = poly.length;
  const facing = poly.map((p, i) => {
    const q = poly[(i + 1) % count];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n = put(plane, (q[1] - p[1]) / len, -(q[0] - p[0]) / len, 0);
    return { n, seen: seen(n) };
  });
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % count];
    const { n, seen: shown } = facing[i];
    const before = facing[(i + count - 1) % count].seen;
    if (shown) {
      const quad = d2([on(p, near), on(q, near), on(q, far), on(p, far)]);
      const seam = m.clear ? '' : ` stroke="${tone(n)}" stroke-width="0.7"`;
      walls += `<path d="${quad}Z" ${filled(n)}${seam}/>`;
      lines += d2([on(p, far), on(q, far)]);
    }
    // An upright line where the solid ends against what is behind it, and at every sharp corner.
    if (shown !== before || (shown && !p[2])) lines += d2([on(p, near), on(p, far)]);
  });
  const capN = put(plane, 0, 0, Math.sign(cam.eye[pd]) || 1);
  const cap = `${d2(poly.map((p) => on(p, near)))}Z`;
  // The cap catches the light a little more at its far side: flat grey reads as cardboard.
  const sheen = m.clear ? '' : `<path d="${cap}" fill="url(#sheen)"/>`;
  const back = m.clear ? `<path d="${d2(poly.map((p) => on(p, far)))}Z" fill="none" stroke="${edge}" stroke-opacity=".22" stroke-width="1"/>` : '';
  const art = (s.art || []).map((face) => drawFace(face, s, cam, values)).join('');
  const strength = m.clear ? 0.62 + 0.38 * s.lit : 1;
  return `<g data-part="${s.id}" opacity="${s.fade.toFixed(3)}">${back}${walls}<path d="${cap}" ${filled(capN)}/>${sheen}${art}` +
    `<path d="${lines}${cap}" fill="none" stroke="${edge}" stroke-opacity="${strength}" stroke-width="${wide}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
}
