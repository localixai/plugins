/**
 * The core's rules on examples: snapshot lines and lineage, locator candidates and their wording,
 * checkpoint differences, bug merging, the HTML escaping, and the persona prompt.
 */
import { expect, test } from 'bun:test'

import type { Bug, PersonaRun } from '@test-anything/contracts'

import { compareAria, compareCheckpoint, compareConsole, maskVolatile } from '../src/checkpoint.ts'
import { escapeHtml, humanTime, renderHtml } from '../src/html.ts'
import { candidates, describe, isWeak, withPosition } from '../src/locator.ts'
import { PERSONAS, findPersona, personaPrompt } from '../src/personas.ts'
import { buildReport, mergeBugs, similarity } from '../src/report.ts'
import { lineage, normalizeSnapshot, parseLine, parseTree } from '../src/snapshot.ts'

const TREE = `- generic [active] [ref=e1]:
  - main [ref=e8]:
    - article [ref=e14]:
      - heading "Coffee mug" [level=3] [ref=e15]
      - button "Add to cart" [ref=e17] [cursor=pointer]
    - textbox [ref=e37]
  - paragraph [ref=e9]: Free shipping`

test('a line gives its role, name and ref; text lines give nothing', () => {
  expect(parseLine('    - button "Say \\"hi\\"" [ref=e3]')).toEqual({
    role: 'button',
    name: 'Say "hi"',
    ref: 'e3',
    depth: 4,
  })
  expect(parseLine('  - textbox [ref=e37]')).toEqual({ role: 'textbox', ref: 'e37', depth: 2 })
  expect(parseLine('      - /url: "#/"')).toBeUndefined()
  expect(parseTree(TREE)).toHaveLength(7)
})

test('lineage walks up by indentation, nearest first', () => {
  const found = lineage(TREE, 'e17')
  expect(found?.node.name).toBe('Add to cart')
  expect(found?.ancestors.map((node) => node.ref)).toEqual(['e14', 'e8', 'e1'])
  expect(lineage(TREE, 'e99')).toBeUndefined()
})

test('normalizing drops refs, cursor hints and focus', () => {
  expect(normalizeSnapshot('- button "A" [active] [ref=e2] [cursor=pointer]  \n\n- b')).toBe(
    '- button "A"\n- b',
  )
})

test('candidates: own role and name first, then each named container, plain roles skipped', () => {
  const list = candidates({
    role: 'button',
    name: 'Add to cart',
    containers: [
      { role: 'generic', name: 'x' },
      { role: 'article', name: 'Coffee mug' },
    ],
  })
  expect(list.map(describe)).toEqual([
    'button "Add to cart"',
    'button "Add to cart" in article "Coffee mug"',
  ])
  expect(isWeak(list[1] ?? { role: 'x' })).toBe(false)
  expect(isWeak({ role: 'textbox' })).toBe(true)
  expect(describe(withPosition({ role: 'textbox' }, 2))).toBe('textbox (match #3)')
})

test('a tree difference names the first differing line with context', () => {
  const result = compareAria('- a\n- b\n- c\n- d', '- a\n- b\n- c\n- e')
  expect(result.ok).toBe(false)
  expect(result.ok ? '' : result.message).toContain('  - - d\n  + - e')
  expect(compareAria('- a [ref=e1]', '- a [ref=e9]').ok).toBe(true)
})

test('console errors that appear or vanish both count; the address is checked first', () => {
  expect(compareConsole(['x'], ['x']).ok).toBe(true)
  const gone = compareConsole(['x'], [])
  expect(gone.ok ? '' : gone.message).toContain('no longer seen: x')
  const moved = compareCheckpoint(
    { url: '/a', aria: '', console: [] },
    { url: '/b', aria: '', console: ['e'] },
  )
  expect(moved.ok ? '' : moved.message).toContain('address differs')
})

const bug = (persona: string, title: string): Bug => ({
  id: `${persona}-1`,
  persona,
  kind: 'reported',
  place: { page: '/' },
  title,
  severity: 'major',
  expected: 'e',
  actual: 'a',
  reproduce: ['open <the app>'],
  evidence: { console: [], network: [], atStep: 1, atMs: 1000 },
})

const runOf = (persona: string, bugs: Bug[]): PersonaRun => ({
  persona,
  model: 'm',
  turns: 3,
  durationMs: 5000,
  costUsd: 0.1,
  finished: true,
  summary: '',
  bugs,
})

test('the same defect from two personas is one bug found by both', () => {
  expect(
    similarity('Cart total ignores quantity', 'Cart total wrong, ignores quantity'),
  ).toBeGreaterThan(0.5)
  const merged = mergeBugs([
    runOf('a', [bug('a', 'Cart total ignores quantity')]),
    runOf('b', [
      bug('b', 'Cart total wrong, ignores quantity'),
      bug('b', 'Dead link to shipping info'),
    ]),
  ])
  expect(merged.map((item) => item.foundBy)).toEqual([['a', 'b'], ['b']])
})

test('the report page escapes what testers wrote', () => {
  expect(escapeHtml('<b>"x"</b>')).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;')
  const report = buildReport({ target: 'http://x/', startedAt: '2026-12-10T21:04:05.000Z' }, [
    runOf('a', [bug('a', '<script>')]),
  ])
  expect(report.totals).toEqual({
    bugs: 1,
    reports: 1,
    turns: 3,
    costUsd: 0.1,
    wallMs: 5000,
    bySeverity: { critical: 0, major: 1, minor: 0, cosmetic: 0 },
    bySource: { persona: 1, detected: 0 },
  })
  const page = renderHtml(report, new Map())
  expect(humanTime(report.startedAt)).toBe('10 Dec 2026, 21:04 UTC')
  expect(humanTime('now')).toBe('now')
  expect(page).toContain('10 Dec 2026, 21:04 UTC')
  expect(page).toContain('&lt;script&gt;')
  expect(page).not.toContain('<script>')
})

test('every persona has a brief, and the prompt carries it with the rules', () => {
  expect(findPersona('phone')?.viewport).toEqual({ width: 390, height: 844 })
  expect(findPersona('nobody')).toBeUndefined()
  for (const persona of Object.values(PERSONAS)) {
    const prompt = personaPrompt(persona, 'http://x/', 30)
    expect(prompt).toContain(persona.brief)
    expect(prompt).toContain('report_bug')
    expect(prompt).toContain('about 30 tool calls')
  }
})

test('identifiers and timestamps an app makes anew are masked; other changes are not', () => {
  expect(
    maskVolatile('/decks/01a25d67-6da5-7a48-bc90-1ebada1086a5 at 2026-12-10T00:41:07.123Z'),
  ).toBe('/decks/<id> at <time>')
  const a = {
    url: '/decks/01a25d67-6da5-7a48-bc90-1ebada1086a5',
    aria: '- link "Deck"',
    console: [],
  }
  const b = {
    url: '/decks/01a25d68-4cc0-76e5-93ae-f605bcd42d48',
    aria: '- link "Deck"',
    console: [],
  }
  expect(compareCheckpoint(a, b).ok).toBe(true)
  expect(compareCheckpoint(a, { ...b, aria: '- link "Deck 2"' }).ok).toBe(false)
})
