#!/usr/bin/env node
// explain: a story file to a page, a look at it, and films for posts.
//
//   explain build <file.story> [-o page.html] [--theme dark|light] [--logo mark.svg]
//        checks the story, writes the page, looks at it on desks and phones, and writes page.look.jpg
//   explain film <file.story> [--size feed|tall|wide] [--theme dark|light]
//        a square for a feed (the default), 9:16, or 16:10: an mp4 and a gif
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { buildPage } from '../lib/build.mjs';
import { openChrome } from '../lib/chrome.mjs';
import { SIZES, film } from '../lib/film.mjs';
import { lookAt } from '../lib/look.mjs';
import { makeScene } from '../lib/scene.mjs';

const [verb, file, ...rest] = process.argv.slice(2);
const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
const stop = (message, code = 1) => {
  console.error(message);
  process.exit(code);
};
if (!['build', 'film'].includes(verb) || !file) stop(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'), 2);
const theme = option('--theme');
if (theme && !['dark', 'light'].includes(theme)) stop('--theme is dark or light', 2);
const size = option('--size') || 'feed';
if (!SIZES[size]) stop(`--size is one of ${Object.keys(SIZES).join(', ')}`, 2);

const logo = option('--logo');
if (logo && !existsSync(logo)) stop(`there is no file ${logo}`);

let text;
try {
  text = readFileSync(file, 'utf8');
} catch {
  stop(`there is no file ${file}`);
}
const { scene, problems } = makeScene(text);
if (problems.length) stop(`${file}: nothing was built\n${problems.map((p) => `  ${p}`).join('\n')}`);

const name = basename(file).replace(/\.\w+$/, '');
const page = resolve(option('-o') || join(dirname(file), `${name}.html`));
mkdirSync(dirname(page), { recursive: true });
writeFileSync(page, buildPage(scene, { theme, logo }));
const stem = page.replace(/\.html$/, '');

let chrome;
try {
  chrome = await openChrome();
  if (verb === 'build') {
    const found = await lookAt(chrome, page, `${stem}.look.jpg`);
    console.log(`${page}\n${stem}.look.jpg\n${found.length ? found.map((m) => `  ${m}`).join('\n') : '  no problems on four desks and two phones, at every step'}`);
  } else {
    const out = `${stem}-${size}${theme === 'light' ? '-light' : ''}`;
    const long = await film(chrome, page, out, { size, theme });
    console.log(`${out}.mp4 (${long.toFixed(1)} s)\n${out}.gif`);
  }
} catch (e) {
  console.error(`${page} is built, but could not be ${verb === 'build' ? 'looked at' : 'filmed'}: ${e.message}${/Error: /.test(e.message) ? '\n  This is a mistake of the engine, not of the story.' : ''}`);
  process.exitCode = 1;
} finally {
  await chrome?.close();
}
