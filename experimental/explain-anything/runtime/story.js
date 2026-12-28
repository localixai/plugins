// The story: what every part, value and light is at a moment. A track is a list of changes in time, so any moment can
// be asked for on its own, and a film is the same on every machine.

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

function makeStory(scene) {
  const at = (name, first, t) => {
    const track = scene.tracks[name];
    if (!track) return first;
    let now = track.first ?? first;
    for (const k of track.keys) {
      if (t < k.a) break;
      const part = k.b > k.a ? clamp01((t - k.a) / (k.b - k.a)) : 1;
      now = lerp(now, k.to, k.line ? part : ease(part));
      if (k.hop && part < 1) now[2] += k.hop * Math.sin(Math.PI * ease(part));
    }
    return now;
  };
  const none = [0, 0, 0];
  return {
    stepAt: (t) => (t < 0 ? -1 : Math.max(0, scene.steps.findLastIndex((s) => t >= s.start - 1e-6))),
    // The values one thing's faces read, by their own short names.
    values(thing, t) {
      const own = {};
      for (const [k, v] of Object.entries(scene.values)) if (k.startsWith(`${thing}.`)) own[k.slice(thing.length + 1)] = at(`=${k}`, v, t);
      return own;
    },
    moved: (thing, t) => at(`${thing}/move`, none, t),
    // A part as it stands at t with the slider at `open`: its own changes on top of its thing's.
    part(p, t, open) {
      const get = (prop, first) => at(`${p.id}/${prop}`, first, t);
      const whole = at(`${p.thing}/move`, none, t);
      const own = get('move', none);
      const grown = get('grow', none);
      const o = p.opens || {};
      const lo = p.at.map((v, i) => v + whole[i] + own[i] + (o.move ? o.move[i] * open : 0));
      const size = p.size.map((v, i) => Math.max(0.01, v + grown[i] + (o.grow ? o.grow[i] * open : 0)));
      const fade = get('fade', p.rest?.fade ?? 1) * at(`${p.thing}/fade`, 1, t) * ('fade' in o ? 1 + (o.fade - 1) * open : 1);
      return {
        ...p, lo, hi: lo.map((v, i) => v + size[i]), fade,
        lit: Math.max(get('lit', p.rest?.lit ?? 0), at(`${p.thing}/lit`, 0, t)), warn: Math.max(get('warn', p.rest?.warn ?? 0), at(`${p.thing}/warn`, 0, t)),
      };
    },
    // Where the pulses of light are: [route, 0..1 along it].
    pulses(t) {
      return scene.steps.flatMap((s) => s.flows).filter((f) => t > f.a && t < f.b).flatMap((f) => {
        const one = (f.b - f.a) / (1 + (f.count - 1) * 0.5);
        return Array.from({ length: f.count }, (_, k) => (t - f.a - k * one * 0.5) / one)
          .filter((x) => x > 0 && x < 1)
          .map((x) => ({ route: f.route, along: f.back ? 1 - x : x, back: f.back, warn: f.warn }));
      });
    },
  };
}
