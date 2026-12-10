#!/usr/bin/env node

// src/main.ts
import { dirname as dirname3, join as join12, resolve as resolve2 } from "node:path";

// src/args.ts
var parseArgs = (words) => {
  const positional = [];
  const options = {};
  for (let i = 0;i < words.length; i++) {
    const word = words[i] ?? "";
    if (!word.startsWith("--")) {
      positional.push(word);
      continue;
    }
    const next = words[i + 1];
    const name = word.slice(2);
    if (next === undefined || next.startsWith("--"))
      options[name] = "true";
    else {
      options[name] = next;
      i++;
    }
  }
  return { positional, options };
};

// ../../packages/contracts/src/result.ts
var ok = (value) => ({ ok: true, value });
var err = (error) => ({ ok: false, error });
// ../../packages/contracts/src/scenario.ts
var STEP_NAMES = [
  "goto",
  "click",
  "hover",
  "type",
  "press",
  "scroll",
  "waitFor",
  "pause",
  "caption",
  "chapter",
  "run"
];
var TARGET_KEYS = ["role", "label", "placeholder", "text", "testId", "selector"];
var ASPECTS = ["source", "16:9", "9:16", "1:1"];
// ../../packages/contracts/src/edit.ts
var CAPTION_PLACES = ["auto", "bottom", "top", "band"];
// ../../packages/core/src/parse.ts
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isName = (key) => STEP_NAMES.includes(key);
var num = (value) => typeof value === "number" && Number.isFinite(value);
var text = (value) => typeof value === "string" && value.length > 0;
var parseTarget = (value) => {
  if (typeof value === "string" && value)
    return ok({ by: "selector", value });
  if (Array.isArray(value) && value.length === 2 && value.every(num))
    return ok({ by: "point", x: value[0], y: value[1] });
  if (!isRecord(value))
    return err("a target is {role, name}, {text: …}, [x, y] or a selector");
  const nth = num(value["nth"]) ? { nth: value["nth"] } : {};
  if (text(value["role"])) {
    const name = text(value["name"]) ? { name: value["name"] } : {};
    return ok({ by: "role", role: value["role"], ...name, ...nth });
  }
  for (const by of TARGET_KEYS) {
    const found = value[by];
    if (by !== "role" && text(found))
      return ok({ by, value: found, ...nth });
  }
  return err(`a target needs one of ${TARGET_KEYS.join(", ")}`);
};
var withTarget = (make) => (value, raw) => {
  const target = parseTarget(value);
  return target.ok ? ok(make(target.value, raw)) : target;
};
var textStep = (make) => (value, raw) => text(value) ? make(value, raw) : err("takes a non-empty string");
var msStep = (make) => (value) => num(value) && value >= 0 && value <= 60000 ? ok(make(value)) : err("takes 0 to 60000 ms");
var parseType = (value, raw) => {
  const cps = raw["cps"];
  if (cps !== undefined && !(num(cps) && cps >= 1 && cps <= 60))
    return err("cps is 1 to 60");
  const base = { step: "type", text: value, enter: raw["enter"] === true };
  const into = raw["into"] === undefined ? undefined : parseTarget(raw["into"]);
  if (into && !into.ok)
    return err(`into: ${into.error}`);
  return ok({ ...base, ...into ? { into: into.value } : {}, ...num(cps) ? { cps } : {} });
};
var parseScroll = (value) => {
  if (num(value))
    return ok({ step: "scroll", by: value });
  const to = parseTarget(value);
  return to.ok ? ok({ step: "scroll", to: to.value }) : err("takes pixels or a target");
};
var parseCaption = (value, raw) => {
  const ms = raw["ms"];
  const hold = raw["hold"];
  if (ms !== undefined && !(num(ms) && ms > 0))
    return err("ms is a positive number");
  if (hold !== undefined && typeof hold !== "boolean")
    return err("hold is true or false");
  if (hold === true && ms !== undefined)
    return err("takes ms or hold, not both");
  return ok({ step: "caption", text: value, ...num(ms) ? { ms } : {}, ...hold ? { hold } : {} });
};
var STEPS = {
  goto: textStep((url) => ok({ step: "goto", url })),
  click: withTarget((target) => ({ step: "click", target })),
  hover: withTarget((target) => ({ step: "hover", target })),
  type: textStep(parseType),
  press: textStep((key) => ok({ step: "press", key })),
  scroll: parseScroll,
  waitFor: withTarget((target, raw) => ({
    step: "waitFor",
    target,
    timeout: num(raw["timeout"]) ? raw["timeout"] : 1e4
  })),
  pause: msStep((ms) => ({ step: "pause", ms })),
  caption: textStep(parseCaption),
  chapter: textStep((value) => ok({ step: "chapter", text: value })),
  run: textStep((command) => ok({ step: "run", command }))
};
var parseStep = (raw) => {
  if (!isRecord(raw))
    return err('a step is an object such as {"click": {"role": "button"}}');
  const names = Object.keys(raw).filter(isName);
  const [name] = names;
  if (names.length !== 1 || name === undefined)
    return err(`a step has exactly one of ${STEP_NAMES.join(", ")}; found ${names.length}`);
  const parsed = STEPS[name](raw[name], raw);
  return parsed.ok ? withZoom(name, parsed.value, raw["zoom"]) : err(`${name}: ${parsed.error}`);
};
var ZOOMS = new Set(["click", "hover", "type", "scroll"]);
var withZoom = (name, step, zoom) => {
  if (zoom === undefined || zoom === true)
    return ok(step);
  if (zoom !== false || !ZOOMS.has(name))
    return err(`${name}: zoom is false or left out, on ${[...ZOOMS].join(", ")}`);
  return ok({ ...step, zoom: false });
};
var parseSteps = (raw, path, problems) => {
  if (raw === undefined)
    return [];
  if (!Array.isArray(raw)) {
    problems.push(`${path}: a list of steps`);
    return [];
  }
  return raw.flatMap((item, index) => {
    const step = parseStep(item);
    if (step.ok)
      return [step.value];
    problems.push(`${path}[${index}].${step.error}`);
    return [];
  });
};
var between = (value, low, high, fallback) => num(value) && value >= low && value <= high ? value : fallback;
var parseViewport = (raw, phone) => {
  const v = isRecord(raw) ? raw : {};
  return {
    width: between(v["width"], 200, 3840, phone ? 390 : 1280),
    height: between(v["height"], 200, 2160, phone ? 844 : 720),
    scale: between(v["scale"], 1, 3, phone ? 3 : 2)
  };
};
var parseOutput = (raw, problems) => {
  const o = isRecord(raw) ? raw : {};
  const aspect = o["aspect"] ?? "source";
  if (!ASPECTS.includes(aspect))
    problems.push(`output.aspect: one of ${ASPECTS.join(", ")}`);
  const phone = aspect === "9:16";
  return {
    aspect: ASPECTS.includes(aspect) ? aspect : "source",
    size: between(o["size"], 360, 2160, phone ? 1080 : 1080),
    fps: between(o["fps"], 24, 60, 60),
    zoom: between(o["zoom"], 1, 3, 1.6),
    gifWidth: between(o["gifWidth"], 240, 1280, phone ? 480 : 960),
    gifMaxBytes: between(o["gifMaxMB"], 1, 50, 8) * 1024 * 1024
  };
};
var parseScenario = (raw) => {
  if (!isRecord(raw))
    return err(["a scenario is a JSON object"]);
  const problems = [];
  const url = raw["url"];
  if (!text(url))
    problems.push("url: an address, or twin:<name>");
  const output = parseOutput(raw["output"], problems);
  const steps = parseSteps(raw["steps"], "steps", problems);
  if (steps.length === 0 && problems.length === 0)
    problems.push("steps: at least one step");
  const scenario = {
    url: text(url) ? url : "",
    viewport: parseViewport(raw["viewport"], output.aspect === "9:16"),
    theme: raw["theme"] === "light" ? "light" : "dark",
    output,
    setup: parseSteps(raw["setup"], "setup", problems),
    steps,
    ...text(raw["title"]) ? { title: raw["title"] } : {}
  };
  return problems.length > 0 ? err(problems) : ok(scenario);
};
// ../../packages/core/src/human.ts
var glideMs = (from, to) => {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance < 2)
    return 0;
  return Math.round(Math.min(950, 260 + 125 * Math.log2(1 + distance / 40)));
};
var mix = (seed, index) => {
  let h = Math.imul(seed ^ index + 2654435769, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
};
var graphemes = (text) => Array.from(new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text), (part) => part.segment);
var seedOf = (text) => graphemes(text).reduce((h, ch) => Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619), 2166136261);
var typingDelays = (text, cps) => {
  const base = 1000 / cps;
  const seed = seedOf(text);
  const chars = graphemes(text);
  return chars.map((_, index) => {
    const before = index > 0 ? chars[index - 1] : undefined;
    const jitter = 0.65 + 0.7 * mix(seed, index);
    const after = before === " " ? 1.35 : before !== undefined && /[.,!?;:]/.test(before) ? 2.2 : 1;
    return Math.round(base * jitter * after);
  });
};
// ../../packages/core/src/ramp.ts
var clip01 = (u) => Math.min(1, Math.max(0, u));
var CURVES = {
  cubic: {
    at: (u) => u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2,
    expr: (u) => `if(lt(${u},0.5),4*pow(${u},3),1-pow(2-2*${u},3)/2)`
  },
  smoother: {
    at: (u) => u * u * u * (u * (u * 6 - 15) + 10),
    expr: (u) => `pow(${u},3)*(${u}*(${u}*6-15)+10)`
  },
  linear: { at: (u) => u, expr: (u) => u }
};
var ease = (easing, u) => CURVES[easing].at(clip01(u));
var progress = (step, t) => step.end <= step.start ? t >= step.start ? 1 : 0 : (t - step.start) / (step.end - step.start);
var rampAt = (ramp, t) => ramp.steps.reduce((value, step) => value + step.delta * ease(ramp.easing, progress(step, t)), ramp.initial);
var fixed = (n) => {
  const text = n.toFixed(4).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
};
var rampExpr = (ramp, time, factor = 1) => {
  const terms = ramp.steps.filter((step) => step.delta !== 0).map((step) => {
    const start = step.start / 1000;
    const length = Math.max((step.end - step.start) / 1000, 0.001);
    const u = `clip((${time}-${fixed(start)})/${fixed(length)},0,1)`;
    return `${fixed(step.delta * factor)}*(${CURVES[ramp.easing].expr(u)})`;
  });
  return [fixed(ramp.initial * factor), ...terms].join("+").replaceAll("+-", "-");
};
// ../../packages/core/src/box.ts
var union = (a, b) => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
};
var around = (x, y) => ({
  x: x - 60,
  y: y - 30,
  width: 120,
  height: 60
});
var contains = (outer, inner) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
var grow = (box, by) => ({
  x: box.x - by,
  y: box.y - by,
  width: box.width + by * 2,
  height: box.height + by * 2
});
var centreOf = (box) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2
});

