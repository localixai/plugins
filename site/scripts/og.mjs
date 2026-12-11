// Renders a link card to a PNG at 2x (2400×1260) with a headless Chrome (CHROME overrides the
// path): `node scripts/og.mjs` draws scripts/og-card.html, the site's, into public/og.png;
// `node scripts/og.mjs <product>` draws scripts/og-card-<product>.html into public/og-<product>.png.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const name = process.argv[2] ? `-${process.argv[2]}` : ''
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  '--window-size=1200,630', '--force-device-scale-factor=2', '--virtual-time-budget=3000',
  `--screenshot=${here(`../public/og${name}.png`)}`, `file://${here(`./og-card${name}.html`)}`,
], { stdio: 'ignore' })
console.log(`wrote public/og${name}.png`)
