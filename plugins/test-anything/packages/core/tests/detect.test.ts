/**
 * The detectors' rules: unnamed controls found in a tree and placed by their container, detected
 * findings kept once by kind and subject, and reported ones merged by the element they point at.
 */
import { expect, test } from 'bun:test'

import type { Bug, PersonaRun } from '@test-anything/contracts'
import { detectedBug, detectionKey, mergeBugs, unnamedControls } from '@test-anything/core'

const TREE = [
  '- main:',
  '  - form "Newsletter" [ref=e1]:',
  '    - textbox [ref=e2]',
  '    - button "Subscribe" [ref=e3]',
  '  - region "Footer":',
  '    - generic:',
  '      - link [ref=e4]',
  '  - button [ref=e5]',
].join('\n')

test('controls with no name are found and placed by their nearest named container', () => {
  expect(unnamedControls(TREE)).toEqual([
    { role: 'textbox', within: { role: 'form', name: 'Newsletter' } },
    { role: 'link', within: { role: 'region', name: 'Footer' } },
    { role: 'button' },
  ])
})

const at = (subject: string): string => detectionKey({ kind: 'console-error', subject, page: '/' })

test('a detected finding is the same one when only volatile parts differ', () => {
  expect(at('no card 0b7c8a5e-1c2d-4e3f-8a9b-0c1d2e3f4a5b')).toBe(
    at('no card 9f8e7d6c-5b4a-4321-8fed-cba987654321'),
  )
  expect(at('a')).not.toBe(detectionKey({ kind: 'failed-request', subject: 'a', page: '/' }))
})

const reported = (persona: string, title: string, name?: string): Bug => ({
  id: `${persona}-1`,
  persona,
  kind: 'reported',
  place: { page: '/', ...(name === undefined ? {} : { locator: { role: 'button', name } }) },
  title,
  severity: 'major',
  expected: 'e',
  actual: 'a',
  reproduce: [],
  evidence: { console: [], network: [], atStep: 1, atMs: 1 },
})

const runOf = (persona: string, bugs: Bug[]): PersonaRun => ({
  persona,
  model: 'm',
  turns: 1,
  durationMs: 1,
  costUsd: 0,
  finished: true,
  summary: '',
  bugs,
})

const evidence = { console: [], network: [], atStep: 2, atMs: 10 }

test('findings merge by element and kind, not by wording alone', () => {
  const merged = mergeBugs([
    runOf('a', [
      reported('a', 'Apply coupon does nothing', 'Apply'),
      reported('a', 'Checkout crashes on an empty cart', 'Checkout'),
    ]),
    runOf('b', [
      reported('b', 'Coupon button has no effect at all', 'Apply'),
      reported('b', 'Checkout accepts an email with no @', 'Pay'),
      detectedBug(
        { kind: 'broken-link', subject: '404 GET /shipping', page: '/' },
        {
          persona: 'b',
          n: 1,
          evidence,
        },
      ),
    ]),
    runOf('c', [
      detectedBug(
        { kind: 'broken-link', subject: '404 GET /shipping', page: '/cart' },
        {
          persona: 'c',
          n: 1,
          evidence,
        },
      ),
    ]),
  ])
  expect(merged.map((item) => [item.bug.kind, item.foundBy])).toEqual([
    ['reported', ['a', 'b']],
    ['reported', ['a']],
    ['reported', ['b']],
    ['broken-link', ['b', 'c']],
  ])
})

test('a report joins a group through any member, not only the first', () => {
  const merged = mergeBugs([
    runOf('a', [reported('a', 'Cart total not updated after quantity change')]),
    runOf('b', [reported('b', 'Cart total not updated after quantity change', 'Total')]),
    runOf('c', [reported('c', "Cart total doesn't update when quantity changes", 'Total')]),
  ])
  expect(merged.map((item) => item.foundBy)).toEqual([['a', 'b', 'c']])
})

const found = (kind: 'broken-link' | 'unnamed-control', subject: string, role: string): Bug =>
  detectedBug({ kind, subject, page: '/', locator: { role } }, { persona: 'a', n: 1, evidence })

test("a persona's report of what a detector found joins it, and leads the group", () => {
  const field: Bug = {
    ...reported('b', 'Newsletter email field has no accessible label'),
    place: { page: '/', locator: { role: 'textbox' } },
  }
  const merged = mergeBugs([
    runOf('a', [
      found('broken-link', '404 GET /shipping.html', 'link'),
      found('unnamed-control', 'textbox with no name', 'textbox'),
    ]),
    runOf('b', [
      { ...reported('b', 'Shipping info link leads to 404'), place: { page: '/shipping.html' } },
      field,
      reported('b', 'Archive page requests a missing file (404)'),
      reported('b', 'Checkout accepts an email with no @'),
    ]),
  ])
  expect(merged.map((item) => [item.bug.title, item.foundBy, item.alsoDetected])).toEqual([
    ['Shipping info link leads to 404', ['a', 'b'], true],
    ['Newsletter email field has no accessible label', ['a', 'b'], true],
    ['Archive page requests a missing file (404)', ['b'], false],
    ['Checkout accepts an email with no @', ['b'], false],
  ])
})

const on = (persona: string, title: string, page: string): Bug => ({
  ...reported(persona, title),
  place: { page },
})

test('two wordings on the same page merge at a third of their words, on two pages at half', () => {
  const merged = mergeBugs([
    runOf('a', [
      on('a', 'Cart total ignores quantity', '/cart'),
      on('a', 'Checkout accepts email without @ symbol', '/checkout'),
    ]),
    runOf('b', [
      on('b', 'Cart total not updated after changing quantity', '/cart'),
      on('b', 'Checkout accepts invalid email address', '/pay'),
    ]),
  ])
  expect(merged.map((item) => item.foundBy)).toEqual([['a', 'b'], ['a'], ['b']])
})
