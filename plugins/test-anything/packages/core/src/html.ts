/**
 * The report as one HTML file that works offline: styles inline, screenshots and clips embedded
 * as data URLs the caller supplies (`assets`: a file path in the run folder to its data URL). The
 * top says what was found and how bad (by severity), the findings follow, worst first, each with
 * what was expected, what happened, the steps and the evidence; the sessions close the page.
 */
import type { Bug, PersonaRun, Severity } from '@test-anything/contracts'
import { SEVERITIES, SOURCE_OF } from '@test-anything/contracts'

import { describe } from './locator.ts'
import type { MergedBug, Report } from './report.ts'
import { STYLE } from './style.ts'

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

/** A duration as a person says it: `8 s`, `1 min 47 s`. */
function duration(ms: number): string {
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total} s`
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** An ISO time as a person reads it, `10 Dec 2026, 21:04 UTC`; anything else as it is. */
export function humanTime(iso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso)
  if (parts === null) return iso
  const [, year, month, day, hour, minute] = parts
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? month} ${year}, ${hour}:${minute} UTC`
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const isDetected = (bug: Bug): boolean => SOURCE_OF[bug.kind] === 'detected'
const SEVERITY_NAME: Record<Severity, string> = {
  critical: 'Critical',
  major: 'Major',
  minor: 'Minor',
  cosmetic: 'Cosmetic',
}

function where(bug: Bug): string {
  const element = bug.place.locator === undefined ? '' : ` · ${describe(bug.place.locator)}`
  return `${bug.place.page}${element}`
}

function evidence(bug: Bug, assets: ReadonlyMap<string, string>): string {
  const shot =
    bug.evidence.screenshot === undefined ? undefined : assets.get(bug.evidence.screenshot)
  const clip = bug.evidence.clip === undefined ? undefined : assets.get(bug.evidence.clip)
  // One picture per bug: the clip, which opens on the screen as it was found, or that screen alone.
  const media =
    clip !== undefined
      ? `<figure><video controls muted preload="none"${shot === undefined ? '' : ` poster="${shot}"`} src="${clip}"></video><figcaption>The screen when it was found; play for the steps before it</figcaption></figure>`
      : shot !== undefined
        ? `<figure><a href="${shot}" target="_blank" rel="noopener"><img alt="The screen when it was found" src="${shot}"></a><figcaption>The screen when it was found</figcaption></figure>`
        : ''
  const logs = [
    ...bug.evidence.console.map((line) => `console  ${line}`),
    ...bug.evidence.network.map((line) => `network  ${line}`),
  ]
  return [
    media === '' ? '' : `<div class="media">${media}</div>`,
    logs.length === 0 ? '' : `<pre class="log">${escapeHtml(logs.join('\n'))}</pre>`,
  ].join('')
}

function finding(item: MergedBug, assets: ReadonlyMap<string, string>): string {
  const { bug } = item
  const detected = isDetected(bug)
  const source = detected
    ? `Detected: ${bug.kind}`
    : `Reported${item.alsoDetected ? ', also detected' : ''}`
  const steps = bug.reproduce.map((step) => `<li>${escapeHtml(step)}</li>`).join('')
  const facts = detected
    ? ''
    : `<dl class="facts"><dt>Expected</dt><dd>${escapeHtml(bug.expected)}</dd><dt>Actual</dt><dd>${escapeHtml(bug.actual)}</dd></dl>`
  return `<article class="finding">
<h3>${escapeHtml(bug.title)}</h3>
<p class="meta"><span class="sev ${bug.severity}">${SEVERITY_NAME[bug.severity]}</span><span>${source}</span><span>${escapeHtml(where(bug))}</span><span>${detected ? 'Seen in' : 'Found by'} ${escapeHtml(item.foundBy.join(', '))}, step ${bug.evidence.atStep}</span></p>
${facts}
${steps === '' ? '' : `<ol class="steps">${steps}</ol>`}
${evidence(bug, assets)}
</article>`
}