// ../../packages/core/src/fit.ts
var JOIN_GAP = 10;
var PAD = 2;
var ZOOM_STEP = 0.02;
var right = (box) => box.x + box.width;
var bottom = (box) => box.y + box.height;
var sameLine = (a, b) => {
  const overlap = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  const near = b.x - right(a) <= JOIN_GAP && a.x - right(b) <= JOIN_GAP;
  return overlap > Math.min(a.height, b.height) * 0.5 && near;
};
var join = (a, b) => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(right(a), right(b)) - x,
    height: Math.max(bottom(a), bottom(b)) - y
  };
};
var lineAtoms = (rects) => {
  const sorted = rects.toSorted((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const rect of sorted) {
    const index = lines.findIndex((line) => sameLine(line, rect));
    const line = lines[index];
    if (line)
      lines[index] = join(line, rect);
    else
      lines.push(rect);
  }
  return lines;
};
var nearestAllowed = (lo, hi, banned, ideal) => {
  if (lo > hi)
    return;
  const merged = [];
  for (const [a, b] of banned.toSorted((p, q) => p[0] - q[0])) {
    const last = merged.at(-1);
    if (last && a < last[1])
      merged[merged.length - 1] = [last[0], Math.max(last[1], b)];
    else
      merged.push([a, b]);
  }
  let best;
  let start = lo;
  const consider = (from, to) => {
    if (from > to)
      return;
    const x = Math.min(to, Math.max(from, ideal));
    if (best === undefined || Math.abs(x - ideal) < Math.abs(best - ideal))
      best = x;
  };
  for (const [a, b] of merged) {
    consider(start, Math.min(a, hi));
    start = Math.max(start, b);
  }
  consider(start, hi);
  return best;
};
var bannedLefts = (atoms, top, w, h) => {
  const banned = [];
  for (const atom of atoms) {
    if (bottom(atom) <= top || atom.y >= top + h)
      continue;
    const whole = atom.y >= top && bottom(atom) <= top + h && atom.width <= w;
    if (whole)
      banned.push([atom.x - w, right(atom) - w], [atom.x, right(atom)]);
    else
      banned.push([atom.x - w, right(atom)]);
  }
  return banned;
};
var pad = (box, by) => ({
  x: box.x - by,
  y: box.y - by,
  width: box.width + by * 2,
  height: box.height + by * 2
});
var fitAt = (request, view, zoom, atoms) => {
  const { want, centre } = request;
  const w = view.width / zoom;
  const h = view.height / zoom;
  if (want.width > w || want.height > h)
    return;
  const [topLo, topHi] = [Math.max(0, bottom(want) - h), Math.min(want.y, view.height - h)];
  const [leftLo, leftHi] = [Math.max(0, right(want) - w), Math.min(want.x, view.width - w)];
  if (topLo > topHi || leftLo > leftHi)
    return;
  const idealTop = Math.min(topHi, Math.max(topLo, centre.y - h / 2));
  const idealLeft = Math.min(leftHi, Math.max(leftLo, centre.x - w / 2));
  const tops = new Set([idealTop, topLo, topHi]);
  for (const atom of atoms)
    for (const top of [atom.y, bottom(atom), atom.y - h, bottom(atom) - h]) {
      if (top >= topLo && top <= topHi)
        tops.add(top);
    }
  let best;
  for (const top of tops) {
    const left = nearestAllowed(leftLo, leftHi, bannedLefts(atoms, top, w, h), idealLeft);
    if (left === undefined)
      continue;
    const cost = Math.abs(top - idealTop) + Math.abs(left - idealLeft);
    if (!best || cost < best.cost)
      best = { top, left, cost };
  }
  return best && { cx: best.left + w / 2, cy: best.top + h / 2, width: w };
};
var fitCrop = (request, view) => {
  const reach = view.width / request.minZoom;
  const near = (atom) => right(atom) > request.want.x - reach && atom.x < right(request.want) + reach && bottom(atom) > request.want.y - reach && atom.y < bottom(request.want) + reach;
  const atoms = request.atoms.filter(near).map((atom) => pad(atom, PAD));
  for (const zoom of zoomsToTry(request, view)) {
    const crop = fitAt(request, view, zoom, atoms);
    if (crop)
      return crop;
  }
  return;
};
var zoomsToTry = (request, view) => {
  const tightest = Math.min(request.maxZoom, view.width / request.want.width, view.height / request.want.height);
  const zooms = [request.zoom];
  for (let step = 1;; step += 1) {
    const up = request.zoom + step * ZOOM_STEP;
    const down = request.zoom - step * ZOOM_STEP;
    const more = up <= tightest + 0.000000001;
    const less = down >= request.minZoom - 0.000000001;
    if (!more && !less)
      return zooms;
    if (more)
      zooms.push(up);
    if (less)
      zooms.push(down);
  }
};

// ../../packages/core/src/shots.ts
var CAMERA_DEFAULTS = {
  maxZoom: 1.6,
  minZoom: 1.15,
  joinMs: 2600,
  holdMs: 1300,
  moveMs: 800,
  groupZoom: 1.3,
  lookWidth: 0.8,
  lookHeight: 0.6
};
var ROLES = {
  click: (e) => e.zoom === false ? undefined : {
    typing: false,
    at: e.at,
    end: e.at,
    box: e.box ?? around(e.point.x, e.point.y),
    layout: e.layout
  },
  type: (e) => e.zoom === false ? undefined : { typing: true, at: e.at, end: e.end, box: e.box, layout: e.layout },
  look: (e) => ({ typing: false, at: e.at, end: e.end, box: e.box, layout: e.layout }),
  scroll: () => "wide",
  navigate: () => "wide",
  move: () => {
    return;
  },
  press: () => {
    return;
  },
  wait: () => {
    return;
  },
  pause: () => {
    return;
  }
};
var roleOf = (event) => ROLES[event.on](event);
var isWide = (event) => roleOf(event) === "wide";
var INTO_MS = 1000;
var typesInto = (click, typing) => {
  const point = centreOf(click.box);
  return !click.typing && typing.typing && typing.at - click.at <= INTO_MS && contains(grow(typing.box, 8), { ...point, width: 0, height: 0 });
};
var rolesOf = (events) => {
  const roles = [];
  for (const role of events.map(roleOf)) {
    const last = roles.at(-1);
    const fold = role !== undefined && role !== "wide" && last && last !== "wide";
    if (fold && typesInto(last, role))
      roles[roles.length - 1] = { ...role, at: last.at };
    else if (role !== undefined)
      roles.push(role);
  }
  return roles;
};
var zoomFor = (box, timeline, options) => {
  const fit = Math.min(timeline.width / Math.max(box.width * 1.5, 1), timeline.height / Math.max(box.height * 2.2, 1));
  const zoom = Math.min(options.maxZoom, fit);
  return zoom < options.minZoom ? 1 : zoom;
};
var NO_LAYOUT = { groups: [], atoms: [] };
var JOIN_LOSS = 0.08;
var merge = (a, b, box) => ({
  groups: [...a.groups, ...b.groups].filter((group) => contains(group, box)).toSorted((p, q) => p.width * p.height - q.width * q.height),
  atoms: [...a.atoms, ...b.atoms]
});
var contentOf = (outline, box, atoms) => atoms.filter((atom) => contains(outline, atom)).reduce(union, box);
var groupZoomFor = (box, timeline, options) => Math.min(options.maxZoom, timeline.width / (box.width + 64), timeline.height / (box.height + 48));
var shotCrop = (box, layout, timeline, options) => {
  const fit = (want, zoom) => zoom < options.minZoom ? undefined : fitCrop({
    want,
    centre: centreOf(want),
    zoom,
    minZoom: options.minZoom,
    maxZoom: options.maxZoom,
    atoms: layout.atoms
  }, timeline);
  const groups = layout.groups.map((outline) => {
    const group = contentOf(outline, box, layout.atoms);
    return { group, zoom: groupZoomFor(group, timeline, options) };
  });
  const roomy = groups.filter(({ zoom }) => zoom >= options.groupZoom).at(-1);
  const nearest = groups.find(({ zoom }) => zoom >= options.minZoom);
  for (const choice of [roomy, nearest]) {
    const crop = choice && fit(grow(choice.group, 8), choice.zoom);
    if (crop)
      return crop;
  }
  const own = zoomFor(box, timeline, options);
  return own === 1 ? undefined : fit(grow(box, 12), own);
};
var tooBig = (event, timeline, options) => event.on === "look" && (event.box.width > timeline.width * options.lookWidth || event.box.height > timeline.height * options.lookHeight);
var shotsOf = (timeline, options) => {
  const shots = [];
  let open;
  for (const focus of rolesOf(timeline.events.filter((e) => !tooBig(e, timeline, options)))) {
    if (focus === "wide" && open)
      shots.push(open);
    if (focus === "wide")
      open = undefined;
    if (focus === undefined || focus === "wide")
      continue;
    const next = nextShot(open, focus, timeline, options);
    if (next.closed)
      shots.push(next.closed);
    open = next.open;
  }
  if (open)
    shots.push(open);
  return shots;
};
var nextShot = (open, focus, timeline, options) => {
  const shot = (start, end, box, layout) => ({
    start,
    end,
    box,
    layout,
    crop: shotCrop(box, layout, timeline, options)
  });
  const layout = focus.layout ?? NO_LAYOUT;
  const alone = shot(focus.at, focus.end, focus.box, layout);
  if (!open)
    return { open: alone };
  if (focus.at - open.end >= options.joinMs)
    return { open: alone, closed: open };
  const box = union(open.box, focus.box);
  const joined = shot(open.start, focus.end, box, merge(open.layout, layout, box));
  const zoom = (crop) => crop ? timeline.width / crop.width : 1;
  const keeps = joined.crop !== undefined && zoom(joined.crop) >= Math.max(zoom(open.crop), zoom(alone.crop)) - JOIN_LOSS;
  return keeps ? { open: joined } : { open: alone, closed: open };
};

// ../../packages/core/src/camera.ts
var nextWide = (timeline, t) => timeline.events.find((event) => isWide(event) && event.at >= t)?.at ?? Infinity;
var MIN_MOVE_MS = 350;
var movesOf = (timeline, options, shots) => {
  const wide = { cx: timeline.width / 2, cy: timeline.height / 2, width: timeline.width };
  const moves = [];
  let free = 0;
  let after = -Infinity;
  let current = wide;
  const go = (start, to, length = options.moveMs) => {
    const begin = Math.max(start, free);
    if (to.cx === current.cx && to.cy === current.cy && to.width === current.width)
      return;
    moves.push({ start: begin, end: begin + length, to });
    free = begin + length;
    current = to;
  };
  shots.forEach((shot, index) => {
    const earliest = Math.max(free, after + 50);
    after = shot.end;
    const room = shot.start - 50 - earliest;
    const length = Math.max(MIN_MOVE_MS, Math.min(options.moveMs, room));
    go(Math.max(shot.start - length - 50, earliest), shot.crop ?? wide, length);
    const release = Math.min(shot.end + options.holdMs, nextWide(timeline, shot.end) - 50);
    const next = shots[index + 1];
    const panSoon = next && next.start - options.moveMs - 50 - release < 600;
    if (!panSoon)
      go(release, wide);
  });
  return moves;
};
var ramp = (initial, moves, pick) => {
  const steps = [];
  let value = initial;
  for (const move of moves) {
    const target = pick(move.to);
    steps.push({ start: move.start, end: move.end, delta: target - value });
    value = target;
  }
  return { initial, easing: "smoother", steps };
};
var MAX_PLANNED_ZOOM = 4;
var clamp = (value, half, size) => Math.min(size - half, Math.max(half, value));
var inside = (crop, timeline) => {
  const width = Math.min(timeline.width, Math.max(timeline.width / MAX_PLANNED_ZOOM, crop.width));
  const height = width * timeline.height / timeline.width;
  return {
    cx: clamp(crop.cx, width / 2, timeline.width),
    cy: clamp(crop.cy, height / 2, timeline.height),
    width
  };
};
var autoShots = (timeline, options) => shotsOf(timeline, options).map(({ start, end, crop }) => ({
  start,
  end,
  ...crop ? { crop } : {}
}));
var planCamera = (timeline, options = CAMERA_DEFAULTS, plan) => {
  const shots = plan ? plan.toSorted((a, b) => a.start - b.start).map((shot) => ({ ...shot, ...shot.crop ? { crop: inside(shot.crop, timeline) } : {} })) : autoShots(timeline, options);
  const moves = movesOf(timeline, options, shots);
  return {
    cx: ramp(timeline.width / 2, moves, (crop) => crop.cx),
    cy: ramp(timeline.height / 2, moves, (crop) => crop.cy),
    width: ramp(timeline.width, moves, (crop) => crop.width)
  };
};
var cameraAt = (camera, t) => ({
  cx: rampAt(camera.cx, t),
  cy: rampAt(camera.cy, t),
  width: rampAt(camera.width, t)
});
// ../../packages/core/src/retime.ts
var EDIT_DEFAULTS = { keepMs: 600, edgeMs: 220, fastMs: 1800, speed: 4 };
var DEAD = {
  wait: true,
  navigate: true,
  move: false,
  click: false,
  type: false,
  press: false,
  scroll: false,
  pause: false,
  look: false
};
var isDead = (event) => ("end" in event) && DEAD[event.on];
var deadSpans = (timeline) => {
  const spans = timeline.events.filter(isDead).map((event) => ({ start: event.at, end: event.end })).toSorted((a, b) => a.start - b.start);
  const merged = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span.start <= last.end)
      last.end = Math.max(last.end, span.end);
    else
      merged.push({ ...span });
  }
  return merged;
};
var planEdit = (timeline, options = EDIT_DEFAULTS) => deadSpans(timeline).flatMap((span) => {
  const length = span.end - span.start;
  if (length < options.keepMs)
    return [];
  const inner = { start: span.start + options.edgeMs, end: span.end - options.edgeMs };
  return [{ ...inner, speed: length <= options.fastMs ? options.speed : Infinity }];
});
var loss = (span) => 1 - 1 / span.speed;
var filmTime = (spans, t) => spans.reduce((film, span) => film - loss(span) * Math.min(Math.max(t - span.start, 0), span.end - span.start), t);
var filmTimeExpr = (spans) => [
  "T",
  ...spans.map((span) => {
    const start = (span.start / 1000).toFixed(4);
    const length = ((span.end - span.start) / 1000).toFixed(4);
    return `${loss(span).toFixed(6)}*clip(T-${start},0,${length})`;
  })
].join("-");
var keepExpr = (spans) => {
  const cuts = spans.filter((span) => span.speed === Infinity);
  if (cuts.length === 0)
    return "1";
  const inside = cuts.map((span) => `between(t,${(span.start / 1000).toFixed(4)},${(span.end / 1000).toFixed(4)})`);
  return `not(${inside.join("+")})`;
};
// ../../packages/core/src/frame.ts
var even = (n) => Math.max(2, Math.round(n / 2) * 2);
var RATIOS = {
  source: (source) => source,
  "16:9": () => 16 / 9,
  "9:16": () => 9 / 16,
  "1:1": () => 1
};
var frameOf = (timeline, output) => {
  const source = timeline.width / timeline.height;
  const ratio = RATIOS[output.aspect](source);
  const tall = ratio < 1;
  const width = even(tall ? output.size : output.size * ratio);
  const height = even(tall ? output.size / ratio : output.size);
  const same = Math.abs(ratio - source) / ratio < 0.01;
  const room = same ? 1 : 0.94;
  const fit = Math.min(width * room / timeline.width, height * room / timeline.height);
  const content = { width: even(timeline.width * fit), height: even(timeline.height * fit) };
  return {
    width,
    height,
    content: {
      ...content,
      x: Math.round((width - content.width) / 2),
      y: Math.round((height - content.height) / 2)
    }
  };
};
var withBand = (frame, band) => {
  const room = frame.height - band;
  const fit = Math.min(frame.width / frame.content.width, room / frame.content.height, 1);
  const width = even(frame.content.width * fit);
  const height = even(frame.content.height * fit);
  return {
    ...frame,
    content: {
      width,
      height,
      x: Math.round((frame.width - width) / 2),
      y: Math.max(0, Math.round((room - height) / 2))
    }
  };
};
// ../../packages/core/src/graph.ts
var sec = (ms) => (ms / 1000).toFixed(4);
var pointerRamp = (timeline, axis) => {
  const moves = timeline.events.flatMap((event) => ("from" in event) ? [event] : []);
  const first = moves[0];
  const initial = first ? first.from[axis] : (axis === "x" ? timeline.width : timeline.height) / 2;
  let value = initial;
  const steps = moves.map((move) => {
    const step = { start: move.at, end: move.end, delta: move.to[axis] - value };
    value = move.to[axis];
    return step;
  });
  return { initial, easing: "cubic", steps };
};
var clicksOf = (timeline) => timeline.events.flatMap((event) => ("point" in event) ? [{ at: event.at, x: event.point.x, y: event.point.y }] : []);
var cameraFilter = (input) => {
  const { camera, timeline, frame } = input;
  const out = frame.content;
  const width = `(${rampExpr(camera.width, "t", 1)})`;
  const per = `${out.width}/${width}`;
  const left = `((${rampExpr(camera.cx, "t", 1)})-${width}/2)*${per}`;
  const top = `((${rampExpr(camera.cy, "t", 1)})-${width}*${timeline.height / timeline.width}/2)*${per}`;
  const size = (side) => `trunc(${side}*${timeline.width}/${width}+0.5)`;
  return `scale=w='${size(out.width)}':h='${size(out.height)}':eval=frame:flags=lanczos,` + `crop=${out.width}:${out.height}:x='${left}':y='${top}':exact=1`;
};
var TO_FILM = (from) => `scale=${from}out_range=tv:out_color_matrix=bt709,format=yuv444p`;
var SPRITE = "scale=out_range=tv:out_color_matrix=bt709,format=yuva444p";
var PLACES = {
  bottom: "x=(W-w)/2:y=H-h-H*0.045",
  full: "x=0:y=0"
};
var overlayInputs = (input, first) => {
  const args = [];
  const chain = [];
  input.overlays.forEach((overlay, i) => {
    const length = Math.max(overlay.end - overlay.at, 200);
    args.push([
      "-loop",
      "1",
      "-framerate",
      String(input.fps),
      "-t",
      sec(length),
      "-i",
      overlay.path
    ]);
    const fade = Math.min(180, length / 3);
    const k = first + i;
    const pos = overlay.corner ? `x=${overlay.corner.x}:y=${overlay.corner.y}` : PLACES[overlay.place];
    chain.push(`[${k}:v]format=rgba,fade=t=in:st=0:d=${sec(fade)}:alpha=1,${SPRITE},` + `fade=t=out:st=${sec(length - fade)}:d=${sec(fade)}:alpha=1,` + `setpts=PTS-STARTPTS+${sec(overlay.at)}/TB[o${i}]`, `[f${i}][o${i}]overlay=${pos}:eof_action=pass:format=yuv444[f${i + 1}]`);
  });
  return { args, chain };
};
var buildGraph = (input) => {
  const { timeline, frame, pointer, ripple, fps } = input;
  const s = timeline.scale;
  const clicks = clicksOf(timeline);
  const inputs = [
    ["-f", "concat", "-safe", "0", "-i", input.frames],
    ["-loop", "1", "-framerate", String(fps), "-i", pointer.path],
    ...clicks.map(() => ["-framerate", String(fps), "-i", ripple.pattern])
  ];
  const chain = [
    `[0:v]${TO_FILM("in_range=pc:in_color_matrix=bt601:")},fps=${fps},select='${keepExpr(input.spans)}'[b0]`
  ];
  clicks.forEach((click, i) => {
    const r = ripple.size / 2;
    chain.push(`[${2 + i}:v]format=rgba,${SPRITE},setpts=PTS-STARTPTS+${sec(click.at)}/TB[r${i}]`, `[b${i}][r${i}]overlay=x=${(click.x * s - r).toFixed(1)}:y=${(click.y * s - r).toFixed(1)}` + `:eof_action=pass:format=yuv444[b${i + 1}]`);
  });
  const px = rampExpr(pointerRamp(timeline, "x"), "t", s);
  const py = rampExpr(pointerRamp(timeline, "y"), "t", s);
  chain.push(`[1:v]format=rgba,${SPRITE}[ptr]`, `[b${clicks.length}][ptr]overlay=x='${px}-${pointer.tipX}':y='${py}-${pointer.tipY}'` + `:shortest=1:format=yuv444[pointed]`, `[pointed]${cameraFilter(input)}[shot]`, `[shot]setpts='(${filmTimeExpr(input.spans)})/TB',fps=${fps},` + `pad=${frame.width}:${frame.height}:${frame.content.x}:${frame.content.y}:color=0x0a0a0b[f0]`);
  const overlays = overlayInputs(input, inputs.length);
  const last = input.overlays.length;
  return {
    inputs: [...inputs, ...overlays.args],
    graph: [...chain, ...overlays.chain].join(`;
`),
    label: `[f${last}]`
  };
};
var buildOverlayGraph = (input) => {
  const overlays = overlayInputs(input, 1);
  const last = input.overlays.length;
  return {
    inputs: [["-i", input.film], ...overlays.args],
    graph: [`[0:v]${TO_FILM("")},fps=${input.fps}[f0]`, ...overlays.chain].join(`;
`),
    label: `[f${last}]`
  };
};
// ../../packages/core/src/marks.ts
var IN_CHAPTERS = { caption: false, chapter: true };
var LIFE_DEFAULTS = { base: 1200, perChar: 60, min: 2000 };
var captionLife = (text, life = LIFE_DEFAULTS) => Math.max(life.min, life.base + life.perChar * text.length);
var LIFE = {
  caption: captionLife,
  chapter: (text) => Math.min(2400, Math.max(1600, 900 + 55 * text.length))
};
var ownEnd = (mark, at, spans, life) => {
  if (mark.hold)
    return Infinity;
  const own = LIFE[mark.kind](mark.text, life);
  if (mark.until === undefined)
    return at + own;
  return Math.max(filmTime(spans, mark.until), at + Math.min(own, 2600));
};
var captionsOf = (marks, spans, duration, life = LIFE_DEFAULTS) => {
  const end = filmTime(spans, duration);
  return marks.map((mark, i) => {
    const at = filmTime(spans, mark.at);
    const next = marks[i + 1];
    const cut = next ? filmTime(spans, next.at) : end;
    return {
      kind: mark.kind,
      text: mark.text,
      at,
      end: Math.max(at, Math.min(ownEnd(mark, at, spans, life), cut, end))
    };
  });
};
var chaptersText = (marks, spans, duration) => {
  const chapters = marks.filter((mark) => IN_CHAPTERS[mark.kind]);
  const end = Math.round(filmTime(spans, duration));
  const body = chapters.map((mark, i) => {
    const next = chapters[i + 1];
    const start = Math.round(filmTime(spans, mark.at));
    const stop = next ? Math.round(filmTime(spans, next.at)) : end;
    const title = mark.text.replace(/[=;#\\\n]/g, (ch) => `\\${ch}`);
    return `[CHAPTER]
TIMEBASE=1/1000
START=${start}
END=${stop}
title=${title}
`;
  });
  return `;FFMETADATA1
${body.join("")}`;
};
// ../../packages/core/src/edit.ts
var resolveEdit = (edit, base) => {
  const output = { ...base.output, ...edit.output };
  const title = edit.title === null ? undefined : edit.title ?? base.title;
  return {
    camera: { ...CAMERA_DEFAULTS, maxZoom: output.zoom, ...edit.camera },
    shots: edit.shots,
    cuts: { ...EDIT_DEFAULTS, ...edit.cuts },
    life: { ...LIFE_DEFAULTS, ...edit.captions?.life },
    places: edit.captions?.places ?? [],
    marks: edit.captions?.marks ?? base.timeline.marks,
    title,
    titleMs: edit.titleMs ?? base.titleMs,
    output
  };
};
var autoEdit = (base) => {
  const plan = resolveEdit({}, base);
  return {
    camera: plan.camera,
    shots: autoShots(base.timeline, plan.camera),
    cuts: plan.cuts,
    captions: {
      life: plan.life,
      places: plan.marks.map(() => "auto"),
      marks: plan.marks
    },
    title: plan.title ?? null,
    titleMs: plan.titleMs,
    output: plan.output
  };
};
var isRecord2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var num2 = (value) => typeof value === "number" && Number.isFinite(value);
var CAMERA = {
  maxZoom: [1, 4],
  minZoom: [1, 4],
  groupZoom: [1, 4],
  joinMs: [0, 60000],
  holdMs: [0, 60000],
  moveMs: [100, 1e4],
  lookWidth: [0, 1],
  lookHeight: [0, 1]
};
var CUTS = {
  keepMs: [0, 60000],
  edgeMs: [0, 1e4],
  fastMs: [0, 600000],
  speed: [1, 64]
};
var LIFE2 = { base: [0, 30000], perChar: [0, 1000], min: [0, 30000] };
var OUTPUT = {
  size: [360, 2160],
  fps: [12, 60],
  zoom: [1, 4],
  gifWidth: [240, 1920],
  gifMaxBytes: [1e5, 1e8]
};
var numbers = (raw, ranges, path, problems) => {
  if (!isRecord2(raw)) {
    problems.push(`${path}: an object of ${Object.keys(ranges).join(", ")}`);
    return {};
  }
  for (const [key, value] of Object.entries(raw)) {
    const range = ranges[key];
    if (!range)
      problems.push(`${path}.${key}: unknown; known: ${Object.keys(ranges).join(", ")}`);
    else if (!num2(value) || value < range[0] || value > range[1])
      problems.push(`${path}.${key}: a number from ${range[0]} to ${range[1]}`);
  }
  return raw;
};
var parseShot = (raw, path, problems) => {
  if (!isRecord2(raw) || !num2(raw["start"]) || !num2(raw["end"]) || raw["end"] < raw["start"])
    problems.push(`${path}: {start, end, crop?} in recording ms, end after start`);
  else if (raw["crop"] !== undefined)
    numbers(raw["crop"], { cx: [0, 1e4], cy: [0, 1e4], width: [1, 1e4] }, `${path}.crop`, problems);
};
var parseMark = (raw, path, problems) => {
  const kinds = ["caption", "chapter"];
  const fine = isRecord2(raw) && kinds.includes(raw["kind"]) && typeof raw["text"] === "string" && num2(raw["at"]) && (raw["until"] === undefined || num2(raw["until"])) && (raw["hold"] === undefined || typeof raw["hold"] === "boolean");
  if (!fine)
    problems.push(`${path}: {kind: caption|chapter, text, at, until?, hold?}`);
};
var list = (raw, path, problems, each) => {
  if (!Array.isArray(raw))
    problems.push(`${path}: a list`);
  else
    raw.forEach((item, i) => each(item, `${path}[${i}]`, problems));
};
var isPlace = (place) => CAPTION_PLACES.includes(place);
var parseCaptions = (raw, problems) => {
  if (!isRecord2(raw))
    return void problems.push("captions: an object of life, places, marks");
  const known = ["life", "places", "marks"];
  for (const key of Object.keys(raw).filter((k) => !known.includes(k)))
    problems.push(`captions.${key}: unknown; known: ${known.join(", ")}`);
  if (raw["life"] !== undefined)
    numbers(raw["life"], LIFE2, "captions.life", problems);
  if (raw["marks"] !== undefined)
    list(raw["marks"], "captions.marks", problems, parseMark);
  const places = raw["places"];
  if (places !== undefined && !(Array.isArray(places) && places.every((place) => isPlace(place))))
    problems.push(`captions.places: a list of ${CAPTION_PLACES.join(", ")}`);
};
var parseOutput2 = (raw, problems) => {
  if (!isRecord2(raw))
    return void problems.push("output: an object");
  const { aspect, ...rest } = raw;
  if (aspect !== undefined && !ASPECTS.includes(aspect))
    problems.push(`output.aspect: one of ${ASPECTS.join(", ")}`);
  numbers(rest, OUTPUT, "output", problems);
};
var PARTS = {
  camera: (raw, problems) => void numbers(raw, CAMERA, "camera", problems),
  shots: (raw, problems) => list(raw, "shots", problems, parseShot),
  cuts: (raw, problems) => void numbers(raw, CUTS, "cuts", problems),
  captions: parseCaptions,
  title: (raw, problems) => {
    if (raw !== null && typeof raw !== "string")
      problems.push("title: a text, or null for none");
  },
  titleMs: (raw, problems) => {
    if (!num2(raw) || raw < 0)
      problems.push("titleMs: a number of ms");
  },
  output: parseOutput2
};
var parseEdit = (raw) => {
  if (!isRecord2(raw))
    return err(["an edit is a JSON object"]);
  const problems = [];
  for (const [key, value] of Object.entries(raw)) {
    const part = PARTS[key];
    if (part)
      part(value, problems);
    else
      problems.push(`${key}: unknown; known: ${Object.keys(PARTS).join(", ")}`);
  }
  return problems.length > 0 ? err(problems) : ok(raw);
};
// ../../packages/core/src/place.ts
var EDGE = 0.045;
var SAMPLE_MS = 40;
var LATE_MS = 250;
var recordingAt = (spans, film, duration) => {
  let low = 0;
  let high = duration;
  for (let i = 0;i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (filmTime(spans, mid) < film)
      low = mid;
    else
      high = mid;
  }
  return high;
};
var guarded = (glance) => {
  const { box, layout } = glance;
  if (!box)
    return [];
  const inside = (group) => layout.atoms.filter((atom) => contains(group, atom));
  const group = layout.groups.filter((candidate) => contains(candidate, box)).toSorted((p, q) => p.width * p.height - q.width * q.height).find((candidate) => inside(candidate).length >= 3);
  return group ? [box, ...inside(group)] : [box];
};
var inFilm = (box, at, input) => {
  const { timeline, frame } = input;
  const crop = cameraAt(input.camera, at);
  const height = crop.width * timeline.height / timeline.width;
  const k = frame.content.width / crop.width;
  return {
    x: frame.content.x + (box.x - (crop.cx - crop.width / 2)) * k,
    y: frame.content.y + (box.y - (crop.cy - height / 2)) * k,
    width: box.width * k,
    height: box.height * k
  };
};
var overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
var samplesOf = (caption, spans, duration) => {
  const from = recordingAt(spans, caption.at, duration);
  const to = recordingAt(spans, caption.end, duration);
  const times = [];
  for (let t = from;t < to; t += SAMPLE_MS)
    times.push(t);
  times.push(to);
  return times;
};
var glanceAt = (glances, t) => glances.findLast((glance) => glance.at <= t + LATE_MS);
var pillOf = (caption, corner) => ({
  x: corner.x + caption.inset,
  y: corner.y + caption.inset,
  width: caption.width - caption.inset * 2,
  height: caption.height - caption.inset * 2
});
var TOPS = {
  bottom: (frame, height) => frame.height - height - frame.height * EDGE,
  top: (frame) => frame.height * EDGE
};
var cornerAt = (caption, frame, place) => ({
  x: Math.round((frame.width - caption.width) / 2),
  y: Math.round(TOPS[place](frame, caption.height))
});
var swept = (box, dy) => ({
  ...box,
  y: Math.min(box.y, box.y - dy),
  height: box.height + Math.abs(dy)
});
var guardedAt = (timeline, t) => {
  const glances = timeline.glances ?? [];
  const now = glanceAt(glances, t);
  const still = now ? guarded(now) : [];
  const scroll = timeline.events.find((event) => ("dy" in event) && event.at <= t && t <= event.end);
  if (!scroll || !("dy" in scroll) || scroll.dy === undefined)
    return still;
  const dy = scroll.dy;
  const before = glances.findLast((glance) => glance.at <= scroll.at);
  const after = glances.find((glance) => glance.at >= scroll.end);
  return [
    ...still,
    ...before ? guarded(before).map((box) => swept(box, dy)) : [],
    ...after ? guarded(after).map((box) => swept(box, -dy)) : []
  ];
};
var freePlace = (request, caption) => {
  const covered = samplesOf(caption, request.spans, request.timeline.duration).flatMap((t) => guardedAt(request.timeline, t).map((box) => inFilm(box, t, request)));
  for (const place of ["bottom", "top"]) {
    const corner = cornerAt(caption, request.frame, place);
    const pill = pillOf(caption, corner);
    if (!covered.some((box) => overlaps(pill, box)))
      return { place, ...corner };
  }
  return;
};
var PLACE = {
  auto: freePlace,
  bottom: (request, caption) => ({
    place: "bottom",
    ...cornerAt(caption, request.frame, "bottom")
  }),
  top: (request, caption) => ({ place: "top", ...cornerAt(caption, request.frame, "top") }),
  band: () => {
    return;
  }
};
var placeCaptions = (request) => {
  const free = request.captions.map((caption, i) => PLACE[request.places?.[i] ?? "auto"](request, caption));
  const placed = free.filter((place) => place !== undefined);
  if (placed.length === free.length)
    return { frame: request.frame, placed };
  const band = Math.max(...request.captions.map((caption) => caption.height));
  const frame = withBand(request.frame, band);
  const top = frame.content.y + frame.content.height;
  return {
    frame,
    placed: request.captions.map((caption) => ({
      place: "band",
      x: Math.round((frame.width - caption.width) / 2),
      y: Math.round(top + (frame.height - top - caption.height) / 2)
    }))
  };
};
// ../../packages/core/src/outputs.ts
var TO_VIDEO = "format=yuv420p";
var OUTPUT_LABELS = {
  film: "[mp4]",
  sheet: "[sheet]",
  gif: "[gif]",
  palette: "[palette]"
};
var PALETTEGEN = "palettegen=max_colors=256:stats_mode=diff";
var PALETTEUSE = "paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle";
var even2 = (n) => Math.max(2, Math.round(n / 2) * 2);
var outputsGraph = (input) => {
  const { from, seconds } = input;
  const labels = OUTPUT_LABELS;
  return [
    `${from}split=2[video][small]`,
    `[video]${TO_VIDEO},blackdetect=d=0.05:pix_th=0.02,split=2${labels.film}[every]`,
    `[every]fps=12/${seconds.toFixed(3)},scale=640:-2:flags=lanczos,` + `tile=4x3:padding=8:color=0x0a0a0b${labels.sheet}`,
    `[small]fps=${input.gifFps},scale=${even2(input.gifWidth)}:-2:flags=lanczos,format=rgb24,` + `split=2${labels.gif}[forpalette]`,
    `[forpalette]${PALETTEGEN}${labels.palette}`
  ].join(`;
`);
};
// ../../skills/demo/SKILL.md
var SKILL_default = `---
name: demo
description: Film a polished demo video of the user's app (web, or a desktop or phone app in a twin) with demo-anything - inspect the page, write a demo.json scenario, check it, record it into an MP4, a README GIF, a poster and a frame sheet, then look at the result and re-cut the take with your own edit (camera shots, zoom, cuts, captions, title, sizes) without filming again. Use when asked for a demo, a video, a GIF for the README, a launch clip or a screen recording of the app.
---

# Filming a demo with demo-anything

demo-anything gives you primitives, not a fixed procedure. It plays a scenario like a person (a
gliding pointer, click ripples, typing at a human pace), records it at 2x pixel density, and cuts
it with an automatic edit: the camera comes in on each action and goes back out, waits are cut or
sped up, captions sit where they cover nothing. The automatic edit is a starting point. Every
choice it makes is a parameter you can read and replace, and a take can be cut again as often as
you like without filming it again. Use your own judgement about the story and the edit.

## The tools

The plugin's MCP server \`demo-anything\` has one tool per command. The same commands run in a shell
as \`CLAUDE_PLUGIN_DATA=\${CLAUDE_PLUGIN_DATA} node \${CLAUDE_PLUGIN_ROOT}/dist/launch.js <command>\`
(a \`demo-anything\` from npm on PATH is used instead when there is one).

| Tool                          | Gives you                                                                                                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| \`inspect\` \`{url}\`             | The page's accessibility tree: the roles and names targets are written from.                                                                                                                                          |
| \`check\` \`{scenario}\`          | Every step played at once with no video, in seconds: ok or FAIL with why, and the page as it was at a failure.                                                                                                        |
| \`record\` \`{scenario, out?}\`   | The take (frames, \`timeline.json\`) and the film cut by the automatic edit: \`demo.mp4\`, \`demo.gif\`, \`poster.png\`, \`sheet.png\` (12 frames across the film), and a report of sizes, seconds and where each caption went. |
| \`edit\` \`{take}\`               | The automatic edit with every value spelled out, as JSON in the shape \`render\` takes.                                                                                                                                 |
| \`render\` \`{take, edit?}\`      | The take cut again with any part of the edit replaced. No new filming; seconds to a minute.                                                                                                                           |
| \`frames\` \`{film, at, width?}\` | Stills of the film at chosen seconds, full size, to judge a moment as a viewer sees it.                                                                                                                               |
| \`plan\` \`{url, goal}\`          | A convenience: a scenario written by headless claude for a goal, then checked. Writing it yourself after \`inspect\` gives more control.                                                                                |

Needs ffmpeg on PATH and Node 20.6 or newer. The first command fetches Playwright 1.65.2 and a
headless Chromium into the plugin's data folder (once, said on stderr). Paths are relative to the
project.

## The edit you can change

\`edit\` prints this shape; pass back only the parts you change. Times are recording ms (the take's
\`timeline.json\` lists every event with its time and box), boxes and crops are viewport pixels.

| Part               | What it controls                                                                                                                                                                                                                                                                                                                        | Defaults                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| \`camera\`           | The automatic shots' taste: \`maxZoom\` (closest), \`minZoom\` (not worth zooming below), \`groupZoom\` (a row or form is framed whole when it allows this much), \`joinMs\` (actions this close share a shot), \`holdMs\`, \`moveMs\`, \`lookWidth\`/\`lookHeight\` (a hovered or scrolled-to target bigger than this share of the view is not zoomed) | 1.6 (or \`output.zoom\`), 1.15, 1.3, 2600, 1300, 800, 0.8 x 0.6   |
| \`shots\`            | The camera's whole plan: \`[{start, end, crop?: {cx, cy, width}}]\`. Given, it replaces the automatic shots; a shot with no crop is wide, \`[]\` keeps the film wide. Crops are kept inside the view and no closer than 4x.                                                                                                                 | the automatic shots                                             |
| \`cuts\`             | Dead time (loads, waits): \`keepMs\` (shorter plays as filmed), \`fastMs\` (up to this plays \`speed\` times faster), longer loses its middle keeping \`edgeMs\` at each end                                                                                                                                                                    | 600, 1800, 4, 220                                               |
| \`captions\`         | \`life\` (reading time \`max(min, base + perChar x length)\`), \`places\` (one per caption: \`auto\`, \`bottom\`, \`top\`, or \`band\` below the picture for all), \`marks\` (every caption and chapter's \`kind\`, \`text\`, \`at\`, \`until\`, \`hold\`: new words or times)                                                                                    | 1200 + 60 ms a character, at least 2000; \`auto\`; the scenario's |
| \`title\`, \`titleMs\` | The title card's text (\`null\` drops it) and how long it shows                                                                                                                                                                                                                                                                           | the scenario's, 1800                                            |
| \`output\`           | \`aspect\` (\`source\`, \`16:9\`, \`9:16\`, \`1:1\`), \`size\`, \`fps\`, \`zoom\`, \`gifWidth\`, \`gifMaxBytes\` (the GIF, 24 fps, drops frames and then pixels to fit)                                                                                                                                                                                     | \`source\`, 1080, 60, 1.6, 960, 8 MiB                             |

## The scenario

\`\`\`json
{
  "url": "http://localhost:5173",
  "title": "Optional title card, 1.8 s before the first step",
  "viewport": { "width": 1280, "height": 720, "scale": 2 },
  "theme": "dark",
  "output": { "aspect": "source", "size": 1080, "zoom": 1.6, "gifWidth": 960, "gifMaxMB": 8 },
  "setup": [{ "click": { "role": "button", "name": "Accept cookies" } }],
  "steps": [
    { "chapter": "Create a deck" },
    { "click": { "role": "button", "name": "New deck" } },
    { "type": "Spanish verbs", "into": { "label": "Deck name" }, "enter": true },
    { "caption": "Cards save as you type" },
    { "scroll": 600 },
    { "pause": 800 }
  ]
}
\`\`\`

- \`url\`: an \`http(s)://\` address, a file next to \`demo.json\` (\`index.html\`), or \`twin:<name>\`.
- \`setup\`: steps played before filming starts (sign in, close banners, seed data). Not filmed.
- \`output.aspect\`: \`source\` (the viewport's shape), \`16:9\`, \`9:16\` (phone: the viewport becomes
  390x844 at 3x unless given) or \`1:1\`. \`size\` is the height (the width for 9:16 and 1:1).

Every step is an object with exactly one action key:

| Step      | Example                                                                   | What it does                                                                    |
| --------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| \`goto\`    | \`{"goto": "/settings"}\`                                                   | Opens an address (relative to \`url\`); the load is cut from the film.            |
| \`click\`   | \`{"click": {"role": "button", "name": "Save"}}\`                           | Glides the pointer there and clicks.                                            |
| \`hover\`   | \`{"hover": {"text": "Pricing"}}\`                                          | Glides there and rests.                                                         |
| \`type\`    | \`{"type": "Hello", "into": {"label": "Title"}, "enter": true, "cps": 14}\` | Clicks the box (when \`into\`), types at a human pace, presses Enter when asked.  |
| \`press\`   | \`{"press": "Meta+K"}\`                                                     | A key or a chord.                                                               |
| \`scroll\`  | \`{"scroll": 600}\` or \`{"scroll": {"text": "FAQ"}}\`                        | An eased scroll by pixels, or until the target is in view.                      |
| \`waitFor\` | \`{"waitFor": {"text": "Saved"}, "timeout": 10000}\`                        | Waits for something to appear; the wait is cut from the film.                   |
| \`pause\`   | \`{"pause": 800}\`                                                          | Holds, so the viewer sees a result. Kept in the film.                           |
| \`caption\` | \`{"caption": "Search reads titles and text", "ms": 3000}\`                 | A caption for its reading time (\`ms\` to set it, \`"hold": true\` until the next). |
| \`chapter\` | \`{"chapter": "Find it again"}\`                                            | A larger title, and a chapter of the MP4.                                       |
| \`run\`     | \`{"run": "open -a TextEdit"}\`                                             | Twin targets only: a command in the twin, off camera.                           |

Targets, best first: \`{"role": "button", "name": "Save"}\` (roles and names exactly as \`inspect\`
prints them), \`{"label": "Email"}\`, \`{"placeholder": "Search"}\`, \`{"text": "Pricing"}\`,
\`{"testId": "save"}\`, a CSS selector string \`"#save"\`, or a point \`[x, y]\` in viewport pixels.
Add \`"nth": 1\` for the second match. Names match exactly first, then as a part of the text.

The camera comes in on each click, typing, hover and scroll target, framed with its row or list.
Add \`"zoom": false\` to one of those steps to keep the whole view, for example a hover that only
moves the pointer out of the way.

## Twin targets (desktop and phone apps)

\`"url": "twin:<name>"\` films a twin's screen with \`twin record\` and its own camera. Targets are
screen points from \`twin screenshot <name>\`; \`run\` steps prepare the app. Close system alerts in
\`setup\` before filming. Apple allows two running macOS twins at once: check \`twin list\` first.

## What a good demo looks like

- One story, 15 to 40 seconds. It opens on the app already in a useful state (\`setup\` does the
  getting there off camera) and ends on the result.
- Every frame's text is legible at the GIF's width. If a moment matters, the camera is on it.
- The camera is still while something happens, and moves between actions, not during them.
- A result is on screen long enough to read (about 600 to 1200 ms after an action), and no still
  screen lasts longer than that needs.
- Captions are short (under 50 characters), one idea each, and never cover what they talk about.
- Dark theme, unless the user asks otherwise.

Judge the film, not the report: read \`sheet.png\` at full size, then take \`frames\` at the moments
that matter (a caption up, a zoomed shot, the final state) and look at each one. When something is
off, decide whether the scenario is wrong (re-record) or the edit is (re-render with a change).

## One example

A take whose second shot frames a long list badly: the automatic camera came in at 1.6x on one row
and the viewer loses the list. Print the edit, then re-cut it with the list framed whole, its
caption kept on top, and a smaller GIF:

\`\`\`json
{
  "shots": [
    { "start": 2100, "end": 3900, "crop": { "cx": 420, "cy": 260, "width": 760 } },
    { "start": 5200, "end": 7400, "crop": { "cx": 640, "cy": 380, "width": 1100 } }
  ],
  "captions": { "places": ["auto", "top"] },
  "output": { "gifWidth": 800 }
}
\`\`\`

\`render {take, edit}\` writes the take's \`edit.json\` and the outputs again; look at the frames once
more before handing the film back.
`;

// src/sys.ts
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { delimiter, join as join2 } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
var sleep = (ms) => wait(ms);
var readText = (path) => readFile(path, "utf8");
var readJson = async (path) => JSON.parse(await readText(path));
var write = (path, data) => writeFile(path, data);
var exists = (path) => existsSync(path);
var spawnText = (command, args, input) => new Promise((resolve, reject) => {
  const stdin = input === undefined ? "ignore" : "pipe";
  const child = spawn(command, args, { stdio: [stdin, "pipe", "pipe"] });
  const out = [];
  const err = [];
  child.stdout?.on("data", (chunk) => out.push(chunk));
  child.stderr?.on("data", (chunk) => err.push(chunk));
  child.on("error", reject);
  child.on("close", (code) => resolve({
    code: code ?? 1,
    out: Buffer.concat(out).toString("utf8"),
    err: Buffer.concat(err).toString("utf8")
  }));
  if (input !== undefined)
    child.stdin?.end(input);
});
var which = (command) => (process.env["PATH"] ?? "").split(delimiter).some((dir) => dir !== "" && existsSync(join2(dir, command)));
var spawnShown = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { stdio: ["ignore", 2, 2] });
  child.on("error", reject);
  child.on("close", (code) => resolve(code ?? 1));
});

