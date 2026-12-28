// The page: the scene, the runtime and the fonts put into one file that loads nothing.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const SCRIPTS = ['theme', 'space', 'solids', 'faces', 'story', 'world', 'labels', 'view', 'page'];
const escape = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const font = (name, file) => `@font-face{font-family:'${name}';font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(join(root, 'assets', file)).toString('base64')}) format('woff2')}`;
// Comments and indents are for whoever reads the source, not for whoever opens a page.
const lean = (code) => code.replace(/^\s*\/\/.*$/gm, '').replace(/^\s+/gm, '').replace(/\n{2,}/g, '\n');

export function buildPage(scene, { theme, logo } = {}) {
  const { fact, slider } = scene;
  const mono = scene.parts.some((p) => (p.art || []).some((f) => f.draw.some((d) => d.mono)));
  const words = { title: scene.title, intro: scene.intro, bends: scene.bends, mark: scene.mark };
  const raw = {
    css: lean(read('runtime/page.css')).replace('{{fonts}}', () => font('Inter', 'inter.woff2') + (mono ? font('JetBrains Mono', 'jetbrains-mono.woff2') : '')),
    fact: fact ? `<section id="fact"><h2>${escape(fact.title)}</h2><p>${escape(fact.text)}</p><a href="${escape(fact.url)}" rel="noopener">${escape(fact.source)}</a></section>` : '',
    slider: slider ? `<div id="cut"><label for="open">${escape(slider.name)}</label><input id="open" type="range" min="0" max="100" value="100"><div><span>${escape(slider.from)}</span><span>${escape(slider.to)}</span></div></div>` : '',
    logo: logo && existsSync(resolve(logo)) ? readFileSync(resolve(logo), 'utf8').replace(/<\?xml.*?\?>/, '') : '',
    scene: JSON.stringify({ ...scene, theme }).replace(/</g, '\\u003c'),
    script: SCRIPTS.map((f) => lean(read('runtime', `${f}.js`))).join('\n'),
  };
  return read('runtime/page.html').replace(/\{\{(\w+)\}\}/g, (_, k) => raw[k] ?? escape(words[k]));
}
