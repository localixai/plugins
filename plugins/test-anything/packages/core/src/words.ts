/**
 * The words of a finding's text that say what it is about: lower case, split on anything but
 * letters, digits, `$` and `@`, with the short glue words left out.
 */

const STOP = new Set([
  'the',
  'a',
  'an',
  'is',
  'on',
  'in',
  'of',
  'to',
  'and',
  'or',
  'with',
  'when',
  'not',
  'no',
  'does',
  'for',
  'at',
  'it',
])

/** The words of `text` that count. */
export function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9$@]+/)
      .filter((word) => word.length > 1 && !STOP.has(word)),
  )
}