// src/web.ts
import { mkdirSync as mkdirSync2 } from "node:fs";
import { join as join5 } from "node:path";

// src/browser.ts
import { createRequire } from "node:module";
import { dirname, join as join3 } from "node:path";
import { chromium } from "playwright";
var MISSING = "Executable doesn't exist";
var fetchChromium = async () => {
  process.stderr.write(`demo-anything: Chromium for Playwright is not installed here; fetching it once (about 100 MB)...
`);
  const manifest = createRequire(import.meta.url).resolve("playwright/package.json");
  const cli = join3(dirname(manifest), "cli.js");
  const code = await spawnShown(process.execPath, [cli, "install", "--only-shell", "chromium"]);
  if (code !== 0) {
    throw new Error(`fetching Chromium failed (exit ${code}); run \`npx playwright install chromium\` and retry`);
  }
};
var launch = async (args = []) => {
  try {
    return await chromium.launch({ args: [...args] });
  } catch (error) {
    if (!String(error).includes(MISSING))
      throw error;
    await fetchChromium();
    return chromium.launch({ args: [...args] });
  }
};
var openStage = async (scenario) => {
  const { width, height, scale } = scenario.viewport;
  const browser = await launch([`--force-device-scale-factor=${scale}`, "--hide-scrollbars"]);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: scenario.theme,
    reducedMotion: "no-preference"
  });
  const page = await context.newPage();
  return { browser, context, page };
};
var closeStage = async (stage) => {
  await stage.context.close();
  await stage.browser.close();
};
var resolveUrl = (url, base) => new URL(url, base).toString();

