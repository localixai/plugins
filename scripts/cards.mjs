#!/usr/bin/env node
// Draws the README's cards, assets/cards/<plugin>.png, and the repository's picture on GitHub,
// assets/social-dark.png, which the docs' link previews show too (GitHub's own copy is uploaded by
// hand: Settings, Social preview). With a headless Chrome; CHROME overrides its path.
//
//   scripts/cards.mjs             all of them
//   scripts/cards.mjs <plugin>    one; `social` is the repository's picture
//
// A terminal on a card shows what the program printed, its long lines running off the edge.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const url = (file) => new URL(`../${file}`, import.meta.url).href

// `title` and `terminal` are HTML: the title's <b> is the word on the chip, and a line marks its parts
// with <i class="ok|bad|warn|info|dim|hi">. A `picture` fills the panel instead: `width` in percent of
// the panel's, moved by `left` and `top` in pixels.
const CARDS = {
  social: {
    name: 'localixai/plugins',
    title: 'Plugins for <b>Claude Code</b>',
    terminal: `<i class="hi">tokendoctor</i>       see where your tokens go
<i class="hi">dispatch</i>          wake the agent that knows the code
<i class="hi">localix-loop</i>      done means proven
<i class="hi">rethink-anything</i>  a better algorithm, with proof
<i class="hi">test-anything</i>     your agent tests any app
<i class="hi">demo-anything</i>     your agent films the demo
<i class="hi">awake</i>             your computer stays awake`,
  },
  // tokendoctor-replay on the author's own sessions, to 22 December 2026 (docs/sessions.md).
  tokendoctor: {
    title: 'See where your <b>tokens</b> go',
    terminal: `<i class="hi">$ tokendoctor-replay --days 45</i>
204 sessions in the last 45 days. Had Claude Code compacted at a smaller window:
   200K   <i class="ok">14.0%</i> of all cost saved  (86 sessions affected, 1262 compactions more)
   300K   <i class="ok">10.5%</i> of all cost saved  (75 sessions affected, 574 compactions more)
   400K    <i class="ok">6.7%</i> of all cost saved  (52 sessions affected, 194 compactions more)
   600K    <i class="ok">1.3%</i> of all cost saved  (12 sessions affected, 15 compactions more)
An upper bound: it cannot see the work a model does again after a summary.`,
  },
  // What the hook prints (lib/autoroute.mjs), its first lines.
  dispatch: {
    title: 'Wake the agent that <b>knows</b>',
    terminal: `<i class="hi">› Agent: Phone drawer full screen</i>
<i class="warn">dispatch</i> held this call: an agent already did this work
<i class="dim">1.</i> <i class="info">a947bb3f</i> "Build the phone layout", 2d ago, 90k context
<i class="dim">   wrote phone-drawer.tsx; its tasks: phone, drawer, gestures</i>
<i class="ok">→</i> run dispatch wake a947bb3f, then SendMessage`,
  },
  'localix-loop': {
    title: '<b>Done</b> means proven',
    terminal: `<i class="hi">› /localix-loop:start</i>
<i class="dim">#0</i>  baseline      368.1 ms
<i class="dim">#1</i>  <i class="ok">kept</i>           64.6
<i class="dim">#2</i>  <i class="ok">kept</i>           22.2
<i class="dim">#3</i>  <i class="bad">rolled back</i>    22.6
<i class="dim">#4</i>  <i class="ok">kept</i>           11.0
<i class="hi">done:</i> the target is reached`,
  },
  // examples/backend/REPORT.md.
  'rethink-anything': {
    title: 'A better <b>algorithm</b>, with proof',
    terminal: `<i class="hi">A search service in Node: 65.0× better than the original</i>
<i class="dim">#1</i>  <i class="ok">kept</i>    1.334×  question: stop counting once a name cannot enter the first ten
<i class="dim">#2</i>  <i class="ok">kept</i>    13.5×   algorithm: a whole column of the table in one number
<i class="dim">#3</i>  <i class="info">opened</i>  0.286×  system: the distance in Rust, called for every name
<i class="dim">#4</i>  <i class="ok">kept</i>    1.824×  system: the whole search in Rust, one call a request
<i class="dim">#5</i>  <i class="ok">kept</i>    4.39×   algorithm: the column in one number, in Rust too
<i class="dim">#6</i>  <i class="ok">kept</i>    1.719×  hardware: the names split over four threads`,
  },
  'test-anything': {
    title: 'Your agent <b>tests</b> any app',
    picture: 'plugins/test-anything/assets/systems.jpg',
    width: 112,
    left: -60,
    top: -44,
  },
  // A frame of examples/notes/demo.gif, from the film itself.
  'demo-anything': {
    title: 'Your agent <b>films</b> the demo',
    picture: 'assets/cards/notes-film.webp',
    width: 124,
    left: -140,
    top: -30,
  },
  // `awake status` and macOS a moment after a hook marked work, 22 December 2026.
  awake: {
    title: 'Your computer stays <b>awake</b>',
    terminal: `<i class="hi">$ awake status</i>
<i class="ok">Awake:</i> held by keeper <i class="hi">38122</i> for another 899s, longer if an agent works.

<i class="hi">$ pgrep -fl "caffeinate -ims"</i>
<i class="dim">38157</i> caffeinate -ims -w <i class="hi">38122</i>`,
  },
  // Its own repository's picture, from the clone beside this one.
  'localix-twin': {
    title: 'Give your agent a <b>screen</b>',
    picture: '../localix-twin/assets/tested.jpg',
    width: 108,
    left: -40,
    top: -46,
  },
}

