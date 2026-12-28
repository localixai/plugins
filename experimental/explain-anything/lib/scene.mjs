// From a story to the scene the page draws: parts with their places, labels, tracks of motion, and the words.
import { act } from './acts.mjs';
import { checkStory } from './check.mjs';
import { place } from './place.mjs';
import { readStory } from './read.mjs';

const round = (v) => Math.round(v * 100) / 100;
const trim = (x) => (Array.isArray(x) ? x.map(trim) : typeof x === 'number' ? round(x) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, trim(v)])) : x);

export function makeScene(text) {
  const story = readStory(text);
  const problems = [...story.problems, ...checkStory(story)];
  const scene = place(story);
  problems.push(...scene.problems);
  if (problems.length) return { problems };
  const told = act(story, scene);
  if (told.problems.length) return { problems: told.problems };

  const [w, d] = scene.size;
  const edge = 26;
  const parts = [{ id: 'floor.it', thing: 'floor', at: [-edge, -edge, -12], size: [w + 2 * edge, d + 2 * edge, 12], mat: 'floor', round: 16 }];
  const values = {};
  const feet = [];
  for (const [id, t] of scene.things) {
    for (const p of t.parts) parts.push({ ...p, id: `${id}.${p.id}`, thing: id, out: undefined });
    for (const [k, v] of Object.entries(t.values || {})) values[`${id}.${k}`] = v;
    feet.push({ thing: id, at: t.at, size: t.size });
  }
  const turn = Number(story.turn) || 30;
  return {
    problems: [],
    scene: trim({
      title: story.title, intro: story.intro, hook: story.hook, mark: story.mark, bends: story.bends,
      fact: story.fact && { title: story.fact.match(/^(.*?[.?!])\s/)?.[1].replace(/\.$/, ''), text: story.fact.replace(/^.*?[.?!]\s+/, ''), url: story.source?.match(/https?:\/\/\S+/)?.[0], source: story.source?.replace(/\s*https?:\/\/\S+/, '') },
      slider: slider(story, scene),
      view: { yaw: turn, pitch: 28 },
      size: [w, d, scene.size[2]],
      parts: [...parts, ...told.extra], feet, values,
      labels: [...scene.things.values()].filter((t) => t.name).map((t) => ({ thing: t.id, name: t.name, text: t.text })),
      steps: told.steps, tracks: told.tracks, routes: told.routes, length: told.length,
    }),
  };
}

// The slider opens what can be opened; with nothing to open there is none.
function slider(story, scene) {
  const kinds = new Set([...scene.things.values()].map((t) => t.kind));
  if (story.slider) {
    const [name, from = 'shut', to = 'open'] = story.slider.split('|').map((s) => s.trim());
    return { name, from, to };
  }
  if (kinds.has('case')) return { name: 'Cutaway', from: 'shut', to: 'open' };
  if (kinds.has('stack')) return { name: 'The stack', from: 'together', to: 'apart' };
  return undefined;
}
