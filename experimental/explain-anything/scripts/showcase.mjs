#!/usr/bin/env node
// The README's pictures: a page as people see it, playing, with its buttons and its list.
//
//   node scripts/showcase.mjs <page.html> <folder>
//        desktop.gif and desktop-light.gif, a desktop window; phones.gif, two phones side by side, dark and light
//
// Every frame is asked for by its time, as in lib/film.mjs, so a slow machine draws the same film. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openChrome } from '../lib/chrome.mjs';

const FPS = 15;
const TABS = 3;
const DESKTOP = { width: 1200, height: 760 };
const PHONE = { width: 390, height: 780, touch: true, scale: 1 };
const [shut, opening, hold] = [0.8, 1.4, 2];
const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const [file, folder] = process.argv.slice(2);
if (!file || !folder) {
  console.error('showcase.mjs <page.html> <folder>');
  process.exit(2);
}

// The frames of one screen in one theme, as numbered pictures.
async function take(chrome, name, screen, theme) {
  const pages = await Promise.all(Array.from({ length: TABS }, async () => {
    const page = await chrome.page(pathToFileURL(resolve(file)).href, screen);
    await page.ask(`document.head.insertAdjacentHTML('beforeend', '<style>* { transition: none !important }</style>'); window.explain.theme('${theme}')`);
    return page;
  }));
  const length = await pages[0].ask('window.explain.length');
  const total = Math.round((shut + opening + length + hold) * FPS);
  await Promise.all(pages.map(async (page, k) => {
    for (let f = k; f < total; f += TABS) {
      const time = f / FPS;
      const open = ease(Math.max(0, Math.min(1, (time - shut) / opening)));
      const t = time < shut + opening ? -1 : Math.min(length - 0.001, time - shut - opening);
      await page.ask(`window.explain.show(${JSON.stringify({ open, t, yaw: screen.touch ? 0 : 9 * (1 - open), pitch: 0, focus: null })}); document.body.classList.toggle('playing', ${t >= 0 && t < length - 0.01}); if (document.querySelector('#open')) document.querySelector('#open').value = ${open * 100}`);
      writeFileSync(join(work, `${name}-${String(f).padStart(4, '0')}.png`), await page.shot());
    }
    await page.close();
  }));
}

const work = mkdtempSync(join(tmpdir(), 'explain-showcase-'));
const frames = (name) => ['-framerate', String(FPS), '-i', join(work, `${name}-%04d.png`)];
const gif = (colors) => `split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`;
const code = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
let chrome;
try {
  chrome = await openChrome();
  await take(chrome, 'dark', DESKTOP, 'dark');
  await take(chrome, 'light', DESKTOP, 'light');
  await Promise.all([take(chrome, 'night', PHONE, 'dark'), take(chrome, 'day', PHONE, 'light')]);
  // The ground the phones lie on has two holes with round corners, so the corners need no mask of their own.
  const hole = (x) => `<rect x="${x}" y="40" width="390" height="780" rx="34"/>`;
  writeFileSync(join(work, 'ground.html'), `<body data-ready="yes" style="margin:0;background:none"><svg width="940" height="860"><mask id="m"><rect width="940" height="860" fill="#fff"/><g fill="#000">${hole(53)}${hole(497)}</g></mask><rect width="940" height="860" fill="#1a1a1a" mask="url(#m)"/><g fill="none" stroke="#4a4a47" stroke-width="2">${hole(53)}${hole(497)}</g></svg>`);
  const page = await chrome.page(pathToFileURL(join(work, 'ground.html')).href, { width: 940, height: 860 });
  await page.say('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  writeFileSync(join(work, 'ground.png'), await page.shot());
  await page.close();
  code(...frames('dark'), '-vf', gif(64), join(folder, 'desktop.gif'));
  code(...frames('light'), '-vf', gif(64), join(folder, 'desktop-light.gif'));
  code(...frames('night'), ...frames('day'), '-i', join(work, 'ground.png'), '-filter_complex', `[0]pad=940:860:53:40[a];[a][1]overlay=497:40[b];[b][2]overlay,${gif(96)}`, join(folder, 'phones.gif'));
} finally {
  await chrome?.close();
  rmSync(work, { recursive: true, force: true });
}
