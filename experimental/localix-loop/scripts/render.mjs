#!/usr/bin/env node
// Rasterizes an SVG to a PNG at twice its size with headless Chrome, for the README's pictures.
//
//   node scripts/render.mjs <in.svg> <out.png>
//
// No dependency: it runs the Chrome or Chromium already on the machine (CHROME names another).
// The SVG's own width and height set the picture's size.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('usage: node scripts/render.mjs <in.svg> <out.png>')
  process.exit(2)
}

const candidates = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)
const chrome = candidates.find((path) => existsSync(path))
if (!chrome) {
  console.error('no Chrome found: set CHROME to its path')
  process.exit(2)
}

const svg = readFileSync(input, 'utf8')
const width = Number(svg.match(/<svg[^>]*\bwidth="(\d+)"/)?.[1])
const height = Number(svg.match(/<svg[^>]*\bheight="(\d+)"/)?.[1])
if (!width || !height) {
  console.error('the SVG needs a width and a height')
  process.exit(2)
}

const dir = mkdtempSync(join(tmpdir(), 'render-'))
const page = join(dir, 'page.html')
writeFileSync(page, `<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`)
const run = spawnSync(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--default-background-color=00000000',
    '--force-device-scale-factor=2',
    `--window-size=${width},${height}`,
    `--screenshot=${resolve(output)}`,
    `file://${page}`,
  ],
  { encoding: 'utf8', timeout: 60_000 },
)
rmSync(dir, { recursive: true, force: true })
if (run.status !== 0 || !existsSync(output)) {
  console.error(run.stderr || 'Chrome did not write the picture')
  process.exit(1)
}
console.log(`wrote ${output} (${width * 2}×${height * 2})`)
