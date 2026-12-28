// The page in a real browser: every example on every screen, and what a hand does to it. Skipped without a Chrome.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildPage } from '../lib/build.mjs';
import { openChrome } from '../lib/chrome.mjs';
import { lookAt } from '../lib/look.mjs';
import { makeScene } from '../lib/scene.mjs';

const chrome = await openChrome().catch(() => null);
const folder = mkdtempSync(join(tmpdir(), 'explain-test-'));
const stories = new URL('../examples/', import.meta.url);
const built = Object.fromEntries(readdirSync(stories).filter((f) => f.endsWith('.story')).map((f) => {
  const file = join(folder, f.replace('.story', '.html'));
  writeFileSync(file, buildPage(makeScene(readFileSync(new URL(f, stories), 'utf8')).scene));
  return [f.replace('.story', ''), file];
}));
after(async () => {
  await chrome?.close();
  rmSync(folder, { recursive: true, force: true });
});

describe('the page', { skip: !chrome && 'no Chrome here', concurrency: 3 }, () => {
  for (const [name, file] of Object.entries(built)) test(`${name}: nothing lies over anything, on any screen, at any step`, async () => assert.deepEqual(await lookAt(chrome, file), []));

  test('what sticks out on a phone is found', async () => {
    const file = join(folder, 'wide.html');
    writeFileSync(file, readFileSync(built['long-chat'], 'utf8').replace('<div id="bar">', '<p id="toowide" style="width:460px">x</p><div id="bar">'));
    assert.ok((await lookAt(chrome, file)).some((m) => /"toowide" sticks out sideways \(.*390/.test(m)));
  });
  test('a fact with its source has room on every screen', async () => {
    const file = join(folder, 'fact.html');
    const fact = 'fact A short title. The fact itself, long enough to take the three lines that a real one takes on a desktop.\nsource A name https://example.com/page\nquote The words of the page.\n';
    writeFileSync(file, buildPage(makeScene(readFileSync(new URL('release.story', stories), 'utf8').replace('\nplan', `\n${fact}\nplan`)).scene));
    assert.deepEqual(await lookAt(chrome, file), []);
  });
  test('loads nothing from anywhere', () => {
    for (const file of Object.values(built)) assert.doesNotMatch(readFileSync(file, 'utf8').replace(/<a href="[^"]*"/g, ''), /(?:src|href)="https?:|@import|url\(["']?https?:/);
  });

  describe('under a hand', () => {
    let page;
    before(async () => (page = await chrome.page(pathToFileURL(built['long-chat']).href, { width: 1280, height: 800 })));
    test('the theme switches, colours and words', async () => {
      const look = () => page.ask('[getComputedStyle(document.body).backgroundColor, document.querySelector("#theme").textContent, document.documentElement.dataset.theme].join()');
      const first = await look();
      await page.ask('document.querySelector("#theme").click()');
      assert.notEqual(await look(), first);
      await page.ask('document.querySelector("#theme").click()');
      assert.equal(await look(), first);
    });
    test('play runs, pause holds, reset goes back', async () => {
      await page.ask('document.querySelector("#play").click()');
      await page.ask('new Promise((go) => setTimeout(go, 400))');
      assert.equal(await page.ask('document.querySelector(".step").getAttribute("aria-current")'), 'step');
      await page.ask('document.querySelector("#play").click()');
      assert.equal(await page.ask('document.body.classList.contains("playing")'), false);
      await page.ask('document.querySelector("#reset").click()');
      assert.match(await page.ask('document.querySelector("#caption").textContent'), /Press play/);
    });
    test('a label singles out its part', async () => {
      await page.ask('document.querySelector("#labels button").click()');
      assert.equal(await page.ask('document.querySelectorAll("#labels .lit").length'), 1);
      await page.ask('document.querySelector("#labels button").click()');
    });
    test('a phone gets numbers, and the page never scrolls sideways', async () => {
      await page.size(360, 640);
      await page.ask('new Promise((go) => setTimeout(go, 400))');
      assert.equal(await page.ask('document.body.dataset.mode'), 'narrow');
      assert.ok(await page.ask('document.querySelectorAll(".mark.number").length > 2 && document.documentElement.scrollWidth <= 360'));
      assert.deepEqual(page.errors, []);
    });
    test('on a phone a slanted swipe scrolls the page and leaves the drawing as it is', async () => {
      const phone = await chrome.page(pathToFileURL(built['long-chat']).href, { width: 390, height: 700, touch: true });
      const drawn = () => phone.ask('document.querySelector("#world").innerHTML');
      const first = await drawn();
      const [x, y] = await phone.ask('(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector("#stage").getBoundingClientRect())');
      const finger = (type, ...at) => phone.say('Input.dispatchTouchEvent', { type, touchPoints: at.map(([a, b]) => ({ x: a, y: b })) });
      await finger('touchStart', [x, y]);
      for (let i = 1; i <= 10; i++) await finger('touchMove', [x - 5 * i, y - 14 * i]);
      await finger('touchEnd');
      await phone.ask('new Promise((go) => setTimeout(go, 200))');
      assert.ok(await phone.ask('scrollY') > 60);
      assert.equal(await drawn(), first);
      // The address bar goes away.
      const tall = () => phone.ask('document.querySelector("#view").offsetHeight');
      const before = await tall();
      await phone.size(390, 780);
      await phone.ask('new Promise((go) => setTimeout(go, 250))');
      assert.equal(await tall(), before);
      await phone.close();
    });
  });
});
