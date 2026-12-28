// What happens in a step: verbs turned into motion. A verb says what changes; where to, how high and when is worked
// out here; the verbs that bring small things of their own are in items.mjs. Every change is a key on a track, `thing.part/property` or `=thing.value`, in seconds from the story's start.

import { checkVerb } from './check.mjs';
import { itemVerbs } from './items.mjs';

const LONG = { put: 1, take: 1.1, mark: 0.45, clear: 0.4, wait: 1.1, load: 0.8, light: 0.6, warn: 0.6, calm: 0.5, tell: 0, look: 0, send: 1.3, move: 1.1, race: 2.6, copy: 1.4, picture: 1.6, type: 0.9, click: 1.5, add: 0.9, scan: 1.6, squash: 1.6, bars: 1.2, fill: 1.1 };

export function act(story, scene) {
  const { things } = scene;
  const problems = [];
  const tracks = new Map();
  const routes = new Map();
  const extra = [];
  const steps = [];
  const spot = new Map([...things].map(([id, t]) => [id, { move: [0, 0, 0], count: t.sheets ?? 0, typed: 0, summed: false }]));

  const track = (key, first) => {
    if (!tracks.has(key)) tracks.set(key, { first, keys: [] });
    return tracks.get(key);
  };
  const key = (name, first, to, [a, b], more) => track(name, first).keys.push({ a, b, to, ...more });
  // The opening picture shows everything; when the story starts, what a step will bring is taken away first.
  const before = (name, first, to) => {
    const t = track(name, first);
    if (!t.keys.length) t.keys.push({ a: 0, b: 0.4, to });
  };
  const middle = (id) => things.get(id).at.map((v, i) => v + (i < 2 ? things.get(id).size[i] / 2 : 0));
  const topOf = (id) => things.get(id).at[2] + (things.get(id).top ?? things.get(id).size[2]);
  const panel = (id) => things.get(id).parts.find((p) => p.id === 'panel') || things.get(id).parts[0];

  // From one thing to another along the floor, round one corner: the way that runs through fewer other things.
  const routeOf = (from, to) => {
    const name = [from, to].sort().join('~');
    if (!routes.has(name)) {
      const [a, b] = name.split('~').map(middle);
      const z = Math.max(a[2], b[2]) + 4;
      const ways = [[[a[0], a[1], z], [b[0], a[1], z], [b[0], b[1], z]], [[a[0], a[1], z], [a[0], b[1], z], [b[0], b[1], z]]];
      const blocked = (way) => [...things].filter(([id, t]) => ![from, to].includes(id) && !t.inner && way.slice(1).some((p, i) => {
        const q = way[i];
        return [0, 1].every((k) => Math.max(p[k], q[k]) > t.at[k] && Math.min(p[k], q[k]) < t.at[k] + t.size[k]);
      })).length;
      routes.set(name, { id: name, path: ways.sort((p, q) => blocked(p) - blocked(q))[0] });
    }
    return { route: name, back: name.split('~')[0] !== from, path: routes.get(name).path };
  };
  const goTo = (id, target, span) => {
    const from = things.get(id);
    const move = target.map((v, i) => v - from.at[i] - (i < 2 ? from.size[i] / 2 : 0));
    key(`${id}/move`, [0, 0, 0], move, span, { hop: 46 });
    spot.get(id).move = move;
  };
  const sheet = (id, n) => `${id}.s${n}`;

  // Lines the story draws between things: straight, and there from the start.
  for (const pair of (story.links || '').split(/\s+/).filter(Boolean)) {
    const ends = pair.split('-');
    const odd = ends.length === 2 ? ends.find((id) => !things.has(id)) : pair;
    if (odd !== undefined) {
      problems.push(`links: "${odd}" is not among the things; write a-b for a line from a to b`);
      continue;
    }
    const name = ends.sort().join('~');
    const [a, b] = ends.map(middle);
    routes.set(name, { id: name, link: true, path: [a, b].map((p) => [p[0], p[1], Math.max(a[2], b[2]) + 3]) });
  }
  const nameOf = (id) => things.get(id).options.find((o) => o.quoted)?.quoted ?? things.get(id).name;
  const items = itemVerbs({ things, key, middle, topOf, extra, spot, routeOf, nameOf });

  const VERBS = {
    ...items.verbs,
    // A clock's hand goes round, and what a screen shows arrives.
    wait: (c) => c.ids.forEach((id) => {
      const s = spot.get(id);
      s.turns = (s.turns || 0) + (c.numbers[0] || 1);
      key(`=${id}.turns`, 0, s.turns, c.span, { line: true });
    }),
    load: (c) => c.ids.forEach((id) => {
      before(`=${id}.loaded`, 1, 0);
      key(`=${id}.loaded`, 1, 1, c.span);
    }),
    // `light table 2` is what stands in that place, and not the whole row.
    light: (c) => items.standing(c).forEach((id) => c.glow(id, 'lit')),
    warn: (c) => items.standing(c).forEach((id) => c.glow(id, 'warn')),
    calm: (c) => c.ids.forEach((id) => ['lit', 'warn'].forEach((p) => key(`${id}/${p}`, 0, 0, c.span))),
    show: (c) => c.ids.forEach((id) => {
      before(`${id}/fade`, 1, 0);
      key(`${id}/fade`, 1, 1, c.span);
    }),
    hide: (c) => c.ids.forEach((id) => key(`${id}/fade`, 1, 0, c.span)),
    grow: (c) => c.ids.forEach((id) => things.get(id).parts.filter((p) => p.mat !== 'glass').forEach((p) => {
      before(`${id}.${p.id}/grow`, [0, 0, 0], [0, 0, -p.size[2] * 0.75]);
      key(`${id}.${p.id}/grow`, [0, 0, 0], [0, 0, 0], c.span);
    })),
    move: (c) => {
      const [id, to] = c.ids;
      if (to) goTo(id, [...middle(to).slice(0, 2), topOf(to)], c.span);
      else goTo(id, middle(id), c.span);
    },
    send: (c) => {
      const [from, to] = c.ids;
      if (c.quoted.length) return void items.verbs.carry(c);
      const { route, back } = routeOf(from, to);
      const [a, b] = c.span;
      // What fails is sent back in amber.
      const there = c.has('fails') ? a + (b - a) * 0.5 : b;
      c.step.flows.push({ route, back, a, b: there, count: c.times, warn: c.has('warn') });
      if (there < b) c.step.flows.push({ route, back: !back, a: there, b, count: c.times, warn: true });
    },
    copy: (c) => {
      const [from, to] = c.ids;
      before(`${to}/fade`, 1, 0);
      const away = middle(from).map((v, i) => (i < 2 ? (v - middle(to)[i]) * 0.6 : 0));
      const [a, b] = c.span;
      key(`${to}/move`, [0, 0, 0], away, [a, a]);
      key(`${to}/move`, [0, 0, 0], [0, 0, 0], [a + (b - a) * 0.25, b]);
      key(`${to}/fade`, 1, 1, [a + (b - a) * 0.25, b]);
      c.glow(from, 'lit');
    },
    picture: (c) => {
      const [from, to] = c.ids;
      const id = `photo${extra.length + 1}`;
      const [p, q] = [panel(from), panel(to)];
      const start = [p.at[0] + p.size[0] / 2 - 27, p.at[1] - 8, p.at[2] + p.size[2] / 2 - 18];
      const end = [q.at[0] + q.size[0] - 44, q.at[1] - 8, q.at[2] + q.size[2] / 2 - 24];
      extra.push({ id: `${id}.it`, thing: id, at: start, size: [54, 3, 36], mat: 'paper', axis: 'y', round: 3, rest: { fade: 0 }, art: [{ face: 'front', draw: [{ rect: [6, 6, 42, 24], r: 2, ink: 'onpaper' }, { rect: [11, 19, 15, 6], r: 1.5, ink: 'paper' }] }] });
      const [a, b] = c.span;
      key(`${id}.it/fade`, 0, 1, [a, a + (b - a) * 0.2]);
      key(`${id}/move`, [0, 0, 0], end.map((v, i) => v - start[i]), [a + (b - a) * 0.2, b], { hop: 34 });
      c.later.push(() => key(`${id}.it/fade`, 0, 0, [c.end - 0.05, c.end + 0.25]));
    },
    open: (c) => c.ids.forEach((id) => c.out(id, true)),
    close: (c) => c.ids.forEach((id) => c.out(id, false)),
    type: (c) => {
      const [id] = c.ids;
      const n = ++spot.get(id).typed;
      before(`=${id}.line${n}`, 1, 0);
      key(`=${id}.line${n}`, 1, 1, c.span, { line: true });
    },
    click: (c) => c.ids.forEach((id) => {
      const [a, b] = c.span;
      key(`=${id}.aim`, 0, 1, [a, a + (b - a) * 0.55]);
      key(`=${id}.press`, 0, 1, [a + (b - a) * 0.58, a + (b - a) * 0.8], { line: true });
      key(`=${id}.done`, 0, 1, [a + (b - a) * 0.75, b]);
    }),
    play: (c) => c.ids.forEach((id) => key(`=${id}.play`, 0, 1, c.span)),
    match: (c) => c.ids.forEach((id) => {
      before(`=${id}.same`, 1, 0);
      key(`=${id}.same`, 1, 1, c.span);
    }),
    differ: (c) => c.ids.forEach((id) => key(`=${id}.same`, 1, 0, c.span)),
    fill: (c) => {
      const [id] = c.ids;
      const t = things.get(id);
      if (t.level !== undefined) return key(`${id}.level/grow`, [0, 0, 0], [0, 0, 112 * ((c.numbers[0] ?? 1) - t.level)], c.span);
      const half = (c.span[1] - c.span[0]) / 2;
      [1, 2].forEach((n) => {
        before(`=${id}.bar${n}`, 1, 0);
        key(`=${id}.bar${n}`, 1, 1, [c.span[0] + (n - 1) * half, c.span[0] + n * half]);
      });
    },
    bars: (c) => {
      before(`=${c.ids[0]}.bars`, 99, 0);
      key(`=${c.ids[0]}.bars`, 99, c.numbers[0] ?? 99, c.span, { line: true });
    },
    add: (c) => {
      const [id] = c.ids;
      const s = spot.get(id);
      const [a, b] = c.span;
      if (s.summed) return key(`${id}.next/fade`, 0, 1, c.span);
      const n = c.numbers[0] || 1;
      for (let i = 0; i < n; i++) {
        const part = sheet(id, s.count + 1 + i);
        const at = a + ((b - a) * i) / n;
        before(`${part}/fade`, 1, 0);
        key(`${part}/move`, [0, 0, 0], [0, 0, 16], [at, at]);
        key(`${part}/fade`, 1, 1, [at, at + (b - a) / n]);
        key(`${part}/move`, [0, 0, 0], [0, 0, 0], [at, at + (b - a) / n]);
      }
      s.count += n;
    },
    scan: (c) => {
      const [id] = c.ids;
      const t = things.get(id);
      const s = spot.get(id);
      const last = t.parts[s.count - 1];
      const high = s.summed ? 40 : last.at[2] + last.size[2] - t.at[2] + t.gap * s.count;
      const [a, b] = c.span;
      key(`${id}.scan/move`, [0, 0, 0], [0, 0, 0], [a, a]);
      key(`${id}.scan/fade`, 0, 1, [a, a + 0.15]);
      key(`${id}.scan/move`, [0, 0, 0], [0, 0, high], [a + 0.1, b - 0.2]);
      key(`${id}.scan/fade`, 0, 0, [b - 0.2, b]);
    },
    squash: (c) => {
      const [id] = c.ids;
      const t = things.get(id);
      const [a, b] = c.span;
      const at = (f) => a + (b - a) * f;
      for (let n = 2; n <= t.sheets; n++) {
        const p = t.parts[n - 1];
        key(`${id}.${p.id}/warn`, 0, 0.8, [a, at(0.25)]);
        key(`${id}.${p.id}/move`, [0, 0, 0], [0, 0, t.at[2] + t.first - p.at[2] - t.gap * (n - 2)], [at(0.25), at(0.85)]);
        key(`${id}.${p.id}/grow`, [0, 0, 0], [0, 0, 1.5 - p.size[2]], [at(0.25), at(0.85)]);
        key(`${id}.${p.id}/fade`, 1, 0, [at(0.75), at(0.9)]);
      }
      key(`${id}.sum/fade`, 0, 1, [at(0.72), b]);
      spot.get(id).summed = true;
    },
    // A thing runs on a track beside the pace, and wins or loses by where each of them ends.
    race: (c) => {
      const [id, on] = c.ids;
      const lane = things.get(on);
      const [a, b] = c.span;
      const mid = a + (b - a) * 0.35;
      const wins = !c.has('loses');
      const x0 = lane.at[0] + 4 + things.get(id).size[0] / 2;
      const far = lane.size[0] - 8 - things.get(id).size[0];
      const y = lane.at[1] + 74;
      goTo(id, [x0, y, lane.at[2] + 3], [a, mid]);
      const end = spot.get(id).move.map((v, i) => v + (i ? 0 : far * (wins ? 1 : 0.42)));
      key(`${on}.pace/move`, [0, 0, 0], [0, 0, 0], [a, a + (b - a) * 0.25]);
      key(`${on}.pace/move`, [0, 0, 0], [110 * (wins ? 0.5 : 1), 0, 0], [mid + 0.1, b], { line: true });
      key(`${id}/move`, [0, 0, 0], end, [mid + 0.1, b], { line: true });
      spot.get(id).move = end;
      key(`${id}/${wins ? 'lit' : 'warn'}`, 0, 1, [b - 0.2, b + 0.1]);
    },
    tell: () => {},
    look: () => {},
  };

  // How many sheets a stack starts with: all of them, less those the steps add before it is summed up.
  for (const [id, s] of spot) {
    if (!s.count) continue;
    for (const a of story.steps.flatMap((st) => st.acts)) {
      if (a.words[0] !== id) continue;
      if (a.verb === 'squash') break;
      if (a.verb === 'add') s.count -= Number(a.words[1]) || 1;
    }
  }

  // What comes `later` is not in the opening picture either.
  for (const [id, t] of things) if (t.options.includes('later')) track(`${id}/fade`, 0).first = 0;

  let clock = 0;
  const glowing = new Set();
  for (const st of story.steps) {
    const slots = [];
    for (const a of st.acts) {
      if (!VERBS[a.verb]) {
        problems.push(`${a.at}: there is no verb "${a.verb}"; there are ${Object.keys(VERBS).join(', ')}`);
        continue;
      }
      const n = Number(a.words[1]) || 1;
      const times = a.verb === 'add' ? Math.max(1, n * 0.6) : a.verb === 'wait' ? n : a.verb === 'send' && a.words.some((w) => w.quoted !== undefined) ? 1.3 : a.words.includes('fails') ? 1.6 : 1;
      const long = (LONG[a.verb] ?? 0.9) * times;
      if (a.together && slots.length) {
        slots.at(-1).acts.push(a);
        slots.at(-1).long = Math.max(slots.at(-1).long, long);
      } else slots.push({ acts: [a], long });
    }
    // Long enough to read the sentence, and for everything to happen; the end is held for a moment.
    const lead = steps.length ? 0.15 : 0.55;
    const busy = slots.reduce((n, s) => n + s.long, 0);
    const time = st.time || Math.max(lead + busy + 0.7, 1.1 + st.caption.split(/\s+/).length * 0.23);
    const pace = Math.min(1.5, (time - lead - 0.7) / (busy || 1));
    const step = { name: st.name, caption: st.caption, close: st.close, start: clock, end: clock + time, flows: [], things: [], look: [], tell: [] };
    for (const g of glowing) key(g, 0, 0, [clock, clock + 0.3]);
    glowing.clear();
    const later = [];
    let at = clock + lead;
    for (const slot of slots) {
      for (const a of slot.acts) {
        const said = a.words.filter((w) => typeof w === 'string' && !['to', '->', 'on', 'and', 'in'].includes(w));
        const flags = ['wins', 'loses', 'warn', 'keep', 'back', 'first', 'last', 'fails'];
        const ids = said.filter((w) => things.has(w));
        const odd = said.filter((w) => !things.has(w) && !flags.includes(w) && !/^x?[\d.]+$/.test(w));
        if (odd.length) problems.push(`${a.at}: "${odd[0]}" is not among the things`);
        const needs = ['send', 'copy', 'picture', 'race'].includes(a.verb) ? 2 : 1;
        if (ids.length < needs) problems.push(`${a.at}: "${a.verb}" needs ${needs === 2 ? 'two things' : 'a thing'}`);
        const unfit = checkVerb(a.verb, ids.map((id) => things.get(id)));
        if (unfit) problems.push(`${a.at}: ${unfit}`);
        if (odd.length || ids.length < needs || problems.length) continue;
        const span = [at, at + slot.long * pace];
        VERBS[a.verb]({
          ids, span, step, later, quoted: a.words.filter((w) => w.quoted !== undefined).map((w) => w.quoted),
          wrong: (m) => problems.push(`${a.at}: ${m}`), end: clock + time, has: (w) => said.includes(w),
          numbers: said.filter((w) => /^[\d.]+$/.test(w)).map(Number), times: Number(said.find((w) => /^x\d+$/.test(w))?.slice(1)) || 1,
          glow(id, how) {
            key(`${id}/${how}`, 0, 1, [span[0], span[0] + 0.35]);
            if (!said.includes('keep')) glowing.add(`${id}/${how}`);
          },
          out(id, out) {
            for (const p of things.get(id).parts.filter((x) => x.out)) for (const [prop, to] of Object.entries(p.out)) key(`${id}.${p.id}/${prop}`, [0, 0, 0], out ? to : [0, 0, 0], span);
          },
        });
        const list = a.verb === 'look' ? step.look : a.verb === 'tell' ? step.tell : step.things;
        for (const id of ids) if (!list.includes(id)) list.push(id);
      }
      at += slot.long * pace;
    }
    later.forEach((f) => f());
    if (!step.look.length) step.look = step.things.slice(0, 4);
    if (!step.tell.length) step.tell = step.things;
    if (!step.look.length) problems.push(`${st.at}: step "${st.name}" shows nothing; say what happens in it, or "look" at a thing`);
    steps.push(step);
    clock += time;
  }
  if (!problems.length) items.settle(tracks);
  for (const [id, t] of things) if (t.options.includes('later') && !tracks.get(`${id}/fade`).keys.some((k) => k.to)) problems.push(`${t.at}: "${id}" is there later, and no step brings it: write "show ${id}" where it comes`);
  return { problems, tracks: Object.fromEntries([...tracks].map(([k, t]) => [k, { ...t, keys: t.keys.sort((a, b) => a.a - b.a) }])), steps, routes: [...routes.values()], extra, length: clock };
}
