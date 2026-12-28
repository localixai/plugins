// The story: read, placed and put in motion, with no browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { makeScene } from '../lib/scene.mjs';

const example = (name) => readFileSync(new URL(`../examples/${name}.story`, import.meta.url), 'utf8');
const examples = readdirSync(new URL('../examples/', import.meta.url)).filter((f) => f.endsWith('.story')).map((f) => f.replace('.story', ''));
const box = (scene, thing) => {
  const f = scene.feet.find((x) => x.thing === thing);
  return { lo: f.at, hi: f.at.map((v, i) => v + f.size[i]) };
};

for (const name of examples) {
  test(`${name}: builds, and no two things stand in each other`, () => {
    const { scene, problems } = makeScene(example(name));
    assert.deepEqual(problems, []);
    const cases = new Set(scene.parts.filter((p) => p.walls && p.cut).map((p) => p.thing));
    const things = scene.feet.map((f) => f.thing).filter((t) => !cases.has(t));
    for (const a of things) for (const b of things) {
      if (a >= b) continue;
      const [p, q] = [box(scene, a), box(scene, b)];
      assert.ok([0, 1].some((i) => p.hi[i] <= q.lo[i] + 0.01 || q.hi[i] <= p.lo[i] + 0.01), `${a} stands in ${b}`);
    }
  });
}

const with_ = (from, to) => makeScene(example('long-chat').replace(from, to)).problems.join('\n');

test('the first row of a plan is the back one', () => {
  const { scene } = makeScene(example('release'));
  assert.ok(box(scene, 'live').lo[1] > box(scene, 'back').lo[1]);
});
test('a mistake is named with its line and what there is instead', () => {
  assert.match(with_('scan chat', 'scann chat'), /line \d+: there is no verb "scann"; there are .*scan/);
  assert.match(with_('model: chip', 'model: chipp'), /line \d+: there is no kind "chipp"; there are .*chip/);
  assert.match(with_('scan chat', 'scan chatt'), /line \d+: "chatt" is not among the things/);
  assert.match(with_('scan chat', 'scan model'), /"scan" is for a stack/);
});
test('a verb that would change nothing is a mistake', () => {
  for (const [line, what] of [['wait model', 'a screen clock'], ['click board', 'a screen app'], ['put model in chat', 'a row or a pile'], ['open model', 'a cabinet or a gate']]) {
    assert.match(with_('scan chat', line), new RegExp(`line \\d+: "${line.split(' ')[0]}" is for ${what}`));
  }
});

