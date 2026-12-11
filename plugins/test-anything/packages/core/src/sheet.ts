/**
 * The contact sheet's page, with no I/O: every screen of a device matrix as a thumbnail, grouped by
 * screen, each labelled `screen · device · size · scheme · lane` and outlined when a detector found
 * something there. The caller renders the page to a picture; images are named relative to the page.
 */
import { escapeHtml } from './html.ts'

export interface SheetCell {
  readonly screen: string
  readonly device: string
  /** The screen in CSS pixels, as `390×844`. */
  readonly size: string
  readonly scheme: string
  /** Where it ran: `chrome`, `safari-ios`, `edge-windows`. */
  readonly lane: string
  /** The picture, relative to the sheet's page. */
  readonly file: string
  /** How many findings this cell was the first to show. */
  readonly findings: number
}

export interface Sheet {
  readonly title: string
  readonly cells: readonly SheetCell[]
  /** Lanes that could not run, each with its reason: a sheet says what it leaves out. */
  readonly skipped: readonly { lane: string; reason: string }[]
  /** How high every thumbnail is drawn, in pixels. */
  readonly thumbHeight: number
}

const STYLE = `*{box-sizing:border-box}body{margin:0;padding:24px;background:#0b0b0c;color:#e8e8ea;font:13px/1.4 ui-sans-serif,system-ui,sans-serif}
h1{font-size:18px;margin:0 0 4px}h2{font-size:15px;margin:28px 0 10px;color:#fff}.sub{color:#8d8d94;margin:0 0 8px}
.row{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
figure{margin:0;border:1px solid #2a2a2e;border-radius:8px;padding:8px;background:#141416}
figure.bad{border-color:#e5484d}figcaption{font:600 11px/1.3 ui-monospace,monospace;color:#b8b8be;margin-bottom:6px;white-space:nowrap}
figcaption b{color:#e5484d;margin-left:6px}img{display:block;width:auto;border-radius:4px;background:#000}
.skipped{margin-top:28px;color:#8d8d94}.skipped li{margin:2px 0}`

function cell(item: SheetCell, height: number): string {
  const label = [item.screen, item.device, item.size, item.scheme, item.lane].join(' · ')
  const badge = item.findings > 0 ? `<b>${item.findings} found</b>` : ''
  return `<figure class="${item.findings > 0 ? 'bad' : ''}"><figcaption>${escapeHtml(label)}${badge}</figcaption><img style="height:${height}px" alt="${escapeHtml(label)}" src="${escapeHtml(item.file)}"></figure>`
}

/** The screens in the order they first appear, each with its cells in the order given. */
function byScreen(cells: readonly SheetCell[]): Map<string, SheetCell[]> {
  const screens = new Map<string, SheetCell[]>()
  for (const item of cells) screens.set(item.screen, [...(screens.get(item.screen) ?? []), item])
  return screens
}

export function renderSheet(sheet: Sheet): string {
  const sections = [...byScreen(sheet.cells)].map(
    ([screen, cells]) =>
      `<h2>${escapeHtml(screen)}</h2><div class="row">${cells.map((item) => cell(item, sheet.thumbHeight)).join('')}</div>`,
  )
  const flagged = sheet.cells.filter((item) => item.findings > 0).length
  const skipped =
    sheet.skipped.length === 0
      ? ''
      : `<ul class="skipped">${sheet.skipped.map((item) => `<li>${escapeHtml(item.lane)}: ${escapeHtml(item.reason)}</li>`).join('')}</ul>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(sheet.title)}</title><style>${STYLE}</style></head>
<body><h1>${escapeHtml(sheet.title)}</h1><p class="sub">${sheet.cells.length} screens, ${flagged} with findings (outlined)</p>${sections.join('')}${skipped}</body></html>`
}
