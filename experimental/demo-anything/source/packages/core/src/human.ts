/**
 * The human feel, decided ahead and the same on every take: how long the pointer takes to glide
 * a distance, and the pause before each key. No randomness: jitter comes from a hash of the text,
 * so a scenario films the same way twice.
 */
import type { Point } from '@demo/contracts'

/** Glide time grows with the log of the distance, as a hand's does (a Fitts-like law). */
export const glideMs = (from: Point, to: Point): number => {
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  if (distance < 2) return 0
  return Math.round(Math.min(950, 260 + 125 * Math.log2(1 + distance / 40)))
}

/** A small integer hash, enough to vary pauses between keys without a random source. */
const mix = (seed: number, index: number): number => {
  let h = Math.imul(seed ^ (index + 0x9e3779b9), 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 0xffffffff
}

/** The characters a person types, one key each: grapheme clusters, not code units. */
export const graphemes = (text: string): string[] =>
  Array.from(
    new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text),
    (part) => part.segment,
  )

const seedOf = (text: string): number =>
  graphemes(text).reduce((h, ch) => Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193), 0x811c9dc5)

/**
 * The pause before each character of `text`, at `cps` characters a second on average: a little
 * uneven, longer after a space and after punctuation, as a person types.
 */
export const typingDelays = (text: string, cps: number): number[] => {
  const base = 1000 / cps
  const seed = seedOf(text)
  const chars = graphemes(text)
  return chars.map((_, index) => {
    const before = index > 0 ? chars[index - 1] : undefined
    const jitter = 0.65 + 0.7 * mix(seed, index)
    const after = before === ' ' ? 1.35 : before !== undefined && /[.,!?;:]/.test(before) ? 2.2 : 1
    return Math.round(base * jitter * after)
  })
}
