/**
 * Properties of the comparison a replay rests on (LS-EVID-3): a snapshot always matches itself,
 * refs never make a difference, any changed line is found at its own position, and the pixel
 * difference is zero for an image against itself and bounded by one.
 */
import { expect, test } from 'bun:test'

import * as fc from 'fast-check'

import { compareAria, pixelDifference } from '../src/checkpoint.ts'
import { normalizeSnapshot, parseLine } from '../src/snapshot.ts'

const name = fc.string({ maxLength: 12 }).filter((text) => !text.includes('\n'))
const line = fc
  .tuple(
    fc.integer({ min: 0, max: 4 }),
    fc.constantFrom('button', 'link', 'heading', 'textbox'),
    name,
  )
  .map(([depth, role, label]) => `${'  '.repeat(depth)}- ${role} ${JSON.stringify(label)}`)
const tree = fc.array(line, { minLength: 1, maxLength: 20 })

test('a snapshot matches itself, with or without refs', () => {
  fc.assert(
    fc.property(tree, (lines) => {
      const plain = lines.join('\n')
      const withRefs = lines.map((text, at) => `${text} [ref=e${at}]`).join('\n')
      expect(compareAria(plain, withRefs).ok).toBe(true)
      expect(normalizeSnapshot(normalizeSnapshot(withRefs))).toBe(normalizeSnapshot(withRefs))
    }),
  )
})

test('a changed line is reported at its own line number', () => {
  fc.assert(
    fc.property(tree, fc.nat(), (lines, pick) => {
      const at = pick % lines.length
      const changed = lines.map((text, index) => (index === at ? `${text}-changed` : text))
      const result = compareAria(lines.join('\n'), changed.join('\n'))
      expect(result.ok ? '' : result.message).toContain(`line ${at + 1}:`)
    }),
  )
})

test('a quoted name reads back as written', () => {
  fc.assert(
    fc.property(name, (label) => {
      expect(parseLine(`- button ${JSON.stringify(label)} [ref=e1]`)?.name).toBe(label)
    }),
  )
})

test('pixel difference: zero against itself, between zero and one otherwise', () => {
  const image = fc
    .integer({ min: 1, max: 6 })
    .chain((side) =>
      fc
        .uint8Array({ minLength: side * side * 4, maxLength: side * side * 4 })
        .map((data) => ({ width: side, height: side, data })),
    )
  fc.assert(
    fc.property(image, image, (a, b) => {
      expect(pixelDifference(a, a)).toBe(0)
      const share = pixelDifference(a, b)
      expect(share).toBeGreaterThanOrEqual(0)
      expect(share).toBeLessThanOrEqual(1)
    }),
  )
})
