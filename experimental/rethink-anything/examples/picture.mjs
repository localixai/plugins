#!/usr/bin/env node
// Draws assets/levels.png, the README's picture: for each example how much better it became, and on
// which levels. Every figure in it is read from the examples' reports.
//
//   node examples/picture.mjs
//
// A bar is on a logarithmic scale, where steps that multiply lie side by side. It needs Chrome
// (CHROME names another).

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEVELS } from '../lib/levels.mjs'

const EXAMPLES = [
  ['model', 'A small language model', 'time to read and write'],
  ['backend', 'A search service in Node', 'time to answer'],
  ['compiler', 'An interpreter', 'time to run programs'],
  ['engine', 'Collisions in a game', 'time for 40 frames'],
  ['codec', 'A compressor', 'size of the packed files'],
]

const at = (path) => fileURLToPath(new URL(path, import.meta.url))

/** What a report says: the final gain, the tries, and the champion's way there by level. */
function read(name) {
  const report = readFileSync(at(`${name}/REPORT.md`), 'utf8')
  const final = Number(/^\*\*([\d.]+)×/m.exec(report)[1])
  const tries = [...report.matchAll(/^\| (\d+) \| ([\w-]+) \| ([\w ]+) \| ([\d.]*)×? \| (\w+): .+ \|$/gm)].map(([, , line, result, step, level]) => ({ line, result, step: Number(step), level }))
  // Each line's way: its first version stands where the race with the champion of that moment put it.
  const ways = { main: [] }
  const total = (line) => ways[line].reduce((product, part) => product * part.gain, 1)
  for (const { line, result, step, level } of tries) {
    if (result === 'opened') ways[line] = [{ level, gain: step * Math.max(...Object.keys(ways).map(total)) }]
    else if (result === 'kept') (ways[line] ??= []).push({ level, gain: step })
  }
  const lines = Object.keys(ways).sort((a, b) => total(b) - total(a))
  return { final, tries: tries.length, kept: tries.filter((entry) => /kept|opened/.test(entry.result)).length, way: merged(ways[lines[0]]), other: lines[1] && total(lines[1]) }
}

/** Neighbouring steps on one level, as one. */
function merged(way) {
  const parts = []
  for (const { level, gain } of way) {
    if (parts.at(-1)?.level === level) parts.at(-1).gain *= gain
    else parts.push({ level, gain })
  }
  return parts
}

const SHADE = Object.fromEntries(Object.keys(LEVELS).map((level, index) => [level, ['#ffffff', '#dadada', '#b9b9b9', '#999999', '#7d7d7d', '#5c5c5c', '#414141'][index]]))
const ink = (level) => (['hardware', 'constants'].includes(level) ? '#fff' : '#111')
const short = (gain) => (gain >= 10 ? gain.toFixed(0) : gain.toFixed(1))

const WIDTH = 500 // of the longest bar
const systems = EXAMPLES.map(([name, title, measure]) => ({ title, measure, ...read(name) }))
const longest = Math.log(Math.max(...systems.map((system) => system.final)))

function bar({ final, way }) {
  const length = (Math.log(final) / longest) * WIDTH
  const sum = way.reduce((total, part) => total + Math.log(part.gain), 0)
  return way.map(({ level, gain }) => {
    const width = (Math.log(gain) / sum) * length
    const label = `${level} ${short(gain)}×`
    return `<i style="width:${width.toFixed(1)}px;background:${SHADE[level]};color:${ink(level)}">${width > label.length * 7 + 10 ? label : ''}</i>`
  }).join('')
}

const row = (system) => `<section>
  <div><b>${system.title}</b><small>${system.measure}</small></div>
  <div class="bar">${bar(system)}</div>
  <strong>${short(system.final)}×</strong></section>`

const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:860px;background:#0b0b0b;color:#f4f4f4;font:400 14px/1.35 -apple-system,system-ui,sans-serif}
main{padding:36px 40px 32px}
h1{margin:0;font-size:20px;font-weight:600;letter-spacing:-.01em}
p{margin:6px 0 20px;color:#a8a8a8;font-size:15px}
section{display:grid;grid-template-columns:200px ${WIDTH}px 1fr;gap:0 12px;align-items:center;height:58px}
section b{display:block;font-weight:500;font-size:15px}small{color:#8f8f8f;font-size:13px}
.bar{display:flex;gap:2px}
.bar i{box-sizing:border-box;height:28px;padding-left:8px;overflow:hidden;white-space:nowrap;font:500 12.5px/28px -apple-system,system-ui,sans-serif}
.bar i:first-child{border-radius:4px 0 0 4px}.bar i:last-child{border-radius:0 4px 4px 0}
strong{text-align:right;font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
footer{margin-top:18px;padding-top:16px;border-top:1px solid #222;display:flex;gap:20px;color:#a8a8a8;font-size:13px}
footer i{display:inline-block;width:10px;height:10px;margin-right:7px;border-radius:2px}
</style><main><h1>Five systems, and the levels that made them better</h1>
<p>How many times better than the original, on inputs made after the search. The scale is logarithmic.</p>
${systems.map(row).join('\n')}
<footer>${Object.keys(LEVELS).map((level) => `<span><i style="background:${SHADE[level]}"></i>${level}</span>`).join('')}</footer></main>`

const dir = mkdtempSync(join(tmpdir(), 'rethink-picture-'))
try {
  writeFileSync(join(dir, 'levels.html'), html)
  const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const height = 186 + systems.length * 58
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=860,${height}`, '--force-device-scale-factor=2', `--screenshot=${at('../assets/levels.png')}`, `file://${join(dir, 'levels.html')}`], { stdio: 'ignore' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
for (const { title, final, tries, kept, way, other } of systems) console.log(`${title}: ${final}×, ${kept} of ${tries} kept; ${way.map((part) => `${part.level} ${short(part.gain)}×`).join(', ')}${other ? `; the other line ${short(other)}×` : ''}`)
