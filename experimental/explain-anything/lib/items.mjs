// Verbs that bring small things of their own: an item put in a row or on a pile, a number on a thing, a card that travels.
// Each is one more solid, absent until its moment.

const [DEEP, TALL] = [34, 22];
const written = (text, w, h, size) => ({ text, at: [w / 2, h / 2 + size * 0.36], size, weight: 650, anchor: 'middle', ink: 'onpaper' });

export function itemVerbs({ things, key, middle, topOf, extra, spot, routeOf, nameOf }) {
  let made = 0;
  const bring = (kind, at, size, more) => {
    const id = `${kind}${++made}-`;
    extra.push({ id: `${id}.it`, thing: id, at, size, rest: { fade: 0 }, ...more });
    return id;
  };
  const card = (text, at, w = 50) => bring('card', at, [w, 3, 32], { mat: 'paper', axis: 'y', round: 3, art: [{ face: 'front', draw: [text ? written(text, w, 32, Math.min(13, (w * 1.55) / text.length)) : { rows: [8, 9, w - 16, 7], of: [1, 0.7, 0.85], ink: 'onpaper', thick: 2.2 }] }] });
  // Where an item stands: in place n of a row, on `under` others; or the nth of a pile.
  const slot = (id, n, under = 0) => {
    const t = things.get(id);
    const [x, y, z] = [t.at[0] + (t.size[0] - t.wide) / 2, t.at[1] + (t.size[1] - DEEP) / 2, t.at[2] + t.top];
    return t.pile ? [x, y, z + n * (TALL + 2)] : [t.at[0] + 8 + n * (t.wide + 8), y, z + under * (TALL + 2)];
  };
  const over = (id, w) => [middle(id)[0] - w / 2, middle(id)[1] - DEEP / 2, topOf(id) + 2];
  const go = (item, to, span, more) => {
    item.move = to.map((v, i) => v - item.at[i]);
    key(`${item.id}/move`, [0, 0, 0], item.move, span, more);
  };

  const verbs = {
    // put a in queue; put "job" in queue; put a in table 2, where the places have numbers
    put(c) {
      const into = c.ids.at(-1);
      const from = c.ids.length > 1 ? c.ids[0] : null;
      const s = spot.get(into);
      s.items ||= [];
      const { slots, wide, numbered } = things.get(into);
      const taken = (n) => s.items.filter((x) => x.place === n).length;
      const free = numbered ? Array.from({ length: slots }, (_, n) => n).find((n) => !taken(n)) ?? slots : s.items.length;
      const place = numbered ? c.numbers[0] ?? free : free;
      if (place >= slots) return c.wrong(numbered ? `"${into}" has no free place ${place}: its places are 0 to ${slots - 1}` : `"${into}" is full: it has ${slots} places`);
      const end = slot(into, place, numbered ? taken(place) : 0);
      const start = from ? over(from, wide) : end.map((v, i) => v + (i === 2 ? 50 : 0));
      const text = c.quoted[0] ?? (from ? nameOf(from) : '');
      if (text.length > 10) return c.wrong(`"${text}" is long for an item: 10 letters at most`);
      const size = Math.min(17, (wide * 1.45) / Math.max(1, text.length));
      const id = bring('item', start, [wide, DEEP, TALL], { on: into, mat: 'paper', round: 4, art: [{ face: 'front', draw: [written(text, wide, TALL, Math.min(14, size))] }, { face: 'top', draw: [written(text, wide, DEEP, size)] }] });
      const item = { id, at: start, place };
      s.items.push(item);
      const [a, b] = c.span;
      key(`${id}.it/fade`, 0, 1, [a, a + (b - a) * 0.25]);
      go(item, end, [a + (b - a) * 0.15, b], { hop: from ? 34 : 0 });
    },
    // take queue: the first of a row, the last of a pile; "first" and "last" say otherwise, and "to b" where it goes;
    // take table 2: what stands on top in that place
    take(c) {
      const [from, to] = c.ids;
      const s = spot.get(from);
      const { wide, pile, numbered } = things.get(from);
      const last = numbered || c.has('last') || (pile && !c.has('first'));
      const all = s.items || [];
      const n = numbered && c.numbers.length ? all.findLastIndex((x) => x.place === c.numbers[0]) : last ? all.length - 1 : 0;
      const [item] = n < 0 ? [] : all.splice(n, 1);
      if (!item) return c.wrong(`"${from}" is empty here`);
      const [a, b] = c.span;
      const half = a + (b - a) * 0.6;
      const end = to ? over(to, wide) : item.at.map((v, i) => v + item.move[i] + (i === 2 ? 46 : 0));
      go(item, end, [a, half], { hop: to ? 34 : 0 });
      key(`${item.id}.it/fade`, 0, 0, [half - 0.05, half + 0.25]);
      if (!last) all.forEach((rest, i) => {
        rest.place = i;
        go(rest, slot(from, i), [half, b]);
      });
    },
    // mark a 1: a small sign over a thing, which stays until it is cleared
    mark(c) {
      const text = String(c.quoted[0] ?? c.numbers[0] ?? '');
      const w = Math.max(24, text.length * 9 + 12);
      c.ids.forEach((id) => {
        const m = middle(id);
        const s = spot.get(id);
        const sign = bring('sign', [m[0] + s.move[0] - w / 2, m[1] + s.move[1] - 2, topOf(id) + s.move[2] + 8], [w, 4, 22], { on: id, mat: 'screen', axis: 'y', round: 5, rest: { fade: 0, lit: 1 }, art: [{ face: 'front', draw: [{ text, at: [w / 2, 16], size: 14, weight: 650, anchor: 'middle', ink: 'bright' }] }] });
        if (s.sign) key(`${s.sign}.it/fade`, 0, 0, [c.span[0], c.span[0] + 0.15]);
        s.sign = sign;
        key(`${sign}.it/fade`, 0, 1, c.span);
      });
    },
    clear: (c) => c.ids.forEach((id) => {
      const s = spot.get(id);
      if (s.sign) key(`${s.sign}.it/fade`, 0, 0, c.span);
      s.sign = null;
    }),
    // send a -> b "page": a card goes the way the light would
    carry(c) {
      const [from, to] = c.ids;
      const { route, back, path } = routeOf(from, to);
      const way = back ? [...path].reverse() : path;
      const text = c.quoted[0];
      const w = Math.max(44, Math.min(84, text.length * 7 + 14));
      const at = way.map((p) => [p[0] - w / 2, p[1] - 2, p[2] + 10]);
      const id = card(text, at[0], w);
      const legs = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1]));
      const long = legs.reduce((x, y) => x + y, 0) || 1;
      const [a, b] = c.span;
      key(`${id}.it/fade`, 0, 1, [a, a + 0.2]);
      let gone = 0;
      legs.forEach((leg, i) => {
        const span = [a + ((b - a) * gone) / long, a + ((b - a) * (gone + leg)) / long];
        key(`${id}/move`, [0, 0, 0], at[i + 1].map((v, k) => v - at[0][k]), span, { line: true });
        gone += leg;
      });
      key(`${id}.it/fade`, 0, 0, [b, b + 0.25]);
      return route;
    },
  };
  // The things of a line; with a number after a row or a pile, the items in that place.
  const standing = (c) => c.ids.flatMap((id) => {
    if (!things.get(id).slots || !c.numbers.length) return [id];
    const there = (spot.get(id).items || []).filter((x) => x.place === c.numbers[0]).map((x) => x.id);
    if (!there.length) c.wrong(`nothing stands in place ${c.numbers[0]} of "${id}" here; places are counted from 0`);
    return there;
  });
  // The opening picture has the items that stand at the end; they are taken away when the story starts.
  const settle = (tracks) => [...things.keys()].flatMap((id) => spot.get(id).items || []).forEach((item) => {
    const [fade, move] = [tracks.get(`${item.id}.it/fade`), tracks.get(`${item.id}/move`)];
    fade.first = 1;
    fade.keys.push({ a: 0, b: 0.3, to: 0 });
    move.first = item.move;
    move.keys.push({ a: 0.3, b: 0.3, to: [0, 0, 0] });
  });
  return { verbs, standing, settle };
}