const STYLE = `
@font-face{font-family:H;src:url('${url('site/public/fonts/dm-sans.woff2')}');font-weight:100 1000}
@font-face{font-family:M;src:url('${url('site/public/fonts/jetbrains-mono.woff2')}');font-weight:100 800}
html,body{margin:0;width:1200px;height:100%;overflow:hidden;background:#070707;color:#f4f4f4}
.who{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:20px;font:500 32px/1 M,monospace;color:#b3b3b3}
.who img{width:52px;height:52px}
h1{position:absolute;left:72px;top:146px;margin:0;font:700 84px/1.08 H,sans-serif;letter-spacing:-0.045em;white-space:nowrap;transform-origin:0 0}
h1 b{display:inline-block;padding:0 .1em .05em;border-radius:.09em;background:#f4f4f4;color:#070707;transform:rotate(-1.5deg)}
.panel{position:absolute;left:72px;right:-24px;top:290px;bottom:-24px;border:1px solid #242424;border-radius:22px;overflow:hidden;background:#101010}
.terminal{padding:32px 40px;font:400 30px/1.62 M,monospace;font-variant-ligatures:none;color:#b3b3b3;white-space:pre}
.panel img{position:absolute;display:block}
i{font-style:normal}.ok{color:#7bd88f}.bad{color:#ee6a5b}.warn{color:#f0c36d}.info{color:#6cc1ee}.dim{color:#7d7d7d}.hi{color:#f4f4f4}
.panel::after{content:'';position:absolute;inset:0;background:linear-gradient(to right,transparent 84%,#070707 99%),linear-gradient(transparent 84%,#070707 99%)}
.social .terminal{font-size:25px}.social .panel::after{background:linear-gradient(to right,transparent 84%,#070707 99%)}`

const page = (key, { name = key, title, terminal, picture, width, left, top }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${name}</title><style>${STYLE}</style></head><body class="${key}">
<div class="who"><img src="${url('assets/logo.svg')}" alt="">${name}</div>
<h1>${title}</h1>
${picture ? `<div class="panel"><img src="${url(picture)}" style="width:${width}%;left:${left}px;top:${top}px" alt=""></div>` : `<div class="panel terminal">${terminal}</div>`}
<script>document.fonts.ready.then(() => { const h = document.querySelector('h1'); const w = h.getBoundingClientRect().width; if (w > 1056) h.style.transform = 'scale(' + 1056 / w + ')' })</script>
</body></html>`

const asked = process.argv.slice(2)
for (const key of asked) {
  if (key in CARDS) continue
  console.error(`cards: no card named ${key}; there are ${Object.keys(CARDS).join(', ')}`)
  process.exit(2)
}
const dir = mkdtempSync(join(tmpdir(), 'cards-'))
try {
  for (const key of asked.length ? asked : Object.keys(CARDS)) {
    const { picture } = CARDS[key]
    if (picture && !existsSync(path(picture))) {
      console.log(`left as it is: ${key} (no ${picture} here)`)
      continue
    }
    const html = join(dir, `${key}.html`)
    writeFileSync(html, page(key, CARDS[key]))
    const [png, height, scale] = key === 'social' ? ['assets/social-dark.png', 630, 2] : [`assets/cards/${key}.png`, 675, 1.5]
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--window-size=1200,${height}`,
      `--force-device-scale-factor=${scale}`, '--virtual-time-budget=3000', `--screenshot=${path(png)}`, `file://${html}`,
    ], { stdio: 'ignore' })
    console.log(`wrote ${png}`)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