// src/capture.ts
import { mkdirSync } from "node:fs";
import { join as join4 } from "node:path";
var now = () => performance.timeOrigin + performance.now();
var startCapture = async (page, dir, quality = 92) => {
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  const writes = [];
  let resolve;
  const first = new Promise((done) => resolve = done);
  cdp.on("Page.screencastFrame", (frame) => {
    cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId });
    const at = (frame.metadata.timestamp ?? now() / 1000) * 1000;
    const file = join4(dir, `f${String(shots.length).padStart(6, "0")}.jpg`);
    shots.push({ file, at });
    writes.push(write(file, Buffer.from(frame.data, "base64")));
    resolve?.(at);
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality,
    maxWidth: 8000,
    maxHeight: 8000
  });
  await page.evaluate(() => {
    document.documentElement.style.outline = "0px solid transparent";
  });
  const origin = await first;
  return {
    origin,
    async stop() {
      await cdp.send("Page.stopScreencast");
      await Promise.all(writes);
      await cdp.detach();
      return shots;
    }
  };
};
var concatList = (shots, origin, end) => {
  const kept = shots.filter((shot) => shot.at >= origin - 1);
  const lines = ["ffconcat version 1.0"];
  kept.forEach((shot, i) => {
    const next = kept[i + 1]?.at ?? end;
    lines.push(`file '${shot.file}'`, `duration ${(Math.max(next - shot.at, 1) / 1000).toFixed(6)}`);
  });
  const last = kept.at(-1);
  if (last)
    lines.push(`file '${last.file}'`);
  return `${lines.join(`
`)}
`;
};

