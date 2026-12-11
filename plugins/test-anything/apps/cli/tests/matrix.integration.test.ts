/**
 * The device matrix end to end with no model, on the layout-lab fixture whose faults are seeded
 * (`fixtures/layout-lab/SEEDED.md`): a phone and a laptop are pictured into one contact sheet, the
 * geometry faults are found on the phone and not on the laptop, a flow is left that replays on the
 * same device, and a lane that cannot run is named with its reason.
 */
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { PNG } from 'pngjs'

import { RunFolder } from '../src/run-folder.ts'
import { replay } from '../src/replay.ts'
import { runMatrix } from '../src/matrix/run.ts'
import type { MatrixResult } from '../src/matrix/run.ts'
import { launchChromium } from '../src/web/browser.ts'
import { readGeometry } from '../src/web/geometry.ts'
import { hasContent } from '../src/web/paint.ts'
import type { Shop } from './support/shop.ts'
import { startFixture } from './support/shop.ts'

let lab: Shop
let run: RunFolder
let result: MatrixResult

beforeAll(async () => {
  lab = await startFixture('layout-lab')
  run = new RunFolder(mkdtempSync(join(tmpdir(), 'ta-matrix-')))
  result = await runMatrix(
    {
      address: lab.url,
      screens: [
        { path: '/', name: 'home' },
        { path: '/index.html', name: 'index' },
      ],
      devices: ['iphone-17', 'laptop-1440'],
      lanes: ['chrome', 'edge-windows'],
    },
    run,
  )
}, 90_000)

afterAll(() => lab.stop())

const kinds = (persona: string): string[] =>
  (run.sessions.find((session) => session.persona === persona)?.bugs ?? []).map((bug) => bug.kind)

test('one contact sheet holds a labelled picture per screen and device', () => {
  expect(result.shots.map((shot) => `${shot.screen} ${shot.device} ${shot.size}`)).toEqual([
    'home iphone-17 402×874',
    'index iphone-17 402×874',
    'home laptop-1440 1440×900',
    'index laptop-1440 1440×900',
  ])
  expect(existsSync(result.sheet.png)).toBe(true)
  expect(readFileSync(result.sheet.html, 'utf8')).toContain(
    'home · iphone-17 · 402×874 · default · chrome',
  )
  expect(run.sheets).toEqual(['contact-sheet.png'])
  expect(readFileSync(join(run.dir, 'report.html'), 'utf8')).toContain('Contact sheets')
})

test('the seeded geometry faults are found on the phone', () => {
  const found = kinds('matrix-iphone-17')
  for (const kind of ['small-target', 'clipped-text', 'under-fixed-bar', 'safe-area'])
    expect(found).toContain(kind)
})

test('the laptop has none of the finger and notch faults', () => {
  const found = kinds('matrix-laptop-1440')
  expect(found).not.toContain('small-target')
  expect(found).not.toContain('safe-area')
})

test('a lane that cannot run is named with its reason, not dropped', () => {
  expect(result.skipped).toHaveLength(1)
  expect(result.skipped[0]?.lane).toBe('edge-windows')
  expect(result.skipped[0]?.reason).toContain('no endpoint')
})

test('each device leaves a flow (from two screens on) that replays on that device with no model', async () => {
  const flow = join(run.tests, 'matrix-iphone-17.flow.json')
  expect(JSON.parse(readFileSync(flow, 'utf8')).target.device.name).toBe('iphone-17')
  const [outcome] = await replay({
    files: [flow],
    update: false,
    screenshots: false,
    out: join(run.dir, 'replays'),
    timeoutMs: 5000,
  })
  expect(outcome?.passed).toBe(true)
}, 60_000)

test.each([false, true])(
  'a late-painting page is pictured after it paints, and one that never paints is a finding (clock fixed: %p)',
  async (deterministic) => {
    const later = new RunFolder(mkdtempSync(join(tmpdir(), 'ta-paint-')))
    const done = await runMatrix(
      {
        address: lab.url,
        screens: [
          { path: '/late.html', name: 'late' },
          { path: '/blank.html', name: 'blank' },
        ],
        devices: ['iphone-17'],
        deterministic,
      },
      later,
    )
    const picture = (name: string): PNG => {
      const shot = done.shots.find((item) => item.screen === name)
      return PNG.sync.read(readFileSync(join(later.dir, shot?.file ?? '')))
    }
    const late = picture('late')
    // The card sits at x 20-220, y 150-250 and fades in after 2 s: it is amber once painted.
    const scale = late.width / 402
    const centre = (Math.round(200 * scale) * late.width + Math.round(120 * scale)) * 4
    expect(late.data[centre]).toBeGreaterThan(200)
    expect(hasContent(late)).toBe(true)
    expect(hasContent(picture('blank'))).toBe(false)
    const bugs = later.sessions.flatMap((session) => session.bugs)
    expect(bugs.filter((bug) => bug.kind === 'blank-screen').map((bug) => bug.place.page)).toEqual([
      '/blank.html',
    ])
    expect(done.shots.find((item) => item.screen === 'blank')?.findings).toBeGreaterThan(0)
  },
  90_000,
)

test('a small control is judged by the area a finger hits, not by its box', async () => {
  const hit = new RunFolder(mkdtempSync(join(tmpdir(), 'ta-targets-')))
  await runMatrix(
    {
      address: lab.url,
      screens: [{ path: '/targets.html', name: 'targets' }],
      devices: ['iphone-17'],
    },
    hit,
  )
  const small = hit.sessions
    .flatMap((session) => session.bugs)
    .filter((bug) => bug.kind === 'small-target')
    .map((bug) => bug.subject ?? '')
  expect(small).toHaveLength(2)
  expect(small.some((subject) => subject.includes('Plain pill'))).toBe(true)
  expect(small.some((subject) => subject.includes('"×"'))).toBe(true)
}, 60_000)

test('a control no finger can reach, or a word inside a sentence, is not a small target', async () => {
  const hit = new RunFolder(mkdtempSync(join(tmpdir(), 'ta-hit-')))
  await runMatrix(
    { address: lab.url, screens: [{ path: '/hit.html', name: 'hit' }], devices: ['iphone-17'] },
    hit,
  )
  const small = hit.sessions
    .flatMap((session) => session.bugs)
    .filter((bug) => bug.kind === 'small-target')
    .map((bug) => bug.subject ?? '')
  expect(small).toHaveLength(1)
  expect(small[0]).toContain('Real small')
}, 60_000)

test('what no finger can reach is counted as hidden, apart from the findings', async () => {
  const browser = await launchChromium()
  try {
    const context = await browser.newContext({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
    })
    const page = await context.newPage()
    await page.goto(`${lab.url}hit.html`)
    const facts = await readGeometry(page)
    expect(facts?.hidden).toBe(4)
    expect(facts?.targets.map((target) => target.what)).toEqual(['button "Real small"'])
    // The strip is let through because it takes swipes; a plain overlay of the same size is not.
    await page.evaluate("document.querySelector('.edge').style.touchAction = 'auto'")
    const without = await readGeometry(page)
    expect(without?.targets.map((target) => target.what)).toContain('button "Edge pill"')
    // With no strip at all, points that fall off the screen are no miss either.
    await page.evaluate("document.querySelector('.edge').remove()")
    const bare = await readGeometry(page)
    expect(bare?.targets.map((target) => target.what)).toEqual(['button "Real small"'])
  } finally {
    await browser.close()
  }
}, 60_000)
