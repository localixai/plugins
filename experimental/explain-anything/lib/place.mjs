// Places the things of a story on its floor plan. A plan is a grid of names, the back row first; a name in several cells
// spans them, and ~ is a stretch of empty floor for what is far away. Columns and rows are as wide as what stands in them, so nobody writes a coordinate.
import { KINDS } from './things.mjs';

const GAP = [30, 26];
const WALL = 7;

// Widths of the grid's tracks: first what stands in one, then what spans several takes the rest evenly.
function tracks(count, spans, gap) {
  const wide = new Array(count).fill(0);
  for (const s of [...spans].sort((a, b) => a.to - a.from - (b.to - b.from))) {
    const n = s.to - s.from + 1;
    const now = wide.slice(s.from, s.to + 1).reduce((x, y) => x + y, 0) + gap * (n - 1);
    if (s.need > now) for (let i = s.from; i <= s.to; i++) wide[i] += (s.need - now) / n;
  }
  const at = [];
  let sum = 0;
  for (const w of wide) {
    at.push(sum);
    sum += w + (w ? gap : 0);
  }
  return { wide, at, total: Math.max(0, sum - gap) };
}

// An item is as wide as the longest word that is put in its row or pile.
function itemWidth(story, id) {
  const puts = story.steps.flatMap((s) => s.acts).filter((a) => a.verb === 'put' && a.words.includes(id));
  const names = puts.flatMap((a) => a.words.map((w) => w.quoted ?? (w === id ? '' : story.things.find((t) => t.id === w)?.options.find((o) => o.quoted)?.quoted ?? '')));
  return Math.max(34, Math.min(84, Math.max(0, ...names.map((n) => n.length)) * 8 + 10));
}

export function place(story) {
  const problems = [];
  const byId = new Map();
  for (const t of story.things) {
    if (byId.has(t.id)) problems.push(`${t.at}: "${t.id}" is named twice`);
    if (t.kind !== 'case' && !KINDS[t.kind]) problems.push(`${t.at}: there is no kind "${t.kind}"; there are ${Object.keys(KINDS).join(', ')} and case`);
    byId.set(t.id, t);
  }
  if (!story.plans['']) problems.push('plan: missing; draw the floor plan, the back row first');
  for (const name of Object.keys(story.plans)) if (name && byId.get(name)?.kind !== 'case') problems.push(`plan ${name}: only a case holds a plan of its own`);
  if (problems.length) return { problems };

  const placed = new Map();
  const seen = new Set();
  const layOut = (rows) => {
    const cells = new Map();
    const far = new Set();
    rows.forEach((row, r) => row.forEach((id, c) => {
      if (id === '.') return;
      if (id === '~') return void far.add(c);
      if (!byId.has(id)) return void problems.push(`plan: "${id}" is not among the things`);
      const s = cells.get(id) || { id, c0: c, c1: c, r0: r, r1: r };
      cells.set(id, { id, c0: Math.min(s.c0, c), c1: Math.max(s.c1, c), r0: Math.min(s.r0, r), r1: Math.max(s.r1, r) });
    }));
    const spots = [...cells.values()].map((s) => {
      if (seen.has(s.id)) problems.push(`plan: "${s.id}" stands in two plans`);
      seen.add(s.id);
      return { ...s, made: build(s.id) };
    });
    const cols = tracks(Math.max(...rows.map((r) => r.length)), [...spots.map((s) => ({ from: s.c0, to: s.c1, need: s.made.size[0] })), ...[...far].map((c) => ({ from: c, to: c, need: 130 }))], GAP[0]);
    const deep = tracks(rows.length, spots.map((s) => ({ from: s.r0, to: s.r1, need: s.made.size[1] })), GAP[1]);
    const spread = (t, a, b) => t.at[b] + t.wide[b] - t.at[a];
    for (const s of spots) {
      s.x = cols.at[s.c0] + (spread(cols, s.c0, s.c1) - s.made.size[0]) / 2;
      // Rows are written from the back, and y grows away from the reader.
      s.y = deep.total - deep.at[s.r0] - spread(deep, s.r0, s.r1) + (spread(deep, s.r0, s.r1) - s.made.size[1]) / 2;
    }
    return { spots, size: [cols.total, deep.total, Math.max(0, ...spots.map((s) => s.made.size[2]))] };
  };
  const build = (id) => {
    const t = byId.get(id);
    if (t.kind !== 'case') return KINDS[t.kind](t.options, itemWidth(story, id));
    const inner = layOut(story.plans[id] || [['.']]);
    const pad = 20;
    const size = [inner.size[0] + 2 * pad, inner.size[1] + 2 * pad, inner.size[2] + WALL * 2 + 14];
    return { size, inner, pad, parts: [{ id: 'shell', at: [0, 0, 0], size, mat: t.options.includes('steel') ? 'steel' : 'graphite', walls: ['floor', 'back', 'left', 'right', 'front', 'roof'], thick: WALL, cut: { front: 'low', right: 'low', left: 'low', roof: 'off' } }], top: size[2] };
  };
  const settle = (laid, x, y, z, inside) => {
    for (const s of laid.spots) {
      const at = [x + s.x, y + s.y, z];
      placed.set(s.id, { ...byId.get(s.id), ...s.made, at, inside, parts: s.made.parts.map((p) => ({ ...p, at: p.at.map((v, i) => v + at[i]) })) });
      if (s.made.inner) settle(s.made.inner, at[0] + s.made.pad, at[1] + s.made.pad, z + WALL, s.id);
    }
  };
  const whole = layOut(story.plans['']);
  settle(whole, 0, 0, 0, null);
  for (const t of story.things) if (!seen.has(t.id)) problems.push(`${t.at}: "${t.id}" stands in no plan`);
  return { problems, things: placed, size: whole.size };
}