// src/layout.ts
var readText2 = () => {
  const clips = new Map;
  const clipOf = (e) => {
    if (!e || e === document.documentElement)
      return new DOMRect(0, 0, innerWidth, innerHeight);
    const known = clips.get(e);
    if (known)
      return known;
    const outer = clipOf(e.parentElement);
    const style = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const clipped = style.overflowX !== "visible" || style.overflowY !== "visible";
    const x = clipped ? Math.max(outer.x, r.x) : outer.x;
    const y = clipped ? Math.max(outer.y, r.y) : outer.y;
    const right = clipped ? Math.min(outer.right, r.right) : outer.right;
    const bottom = clipped ? Math.min(outer.bottom, r.bottom) : outer.bottom;
    const clip = new DOMRect(x, y, right - x, bottom - y);
    clips.set(e, clip);
    return clip;
  };
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode();node && out.length < 2000; node = walker.nextNode()) {
    const parent = node.parentElement;
    const style = parent && getComputedStyle(parent);
    if (!node.textContent?.trim() || !style || style.visibility === "hidden")
      continue;
    if (Number(style.opacity) <= 0.05)
      continue;
    range.selectNodeContents(node);
    const clip = clipOf(parent);
    for (const r of range.getClientRects()) {
      const x = Math.max(r.x, clip.x);
      const y = Math.max(r.y, clip.y);
      const width = Math.min(r.right, clip.right) - x;
      const height = Math.min(r.bottom, clip.bottom) - y;
      if (width > 0 && height > 0)
        out.push({ x, y, width, height });
    }
  }
  return out;
};
var readFields = () => {
  const canvas = document.createElement("canvas").getContext("2d");
  const fields = document.querySelectorAll("input:not([type=checkbox]):not([type=radio]), textarea");
  return [...fields].flatMap((input) => {
    const r = input.getBoundingClientRect();
    const style = getComputedStyle(input);
    if (!canvas || r.width <= 0 || r.height <= 0 || style.visibility === "hidden")
      return [];
    canvas.font = style.font;
    const words = (input.value || input.placeholder).split(`
`)[0] ?? "";
    const left = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const width = Math.min(canvas.measureText(words).width, r.width - left);
    const text = { x: r.x + left, y: r.y, width, height: Math.min(r.height, 64) };
    const small = r.width <= innerWidth * 0.35 && r.height <= 64;
    return [...width > 0 ? [text] : [], ...small ? [r.toJSON()] : []];
  });
};
var readControls = () => [
  ...document.querySelectorAll("button, select, img, svg, video, canvas, input[type=checkbox], input[type=radio], " + "[role=button], [role=checkbox], [role=switch], [role=tab], [role=img]")
].filter((c) => getComputedStyle(c).visibility !== "hidden").map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0).filter((r) => r.x < innerWidth && r.y < innerHeight).filter((r) => r.width <= innerWidth * 0.5 && r.height <= innerHeight * 0.5).map((r) => r.toJSON());
var readGroups = (el) => {
  const group = "form, fieldset, ul, ol, nav, header, footer, aside, section, article, dialog, table, li, tr, " + "[role=group], [role=listbox], [role=list], [role=listitem], [role=option], [role=toolbar], " + "[role=dialog], [role=tablist], [role=radiogroup], [role=menu], [role=region], [role=search], " + "[role=navigation], [role=row], [role=form]";
  const start = el ?? document.activeElement;
  const own = start?.getBoundingClientRect();
  const floor = own ? own.width * own.height * 1.2 : 0;
  const chain = [];
  for (let e = start?.parentElement;e && e !== document.body; e = e.parentElement)
    chain.push(e);
  const boxes = chain.filter((e) => {
    const display = getComputedStyle(e).display;
    const row = (display.includes("flex") || display.includes("grid")) && e.children.length >= 2;
    return row || e.matches(group);
  }).map((e) => {
    const r = e.getBoundingClientRect();
    const x = Math.max(0, r.x);
    const y = Math.max(0, r.y);
    return {
      x,
      y,
      width: Math.min(innerWidth, r.right) - x,
      height: Math.min(innerHeight, r.bottom) - y
    };
  }).filter((box) => box.width > 0 && box.height > 0 && box.width * box.height > floor);
  return boxes.filter((box, i) => {
    const last = boxes[i - 1];
    return !last || last.width !== box.width || last.height !== box.height;
  });
};
var tenth = (n) => Math.round(n * 10) / 10;
var rounded = (box) => ({
  x: tenth(box.x),
  y: tenth(box.y),
  width: tenth(box.width),
  height: tenth(box.height)
});
var handleOf = (target) => ("elementHandle" in target) ? target.elementHandle({ timeout: 1000 }).catch(() => null) : Promise.resolve(target);
var groupsOf = async (page, target) => {
  const el = target ? await handleOf(target) : null;
  return el ? el.evaluate(readGroups) : page.evaluate(readGroups, null);
};
var underPointer = async (page, at) => {
  const handle = await page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), at);
  return handle.asElement() ?? undefined;
};
var layoutOf = async (page, target) => {
  const [text, fields, controls, groups] = await Promise.all([
    page.evaluate(readText2),
    page.evaluate(readFields),
    page.evaluate(readControls),
    groupsOf(page, target)
  ]);
  return {
    groups: groups.map(rounded),
    atoms: [...lineAtoms(text), ...fields, ...controls].map(rounded)
  };
};
var both = (before, after) => ({
  groups: before.groups,
  atoms: [...before.atoms, ...after.atoms]
});

// src/locate.ts
var BY = {
  role: (page, t, exact) => page.getByRole(t.role, t.name ? { name: t.name, exact } : {}),
  label: (page, t, exact) => page.getByLabel(t.value, { exact }),
  placeholder: (page, t, exact) => page.getByPlaceholder(t.value, { exact }),
  text: (page, t, exact) => page.getByText(t.value, { exact }),
  testId: (page, t) => page.getByTestId(t.value),
  selector: (page, t) => page.locator(t.value),
  point: () => {
    return;
  }
};
var locate = async (page, target) => {
  const find = BY[target.by];
  const exact = find(page, target, true);
  if (!exact)
    return;
  const exactCount = await exact.count();
  const chosen = exactCount > 0 ? exact : find(page, target, false) ?? exact;
  const matches = exactCount > 0 ? exactCount : await chosen.count();
  const nth = "nth" in target && target.nth !== undefined ? target.nth : undefined;
  return {
    locator: nth === undefined ? chosen.first() : chosen.nth(nth),
    matches: nth === undefined ? matches : 1
  };
};
var describe = (target) => {
  if ("role" in target)
    return target.name ? `${target.role} "${target.name}"` : target.role;
  if ("value" in target)
    return `${target.by} "${target.value}"`;
  return `(${target.x}, ${target.y})`;
};