function group(
  title: string,
  items: readonly MergedBug[],
  assets: ReadonlyMap<string, string>,
): string {
  if (items.length === 0) return ''
  return `<section><h2>${title} <span class="count">${items.length}</span></h2>
${items.map((item) => finding(item, assets)).join('\n')}</section>`
}

function counts(report: Report): string {
  const { bySeverity } = report.totals
  return `<dl class="counts">${SEVERITIES.map(
    (severity) =>
      `<div class="${bySeverity[severity] > 0 ? severity : 'none'}"><dt>${SEVERITY_NAME[severity]}</dt><dd>${bySeverity[severity]}</dd></div>`,
  ).join('')}</dl>`
}

function sessionRow(run: PersonaRun): string {
  const detected = run.bugs.filter(isDetected).length
  const cells = [
    `<td>${escapeHtml(run.persona)}</td>`,
    `<td class="num">${duration(run.durationMs)}</td>`,
    `<td class="num">${run.bugs.length - detected}</td>`,
    `<td class="num">${detected}</td>`,
    `<td>${run.finished ? 'Yes' : 'Stopped'}</td>`,
    `<td class="path">${escapeHtml(run.flow ?? '')}</td>`,
  ]
  return `<tr>${cells.join('')}</tr>`
}

function sessions(report: Report): string {
  const tests =
    report.tests === undefined
      ? ''
      : `<p class="note">The recorded flows are in <code>${escapeHtml(report.tests)}</code>. The <code>replay</code> tool walks them again with no model.</p>`
  return `<section><h2>Sessions <span class="count">${report.runs.length}</span></h2>
<div class="table"><table><thead><tr><th>Session</th><th class="num">Time</th><th class="num">Reported</th><th class="num">Detected</th><th>Finished</th><th>Flow</th></tr></thead>
<tbody>${report.runs.map(sessionRow).join('')}</tbody></table></div>${tests}</section>`
}

/** The device matrix's contact sheets, each a picture of every screen on every device. */
function sheets(report: Report, assets: ReadonlyMap<string, string>): string {
  const pictures = (report.sheets ?? []).flatMap((file) => {
    const data = assets.get(file)
    return data === undefined
      ? []
      : [
          `<figure class="sheet"><a href="${data}" target="_blank" rel="noopener"><img alt="Contact sheet: ${escapeHtml(file)}" src="${data}"></a><figcaption>${escapeHtml(file)}</figcaption></figure>`,
        ]
  })
  return pictures.length === 0
    ? ''
    : `<section><h2>Contact sheets</h2>${pictures.join('')}</section>`
}

/** The worst first, then the order they were found in. */
const bySeverity = (a: MergedBug, b: MergedBug): number =>
  SEVERITIES.indexOf(a.bug.severity) - SEVERITIES.indexOf(b.bug.severity)

/** The whole report page. */
export function renderHtml(report: Report, assets: ReadonlyMap<string, string>): string {
  const { totals } = report
  const reported = report.bugs.filter((item) => !isDetected(item.bug)).toSorted(bySeverity)
  const detected = report.bugs.filter((item) => isDetected(item.bug)).toSorted(bySeverity)
  const summary =
    totals.bugs === 0
      ? `Nothing found in ${plural(report.runs.length, 'session')}, ${duration(totals.durationMs)}.`
      : `${plural(totals.bugs, 'finding')} in ${plural(report.runs.length, 'session')}, ${duration(totals.durationMs)}.`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Test report: ${escapeHtml(report.target)}</title><style>${STYLE}</style></head>
<body><main>
<header>
<h1>Test report</h1>
<p class="target"><a href="${escapeHtml(report.target)}">${escapeHtml(report.target)}</a> · ${escapeHtml(humanTime(report.startedAt))}</p>
<p class="summary">${summary}</p>
${counts(report)}
</header>
${sheets(report, assets)}
${group('Reported', reported, assets)}
${group('Detected with no model', detected, assets)}
${sessions(report)}
</main></body></html>`
}
