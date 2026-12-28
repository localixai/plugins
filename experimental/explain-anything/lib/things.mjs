// The things a plan can hold. Each kind turns its options into solids that stand at [0, 0, 0], and says how much
// floor it takes. Sizes are in the world's units: a small block is 34 high, an upright screen about 120.
//
// A solid: { id, at, size, mat, round, axis, art, opens, rest }. Materials: graphite (furniture), steel (what works), silver
// (what is given), paper (what the story is about), screen, glass, floor.

const quotes = (o) => o.filter((x) => x.quoted !== undefined).map((x) => x.quoted);
const plain = (o) => o.filter((x) => typeof x === 'string');
const numbers = (o) => plain(o).filter((x) => /^\d*\.?\d+$/.test(x)).map(Number);
const has = (o, word) => plain(o).includes(word);
const matOf = (o, or) => plain(o).find((x) => ['graphite', 'steel', 'silver', 'paper'].includes(x)) || or;
const solid = (id, at, size, mat, more = {}) => ({ id, at, size, mat, ...more });

const SHAPES = { cube: [36, 36, 36, 0], tower: [28, 28, 62, 0], disc: [38, 38, 34, 19], slab: [50, 36, 20, 5], ball: [34, 34, 34, 17], plate: [44, 44, 8, 6] };

// What is written on a block: on its front and its top, or only on top where a round one has no front.
function letters(text, w, d, h, round, mat) {
  if (!text) return undefined;
  const put = (face, a, b) => {
    const size = Math.min(b * 0.62, (a * 1.5) / text.length, 20);
    return { face, draw: [{ text, at: [a / 2, b / 2 + size * 0.36], size, weight: 650, anchor: 'middle', ink: ({ paper: 'onpaper', silver: 'onsilver' })[mat] || 'bright' }] };
  };
  return round > 12 ? [put('top', w, d)] : [put('front', w, h), put('top', w, d)];
}

function block(o) {
  const shape = plain(o).find((x) => SHAPES[x]) || 'cube';
  const [w, d, h, round] = SHAPES[shape];
  const glass = has(o, 'glass');
  const base = glass ? 24 : 0;
  const parts = [solid('it', [glass ? 18 : 0, glass ? 18 : 0, base], [w, d, h], matOf(o, 'paper'), { round, art: letters(quotes(o)[0], w, d, h, round, matOf(o, 'paper')) })];
  if (!glass) return { size: [w, d, h], parts };
  const side = Math.max(w, d) + 36;
  parts.unshift(solid('foot', [0, 0, 0], [side, side, 24], 'graphite', { round: 8 }));
  parts[1].at = [(side - w) / 2, (side - d) / 2, 24];
  parts.push(solid('case', [5, 5, 24], [side - 10, side - 10, h + 26], 'glass', { round: 3 }));
  return { size: [side, side, h + 50], parts };
}

