/**
 * Comparing what a replay sees with what the recording saw: the accessibility tree as text (first
 * differing line, with context), the console errors, and an optional screenshot pixel by pixel.
 * Pure functions over values; the driver gathers the values.
 */
import type { Checkpoint } from '@test-anything/contracts'

import { normalizeSnapshot } from './snapshot.ts'

export type Difference = { readonly ok: true } | { readonly ok: false; readonly message: string }

const SAME: Difference = { ok: true }

/**
 * Values an app makes anew each run, masked before comparing, as snapshot tests do: identifiers
 * (UUIDs) and timestamps. Anything else that differs is a difference.
 */
const VOLATILE: readonly (readonly [RegExp, string])[] = [
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>'],
  [/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g, '<time>'],
]

export function maskVolatile(text: string): string {
  return VOLATILE.reduce((masked, [pattern, mask]) => masked.replace(pattern, mask), text)
}

/** The first line where two snapshots part, with two lines of context on each side. */
export function compareAria(expected: string, actual: string): Difference {
  const want = maskVolatile(normalizeSnapshot(expected)).split('\n')
  const got = maskVolatile(normalizeSnapshot(actual)).split('\n')
  const length = Math.max(want.length, got.length)
  for (let i = 0; i < length; i++) {
    if (want[i] === got[i]) continue
    const from = Math.max(0, i - 2)
    const context = want.slice(from, i).map((line) => `    ${line}`)
    const lines = [
      `accessibility tree differs at line ${i + 1}:`,
      ...context,
      `  - ${want[i] ?? '(nothing)'}`,
      `  + ${got[i] ?? '(nothing)'}`,
    ]
    return { ok: false, message: lines.join('\n') }
  }
  return SAME
}

/** Console errors that appeared or went away since the recording. */
export function compareConsole(expected: readonly string[], actual: readonly string[]): Difference {
  const added = actual.filter((line) => !expected.includes(line))
  const gone = expected.filter((line) => !actual.includes(line))
  if (added.length === 0 && gone.length === 0) return SAME
  const lines = [
    ...added.map((line) => `  new console error: ${line}`),
    ...gone.map((line) => `  console error no longer seen: ${line}`),
  ]
  return { ok: false, message: `console differs:\n${lines.join('\n')}` }
}

/** The address, the tree and the console, in that order: the first difference names the cause. */
export function compareCheckpoint(expected: Checkpoint, actual: Checkpoint): Difference {
  if (maskVolatile(expected.url) !== maskVolatile(actual.url))
    return { ok: false, message: `address differs: expected ${expected.url}, got ${actual.url}` }
  const aria = compareAria(expected.aria, actual.aria)
  if (!aria.ok) return aria
  return compareConsole(expected.console, actual.console)
}

export interface Image {
  readonly width: number
  readonly height: number
  /** RGBA, four bytes a pixel. */
  readonly data: Uint8Array
}

/** The share of pixels whose channels differ by more than `tolerance`; 1 when sizes differ. */
export function pixelDifference(a: Image, b: Image, tolerance = 24): number {
  if (a.width !== b.width || a.height !== b.height) return 1
  let differing = 0
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      if (Math.abs((a.data[i + c] ?? 0) - (b.data[i + c] ?? 0)) > tolerance) {
        differing++
        break
      }
    }
  }
  return differing / (a.width * a.height)
}
