// Faces: a small flat drawing laid on a face of a solid, in the world's own units, from the face's upper left
// corner. A part says `"art": [{ "face": "front", "draw": [...] }]`; each entry of draw is one of INKS.

const ink = (c) => LOOK.ink[c] || LOOK.ink.text;
const escapeText = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const shownBy = (o, values) => (o.when ? Math.max(0, Math.min(1, values[o.when] ?? 0)) : 1);

const INKS = {
  text(o, values) {
    const face = o.mono ? 'JetBrains Mono' : 'Inter';
    let words = o.text;
    if (o.typed) words = words.slice(0, Math.round(words.length * (values[o.typed] ?? 0)));
    return `<text x="${o.at[0]}" y="${o.at[1]}" font-family="${face}" font-size="${o.size || 10}" font-weight="${o.weight || 500}" text-anchor="${o.anchor || 'start'}" fill="${ink(o.ink)}">${escapeText(words)}</text>`;
  },
  rect(o, values) {
    const [x, y, w, h] = o.rect;
    const wide = o.grow ? w * Math.max(0, Math.min(1, values[o.grow] ?? 0)) : w;
    const line = o.stroke ? ` stroke="${ink(o.stroke)}" stroke-width="${o.wide || 1}"` : '';
    return `<rect x="${x}" y="${y}" width="${wide.toFixed(2)}" height="${h}" rx="${o.r || 0}" fill="${o.ink ? ink(o.ink) : 'none'}"${line}/>`;
  },
  // Bars standing on a line: each has the value that raises it, from 0 to 1.
  bars(o, values) {
    const [x, y, w, h] = o.bars;
    const step = w / o.of.length;
    return o.of.map((b, i) => {
      const tall = h * b.tall * Math.max(0, Math.min(1, (values[o.by] ?? 0) - i));
      return `<rect x="${(x + i * step).toFixed(1)}" y="${(y + h - tall).toFixed(1)}" width="${(step * 0.62).toFixed(1)}" height="${tall.toFixed(1)}" rx="1" fill="${ink(b.ink)}"/>`;
    }).join('');
  },
  // Lines of writing nobody has to read: widths from 0 to 1 of `w`.
  rows(o, values) {
    const [x, y, w, gap] = o.rows;
    return o.of.map((r, i) => {
      const part = o.typed ? Math.max(0, Math.min(1, (values[o.typed] ?? 0) * o.of.length - i)) : 1;
      return `<rect x="${x}" y="${(y + i * gap).toFixed(1)}" width="${(w * r * part).toFixed(1)}" height="${o.thick || 2.4}" rx="1.2" fill="${ink(o.ink || 'dim')}"/>`;
    }).join('');
  },
  // A clock's face: the hand goes round once for each whole turn of the value.
  dial(o, values) {
    const [x, y, r] = o.dial;
    const a = (values[o.turn] ?? 0) * 2 * Math.PI;
    const at = (angle, f) => `${(x + r * f * Math.sin(angle)).toFixed(1)} ${(y - r * f * Math.cos(angle)).toFixed(1)}`;
    const ticks = [0, 1, 2, 3].map((q) => `M${at((q * Math.PI) / 2, 0.8)}L${at((q * Math.PI) / 2, 0.92)}`).join('');
    const part = a % (2 * Math.PI);
    const swept = part > 0.01 ? `<path d="M${x} ${y}L${at(0, 1)}A${r} ${r} 0 ${part > Math.PI ? 1 : 0} 1 ${at(part, 1)}Z" fill="${LOOK.warn}" fill-opacity=".28"/>` : '';
    return `${swept}<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${ink('text')}" stroke-width="2"/><path d="${ticks}" stroke="${ink('text')}" stroke-width="2"/><path d="M${x} ${y}L${at(a, 0.72)}" stroke="${ink('bright')}" stroke-width="3" stroke-linecap="round"/>`;
  },
  path(o) {
    return `<path d="${o.path}" fill="${o.ink ? ink(o.ink) : 'none'}" stroke="${o.stroke ? ink(o.stroke) : 'none'}" stroke-width="${o.wide || 1.6}" stroke-linecap="round" stroke-linejoin="round"/>`;
  },
  // An arrow pointer; the value `move` takes it to `to`, and `press` shows a click.
  pointer(o, values) {
    const [x, y] = o.to ? lerp(o.pointer, o.to, values[o.move] ?? 0) : o.pointer;
    const press = values[o.press] ?? 0;
    const ring = press > 0 && press < 1 ? `<circle cx="${x}" cy="${y}" r="${(3 + 11 * press).toFixed(1)}" fill="none" stroke="${LOOK.light}" stroke-width="1.4" stroke-opacity="${(1 - press).toFixed(2)}"/>` : '';
    const k = o.size || 1;
    return `${ring}<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k})" d="M0 0L0 13L3.4 10L5.6 15L8 14L5.8 9.1L10.2 8.8Z" fill="${ink(o.ink || 'bright')}" stroke="${ink('panel')}" stroke-width=".8"/>`;
  },
};
const kindOf = (o) => Object.keys(INKS).find((k) => k in o);

function drawFace(face, s, cam, values) {
  const [lo, hi] = [s.lo, s.hi];
  const frames = {
    front: { n: [0, -1, 0], o: [lo[0], lo[1], hi[2]], u: [1, 0, 0], v: [0, 0, -1] },
    right: { n: [1, 0, 0], o: [hi[0], lo[1], hi[2]], u: [0, 1, 0], v: [0, 0, -1] },
    top: { n: [0, 0, 1], o: [lo[0], hi[1], hi[2]], u: [1, 0, 0], v: [0, -1, 0] },
  };
  const f = frames[face.face];
  if (f.n[0] * cam.eye[0] + f.n[1] * cam.eye[1] + f.n[2] * cam.eye[2] <= 0) return '';
  const o = cam.at(f.o);
  const u = cam.at(f.o.map((c, i) => c + f.u[i]));
  const v = cam.at(f.o.map((c, i) => c + f.v[i]));
  const matrix = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]].map((n) => n.toFixed(4)).join(' ');
  const inside = face.draw.map((d) => {
    const shown = shownBy(d, values);
    return shown <= 0 ? '' : `<g opacity="${shown.toFixed(2)}">${INKS[kindOf(d)](d, values)}</g>`;
  });
  return `<g transform="matrix(${matrix})">${inside.join('')}</g>`;
}