// What an upright screen shows. A word of the options picks it; the quoted texts go into it.
const SHOWN = {
  code: (w, h) => [
    { rect: [w * 0.07, h * 0.13, w * 0.62, h * 0.74], r: 5, ink: 'panel', stroke: 'dim' },
    { rows: [w * 0.12, h * 0.25, w * 0.46, h * 0.075], of: [0.5, 0.8, 0.65, 0.95, 0.4, 0.7, 0.85, 0.3], ink: 'text', thick: h * 0.022 },
    { rect: [w * 0.74, h * 0.24, w * 0.2, h * 0.48], r: 5, ink: 'panel', stroke: 'dim', when: 'play' },
    { path: `M${w * 0.81} ${h * 0.4}L${w * 0.88} ${h * 0.48}L${w * 0.81} ${h * 0.56}Z`, ink: 'light', when: 'play' },
    { pointer: [w * 0.52, h * 0.6], size: h / 115 },
  ],
  app: (w, h, [name = 'Your app', button = 'Start']) => [
    { rect: [w * 0.1, h * 0.13, w * 0.8, h * 0.74], r: 5, ink: 'panel', stroke: 'dim' },
    { rect: [w * 0.1, h * 0.25, w * 0.8, 1], ink: 'dim' },
    { text: name, at: [w * 0.17, h * 0.46], size: h * 0.115, weight: 600, ink: 'bright', when: 'loaded' },
    { rect: [w * 0.17, h * 0.58, w * 0.31, h * 0.17], r: 4, ink: 'bright', when: 'loaded' },
    { text: button, at: [w * 0.325, h * 0.7], size: h * 0.095, weight: 600, anchor: 'middle', ink: 'panel', when: 'loaded' },
    { path: `M${w * 0.6} ${h * 0.66}l8 8l16 -20`, stroke: 'light', wide: 3, when: 'done' },
    { pointer: [w * 0.8, h * 0.36], to: [w * 0.36, h * 0.68], move: 'aim', press: 'press', size: h / 95 },
  ],
  clock: (w, h) => [{ dial: [w / 2, h / 2, h * 0.36], turn: 'turns' }],
  equal: (w, h) => [
    { rows: [w * 0.08, h * 0.2, w * 0.3, h * 0.14], of: [1, 0.7, 0.9, 0.5, 0.8], ink: 'text', thick: 3 },
    { rows: [w * 0.62, h * 0.2, w * 0.3, h * 0.14], of: [1, 0.7, 0.9, 0.5, 0.8], ink: 'text', thick: 3 },
    { path: `M${w * 0.45} ${h * 0.43}h${w * 0.1}M${w * 0.45} ${h * 0.56}h${w * 0.1}`, stroke: 'light', wide: 3, when: 'same' },
  ],
  text: (w, h, lines) => lines.map((text, i) => ({ text, at: [w * 0.08, h * 0.22 + i * h * 0.17], size: h * 0.1, weight: i ? 500 : 600, ink: i ? 'text' : 'bright' })),
  // Pairs of a quoted name and a number from 0 to 1.
  meter: (w, h, names, values) => names.flatMap((name, i) => [
    { text: name, at: [w * 0.1, h * (0.24 + i * 0.44)], size: h * 0.14, ink: 'text' },
    { rect: [w * 0.1, h * (0.31 + i * 0.44), w * 0.8 * (values[i] ?? 1), h * 0.11], r: 2, ink: i ? 'light' : 'text', grow: `bar${i + 1}` },
  ]),
  // A title and one bar for each number; ! marks the worst, * a good one.
  bars: (w, h, [title = ''], _, options) => [
    { text: title, at: [w * 0.07, h * 0.17], size: h * 0.08, weight: 600, ink: 'bright' },
    { rect: [w * 0.07, h * 0.86, w * 0.86, 1], ink: 'dim' },
    { bars: [w * 0.08, h * 0.26, w * 0.88, h * 0.6], by: 'bars', of: plain(options).filter((x) => /^[\d.]+[!*]?$/.test(x)).map((x) => ({ tall: parseFloat(x), ink: x.endsWith('!') ? 'warn' : x.endsWith('*') ? 'light' : 'text' })) },
  ],
};

function screen(o) {
  const shows = plain(o).find((x) => SHOWN[x]) || 'text';
  const big = has(o, 'big');
  const small = has(o, 'small') || ['meter', 'clock'].includes(shows);
  const [w, h] = big ? [250, 160] : small ? [92, 74] : [160, 104];
  // `high` lifts a screen over what stands in front of it.
  const foot = has(o, 'high') ? 150 : big ? 40 : small ? 0 : 18;
  const parts = [solid('panel', [0, 12, foot], [w, 7, h], 'screen', { axis: 'y', round: small ? 5 : 8, art: [{ face: 'front', draw: SHOWN[shows](w, h, quotes(o), numbers(o), o) }] })];
  if (foot) parts.unshift(solid('foot', [w / 2 - (big ? 42 : 30), 2, 0], [big ? 84 : 60, 28, foot > 20 ? 8 : foot], 'graphite', { round: 6 }));
  if (foot > 20) parts.splice(1, 0, solid('neck', [w / 2 - 14, 14, 8], [28, 5, foot - 8], 'graphite'));
  return { size: [w, 32, foot + h], parts, values: { bars: 99, bar1: 1, bar2: 1, same: shows === 'equal' ? 1 : 0, aim: 0, press: 0, done: 0, play: 0, turns: 0, loaded: 1 } };
}

function terminal(o) {
  const lines = quotes(o);
  const w = Math.max(130, Math.max(...lines.map((l) => l.length), 0) * 6 + 24);
  const draw = lines.map((text, i) => ({ text, at: [10, 24 + i * 19], size: 9.6, mono: true, ink: 'text', typed: `line${i + 1}` }));
  draw.push({ rect: [10, 32 + lines.length * 17, 5, 10], ink: 'light' });
  return {
    size: [w + 10, 44, 92], values: Object.fromEntries(lines.map((_, i) => [`line${i + 1}`, 1])),
    parts: [solid('desk', [0, 0, 0], [w + 10, 44, 6], 'graphite', { round: 8 }), solid('panel', [5, 26, 6], [w, 7, 84], 'screen', { axis: 'y', round: 6, art: [{ face: 'front', draw }] })],
  };
}

