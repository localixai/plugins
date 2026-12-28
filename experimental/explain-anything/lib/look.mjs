// Looks at a built page the way people will: desks and phones, every step, both themes. Says what is wrong in
// words, and puts the pictures an agent has to see into one.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DESKS = [[1280, 800], [1512, 900], [1920, 1080], [1024, 700]];
const PHONES = [[390, 844], [360, 640]];

// Runs in the page: words that leave it, words over words, and labels over the drawing.
const LOOK = `(() => {
  const out = [];
  const wide = document.body.dataset.mode === 'wide';
  // Not innerWidth: on a phone that grows with whatever sticks out, and would find nothing wrong.
  const across = document.documentElement.clientWidth;
  const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const named = [...[...document.querySelectorAll('#labels li')].map((el) => ['label "' + el.querySelector('b').textContent + '"', box(el.querySelector('button'))]),
    ...['header', '#fact', '#cut', '#tools', '#steps', '#caption', 'nav', 'footer', '#close'].map((q) => [q, document.querySelector(q)]).filter(([, el]) => el && el.offsetParent).map(([q, el]) => [q, box(el)])];
  const meets = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
  named.forEach(([a, p], i) => {
    if (p[0] < 0 || p[2] > across + 1 || (wide && (p[1] < 0 || p[3] > innerHeight + 1))) out.push(a + ' leaves the page');
    for (const [b, q] of named.slice(i + 1)) if (meets(p, q)) out.push(a + ' lies over ' + b);
  });
  for (const el of document.querySelectorAll('body *:not(svg *)')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height && (r.left < -1 || r.right > across + 1)) { out.push('"' + (el.id || el.className || el.tagName.toLowerCase()) + '" sticks out sideways'); break; }
  }
  if (wide) for (const li of document.querySelectorAll('#labels li')) {
    const r = li.querySelector('button').getBoundingClientRect();
    for (const x of [0.05, 0.35, 0.65, 0.95]) for (const y of [0.15, 0.5, 0.85]) {
      const part = document.elementsFromPoint(r.left + r.width * x, r.top + r.height * y).find((el) => el.closest && el.closest('#world [data-part]'));
      if (part) { out.push('label "' + li.querySelector('b').textContent + '" lies over the drawing'); return [...new Set(out)]; }
    }
  }
  return [...new Set(out)];
})()`;

export async function lookAt(chrome, file, sheet) {
  const url = pathToFileURL(file).href;
  const found = new Map();
  const note = (where, list) => list.forEach((m) => found.set(m, [...(found.get(m) || []), where]));
  const pictures = {};
  const see = async ([w, h], touch) => {
    const page = await chrome.page(url, { width: w, height: h, touch });
    await page.ask(`document.head.insertAdjacentHTML('beforeend', '<style>* { transition: none !important }</style>')`);
    const steps = await page.ask('window.explain.steps');
    const mode = await page.ask('window.explain.mode()');
    const where = `${w}×${h}`;
    if (!touch && !mode.labels && w >= 1280) note(where, ['the labels found no free place: shorten their texts, or make the plan less wide']);
    for (const theme of ['dark', 'light']) {
      await page.ask(`window.explain.theme('${theme}')`);
      for (const [t, open] of [[-1, 0], [-1, 1], ...steps.map((s) => [s.end, 1])]) {
        await page.ask(`window.explain.show(${JSON.stringify({ t, open, yaw: 0, pitch: 0, focus: null })})`);
        if (theme === 'dark') note(where, await page.ask(LOOK));
      }
      await page.ask('window.explain.show({ t: -1, open: 1 })');
      pictures[`${w}${theme}`] = await page.shot({ format: 'jpeg', quality: 88 });
    }
    note(where, page.errors);
    if (w === DESKS[0][0]) note('the drawing', (await page.ask('window.explain.hidden')).map((n) => `"${n}" is hidden behind something: put it nearer the front of the plan`));
    await page.close();
  };
  const story = async () => {
    const page = await chrome.page(url, { width: 720, height: 720 });
    await page.ask(`window.explain.theme('dark'); window.explain.film(true)`);
    pictures.steps = [];
    for (const s of await page.ask('window.explain.steps')) {
      await page.ask(`window.explain.show({ t: ${s.end - 0.35}, open: 1, yaw: 0, pitch: 0, focus: null })`);
      pictures.steps.push(await page.shot({ format: 'jpeg', quality: 88 }));
    }
    await page.close();
  };
  await Promise.all([...DESKS.map((s) => see(s, false)), ...PHONES.map((s) => see(s, true)), story()]);

  if (sheet) {
    const img = (b, w) => `<img style="width:${w}px" src="data:image/jpeg;base64,${b.toString('base64')}">`;
    const each = Math.floor((1600 - 8 * (pictures.steps.length - 1)) / pictures.steps.length);
    const html = `<body style="margin:0;background:#777;width:1600px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start">${img(pictures['1280dark'], 1050)}${img(pictures['390dark'], 254)}${img(pictures['390light'], 254)}${pictures.steps.map((b) => img(b, each)).join('')}${img(pictures['1280light'], 720)}<script>onload=()=>document.body.dataset.ready='yes'</script>`;
    // As a file: an address that holds all these pictures is longer than Chrome takes.
    const folder = mkdtempSync(join(tmpdir(), 'explain-look-'));
    writeFileSync(join(folder, 'sheet.html'), html);
    const page = await chrome.page(pathToFileURL(join(folder, 'sheet.html')).href, { width: 1600, height: 656 + each + 450 + 16 });
    writeFileSync(sheet, await page.shot({ format: 'jpeg', quality: 86 }));
    await page.close();
    rmSync(folder, { recursive: true, force: true });
  }
  return [...found].map(([m, where]) => `${m} (${where.filter((w, i) => where.indexOf(w) === i).slice(0, 3).join(', ')})`);
}
