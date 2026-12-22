/**
 * Writes a run's report: `report.json` (the model, every session) and `report.html`, one offline
 * file with each bug's screenshot and clip embedded.
 */
import { existsSync } from 'node:fs'
import { extname, join } from 'node:path'

import type { PersonaRun } from '@test-anything/contracts'
import type { ReportHead } from '@test-anything/core'
import type { MergeBars } from '@test-anything/core'
import { buildReport, renderHtml } from '@test-anything/core'
import { readBase64, writeText } from './sys.ts'

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

/** Each bug's files as data URLs, keyed `persona/file` as the scoped report names them. */
async function assets(
  out: string,
  runs: readonly PersonaRun[],
  sheets: readonly string[],
): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  for (const sheet of sheets) {
    const path = join(out, sheet)
    if (existsSync(path)) found.set(sheet, `data:image/png;base64,${await readBase64(path)}`)
  }
  for (const run of runs) {
    for (const bug of run.bugs) {
      for (const file of [bug.evidence.screenshot, bug.evidence.clip]) {
        if (file === undefined) continue
        const path = join(out, run.persona, file)
        if (!existsSync(path)) continue
        const data = await readBase64(path)
        found.set(
          `${run.persona}/${file}`,
          `data:${TYPES[extname(path)] ?? 'application/octet-stream'};base64,${data}`,
        )
      }
    }
  }
  return found
}

const prefix = (persona: string, file: string | undefined): string | undefined =>
  file === undefined ? undefined : `${persona}/${file}`

/** Bug files are named per persona; the page keys them by persona so two `bug-1.png` stay apart. */
function scoped(runs: readonly PersonaRun[]): PersonaRun[] {
  return runs.map((run) => ({
    ...run,
    bugs: run.bugs.map((bug) => {
      const screenshot = prefix(run.persona, bug.evidence.screenshot)
      const clip = prefix(run.persona, bug.evidence.clip)
      const { screenshot: _s, clip: _c, ...rest } = bug.evidence
      return {
        ...bug,
        evidence: { ...rest, ...(screenshot ? { screenshot } : {}), ...(clip ? { clip } : {}) },
      }
    }),
  }))
}

export async function writeReport(
  out: string,
  head: ReportHead,
  runs: readonly PersonaRun[],
  bars?: MergeBars,
): Promise<string> {
  const report = buildReport(head, scoped(runs), bars)
  await writeText(join(out, 'report.json'), JSON.stringify(report, null, 2))
  const page = join(out, 'report.html')
  await writeText(page, renderHtml(report, await assets(out, runs, head.sheets ?? [])))
  return page
}