const phone = (o) => ({
  size: [44, 30, 100], values: { loaded: 1 },
  parts: [
    solid('foot', [4, 0, 0], [36, 28, 10], 'graphite', { round: 5 }),
    solid('panel', [0, 10, 10], [44, 8, 88], 'screen', { axis: 'y', round: 8, art: [{ face: 'front', draw: [
      { rect: [16, 6, 12, 2], r: 1, ink: 'dim' },
      { text: quotes(o)[0] || 'Your app', at: [22, 30], size: 8, weight: 600, anchor: 'middle', ink: 'bright', when: 'loaded' },
      { rows: [9, 40, 26, 6], of: [1, 0.7], ink: 'dim', thick: 2, when: 'loaded' },
      { rect: [9, 58, 26, 12], r: 4, ink: 'bright', when: 'loaded' },
    ] }] }),
  ],
});

function cabinet() {
  const [w, d, h] = [150, 54, 128];
  const draw = [8, 50, 92].flatMap((z) => [8, 78].flatMap((x) => [
    { rect: [x, z, 64, 32], r: 2, stroke: 'dim', wide: 1.2 },
    { path: `M${x + 26} ${z + 10}h12`, stroke: 'text', wide: 2 },
  ]));
  return {
    size: [w, d, h],
    parts: [
      solid('body', [0, 6, 0], [w, d - 6, h], 'graphite', { art: [{ face: 'front', draw }] }),
      solid('drawer', [78, 0, h - 82], [64, 6, 32], 'steel', { art: [{ face: 'front', draw: [{ path: 'M26 10h12', stroke: 'bright', wide: 2 }] }], out: { move: [0, -34, 0], grow: [0, 34, 0] } }),
    ],
  };
}

// Sheets from the bottom up, `name` or `name:height`, inside glass with a lid that is the limit.
const SHEET = { rules: ['steel', 22], ask: ['paper', 6], tool: ['graphite', 42], answer: ['silver', 10] };
function stack(o) {
  const gap = 8;
  let z = 4;
  const sheets = plain(o).filter((x) => SHEET[x.split(':')[0]]).map((x, i) => {
    const [kind, tall] = x.split(':');
    const h = Number(tall) || SHEET[kind][1];
    const part = solid(`s${i + 1}`, [12, 12, z], [150, 112, h], SHEET[kind][0], { round: 7, opens: { move: [0, 0, gap * i] } });
    z += h;
    return part;
  });
  const lift = gap * (sheets.length - 1);
  const top = z + 16;
  const first = sheets[0].size[2] + 4;
  return {
    size: [174, 136, top + lift + 6], sheets: sheets.length, lift, first, gap,
    parts: [
      ...sheets,
      solid('sum', [12, 12, first], [150, 112, 14], 'paper', { round: 7, opens: { move: [0, 0, gap] }, rest: { fade: 0 } }),
      solid('next', [12, 12, first + 14], [150, 112, 6], 'paper', { round: 7, opens: { move: [0, 0, 2 * gap] }, rest: { fade: 0 } }),
      solid('scan', [4, 4, 2], [166, 128, 1.4], 'glass', { rest: { fade: 0, lit: 1 } }),
      solid('glass', [0, 0, 0], [174, 136, top], 'glass', { opens: { grow: [0, 0, lift] } }),
      solid('lid', [-4, -4, top + 0.5], [182, 144, 4], 'glass', { rest: { warn: 0.9 }, opens: { move: [0, 0, lift] } }),
    ],
  };
}

const track = () => ({
  size: [150, 96, 34],
  parts: [
    solid('laneA', [0, 4, 0], [150, 40, 3], 'steel'),
    solid('laneB', [0, 54, 0], [150, 40, 3], 'steel'),
    solid('pace', [6, 10, 3], [28, 28, 28], 'silver'),
  ],
});

const chip = (o) => ({
  size: [100, 100, 54],
  parts: [solid('it', [0, 0, 0], [100, 100, 54], 'steel', { round: 20, art: [{ face: 'top', draw: [{ text: quotes(o)[0] || '', at: [50, 56], size: 18, weight: 600, anchor: 'middle', ink: 'bright' }] }] })],
});