const small = (things, plan, steps) => makeScene(`title T\nintro I\nhook H\nbends B\nlinks a-b\nplan\n  ${plan}\nthings\n${things.map((t) => `  ${t}`).join('\n')}\n${steps.map((s, i) => `step S${i} | It goes on.\n${s.map((l) => `  ${l}`).join('\n')}`).join('\n')}\n`);
const trio = ['a: cube "A" | One. It is here.', 'b: cube | Two. It is here.', 'q: row 2 | Three. It holds them.', 'p: pile 2'];
const ends = (scene, prop) => Object.entries(scene.tracks).filter(([k]) => prop.test(k)).map(([, t]) => t.keys.at(-1).to);
test('a row gives back the first one in, a pile the last, and what waits moves up', () => {
  const run = (into) => small(trio, 'a b q p', [[`put "x" in ${into}`], [`put "y" in ${into}`], [`take ${into}`, 'look a']]);
  // An item is gone when its fade ends at 0.
  assert.deepEqual(ends(run('q').scene, /^item\d+-\.it\/fade/), [0, 1]);
  assert.deepEqual(ends(run('p').scene, /^item\d+-\.it\/fade/), [1, 0]);
  assert.equal(ends(run('q').scene, /^item2-\/move/)[0][0], -42);
});
test('numbered places keep what is in them, and a full one holds a second on top', () => {
  const row = ['a: cube "A" | One. It is here.', 'b: cube | Two. It is here.', 'q: row 4 numbered | Three. It holds them.', 'p: tray'];
  const { scene } = small(row, 'a b q p', [['put "x" in q 2', 'put "y" in q 0'], ['put "z" in q 2'], ['light q 2']]);
  const [x, y, z] = ends(scene, /^item\d+-\/move/).map((m, i) => scene.parts.filter((p) => /^item/.test(p.id))[i].at.map((v, k) => v + m[k]));
  assert.ok(x[0] > y[0] && Math.abs(x[0] - z[0]) < 0.1 && z[2] - x[2] >= 22);
  assert.deepEqual(Object.keys(scene.tracks).filter((k) => /^item\d+-\/lit/.test(k)), ['item1-/lit', 'item3-/lit']);
  assert.match(small(row, 'a b q p', [['put "x" in q 7'], ['look a'], ['look a']]).problems[0], /its places are 0 to 3/);
  assert.match(small(row, 'a b q p', [['light q 1'], ['look a'], ['look a']]).problems[0], /nothing stands in place 1/);
});
test('what comes later is brought by a step', () => {
  const later = [...trio.slice(0, 1), 'b: cube later | Two. It is here.', ...trio.slice(2)];
  assert.match(small(later, 'a b q p', [['look a'], ['look a'], ['look a']]).problems[0], /"b" is there later, and no step brings it/);
  assert.equal(small(later, 'a b q p', [['look a'], ['show b'], ['look a']]).scene.tracks['b/fade'].first, 0);
});
test('a row that is full or empty says so', () => {
  assert.match(small(trio, 'a b q p', [['put a in q', 'put a in q', 'put a in q'], ['look a'], ['look a']]).problems[0], /"q" is full: it has 2 places/);
  assert.match(small(trio, 'a b q p', [['take q'], ['look a'], ['look a']]).problems[0], /"q" is empty here/);
});
test('a card goes from the one to the other, and a new sign takes the place of the old one', () => {
  const { scene } = small(trio, 'a b ~ q p', [['send a -> q "job"'], ['mark a 1'], ['mark a 2']]);
  assert.ok(ends(scene, /^card\d+-\/move/)[0][0] > 130);
  assert.deepEqual(ends(scene, /^sign\d+-\.it\/fade/), [0, 1]);
});
test('what fails comes back in amber', () => {
  const [there, back] = small(trio, 'a b q p', [['send a -> b fails'], ['look a'], ['look a']]).scene.steps[0].flows;
  assert.deepEqual([there.warn, back.warn, back.back, back.a], [false, true, !there.back, there.b]);
});
test('a line between things that do not exist is a mistake', () => {
  assert.match(makeScene(example('two-searches').replace('a-b', 'a-z')).problems[0], /links: "z" is not among the things/);
});
test('a figure without its source stops the build', () => {
  assert.match(with_('The next answers have little to read', 'The next answers cost 90% less'), /"90%" stands in no quote/);
  assert.match(with_('\nplan', '\nfact The bill. It adds up.\n\nplan'), /needs "source/);
});
test('what a step brings is gone when the story starts, and there in the opening picture', () => {
  const { scene } = small([...trio.slice(0, 3), 'p: doc'], 'a b q p', [['copy a -> p'], ['look a'], ['look a']]);
  const fade = scene.tracks['p/fade'];
  assert.equal(fade.first, 1);
  assert.deepEqual([fade.keys[0].a, fade.keys[0].to], [0, 0]);
});
test('a step lasts long enough to read its sentence', () => {
  for (const name of examples) for (const s of makeScene(example(name)).scene.steps) assert.ok(s.end - s.start >= 1 + s.caption.split(' ').length * 0.2, `${name}: ${s.name}`);
});
test('the same story gives the same scene', () => {
  assert.deepEqual(makeScene(example('long-chat')), makeScene(example('long-chat')));
});
