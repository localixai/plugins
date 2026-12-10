/**
 * The report as one HTML file that works offline: styles inline, screenshots and clips embedded
 * as data URLs the caller supplies (`assets`: a file path in the run folder to its data URL). The
 * top says what was found at a glance (by severity, by who found it), when, and how to replay it.
 */
import type { Bug, PersonaRun } from '@test-anything/contracts'
import { SEVERITIES, SOURCE_OF } from '@test-anything/contracts'

import { describe } from './locator.ts'
import { NO_MODEL } from './report.ts'
import type { MergedBug, Report } from './report.ts'

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(0)} s`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** An ISO time as a person reads it, `10 Dec 2026, 21:04 UTC`; anything else as it is. */
export function humanTime(iso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso)
  if (parts === null) return iso
  const [, year, month, day, hour, minute] = parts
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? month} ${year}, ${hour}:${minute} UTC`
}

const STYLE = `
body{font:15px/1.5 system-ui,sans-serif;margin:0;background:#111316;color:#e8e8ea}
main{max-width:1100px;margin:0 auto;padding:24px}
h1{font-size:22px;margin:0 0 4px} h2{font-size:17px;margin:28px 0 10px}
.muted{color:#9a9ca3} table{border-collapse:collapse;width:100%}
td,th{border-bottom:1px solid #2a2d33;padding:6px 8px;text-align:left;vertical-align:top}
.tiles{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
.tile{border:1px solid #2a2d33;border-radius:8px;padding:8px 14px;background:#181a1e;min-width:88px}
.tile b{display:block;font-size:22px;line-height:1.2}
.gap{width:12px}
.bug{border:1px solid #2a2d33;border-radius:8px;padding:14px;margin:14px 0;background:#181a1e}
.sev,.src{display:inline-block;border-radius:4px;padding:0 6px;font-size:12px;margin-right:6px}
.critical{background:#7a1f1f}.major{background:#7a4a12}.minor{background:#2b4a7a}.cosmetic{background:#3a3d44}
.src{border:1px solid #3a3d44;color:#c9cbd1}
code,pre{background:#0b0c0e;border-radius:6px;font-size:12px}
code{padding:2px 6px} pre{white-space:pre-wrap;padding:8px}
img,video{max-width:100%;border:1px solid #2a2d33;border-radius:6px;margin-top:8px}
details summary{cursor:pointer;color:#9a9ca3}`

const isDetected = (bug: Bug): boolean => SOURCE_OF[bug.kind] === 'detected'

function runRow(run: PersonaRun): string {
  const detected = run.bugs.filter(isDetected).length
  const cells = [
    run.persona,
    run.model,
    String(run.turns),
    seconds(run.durationMs),
    `$${run.costUsd.toFixed(2)}`,
    String(run.bugs.length - detected),
    String(detected),
    run.finished ? 'yes' : 'no',
    run.flow ?? '',
  ]
  return `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
}

function evidence(bug: Bug, assets: ReadonlyMap<string, string>): string {
  const parts: string[] = []
  const shot =
    bug.evidence.screenshot === undefined ? undefined : assets.get(bug.evidence.screenshot)
  const clip = bug.evidence.clip === undefined ? undefined : assets.get(bug.evidence.clip)
  if (clip !== undefined) parts.push(`<video controls muted src="${clip}"></video>`)
  if (shot !== undefined)
    parts.push(`<details><summary>Screenshot</summary><img alt="" src="${shot}"></details>`)
  const logs = [
    ...bug.evidence.console.map((l) => `console: ${l}`),
    ...bug.evidence.network.map((l) => `network: ${l}`),
  ]
  if (logs.length > 0) parts.push(`<pre>${escapeHtml(logs.join('\n'))}</pre>`)
  return parts.join('\n')
}

function where(bug: Bug): string {
  const element = bug.place.locator === undefined ? '' : ` · ${describe(bug.place.locator)}`
  return `${bug.place.page}${element}`
}

/** The personas that ran, and the passes with no model after them. */
function testers(report: Report): string {
  const personas = report.runs.filter((run) => run.model !== NO_MODEL).length
  const passes = report.runs.filter((run) => run.model === NO_MODEL).map((run) => run.persona)
  return `${personas} personas${passes.length === 0 ? '' : ` + ${passes.join(', ')}`}`
}

function bugCard(item: MergedBug, assets: ReadonlyMap<string, string>): string {
  const { bug } = item
  const detected = isDetected(bug)
  const steps = bug.reproduce.map((step) => `<li>${escapeHtml(step)}</li>`).join('')
  const who = detected ? 'seen in' : 'found by'
  const source = detected
    ? `detected · ${bug.kind}`
    : `reported by persona${item.alsoDetected ? ' · also detected' : ''}`
  return `<section class="bug">
<div><span class="sev ${bug.severity}">${bug.severity}</span><span class="src">${source}</span><strong>${escapeHtml(bug.title)}</strong></div>
<div class="muted">${who} ${escapeHtml(item.foundBy.join(', '))} · after step ${bug.evidence.atStep} · ${seconds(bug.evidence.atMs)} into the run · ${escapeHtml(where(bug))}</div>
${detected ? '' : `<p><b>Expected:</b> ${escapeHtml(bug.expected)}<br><b>Actual:</b> ${escapeHtml(bug.actual)}</p>`}
${steps === '' ? '' : `<ol>${steps}</ol>`}
${evidence(bug, assets)}
</section>`
}

const tile = (count: number, label: string): string =>
  `<div class="tile"><b>${count}</b><span class="muted">${label}</span></div>`

function tiles(report: Report): string {
  const { bySeverity, bySource } = report.totals
  return `<div class="tiles">${SEVERITIES.map((severity) => tile(bySeverity[severity], severity)).join('')}<div class="gap"></div>${tile(bySource.persona, 'reported by personas')}${tile(bySource.detected, 'detected')}</div>`
}

function section(
  title: string,
  items: readonly MergedBug[],
  assets: ReadonlyMap<string, string>,
): string {
  const body = items.map((item) => bugCard(item, assets)).join('\n')
  return `<h2>${title} (${items.length})</h2>\n${body || '<p class="muted">None.</p>'}`
}

/** The whole report page. */
export function renderHtml(report: Report, assets: ReadonlyMap<string, string>): string {
  const { totals } = report
  const head = [
    'Persona',
    'Model',
    'Turns',
    'Time',
    'Cost',
    'Reported',
    'Detected',
    'Finished',
    'Flow',
  ]
  const replay =
    report.replay === undefined
      ? ''
      : `<p>Replay the recorded flows, no model: <code>${escapeHtml(report.replay)}</code></p>`
  const reported = report.bugs.filter((item) => !isDetected(item.bug))
  const detected = report.bugs.filter((item) => isDetected(item.bug))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>test-anything: ${escapeHtml(report.target)}</title><style>${STYLE}</style></head>
<body><main>
<h1>test-anything report</h1>
<div class="muted">${escapeHtml(report.target)} · ${escapeHtml(humanTime(report.startedAt))}</div>
${tiles(report)}
<p>${totals.bugs} distinct findings from ${totals.reports} reports · ${testers(report)} · ${totals.turns} turns · ${seconds(totals.wallMs)} wall · $${totals.costUsd.toFixed(2)}</p>
${replay}
${section('Reported by personas', reported, assets)}
${section('Detected', detected, assets)}
<h2>Personas</h2>
<table><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr>${report.runs.map(runRow).join('')}</table>
</main></body></html>`
}
