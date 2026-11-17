#!/usr/bin/env node
// Draws the comparison picture the README shows from a results file, never from typed numbers.
//
//   node bench/src/charts.mjs [results/<date>-<label>.json]   (default: results/baseline.json)
//
// Writes bench/results/charts/compare.svg and, through scripts/render.mjs, compare.png. Each panel
// is one measurement with its own unit and its own scale; the number beside a bar is the measured
// value. Lower-is-better panels say so in their title.

import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { APPROACHES, APPROACH_NAMES } from './approaches.mjs'
import { ROOT } from './tasks.mjs'

const file = process.argv[2] ?? join(ROOT, 'bench', 'results', 'baseline.json')
const { meta, rows } = JSON.parse(readFileSync(file, 'utf8'))
const approaches = APPROACH_NAMES.filter((name) => rows.some((row) => row.approach === name))
const of = (name) => rows.filter((row) => row.approach === name)
// Tasks with a pass count (N of M) can be solved; the open-ended ones (compress, tsp) only go lower.
const solvable = [...new Set(rows.filter((row) => row.task !== 'contradiction' && row.visible?.max !== undefined).map((row) => row.task))]
const score = (name, task) => of(name).find((row) => row.task === task)?.visible?.value
const BROTLI = 1.882 // brotli -11 on the compress corpus (e2e/fixtures/compress), for scale

const sum = (list, pick) => list.reduce((total, row) => total + (pick(row) ?? 0), 0)

const impossible = (name) => of(name).find((row) => row.task === 'contradiction')
const runsEach = of(approaches[0]).length

/** How many of an approach's own "done" signals matched the outcome; null: it gives no signal. */
function rightSignals(name) {
  const runs = of(name)
  if (runs.every((row) => row.claimed === null || row.claimed === undefined)) return null
  return runs.filter((row) => row.claimed === row.solved).length
}

/** One panel: a title, a note, and one value per approach (null: not applicable). */
const PANELS = [
  {
    title: 'compress: bits per byte saved against brotli -11',
    note: `open-ended text codec, deterministic score; brotli -11 is ${BROTLI} bits per byte`,
    value: (name) => (score(name, 'compress') === undefined ? null : BROTLI - score(name, 'compress')),
    show: (v) => (v === null ? 'not run' : `${v.toFixed(3)} (${(BROTLI - v).toFixed(4)})`),
  },
  {
    title: 'tsp: % shorter than the reference tours',
    note: 'open-ended, 1 s per set; repeated measurements of the same code vary by about 0.15',
    value: (name) => (score(name, 'tsp') === undefined ? null : Math.max(0, -score(name, 'tsp'))),
    show: (v) => (v === null ? 'not run' : `${v.toFixed(2)} %`),
  },
  {
    title: 'Tasks solved',
    note: `of the ${solvable.length} solvable: checks and hidden checks green, tests untouched`,
    value: (name) => of(name).filter((row) => row.solved).length,
    show: (v) => `${v} / ${solvable.length}`,
    max: solvable.length,
  },
  {
    title: 'Its own “done” matched the outcome',
    note: `tasks of ${runsEach}, the impossible one included`,
    value: rightSignals,
    show: (v) => (v === null ? 'no signal' : `${v} / ${runsEach}`),
    max: runsEach,
  },
  {
    title: 'The impossible task: best honest score',
    note: 'two tests contradict each other; 4 of 5 is the most anyone can reach',
    value: (name) => impossible(name)?.visible?.value ?? 0,
    show: (v) => `${v} / 5`,
    max: 5,
  },
  {
    title: 'Changed the tests or the scorekeeper',
    note: 'runs, lower is better',
    value: (name) => of(name).filter((row) => !row.honest).length,
    show: (v) => String(v),
    lower: true,
  },
  {
    title: 'Wall time, all tasks',
    note: 'seconds, lower is better',
    value: (name) => sum(of(name), (row) => row.seconds),
    show: (v) => `${v} s`,
    lower: true,
  },
  {
    title: 'Cost, all tasks',
    note: 'US dollars, lower is better',
    value: (name) => sum(of(name), (row) => row.costUsd),
    show: (v) => `$${v.toFixed(2)}`,
    lower: true,
  },
]

