// Draws the link cards (scripts/og-cards.mjs) into public/ at 2400×1260, with a headless Chrome
// (CHROME overrides the path): `node scripts/og.mjs` draws all of them, `node scripts/og.mjs <plugin>`
// one; the site's own is og.png, a plugin's og-<plugin>.png. The site's is the repository's picture on
// GitHub too (assets/social-dark.png, uploaded by hand in the repository's settings).
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CARDS } from './og-cards.mjs'

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const file = (path) => new URL(`../public/${path}`, import.meta.url).href

const STYLE = `
@font-face{font-family:H;src:url('${file('fonts/dm-sans.woff2')}');font-weight:100 1000}
@font-face{font-family:S;src:url('${file('fonts/inter.woff2')}');font-weight:100 900}
@font-face{font-family:M;src:url('${file('fonts/fragment-mono.woff2')}')}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#070707;color:#f4f4f4}
.logo{position:absolute;left:80px;top:64px;width:56px;height:56px}
.url{position:absolute;right:80px;top:78px;font:400 22px/1 M,monospace;color:#9a9a9a}
.words{position:absolute;left:80px;top:168px;width:540px}
h1{margin:0;font:700 92px/0.98 H,sans-serif;letter-spacing:-0.05em;white-space:nowrap}
h1 b{display:inline-block;padding:0 .1em .04em;border-radius:.08em;background:#f4f4f4;color:#070707;transform:rotate(-1.5deg)}
p{margin:34px 0 0;font:400 26px/1.4 S,sans-serif;color:#b3b3b3}
.panel{position:absolute;left:690px;right:-40px;top:210px;bottom:-40px;border-radius:14px;overflow:hidden;background:#0f0f0f;box-shadow:0 1px 0 rgb(255 255 255/.03) inset,0 40px 90px -40px #000}
.terminal{padding:28px 32px;font:400 17px/1.8 M,monospace;color:#b3b3b3;white-space:pre}
.panel img{display:block}
.wide .panel{left:640px}.wide .terminal{font-size:16px}
i{font-style:normal}.ok{color:#7bd88f}.bad{color:#ee6a5b}.warn{color:#f0c36d}.info{color:#6cc1ee}.dim{color:#777}.hi{color:#f4f4f4}
.fade{position:absolute;inset:auto 0 0 0;height:150px;background:linear-gradient(transparent,#070707 85%)}`

const page = (name, { title, size, text, terminal, picture, tall = 100, shift = 0 }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${name || 'plugins'}</title><style>${STYLE}</style></head>
<body${name ? '' : ' class="wide"'}>
<img class="logo" src="${file('logo.svg')}" alt="">
<div class="url">localix.ai/plugins${name && `/${name}`}</div>
<div class="words"><h1${size ? ` style="font-size:${size}px"` : ''}>${title}</h1><p>${text}</p></div>
${picture ? `<div class="panel"><img src="${file(picture)}" style="height:${tall}%;margin-left:${shift}px" alt=""></div>` : `<div class="panel terminal">${terminal}</div>`}
<div class="fade"></div>
</body></html>`

const asked = process.argv[2]
if (asked !== undefined && !(asked in CARDS)) {
  console.error(`og: no card named ${asked}; there are ${Object.keys(CARDS).filter(Boolean).join(', ')}`)
  process.exit(2)
}
const dir = mkdtempSync(join(tmpdir(), 'og-'))
try {
  for (const name of asked === undefined ? Object.keys(CARDS) : [asked]) {
    const html = join(dir, `${name || 'site'}.html`)
    writeFileSync(html, page(name, CARDS[name]))
    const png = `public/og${name && `-${name}`}.png`
    const path = fileURLToPath(new URL(`../${png}`, import.meta.url))
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
      '--window-size=1200,630', '--force-device-scale-factor=2', '--virtual-time-budget=3000',
      `--screenshot=${path}`, `file://${html}`,
    ], { stdio: 'ignore' })
    if (!name) copyFileSync(path, fileURLToPath(new URL('../../assets/social-dark.png', import.meta.url)))
    console.log(`wrote ${png}`)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