// src/play.ts
var t = (player) => now() - player.origin;
var sleep2 = (player, ms) => sleep(player.film ? ms : Math.min(ms, 120));
var timeout = (player, ms = 1e4) => player.film ? ms : Math.min(ms, 4000);
var waitLocate = async (player, target, ms) => {
  const deadline = performance.now() + ms;
  for (;; ) {
    const found = await locate(player.page, target);
    if (!found)
      throw new Error(`no locator for ${describe(target)}`);
    if (found.matches === 0 && performance.now() > deadline)
      throw new Error(`${describe(target)} did not appear within ${ms} ms`);
    if (found.matches > 0) {
      await found.locator.waitFor({
        state: "visible",
        timeout: Math.max(deadline - performance.now(), 1)
      });
      return found;
    }
    await sleep(100);
  }
};
var reach = async (player, target) => {
  if (target.by === "point")
    return { point: { x: target.x, y: target.y } };
  const start = t(player);
  const found = await waitLocate(player, target, timeout(player));
  const { locator } = found;
  if (found.matches > 1)
    player.warnings.push(`${describe(target)} matched ${found.matches} elements; the first was used`);
  if (t(player) - start > 80)
    player.events.push({ on: "wait", at: start, end: t(player) });
  const before = await locator.boundingBox();
  const size = player.page.viewportSize();
  const outside = before && size && (before.y < 0 || before.y + before.height > size.height);
  if (outside)
    await scrollBy(player, before.y - size.height * 0.35);
  const box = await locator.boundingBox();
  if (!box)
    throw new Error(`${describe(target)} has no box on screen`);
  return { point: aimAt(box), box, locator };
};
var aimAt = (box) => ({
  x: box.x + Math.min(box.width / 2, 160),
  y: box.y + Math.min(box.height / 2, 26)
});
var typingArea = (box) => ({
  ...box,
  width: Math.min(box.width, 720),
  height: Math.min(box.height, 96)
});
var glide = async (player, to) => {
  const from = player.pointer;
  const ms = player.film ? glideMs(from, to) : 0;
  if (ms === 0) {
    await player.page.mouse.move(to.x, to.y);
    player.pointer = to;
    return;
  }
  const at = t(player);
  player.events.push({ on: "move", at, end: at + ms, from, to });
  for (let elapsed = 0;elapsed < ms; elapsed = t(player) - at) {
    const u = elapsed / ms;
    const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
    await player.page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    await sleep(16);
  }
  await player.page.mouse.move(to.x, to.y);
  player.pointer = to;
};
var look = (player, locator) => player.film ? layoutOf(player.page, locator) : Promise.resolve(undefined);
var glance = async (player, locator, layout) => {
  if (!player.film)
    return;
  if (locator)
    player.focus = locator;
  const at = t(player);
  const live = player.focus && await player.focus.count().catch(() => 0) > 0;
  const focus = live ? player.focus : await underPointer(player.page, player.pointer);
  const [seen, box] = await Promise.all([
    layout ?? layoutOf(player.page, focus),
    focus?.boundingBox().catch(() => null)
  ]);
  const noted = { at, ...box ? { box } : {}, layout: seen };
  player.glances.push(noted);
  return noted;
};
var lookAt = (player, at, seen, zoom) => {
  const box = seen?.box;
  if (!box || zoom === false)
    return;
  const layout = seen.layout;
  player.events.push({ on: "look", at, end: t(player), box, layout });
};
var press = async (player, reached, zoom) => {
  const { point, box, locator } = reached;
  const [before] = await Promise.all([look(player, locator), glide(player, point)]);
  await sleep2(player, 90);
  const at = t(player);
  await player.page.mouse.down();
  await sleep2(player, 70);
  await player.page.mouse.up();
  await sleep2(player, 380);
  const after = await look(player);
  const layout = before && after ? both(before, after) : undefined;
  await glance(player, locator, layout);
  const framed = box && box.width <= 720 && box.height <= 200 ? box : undefined;
  player.events.push({
    on: "click",
    at,
    point,
    ...framed ? { box: framed } : {},
    ...layout ? { layout } : {},
    ...zoom === false ? { zoom } : {}
  });
  return layout;
};
var scrollBy = async (player, dy) => {
  const at = t(player);
  const ms = player.film ? Math.min(1400, 450 + Math.abs(dy) * 0.6) : 0;
  if (ms === 0) {
    await player.page.mouse.wheel(0, dy);
    await player.page.waitForTimeout(120);
    return;
  }
  const scrollY = () => player.page.evaluate(() => window.scrollY);
  const from = await scrollY();
  let done = 0;
  for (let elapsed = 0;elapsed < ms; elapsed = t(player) - at) {
    const u = elapsed / ms;
    const target = dy * (u * u * u * (u * (u * 6 - 15) + 10));
    await player.page.mouse.wheel(0, target - done);
    done = target;
    await sleep(16);
  }
  await player.page.mouse.wheel(0, dy - done);
  await sleep(250);
  const moved = await scrollY() - from;
  player.events.push({ on: "scroll", at, end: t(player), dy: moved === 0 ? dy : moved });
};
var typeText = async (player, step) => {
  let box;
  let clicked;
  if (step.into) {
    const reached = await reach(player, step.into);
    clicked = await press(player, reached, step.zoom);
    box = reached.box;
  }
  box ??= await player.page.evaluate(() => {
    const r = document.activeElement?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : undefined;
  });
  const delays = typingDelays(step.text, step.cps ?? 14);
  const at = t(player);
  if (!player.film)
    await player.page.keyboard.type(step.text);
  else
    for (const [i, ch] of graphemes(step.text).entries()) {
      await sleep2(player, delays[i] ?? 0);
      await player.page.keyboard.type(ch);
    }
  const end = t(player);
  const typed = await look(player);
  const layout = clicked && typed ? both(clicked, typed) : typed;
  await glance(player, undefined, layout);
  if (box)
    player.events.push({
      on: "type",
      at,
      end,
      box: typingArea(box),
      ...layout ? { layout } : {},
      ...step.zoom === false ? { zoom: step.zoom } : {}
    });
  if (step.enter) {
    await sleep2(player, 280);
    player.events.push({ on: "press", at: t(player), key: "Enter" });
    await player.page.keyboard.press("Enter");
  }
  await sleep2(player, 350);
};
var STEPS2 = {
  goto: async (player, step) => {
    const at = t(player);
    await player.page.goto(resolveUrl(step.url, player.base), { waitUntil: "load" });
    await player.page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {
      return;
    });
    player.events.push({ on: "navigate", at, end: t(player) });
  },
  click: async (player, step) => {
    await press(player, await reach(player, step.target), step.zoom);
  },
  hover: async (player, step) => {
    const reached = await reach(player, step.target);
    await glide(player, reached.point);
    const at = t(player);
    const seen = await glance(player, reached.locator);
    await sleep2(player, 500);
    lookAt(player, at, seen, step.zoom);
  },
  type: typeText,
  press: async (player, step) => {
    player.events.push({ on: "press", at: t(player), key: step.key });
    await player.page.keyboard.press(step.key);
    await sleep2(player, 400);
  },
  scroll: async (player, step) => {
    if (step.by !== undefined)
      await scrollBy(player, step.by);
    if (!step.to) {
      await glance(player);
      return;
    }
    const reached = await reach(player, step.to);
    const height = player.page.viewportSize()?.height ?? 0;
    await scrollBy(player, reached.point.y - height * 0.4);
    const at = t(player);
    lookAt(player, at, await glance(player, reached.locator), step.zoom);
  },
  waitFor: async (player, step) => {
    const at = t(player);
    await waitLocate(player, step.target, timeout(player, step.timeout));
    player.events.push({ on: "wait", at, end: t(player) });
  },
  pause: async (player, step) => {
    const at = t(player);
    await sleep2(player, step.ms);
    player.events.push({ on: "pause", at, end: t(player) });
  },
  caption: async (player, step) => {
    const at = t(player);
    player.marks.push({
      kind: "caption",
      text: step.text,
      at,
      ...step.ms ? { until: at + step.ms } : {},
      ...step.hold ? { hold: true } : {}
    });
    await glance(player);
  },
  chapter: async (player, step) => {
    player.marks.push({ kind: "chapter", text: step.text, at: t(player) });
  },
  run: async () => {
    throw new Error("run is for twin targets (twin:<name>); a web scenario uses setup steps");
  }
};
var playStep = (player, step) => STEPS2[step.step](player, step);

// src/web.ts
var TITLE_MS = 1800;
var prepare = async (scenario) => {
  const stage = await openStage(scenario);
  await stage.page.goto(scenario.url, { waitUntil: "load" });
  await stage.page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {
    return;
  });
  const { width, height } = scenario.viewport;
  const pointer = { x: Math.round(width * 0.62), y: Math.round(height * 0.62) };
  await stage.page.mouse.move(pointer.x, pointer.y);
  const player = {
    page: stage.page,
    base: scenario.url,
    film: false,
    origin: now(),
    pointer,
    events: [],
    marks: [],
    glances: [],
    warnings: []
  };
  for (const step of scenario.setup)
    await playStep(player, step);
  return { stage, player };
};
var label = (step) => {
  const { step: name, ...rest } = step;
  return `${name} ${JSON.stringify(rest)}`;
};
var checkWeb = async (scenario) => {
  const { stage, player } = await prepare(scenario);
  const results = [];
  try {
    for (const [index, step] of scenario.steps.entries()) {
      const started = performance.now();
      try {
        await playStep(player, step);
        results.push({ index, step: label(step), ms: Math.round(performance.now() - started) });
      } catch (error) {
        const message = error.message.split(`
`)[0] ?? "failed";
        results.push({
          index,
          step: label(step),
          ms: Math.round(performance.now() - started),
          error: message
        });
        return {
          results,
          warnings: player.warnings,
          aria: await stage.page.locator("body").ariaSnapshot()
        };
      }
    }
    return { results, warnings: player.warnings };
  } finally {
    await closeStage(stage);
  }
};
var filmWeb = async (scenario, dir) => {
  const started = performance.now();
  const { stage, player } = await prepare(scenario);
  try {
    mkdirSync2(dir, { recursive: true });
    const capture = await startCapture(stage.page, join5(dir, "frames"));
    player.origin = capture.origin;
    player.events.length = 0;
    player.marks.length = 0;
    player.glances.length = 0;
    const filming = Object.assign(player, { film: true });
    const lead = scenario.title ? TITLE_MS : 500;
    await playStep(filming, { step: "pause", ms: lead });
    for (const [index, step] of scenario.steps.entries()) {
      try {
        await playStep(filming, step);
      } catch (error) {
        throw new Error(`step ${index} (${label(step)}): ${error.message.split(`
`)[0]}`, { cause: error });
      }
    }
    await playStep(filming, { step: "pause", ms: 1400 });
    const shots = await capture.stop();
    const end = now();
    const { width, height, scale } = scenario.viewport;
    const timeline = {
      duration: end - capture.origin,
      width,
      height,
      scale,
      events: filming.events,
      marks: filming.marks,
      glances: filming.glances
    };
    const take = {
      output: scenario.output,
      titleMs: scenario.title ? TITLE_MS : 0,
      ...scenario.title ? { title: scenario.title } : {}
    };
    await write(join5(dir, "frames.txt"), concatList(shots, capture.origin, end));
    await write(join5(dir, "timeline.json"), JSON.stringify(timeline, null, 1));
    await write(join5(dir, "take.json"), JSON.stringify(take, null, 2));
    return { recordMs: Math.round(performance.now() - started) };
  } finally {
    await closeStage(stage);
  }
};
var inspectWeb = async (url, viewport) => {
  const stage = await openStage({ viewport, theme: "dark" });
  try {
    await stage.page.goto(url, { waitUntil: "load" });
    await stage.page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {
      return;
    });
    const tree = await stage.page.locator("body").ariaSnapshot();
    return `# ${await stage.page.title()}
# ${stage.page.url()}
${tree}
`;
  } finally {
    await closeStage(stage);
  }
};

// src/plan.ts
var ROUNDS = 3;
var ask = async (prompt) => {
  const args = ["-p", "--model", "sonnet", "--output-format", "text"];
  const { code, out, err } = await spawnText("claude", args, prompt);
  if (code !== 0)
    throw new Error(`claude -p failed (${code}): ${err}`);
  return out;
};
var jsonOf = (answer) => {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end < start)
    return;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return;
  }
};
var section = (from, to) => SKILL_default.slice(SKILL_default.indexOf(from), SKILL_default.indexOf(to) < 0 ? undefined : SKILL_default.indexOf(to));
var firstPrompt = async (url, goal) => {
  const skill = [
    section("## The scenario", "## Twin targets"),
    section("## What a good", "## One")
  ].join(`
`);
  const tree = await inspectWeb(url, { width: 1280, height: 720, scale: 1 });
  return [
    "You write a demo.json scenario for the demo CLI. The format, from its manual:",
    skill,
    `The app is at ${url}. Its accessibility tree right now:`,
    tree,
    `The goal of the film: ${goal}`,
    `Use "url": "${url}". Answer with the JSON object only, no prose, no code fence.`
  ].join(`

`);
};
var verify = async (raw) => {
  const parsed = parseScenario(raw);
  if (!parsed.ok)
    return { problems: [...parsed.error] };
  const { results, warnings, aria } = await checkWeb(parsed.value);
  const failed = results.find((r) => r.error);
  if (!failed)
    return { scenario: parsed.value, problems: [...warnings] };
  return {
    problems: [
      `step ${failed.index} (${failed.step}) failed: ${failed.error}`,
      `The page at that moment:
${aria ?? ""}`
    ]
  };
};
var planScenario = async (url, goal, path) => {
  const started = performance.now();
  let prompt = await firstPrompt(url, goal);
  let problems = [];
  for (let round = 1;round <= ROUNDS; round++) {
    const answer = await ask(prompt);
    const raw = jsonOf(answer);
    const result = raw === undefined ? { problems: ["the answer held no JSON object"] } : await verify(raw);
    problems = result.problems;
    if (raw !== undefined)
      await write(path, `${JSON.stringify(raw, null, 2)}
`);
    if (result.scenario) {
      const ms = Math.round(performance.now() - started);
      return { path, checked: true, rounds: round, ms, problems };
    }
    prompt = [
      prompt,
      `Your answer:
${answer}`,
      `demo-anything check found:
${problems.join(`
`)}`,
      "Fix the scenario. Answer with the whole corrected JSON object only."
    ].join(`

`);
  }
  return {
    path,
    checked: false,
    rounds: ROUNDS,
    ms: Math.round(performance.now() - started),
    problems
  };
};