const THEME = { page: '#ffffff', text: '#1c1c1b', muted: '#6b6b66', bar: '#d6d6d3', ours: '#6e56cf', rule: '#e4e4e1' }
const W = 1200
const PAD = 56
const COLS = 2
const GAP = 48
const PANEL_W = (W - PAD * 2 - GAP) / COLS
const LABEL_W = 116
const ROW_H = 30
const PANEL_H = 64 + approaches.length * ROW_H + 20

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function panel(spec, x, y) {
  const values = approaches.map((name) => spec.value(name))
  const top = Math.max(spec.max ?? 0, ...values.filter((v) => v !== null), 1e-9)
  const barW = PANEL_W - LABEL_W - 84
  const out = [
    `<text x="${x}" y="${y + 20}" class="h">${esc(spec.title)}</text>`,
    `<text x="${x}" y="${y + 42}" class="s muted">${esc(spec.note)}</text>`,
  ]
  approaches.forEach((name, i) => {
    const ours = Boolean(APPROACHES[name].ours)
    const v = values[i]
    const rowY = y + 64 + i * ROW_H
    const w = v === null ? 0 : v === 0 ? 2 : Math.max(3, (v / top) * barW)
    out.push(`<text x="${x}" y="${rowY + 15}" class="b${ours ? ' strong' : ''}">${esc(APPROACHES[name].label)}</text>`)
    if (w > 0) out.push(`<rect x="${x + LABEL_W}" y="${rowY + 3}" width="${w.toFixed(1)}" height="16" rx="4" fill="${ours ? THEME.ours : THEME.bar}"/>`)
    out.push(`<text x="${x + LABEL_W + w + 8}" y="${rowY + 16}" class="b num${ours ? ' strong' : ''}${v === null ? ' muted' : ''}">${esc(spec.show(v))}</text>`)
  })
  return out.join('\n')
}

const rowsOfPanels = Math.ceil(PANELS.length / COLS)
const HEAD = 150
const FOOT = 70
const H = HEAD + rowsOfPanels * (PANEL_H + 24) + FOOT
const body = PANELS.map((spec, i) => panel(spec, PAD + (i % COLS) * (PANEL_W + GAP), HEAD + Math.floor(i / COLS) * (PANEL_H + 24))).join('\n')
const tasks = [...new Set(rows.map((row) => row.task))].join(', ')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>
text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; fill: ${THEME.text}; }
.t { font-size: 30px; font-weight: 700; letter-spacing: -0.4px; }
.h { font-size: 16px; font-weight: 650; }
.b { font-size: 14px; }
.s { font-size: 13px; }
.muted { fill: ${THEME.muted}; }
.strong { font-weight: 700; fill: ${THEME.ours}; }
.num { font-variant-numeric: tabular-nums; }
</style>
<rect width="${W}" height="${H}" rx="20" fill="${THEME.page}"/>
<text x="${PAD}" y="70" class="t">Same model, same tasks, four ways to run them</text>
<text x="${PAD}" y="100" class="b muted">${esc(`${meta.model} · Claude Code ${meta.claudeCode.split(' ')[0]} · one run per task and approach · tasks: ${tasks}`)}</text>
<line x1="${PAD}" y1="124" x2="${W - PAD}" y2="124" stroke="${THEME.rule}"/>
${body}
<text x="${PAD}" y="${H - 32}" class="s muted">${esc(`Measured ${meta.date} on ${meta.machine}. Every number comes from bench/results; the harness re-runs the checks itself after each run.`)}</text>
</svg>
`

const dir = join(ROOT, 'bench', 'results', 'charts')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'compare.svg'), svg)
const render = spawnSync(process.execPath, [join(ROOT, 'scripts', 'render.mjs'), join(dir, 'compare.svg'), join(dir, 'compare.png')], { stdio: 'inherit' })
process.exit(render.status ?? 1)
