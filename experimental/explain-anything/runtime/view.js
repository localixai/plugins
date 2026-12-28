// The view: how the drawing sits in its stage. On a wide page the solver places it among the labels; on a narrow one it
// fills the width, the labels become numbers, and the camera goes to where each step happens.

function makeView(scene, solids, story) {
  const middle = scene.size.map((v, i) => (i < 2 ? v / 2 : v * 0.36));
  const cameraAt = (centre, scale, yaw = 0, pitch = 0) => camera({ yaw: scene.view.yaw + yaw, pitch: scene.view.pitch + pitch, scale, look: middle, centre });
  const unit = cameraAt([0, 0], 1);

  // Every shape the drawing takes, each once: open and shut, and three moments of every step.
  const moments = [[-1, 0], [-1, 1], ...scene.steps.flatMap((s) => [0.4, 0.7, 1].map((f) => [s.start + (s.end - s.start) * f - 0.001, 1]))];
  const shapes = new Map();
  for (const [t, open] of moments) {
    for (const i of itemsAt(solids, story, unit, { t, open })) {
      const id = i.flat.map((p) => p.map((v) => v.toFixed(0))).join();
      if (!shapes.has(id)) shapes.set(id, { hull: hullOf(i.flat), box: i.box });
    }
  }
  const hulls = [...shapes.values()];
  const bounds = boundsOf(hulls.flatMap((h) => [[h.box[0], h.box[1]], [h.box[2], h.box[3]]]));

  // The points of a thing a line may end on: those a reader really sees on the opening picture.
  const SPOTS = [[0.5, 0.5, 1], [0.2, 0.5, 1], [0.8, 0.5, 1], [0.5, 0, 0.5], [0.15, 0, 0.75], [0.85, 0, 0.3], [0.5, 0, 0.1], [1, 0.5, 0.5]];
  const spotOf = (s, f) => s.lo.map((v, i) => v + (s.hi[i] - v) * f[i]);
  const lookAt = (t) => ({ t, items: sortByDepth(itemsAt(solids, story, unit, { t, open: 1 }), unit.eye) });
  const opening = lookAt(-1);
  // What the opening picture has not is looked at in the first step that ends with it.
  const firstLook = (thing) => [opening, ...scene.steps.map((s) => s.end - 0.01)].map((o) => (o.items ? o : { t: o })).find((o) => (o.items ||= lookAt(o.t).items).some((i) => i.s.thing === thing)) || opening;
  const hidden = [];
  const anchors = scene.labels.map((l) => {
    const seen = [];
    const any = [];
    const { t, items } = firstLook(l.thing);
    items.forEach((item, n) => {
      if (item.s.thing !== l.thing || (item.s.wall && item.s.wall !== 'back')) return;
      for (const f of item.s.wall ? [[0.98, 0.5, 1], [0.6, 0.5, 1], [0.2, 0.5, 1]] : SPOTS) {
        const p = unit.at(spotOf(item.s, f));
        const spot = { solid: item.s.id, f, p, t };
        any.push(spot);
        const over = items.slice(n + 1).some((o) => o.s.mat !== 'glass' && within(hullOf(o.flat), ...p));
        if (!over) seen.push(spot);
      }
    });
    if (!seen.length) hidden.push(l.name);
    // Six that lie apart are as good as sixty.
    const list = seen.length ? seen : any;
    const spots = list.splice(0, 1);
    const from = (a) => Math.min(...spots.map((b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])));
    while (spots.length < 6 && list.length) spots.push(...list.splice(list.reduce((best, a, i) => (from(a) > from(list[best]) ? i : best), 0), 1));
    return spots;
  });
  const partAt = (id, t, open) => story.part(solids.find((s) => s.id === id), t, open);
  const anchorAt = (spot, cam, t, open) => {
    const s = partAt(spot.solid, t, open);
    return { p: cam.at(spotOf(s, spot.f)), fade: s.fade };
  };
  const unitAnchors = anchors.map((list) => list.map((a) => a.p));

  // Numbers instead of labels: a pin in each thing, as high on it as leaves room for the pins before it.
  const numbered = [];
  unitAnchors.forEach((list) => {
    const top = Math.min(...list.map((p) => p[1]));
    const room = (p) => Math.min(60, ...numbered.map((n) => Math.hypot(n.p[0] - p[0], n.p[1] - p[1])));
    const good = (p) => room(p) - (p[1] - top) * 0.6;
    numbered.push(list.map((p, i) => ({ p, i })).sort((a, b) => good(b.p) - good(a.p))[0]);
  });

  // Where the camera is for each step on a narrow page: the things the step looks at, over its whole length.
  const frames = scene.steps.map((s) => {
    const all = [0.3, 0.65, 0.98].map((f) => frameOf(solids, story, unit, [...new Set([...s.look, ...s.things])], { t: s.start + (s.end - s.start) * f, open: 1 })).filter(Boolean);
    return all.length ? boundsOf(all.flatMap((b) => [[b[0], b[1]], [b[2], b[3]]])) : bounds;
  });

  return {
    middle, unit, bounds, hulls, anchors, unitAnchors, numbered, hidden, cameraAt, anchorAt,
    // The camera's scale and centre at t for a stage of w × h, without labels round the drawing.
    follow(t, w, h, closer, above = 0) {
      const fit = (b, most, room) => {
        const k = Math.min((w * room) / (b[2] - b[0]), ((h - above) * room) / (b[3] - b[1]), most);
        return [k, w / 2 - (k * (b[0] + b[2])) / 2, (h + above) / 2 - (k * (b[1] + b[3])) / 2];
      };
      const whole = fit(bounds, 3, 0.96);
      const of = (i) => (i < 0 || !closer ? whole : fit(frames[i], whole[0] * closer, 0.84));
      const i = story.stepAt(t);
      if (i < 0) return whole;
      return lerp(of(i - 1), of(i), ease(clamp01((t - scene.steps[i].start) / 0.8)));
    },
  };
}