// src/render.ts
import { join as join9 } from "node:path";

// src/assets.ts
import { mkdirSync as mkdirSync3 } from "node:fs";
import { join as join6 } from "node:path";
import { readFile as readFile2 } from "node:fs/promises";
var FONT = `data:font/woff2;base64,${(await readFile2(new URL("../assets/inter.woff2", import.meta.url))).toString("base64")}`;
var ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="26" viewBox="-2 -2 22 26">
<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="1.1" flood-opacity=".45"/></filter>
<path filter="url(#s)" d="M0 0 L0 17.5 L4.4 13.4 L7.4 20.2 L10.4 18.9 L7.5 12.3 L13.3 12.3 Z" fill="#fff" stroke="#111" stroke-width="1.25" stroke-linejoin="round"/></svg>`;
var shoot = async (browser, html, size, out) => {
  const page = await browser.newPage({
    viewport: { width: Math.ceil(size.width), height: Math.ceil(size.height) },
    deviceScaleFactor: size.scale
  });
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Inter; src: url(${FONT}) format('woff2'); font-weight: 100 900; }
    html, body { margin: 0; background: transparent; }
  </style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  const box = await page.locator("#it").boundingBox();
  if (!box)
    throw new Error("nothing drawn");
  await page.locator("#it").screenshot({ path: out, omitBackground: true });
  await page.close();
  return { width: Math.round(box.width * size.scale), height: Math.round(box.height * size.scale) };
};
var drawPointer = async (browser, scale, dir) => {
  const path = join6(dir, "pointer.png");
  const size = await shoot(browser, `<div id="it" style="display:inline-block;line-height:0">${ARROW}</div>`, { width: 40, height: 40, scale }, path);
  return { path, ...size, tipX: 2 * scale, tipY: 2 * scale };
};
var drawRipple = async (browser, scale, fps, dir) => {
  const css = 72;
  const size = css * scale;
  const frames = Math.round(0.45 * fps);
  const rippleDir = join6(dir, "ripple");
  mkdirSync3(rippleDir, { recursive: true });
  const page = await browser.newPage();
  const urls = await page.evaluate((spec) => {
    const { size: side, frames: count, scale: k } = spec;
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const g = canvas.getContext("2d");
    if (!g)
      return [];
    return Array.from({ length: count }, (_, i) => {
      const u = i / (count - 1);
      const grow = 1 - (1 - u) ** 3;
      g.clearRect(0, 0, side, side);
      g.beginPath();
      g.arc(side / 2, side / 2, (7 + 26 * grow) * k, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,255,255,${0.16 * (1 - u)})`;
      g.fill();
      g.lineWidth = 2.2 * k;
      g.strokeStyle = `rgba(255,255,255,${0.85 * (1 - u) ** 1.5})`;
      g.stroke();
      return canvas.toDataURL("image/png");
    });
  }, { size, frames, scale });
  await page.close();
  await Promise.all(urls.map((url, i) => write(join6(rippleDir, `${String(i).padStart(3, "0")}.png`), Buffer.from(url.split(",")[1] ?? "", "base64"))));
  return { pattern: join6(rippleDir, "%03d.png"), size };
};
var escapeHtml = (text) => text.replace(/[&<>"]/g, (ch) => `&#${ch.codePointAt(0)};`);
var LOOKS = {
  caption: (unit) => `font:500 ${unit}px/1.3 Inter;color:#f4f4f5;background:rgba(18,18,20,.88);` + `padding:${unit * 0.5}px ${unit * 0.85}px;border-radius:${unit * 0.6}px;` + `box-shadow:0 ${unit * 0.15}px ${unit * 0.8}px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.08)`,
  chapter: (unit) => `font:650 ${unit * 1.2}px/1.25 Inter;letter-spacing:-.01em;color:#fff;background:rgba(18,18,20,.92);` + `padding:${unit * 0.55}px ${unit}px;border-radius:${unit * 0.6}px;` + `box-shadow:0 ${unit * 0.15}px ${unit * 0.8}px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.12)`
};
var drawCaption = async (browser, mark, film, out) => {
  const unit = Math.round(Math.min(film.width, film.height) * 0.034);
  const max = Math.round(film.width * 0.84);
  const pill = `<div style="max-width:${max}px;text-align:center;${LOOKS[mark.kind](unit)}">${escapeHtml(mark.text)}</div>`;
  const html = `<div id="it" style="display:inline-block;padding:${unit}px">${pill}</div>`;
  const size = await shoot(browser, html, { width: film.width, height: film.height / 2, scale: 1 }, out);
  return { ...size, inset: unit };
};
var drawTitle = (browser, title, film, out) => {
  const unit = Math.round(Math.min(film.width, film.height) * 0.06);
  const html = `<div id="it" style="width:${film.width}px;height:${film.height}px;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 90% at 50% 40%,#1b1c20 0%,#0a0a0b 70%)">
    <div style="font:650 ${unit}px/1.15 Inter;letter-spacing:-.02em;color:#fafafa;text-align:center;max-width:80%">${escapeHtml(title)}</div></div>`;
  return shoot(browser, html, { width: film.width, height: film.height, scale: 1 }, out);
};

// src/deliver.ts
import { rm } from "node:fs/promises";
import { join as join7 } from "node:path";

// src/ffmpeg.ts
import { statSync } from "node:fs";
var run = async (command, args) => {
  const { code, out, err } = await spawnText(command, args);
  if (code !== 0)
    throw new Error(`${command} failed (${code}):
${err.split(`
`).slice(-12).join(`
`)}`);
  return `${out}${err}`;
};
var ffmpeg = (args) => run("ffmpeg", ["-hide_banner", "-y", "-loglevel", "error", ...args]);
var probe = async (file) => {
  const out = await run("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-count_packets",
    "-show_entries",
    "stream=width,height,avg_frame_rate,nb_read_packets:format=duration",
    "-of",
    "json",
    file
  ]);
  const json = JSON.parse(out);
  const stream = json.streams[0];
  const [n, d] = (stream?.avg_frame_rate ?? "0/1").split("/").map(Number);
  return {
    width: stream?.width ?? 0,
    height: stream?.height ?? 0,
    fps: d ? Math.round((n ?? 0) / d * 100) / 100 : 0,
    seconds: Number(json.format.duration),
    frames: Number(stream?.nb_read_packets ?? 0)
  };
};
var bytes = (file) => statSync(file).size;
var has = (command) => which(command);

// src/gif.ts
var TRIES = [
  { fps: 24, shrink: 1 },
  { fps: 20, shrink: 1 },
  { fps: 15, shrink: 1 },
  { fps: 15, shrink: 0.84 },
  { fps: 12, shrink: 0.72 }
];
var GIF_FPS = TRIES[0].fps;
var again = async (job, width, fps) => {
  const even = Math.round(width / 2) * 2;
  await ffmpeg([
    "-i",
    job.small,
    "-filter_complex",
    `fps=${fps},scale=${even}:-2:flags=lanczos,split[a][b];[a]${PALETTEGEN}[p];[b][p]${PALETTEUSE}`,
    job.out
  ]);
};
var encodeGif = async (job) => {
  const { output, out } = job;
  await ffmpeg([
    "-i",
    job.small,
    "-i",
    job.palette,
    "-filter_complex",
    `[0:v][1:v]${PALETTEUSE}`,
    out
  ]);
  let last = { path: out, bytes: bytes(out), width: output.gifWidth, fps: GIF_FPS };
  for (const attempt of TRIES.slice(1)) {
    if (last.bytes <= output.gifMaxBytes)
      return last;
    const width = Math.round(output.gifWidth * attempt.shrink);
    await again(job, width, attempt.fps);
    last = { path: out, bytes: bytes(out), width, fps: attempt.fps };
  }
  if (last.bytes > output.gifMaxBytes && has("gifsicle")) {
    await run("gifsicle", ["-O3", "--lossy=60", "-b", out]);
    last = { ...last, bytes: bytes(out) };
  }
  return last;
};

// src/deliver.ts
var VIDEO = [
  "-c:v",
  "libx264",
  "-preset",
  "medium",
  "-crf",
  "20",
  "-profile:v",
  "high",
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-color_range",
  "tv",
  "-movflags",
  "+faststart"
];
var GIF_SOURCE = ["-c:v", "libx264rgb", "-preset", "ultrafast", "-qp", "0"];
var timed = async (stages, name, work) => {
  const start = performance.now();
  const value = await work();
  stages[name] = Math.round(performance.now() - start);
  return value;
};
var passArgs = (dir, graph, out) => {
  const labels = OUTPUT_LABELS;
  const { film, sheet, small, palette } = out;
  return [
    ...graph.inputs.flat(),
    "-i",
    join7(dir, "chapters.txt"),
    "-/filter_complex",
    join7(dir, "graph.txt"),
    "-loglevel",
    "info",
    "-nostats",
    "-threads",
    "4",
    "-map",
    labels.film,
    "-map_chapters",
    String(graph.inputs.length),
    ...VIDEO,
    film,
    "-map",
    labels.sheet,
    "-frames:v",
    "1",
    "-update",
    "1",
    sheet,
    "-map",
    labels.gif,
    ...GIF_SOURCE,
    small,
    "-map",
    labels.palette,
    "-frames:v",
    "1",
    "-update",
    "1",
    palette
  ];
};
var deliver = async (delivery) => {
  const { dir, graph, output, stages } = delivery;
  const outputs = outputsGraph({
    from: graph.label,
    seconds: delivery.seconds,
    gifWidth: output.gifWidth,
    gifFps: GIF_FPS
  });
  await write(join7(dir, "graph.txt"), `${graph.graph};
${outputs}`);
  await write(join7(dir, "chapters.txt"), delivery.chapters);
  await write(join7(dir, "inputs.json"), JSON.stringify(graph.inputs));
  const film = join7(dir, "demo.mp4");
  const sheet = join7(dir, "sheet.png");
  const small = join7(dir, "gif-source.mkv");
  const palette = join7(dir, "palette.png");
  const log = await timed(stages, "film", () => ffmpeg(passArgs(dir, graph, { film, sheet, small, palette })));
  const poster = join7(dir, "poster.png");
  const [gif] = await Promise.all([
    timed(stages, "gif", () => encodeGif({ small, palette, out: join7(dir, "demo.gif"), output })),
    timed(stages, "poster", () => ffmpeg(["-sseof", "-0.25", "-i", film, "-frames:v", "1", "-update", "1", poster]))
  ]);
  await Promise.all([rm(small, { force: true }), rm(palette, { force: true })]);
  const info = await probe(film);
  return {
    film: {
      path: film,
      bytes: bytes(film),
      width: info.width,
      height: info.height,
      fps: info.fps,
      seconds: info.seconds
    },
    gif,
    poster,
    sheet,
    renderMs: Math.round(performance.now() - delivery.started),
    stages,
    blackFrames: (log.match(/black_start/g) ?? []).length,
    ...delivery.captions ? { captions: delivery.captions } : {}
  };
};

// src/edit.ts
import { join as join8 } from "node:path";
var readEdit = async (path) => {
  if (path === undefined)
    return {};
  let raw;
  try {
    raw = JSON.parse(await readText(path));
  } catch (error) {
    throw new Error(`${path}: not JSON (${error.message})`, { cause: error });
  }
  const parsed = parseEdit(raw);
  if (!parsed.ok)
    throw new Error(`${path}:
  ${parsed.error.join(`
  `)}`);
  return parsed.value;
};
var readBase = async (dir) => {
  const timeline = await readJson(join8(dir, "timeline.json"));
  const take = await readJson(join8(dir, "take.json"));
  return { timeline, output: take.output, title: take.title, titleMs: take.titleMs };
};
var autoEditText = async (dir) => JSON.stringify(autoEdit(await readBase(dir)), null, 2);

// src/render.ts
var drawCaptions = async (browser, dir, shown, film) => {
  const sprites = [];
  for (const [i, mark] of captionsOf(shown.marks, shown.spans, shown.duration, shown.life).entries()) {
    const path = join9(dir, "overlays", `caption-${i}.png`);
    const size = await drawCaption(browser, mark, film, path);
    sprites.push({ path, at: mark.at, end: mark.end, ...size });
  }
  return sprites;
};
var drawTitleCard = async (browser, dir, shown, film) => {
  if (!shown.take.title)
    return [];
  const path = join9(dir, "overlays", "title.png");
  await drawTitle(browser, shown.take.title, film, path);
  return [{ path, at: 0, end: filmTime(shown.spans, shown.take.titleMs), place: "full" }];
};
var renderWeb = async (dir, started, edit) => {
  const base = await readBase(dir);
  const { timeline } = base;
  const plan = resolveEdit(edit, base);
  const take = {
    output: plan.output,
    titleMs: plan.titleMs,
    ...plan.title ? { title: plan.title } : {}
  };
  const spans = planEdit(timeline, plan.cuts);
  const camera = planCamera(timeline, plan.camera, plan.shots);
  const browser = await launch();
  try {
    const shown = { take, marks: plan.marks, spans, duration: timeline.duration, life: plan.life };
    const drawing = performance.now();
    const film = frameOf(timeline, take.output);
    const captions = await drawCaptions(browser, dir, shown, film);
    const request = { timeline, camera, frame: film, spans, captions, places: plan.places };
    const { frame, placed } = placeCaptions(request);
    const overlays = captions.map((caption, i) => ({
      path: caption.path,
      at: caption.at,
      end: caption.end,
      place: "bottom",
      ...placed[i] ? { corner: { x: placed[i].x, y: placed[i].y } } : {}
    }));
    const graph = buildGraph({
      timeline,
      frame,
      camera,
      spans,
      fps: take.output.fps,
      frames: join9(dir, "frames.txt"),
      pointer: await drawPointer(browser, timeline.scale, join9(dir, "overlays")),
      ripple: await drawRipple(browser, timeline.scale, take.output.fps, join9(dir, "overlays")),
      overlays: [...overlays, ...await drawTitleCard(browser, dir, shown, film)]
    });
    return deliver({
      dir,
      graph,
      chapters: chaptersText(plan.marks, spans, timeline.duration),
      output: take.output,
      seconds: filmTime(spans, timeline.duration) / 1000,
      started,
      stages: { overlays: Math.round(performance.now() - drawing) },
      captions: placed.map((place) => place.place)
    });
  } finally {
    await browser.close();
  }
};
var renderTwin = async (dir, started) => {
  const take = await readJson(join9(dir, "twin.json"));
  const size = await probe(take.video);
  const browser = await launch();
  try {
    const shown = {
      take,
      marks: take.marks,
      spans: [],
      duration: take.duration,
      life: LIFE_DEFAULTS
    };
    const drawing = performance.now();
    const captions = await drawCaptions(browser, dir, shown, size);
    const overlays = [
      ...captions.map((c) => ({ path: c.path, at: c.at, end: c.end, place: "bottom" })),
      ...await drawTitleCard(browser, dir, shown, size)
    ];
    const graph = buildOverlayGraph({ film: take.video, fps: take.output.fps, overlays });
    return deliver({
      dir,
      graph,
      chapters: chaptersText(take.marks, [], take.duration),
      output: take.output,
      seconds: take.duration / 1000,
      started,
      stages: { overlays: Math.round(performance.now() - drawing) }
    });
  } finally {
    await browser.close();
  }
};
var render = async (dir, edit = {}) => {
  const started = performance.now();
  const twin = exists(join9(dir, "twin.json"));
  return twin ? renderTwin(dir, started) : renderWeb(dir, started, edit);
};

// src/frames.ts
import { mkdir } from "node:fs/promises";
import { join as join10 } from "node:path";
var stills = async (request) => {
  await mkdir(request.out, { recursive: true });
  const scale = request.width ? ["-vf", `scale=${request.width}:-2:flags=lanczos`] : [];
  const paths = [];
  for (const at of request.at) {
    const path = join10(request.out, `still-${at.toFixed(2)}s.png`);
    await ffmpeg(["-ss", String(at), "-i", request.film, "-frames:v", "1", ...scale, path]);
    paths.push(path);
  }
  return paths;
};

// src/scenario.ts
import { dirname as dirname2, resolve } from "node:path";
import { pathToFileURL } from "node:url";
var readScenario = async (path) => {
  const text = await readText(path);
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path}: not JSON (${error.message})`, { cause: error });
  }
  const parsed = parseScenario(raw);
  if (!parsed.ok)
    throw new Error(`${path}:
  ${parsed.error.join(`
  `)}`);
  const { url } = parsed.value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url))
    return parsed.value;
  return { ...parsed.value, url: pathToFileURL(resolve(dirname2(path), url)).href };
};

// src/twin.ts
import { mkdirSync as mkdirSync4 } from "node:fs";
import { join as join11 } from "node:path";
var TITLE_MS2 = 1800;
var PRESETS = {
  source: "screen",
  "16:9": "demo",
  "9:16": "short",
  "1:1": "square"
};
var twin = async (args) => {
  const out = await run("twin", [...args, "--json"]);
  return JSON.parse(out.slice(out.indexOf("{")));
};
var field = (value, key) => typeof value === "object" && value !== null ? value[key] : undefined;
var at = (session) => performance.now() - session.origin;
var act = async (session, steps) => {
  const file = join11(session.dir, "step.json");
  await write(file, JSON.stringify(steps));
  await twin(["do", session.name, file]);
};
var pointOf = (step) => {
  if (!("x" in step.target))
    throw new Error("a twin target is a point [x, y] in screenshot pixels");
  return { x: step.target.x, y: step.target.y };
};
var STEPS3 = {
  click: async (s, step) => {
    const to = pointOf(step);
    await act(s, [
      { click: [to.x, to.y], glide: Math.max(glideMs(s.pointer, to), 1) },
      { pause: 350 }
    ]);
    s.pointer = to;
  },
  hover: async (s, step) => {
    const to = pointOf(step);
    await act(s, [
      { move: [to.x, to.y], glide: Math.max(glideMs(s.pointer, to), 1) },
      { pause: 400 }
    ]);
    s.pointer = to;
  },
  type: async (s, step) => {
    if (step.into)
      await STEPS3.click(s, { step: "click", target: step.into });
    const keys = [{ type: step.text, cps: step.cps ?? 14 }];
    if (step.enter)
      keys.push({ pause: 250 }, { key: "return" });
    await act(s, [...keys, { pause: 350 }]);
  },
  press: (s, step) => act(s, [{ key: step.key.toLowerCase().replace("meta", "cmd") }, { pause: 400 }]),
  scroll: (s, step) => act(s, [{ scroll: [s.pointer.x, s.pointer.y, step.by ?? 300] }, { pause: 300 }]),
  pause: (s, step) => act(s, [{ pause: step.ms }]),
  caption: async (s, step) => {
    const now = at(s);
    s.marks.push({
      kind: "caption",
      text: step.text,
      at: now,
      ...step.ms ? { until: now + step.ms } : {},
      ...step.hold ? { hold: true } : {}
    });
  },
  chapter: async (s, step) => {
    s.marks.push({ kind: "chapter", text: step.text, at: at(s) });
  },
  run: async (s, step) => {
    await run("twin", ["sh", s.name, "--", step.command]);
  },
  goto: () => Promise.reject(new Error("goto is for web targets; a twin step opens apps with run")),
  waitFor: () => Promise.reject(new Error("waitFor is for web targets; use pause on a twin"))
};
var play = (session, step) => STEPS3[step.step](session, step);
var filmTwin = async (scenario, dir) => {
  const started = performance.now();
  const name = scenario.url.slice("twin:".length);
  mkdirSync4(join11(dir, "raw"), { recursive: true });
  const shown = await twin(["show", name]);
  if (field(shown, "state") !== "running")
    throw new Error(`twin ${name} is not running: twin up ${name} --wait`);
  const session = {
    name,
    dir,
    origin: performance.now(),
    pointer: { x: 400, y: 300 },
    marks: []
  };
  await run("twin", ["screenshot", name, "-o", join11(dir, "setup.png")]);
  for (const step of scenario.setup)
    await play(session, step);
  await twin([
    "record",
    "start",
    name,
    "--to",
    join11(dir, "raw"),
    "--fps",
    String(scenario.output.fps),
    "--clicks"
  ]);
  session.origin = performance.now();
  session.marks.length = 0;
  try {
    await act(session, [{ pause: scenario.title ? TITLE_MS2 : 500 }]);
    for (const [index, step] of scenario.steps.entries()) {
      await play(session, step).catch((error) => {
        throw new Error(`step ${index} (${step.step}): ${error.message.split(`
`)[0]}`, { cause: error });
      });
    }
    await act(session, [{ pause: 1400 }]);
  } finally {
    const stopped = await twin(["record", "stop", name]);
    await write(join11(dir, "stopped.json"), JSON.stringify(stopped, null, 2));
  }
  const stopped = await readJson(join11(dir, "stopped.json"));
  const camera = await twin([
    "record",
    "camera",
    stopped.path,
    "--preset",
    PRESETS[scenario.output.aspect],
    "--zoom",
    String(scenario.output.zoom),
    "--keep-pauses",
    "--out",
    join11(dir, "camera.mp4")
  ]);
  const take = {
    output: scenario.output,
    titleMs: scenario.title ? TITLE_MS2 : 0,
    ...scenario.title ? { title: scenario.title } : {},
    video: String(field(camera, "path")),
    duration: stopped.ms,
    marks: session.marks
  };
  await write(join11(dir, "twin.json"), JSON.stringify(take, null, 2));
  return { recordMs: Math.round(performance.now() - started) };
};

// src/main.ts
var HELP = `demo-anything: your coding agent films a polished demo of your app

  demo-anything inspect <url> [--width n --height n]
      the page's accessibility tree, to write steps from
  demo-anything check <demo.json>
      plays every step at once, no video: finds a bad step fast
  demo-anything record <demo.json> [--out dir]
      films it: demo.mp4, demo.gif, poster.png, sheet.png
  demo-anything edit <take dir>
      the edit the take gets by itself, as JSON: camera, shots, cuts, captions, title, output
  demo-anything render <take dir> [--edit edit.json]
      cuts the take again, any part of the edit replaced by the file's; no new filming
  demo-anything frames <film> --at 1.5,4.2 [--out dir] [--width n]
      stills of the film at those seconds, to look at up close
  demo-anything plan <url> --goal "…" [--out demo.json]
      writes the scenario with headless claude, then checks it

A scenario (demo.json): {"url", "title"?, "viewport"?, "output"?, "setup"?, "steps": [...]}.
Steps: goto, click, hover, type, press, scroll, waitFor, pause, caption, chapter (and run for twin:).
Targets: {"role": "button", "name": "Save"}, {"label"|"placeholder"|"text"|"testId": "…"},
a CSS selector string, or [x, y]. The plugin's demo skill explains them all.
`;
var write2 = (text) => {
  process.stdout.write(text.endsWith(`
`) ? text : `${text}
`);
};
var takeDir = (path, args) => resolve2(args.options["out"] ?? join12(dirname3(resolve2(path)), "demo-out"));
var COMMANDS = {
  inspect: async (args) => {
    const url = args.positional[0];
    if (!url)
      return usage();
    const viewport = {
      width: Number(args.options["width"] ?? 1280),
      height: Number(args.options["height"] ?? 720),
      scale: 1
    };
    write2(await inspectWeb(url, viewport));
    return 0;
  },
  check: async (args) => {
    const path = args.positional[0];
    if (!path)
      return usage();
    const scenario = await readScenario(path);
    if (scenario.url.startsWith("twin:")) {
      write2("ok: a twin scenario parses; its steps are checked when filmed");
      return 0;
    }
    const { results, warnings, aria } = await checkWeb(scenario);
    for (const r of results)
      write2(`${r.error ? "FAIL" : "ok  "} ${String(r.index).padStart(2)} ${r.step} (${r.ms} ms)${r.error ? `
     ${r.error}` : ""}`);
    for (const warning of warnings)
      write2(`warn ${warning}`);
    if (aria !== undefined)
      write2(`
The page when it failed:
${aria}`);
    return aria === undefined ? 0 : 1;
  },
  record: async (args) => {
    const path = args.positional[0];
    if (!path)
      return usage();
    const scenario = await readScenario(path);
    const dir = takeDir(path, args);
    const film = scenario.url.startsWith("twin:") ? filmTwin : filmWeb;
    const { recordMs } = await film(scenario, dir);
    const report = await render(dir);
    const full = { recordMs, ...report };
    await write(join12(dir, "report.json"), JSON.stringify(full, null, 2));
    write2(JSON.stringify(full, null, 2));
    return report.blackFrames > 0 ? 3 : 0;
  },
  render: async (args) => {
    const dir = args.positional[0];
    if (!dir)
      return usage();
    const edit = await readEdit(args.options["edit"]);
    write2(JSON.stringify(await render(resolve2(dir), edit), null, 2));
    return 0;
  },
  edit: async (args) => {
    const dir = args.positional[0];
    if (!dir)
      return usage();
    write2(await autoEditText(resolve2(dir)));
    return 0;
  },
  frames: async (args) => {
    const film = args.positional[0];
    const at = (args.options["at"] ?? "").split(",").filter(Boolean).map(Number);
    if (!film || at.length === 0 || at.some((t) => !Number.isFinite(t)))
      return usage();
    const out = resolve2(args.options["out"] ?? join12(dirname3(resolve2(film)), "stills"));
    const width = args.options["width"] ? Number(args.options["width"]) : undefined;
    write2((await stills({ film: resolve2(film), at, out, width })).join(`
`));
    return 0;
  },
  plan: async (args) => {
    const url = args.positional[0];
    const goal = args.options["goal"];
    if (!url || !goal)
      return usage();
    const out = resolve2(args.options["out"] ?? "demo.json");
    const result = await planScenario(url, goal, out);
    write2(JSON.stringify(result, null, 2));
    return result.checked ? 0 : 1;
  }
};
var usage = () => {
  write2(HELP);
  return Promise.resolve(2);
};
var [name, ...rest] = process.argv.slice(2);
var command = name ? COMMANDS[name] : undefined;
try {
  process.exitCode = command ? await command(parseArgs(rest)) : await usage();
} catch (error) {
  process.stderr.write(`demo-anything: ${error.message}
`);
  process.exitCode = 1;
}
