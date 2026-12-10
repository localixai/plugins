/**
 * The choices a person or an agent makes instead of our defaults: testers from presets, a file or
 * a brief; which detectors run and how patient they are; how alike reports must be to merge.
 */
import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { DEFAULT_BARS } from '@test-anything/core'

import { parseArgs } from '../src/args.ts'
import { castOf, detectorChoice, detectorFlags, mergeChoice } from '../src/choices.ts'

const args = (...argv: string[]) => parseArgs(argv)

test('with no flag the cast is the first-time preset, every detector and our bars', () => {
  expect(castOf(args()).map((one) => one.id)).toEqual(['first-time'])
  expect(detectorChoice(args())).toEqual({})
  expect(mergeChoice(args())).toEqual(DEFAULT_BARS)
})

test('presets, a persona file and a brief join one cast', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ta-choices-'))
  const file = join(dir, 'testers.json')
  writeFileSync(file, JSON.stringify([{ id: 'nurse', brief: 'Logs a night shift fast.' }]))
  try {
    const cast = castOf(args('--personas', 'first-time', '--persona-file', file, '--brief', 'Try'))
    expect(cast.map((one) => one.id)).toEqual(['first-time', 'nurse', 'custom'])
    expect(cast[1]?.title).toBe('nurse')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a persona without a brief and an unknown preset are refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ta-choices-'))
  const file = join(dir, 'bad.json')
  writeFileSync(file, JSON.stringify({ id: 'x' }))
  try {
    expect(() => castOf(args('--persona-file', file))).toThrow('needs an "id" and a "brief"')
    expect(() => castOf(args('--personas', 'nobody'))).toThrow('unknown persona nobody')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('detectors are chosen by name or none, and go back to the same flags', () => {
  const some = detectorChoice(args('--detectors', 'overflow,broken-link', '--stuck-ms', '3000'))
  expect(some).toEqual({ only: ['overflow', 'broken-link'], stuckMs: 3000 })
  expect(detectorFlags(some)).toEqual(['--detectors', 'overflow,broken-link', '--stuck-ms', '3000'])
  expect(detectorFlags(detectorChoice(args('--detectors', 'none')))).toEqual([
    '--detectors',
    'none',
  ])
  expect(() => detectorChoice(args('--detectors', 'typo'))).toThrow('unknown detector typo')
})

test('merge bars are shares of words, at most 1', () => {
  expect(mergeChoice(args('--merge-words', '0.8'))).toEqual({
    words: 0.8,
    samePage: DEFAULT_BARS.samePage,
  })
  expect(() => mergeChoice(args('--merge-same-page', '2'))).toThrow('at most 1')
})