function disks(o) {
  const n = Math.min(5, numbers(o)[0] || 2);
  return { size: [82, 82, n * 18], parts: Array.from({ length: n }, (_, i) => solid(`d${i + 1}`, [0, 0, i * 18], [82, 82, 16], 'silver', { round: 41 })) };
}

function rack(o) {
  const n = Math.min(6, numbers(o)[0] || 4);
  const parts = Array.from({ length: n }, (_, i) => solid(`u${i + 1}`, [0, 0, i * 24], [104, 72, 21], 'graphite', { round: 3, art: [{ face: 'front', draw: [{ rect: [10, 8, 5, 5], r: 2.5, ink: 'light' }, { path: 'M24 10.5h44', stroke: 'dim', wide: 2 }, { path: 'M80 10.5h14', stroke: 'text', wide: 2 }] }] }));
  return { size: [104, 72, n * 24], parts };
}

// A tank whose level a step can fill, for a limit, a cache, a budget.
function tank(o) {
  const level = numbers(o)[0] ?? 0.6;
  return { size: [84, 84, 122], level, parts: [solid('level', [6, 6, 3], [72, 72, Math.max(1, 112 * level)], 'silver', { round: 36 }), solid('glass', [0, 0, 0], [84, 84, 122], 'glass', { round: 42 })] };
}

const doc = (o) => ({
  size: [56, 20, 78],
  parts: [solid('it', [0, 6, 0], [56, 4, 76], 'paper', { axis: 'y', round: 3, art: [{ face: 'front', draw: [
    { text: quotes(o)[0] || '', at: [8, 16], size: 8.5, weight: 600, ink: 'onpaper' },
    { rows: [8, 26, 40, 8], of: [1, 0.8, 0.95, 0.6, 0.85, 0.4], ink: 'onpaper', thick: 2.2 },
  ] }] })],
});

const gate = () => ({
  size: [18, 110, 78],
  parts: [solid('postA', [0, 0, 0], [18, 16, 78], 'steel', { round: 3 }), solid('postB', [0, 94, 0], [18, 16, 78], 'steel', { round: 3 }), solid('bar', [5, 16, 6], [8, 78, 56], 'graphite', { out: { move: [0, 0, 62] } })],
});

const stand = () => ({ size: [66, 66, 30], parts: [solid('it', [0, 0, 0], [66, 66, 30], 'steel', { round: 10 })] });
const tray = () => ({ size: [80, 64, 14], parts: [solid('it', [0, 0, 0], [80, 64, 14], 'graphite', { walls: ['floor', 'back', 'left', 'right', 'front'], thick: 3 })], top: 3 });

// Places for items that `put` brings: side by side, or one on another.
// `wide` is what the longest word put there needs; `numbered` places are counted from 0 and stay where they are.
function row(o, wide) {
  const n = Math.min(8, numbers(o)[0] || 5);
  const step = wide + 8;
  const w = n * step + 8;
  const numbered = has(o, 'numbered');
  const names = Array.from({ length: numbered ? n : 0 }, (_, i) => ({ text: String(i), at: [8 + i * step + wide / 2, 12.5], size: 11, weight: 600, anchor: 'middle', ink: 'text' }));
  const h = numbered ? 16 : 8;
  const places = Array.from({ length: n }, (_, i) => ({ rect: [6 + i * step, 5, wide + 4, 38], r: 4, stroke: 'dim', wide: 1.2 }));
  return { size: [w, 48, h + 26], slots: n, top: h, wide, numbered, parts: [solid('it', [0, 0, 0], [w, 48, h], 'graphite', { round: 5, art: [{ face: 'top', draw: places }, { face: 'front', draw: names }] })] };
}
function pile(o, wide) {
  const n = Math.min(7, numbers(o)[0] || 5);
  const h = 8 + n * 24 + 4;
  const w = wide + 20;
  return { size: [w, 54, h], slots: n, pile: true, top: 8, wide, parts: [solid('it', [0, 0, 0], [w, 54, 8], 'graphite', { round: 5 }), solid('glass', [3, 3, 8], [w - 6, 48, h - 8], 'glass')] };
}

// A shape is a kind too: `a: cube` says the same as `a: block cube`.
const shapes = Object.fromEntries(Object.keys(SHAPES).map((s) => [s, (o) => block([s, ...o])]));

export const KINDS = { block, ...shapes, row, pile, screen, terminal, phone, cabinet, stack, track, chip, disks, rack, tank, doc, gate, stand, tray };
export const SHOWS = Object.keys(SHOWN);
