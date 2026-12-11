/**
 * The geometry detectors' rules, with no I/O: given what a page measured of itself (the boxes of
 * its controls, text that does not fit, content under a fixed bar, a bar's controls against the
 * device's safe areas) decide what is a defect on this screen. The driver measures, this decides.
 */
import type { Detector } from '@test-anything/contracts'

import type { Detection } from './detect.ts'

/** What the page reported of itself at one screen size, in CSS pixels. */
export interface GeometryFacts {
  /** Whether the pointer is a finger (`pointer: coarse`): a target's size matters only then. */
  readonly touch: boolean
  readonly height: number
  /** The safe-area insets the screen reports (`env(safe-area-inset-*)`). */
  readonly insets: { readonly top: number; readonly bottom: number }
  /** Whether the page asks to use the whole screen (`viewport-fit=cover`), notch included. */
  readonly cover: boolean
  /** Controls a finger could not reach at all (under another layer, invisible, inert), not judged. */
  readonly hidden: number
  /** Controls whose tap area is under the bar. */
  readonly targets: readonly { what: string; width: number; height: number }[]
  readonly clipped: readonly { what: string; axis: 'x' | 'y'; shown: number; needed: number }[]
  readonly covered: readonly { what: string; bar: string; edge: 'top' | 'bottom'; hidden: number }[]
  readonly bars: readonly {
    what: string
    edge: 'top' | 'bottom'
    controls: readonly { what: string; top: number; bottom: number }[]
  }[]
}

export interface GeometryOptions {
  readonly page: string
  readonly kinds: ReadonlySet<Detector>
  /** Smallest side of a touch target: 44 is Apple's, 48 Material's. */
  readonly minTarget: number
}

export const MIN_TARGET = 44
/** A control this much into an inset is under the notch or the home indicator. */
const INTO_INSET = 4
/** The most findings of one kind from one screen; the rest are counted in one more. */
const PER_KIND = 5

const px = (n: number): number => Math.round(n)

/** The first few of a kind, then one line that says how many more there were. */
function capped(kind: Detector, page: string, lines: readonly string[]): Detection[] {
  const shown = lines.slice(0, PER_KIND).map((line) => `${line} on ${page}`)
  const more = lines.length - PER_KIND
  if (more > 0) shown.push(`and ${more} more of this kind on ${page}`)
  return shown.map((subject) => ({ kind, subject, page }))
}

export function geometryDetections(facts: GeometryFacts, options: GeometryOptions): Detection[] {
  const { page, kinds } = options
  const found: Detection[] = []
  if (kinds.has('small-target') && facts.touch)
    found.push(
      ...capped(
        'small-target',
        page,
        facts.targets
          .filter((t) => t.width < options.minTarget || t.height < options.minTarget)
          .map(
            (t) =>
              `${t.what} is ${px(t.width)}×${px(t.height)} px, under ${options.minTarget}×${options.minTarget}`,
          ),
      ),
    )
  if (kinds.has('clipped-text'))
    found.push(
      ...capped(
        'clipped-text',
        page,
        facts.clipped.map(
          (c) =>
            `${c.what} cuts its content (${px(c.needed)} px needed, ${px(c.shown)} px ${c.axis === 'x' ? 'wide' : 'high'})`,
        ),
      ),
    )
  if (kinds.has('under-fixed-bar'))
    found.push(
      ...capped(
        'under-fixed-bar',
        page,
        facts.covered.map(
          (c) =>
            `${c.what} is ${px(c.hidden)} px under the ${c.edge} bar ${c.bar} at the ${c.edge === 'bottom' ? 'end' : 'start'} of the page`,
        ),
      ),
    )
  if (kinds.has('safe-area') && facts.cover)
    found.push(...capped('safe-area', page, inInsets(facts)))
  return found
}

/** One line per fixed bar whose controls sit in the notch's or the home indicator's area. */
function inInsets(facts: GeometryFacts): string[] {
  const { insets } = facts
  const lines: string[] = []
  for (const bar of facts.bars) {
    const size = bar.edge === 'top' ? insets.top : insets.bottom
    const into = (control: { top: number; bottom: number }): number =>
      bar.edge === 'top'
        ? insets.top - control.top
        : control.bottom - (facts.height - insets.bottom)
    const inside = bar.controls.filter((control) => into(control) >= INTO_INSET)
    if (size === 0 || inside.length === 0) continue
    const names = inside
      .slice(0, 3)
      .map((control) => control.what)
      .join(', ')
    const worst = Math.max(...inside.map(into))
    lines.push(
      `${inside.length === 1 ? 'a control' : `${inside.length} controls`} of the ${bar.edge} bar ${bar.what} (${names}) reach up to ${px(worst)} px into the ${size} px ${bar.edge === 'top' ? 'notch' : 'home indicator'} area`,
    )
  }
  return lines
}
