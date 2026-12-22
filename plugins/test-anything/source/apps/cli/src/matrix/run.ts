/**
 * The device matrix: every screen of an app on every device, colour scheme and lane asked for,
 * gathered into one contact sheet, with the geometry findings in the run's report. The lanes that
 * cannot run on this machine are named with their reason, never silently dropped.
 */
import { basename, join } from 'node:path'

import type { ColorScheme, LaneName } from '@test-anything/contracts'
import type { Sheet } from '@test-anything/core'
import { CORE_DEVICES, mergeBugs, resolveDevices } from '@test-anything/core'

import type { DetectorOptions } from '../driver.ts'
import type { RunFolder } from '../run-folder.ts'
import { writeText } from '../sys.ts'
import type { Job, Screen, Shot } from './lane.ts'
import { LANE_TABLE } from './lanes.ts'
import { writeSheet } from './sheet-file.ts'

/** What a matrix is asked: the app, its screens and the spread of devices. Every part has a default. */
export interface MatrixSpec {
  readonly address: string
  /** Paths or addresses of the app's screens; the start page when absent. */
  readonly screens?: readonly {
    name?: string | undefined
    path: string
    wait_for?: string | undefined
    click?: readonly { name: string; role?: string | undefined }[] | undefined
  }[]
  /** A recorded flow (file) or a folder of them: each of its screens is walked on every device. */
  readonly flows?: readonly string[]
  /** Presets, groups, or WIDTHxHEIGHT; `core` (one of each kind of screen) when absent. */
  readonly devices?: readonly string[]
  /** The colour schemes to look at; the app's own default when absent. */
  readonly schemes?: readonly ColorScheme[]
  readonly lanes?: readonly LaneName[]
  readonly full?: boolean
  /**
   * Fix the clock and randomness so the device flows replay exactly; false when absent, since a
   * page that depends on time then shows only part of what real users see.
   */
  readonly deterministic?: boolean
  /** How old a page must be before it is pictured, ms; 3000 when absent. */
  readonly settle?: number
  /** How high each thumbnail is drawn on the sheet, in pixels; 520 when absent. */
  readonly thumb?: number
  readonly detectors?: DetectorOptions
  /** The DevTools endpoint of a browser on a Windows machine, for the `edge-windows` lane. */
  readonly endpoint?: string
  /** The Android twin for the `android` lane; the first Android twin when absent. */
  readonly twin?: string
}

export interface MatrixResult {
  readonly sheet: Awaited<ReturnType<typeof writeSheet>>
  readonly shots: readonly Shot[]
  readonly skipped: readonly { lane: LaneName; reason: string }[]
  /** Where the spec was kept, so the same matrix runs again with no model. */
  readonly spec: string
}

function screensOf(spec: MatrixSpec): Screen[] {
  const given = spec.screens ?? [{ path: '/' }]
  return given.map((item) => {
    const url = new URL(item.path, spec.address).href
    const name = item.name ?? (new URL(url).pathname.replace(/^\/|\/$/g, '') || 'home')
    return {
      name,
      url,
      ...(item.wait_for === undefined ? {} : { waitFor: item.wait_for }),
      ...(item.click === undefined ? {} : { click: item.click }),
    }
  })
}

/** The cell label's `scheme` when the app's own default was used. */
const DEFAULT_SCHEME: ColorScheme = 'no-preference'

export async function runMatrix(spec: MatrixSpec, run: RunFolder): Promise<MatrixResult> {
  const devices = resolveDevices(spec.devices ?? CORE_DEVICES)
  if (!devices.ok) throw new Error(devices.error)
  const job: Job = {
    base: spec.address,
    screens: screensOf(spec),
    flows: spec.flows ?? [],
    devices: devices.value,
    schemes: spec.schemes ?? [DEFAULT_SCHEME],
    full: spec.full ?? false,
    settleMs: spec.settle ?? 3000,
    deterministic: spec.deterministic ?? false,
    detectors: spec.detectors ?? {},
    run,
    ...(spec.endpoint === undefined ? {} : { endpoint: spec.endpoint }),
    ...(spec.twin === undefined ? {} : { twin: spec.twin }),
  }
  const shots: Shot[] = []
  const skipped: { lane: LaneName; reason: string }[] = []
  // One lane at a time: each drives a browser or a simulator, and the laptop is not a farm.
  for (const name of spec.lanes ?? ['chrome']) {
    const lane = LANE_TABLE[name]
    const reason = await lane.unavailable(job)
    if (reason !== undefined) skipped.push({ lane: name, reason })
    else shots.push(...(await lane.run(job)))
  }
  const sheet: Sheet = {
    title: `${spec.address}: ${shots.length} screens on ${new Set(shots.map((s) => s.device)).size} devices`,
    cells: shots,
    skipped,
    thumbHeight: spec.thumb ?? 520,
  }
  const files = await writeSheet(run.dir, sheet)
  run.sheets.push('contact-sheet.png')
  const kept = join(run.tests, `matrix-${Date.now()}.matrix.json`)
  await writeText(kept, `${JSON.stringify(spec, null, 2)}\n`)
  await run.report()
  return { sheet: files, shots, skipped, spec: kept }
}

/** The devices a finding was seen on: the first three, then how many more. */
function devicesOf(names: readonly string[]): string {
  const devices = names.map((name) => name.replace(/^matrix-/, ''))
  const more = devices.length - 3
  return more > 0 ? `${devices.slice(0, 3).join(', ')} +${more} more` : devices.join(', ')
}

/** The result in a few lines for whoever asked: the sheet, what was skipped, the findings. */
export function describeResult(result: MatrixResult, run: RunFolder): string {
  const found = mergeBugs(run.sessions)
  const flagged = result.shots.filter((shot) => shot.findings > 0).length
  return [
    `contact sheet: ${run.dir}/contact-sheet.png (page: contact-sheet.html), ${result.shots.length} screens, ${flagged} outlined`,
    `report: ${run.dir}/report.html; the same matrix again: ${basename(result.spec)} in tests/`,
    ...(result.sheet.cut ? ['the picture was cut at 16000 px; the html page holds it all'] : []),
    ...result.skipped.map((item) => `skipped ${item.lane}: ${item.reason}`),
    found.length === 0 ? 'no geometry findings' : `${found.length} findings across devices:`,
    ...found
      .slice(0, 20)
      .map(({ bug, foundBy }) => `- [${bug.kind}] ${bug.title} (${devicesOf(foundBy)})`),
  ].join('\n')
}
