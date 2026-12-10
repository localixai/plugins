/**
 * The report's model: every persona's run, and the findings merged across personas, since two
 * testers often find the same defect and a reader wants it once, with who found it. Detected
 * findings merge by kind and subject; reported ones by the page and element they point at, and by
 * their words only when one of them points at nothing; a report of what a detector found joins it.
 */
import type { Bug, PersonaRun, Severity, Source } from '@test-anything/contracts'
import { SEVERITIES, SOURCE_OF, SOURCES } from '@test-anything/contracts'

import { maskVolatile } from './checkpoint.ts'
import { describe } from './locator.ts'
import { repeatsDetection } from './repeat.ts'
import { words } from './words.ts'

/** The model of a run that used none, such as the phone pass. */
export const NO_MODEL = 'none'

export interface MergedBug {
  /** The persona's report when there is one, as it has the steps; else the detector's finding. */
  readonly bug: Bug
  readonly foundBy: readonly string[]
  /** Whether a detector found it too, when `bug` is a persona's report. */
  readonly alsoDetected: boolean
}

/** What a report is about: the target, when it started, and how to replay what it recorded. */
export interface ReportHead {
  readonly target: string
  /** An ISO time. */
  readonly startedAt: string
  /** The command that replays the run's flows with no model. */
  readonly replay?: string
}

export interface Report extends ReportHead {
  readonly runs: readonly PersonaRun[]
  readonly bugs: readonly MergedBug[]
  readonly totals: {
    readonly bugs: number
    readonly reports: number
    readonly bySeverity: Readonly<Record<Severity, number>>
    readonly bySource: Readonly<Record<Source, number>>
    readonly turns: number
    readonly costUsd: number
    readonly wallMs: number
  }
}

/** Jaccard similarity of two titles' words. */
export function similarity(a: string, b: string): number {
  const x = words(a)
  const y = words(b)
  const shared = [...x].filter((word) => y.has(word)).length
  const all = new Set([...x, ...y]).size
  return all === 0 ? 0 : shared / all
}

const rank = (bug: Bug): number =>
  SEVERITIES.indexOf(bug.severity) * 2 + SOURCES.indexOf(SOURCE_OF[bug.kind])

/**
 * How alike two reports' titles must be, in shared words, to be one defect when either points at
 * no element: `words` in general, `samePage` when both are on the same page ("Cart total ignores
 * quantity", "Cart total not updated after changing quantity" share a third). Our defaults; a
 * caller with better judgment passes its own.
 */
export interface MergeBars {
  readonly words: number
  readonly samePage: number
}

export const DEFAULT_BARS: MergeBars = { words: 0.5, samePage: 1 / 3 }

/** Two reports on the same element of the same page need share only one word that counts. */
const NEAR = 0

/** Whether two findings are one defect. */
export function sameFinding(a: Bug, b: Bug, bars: MergeBars = DEFAULT_BARS): boolean {
  if (a.kind !== b.kind) {
    // A persona's report of what a detector found is that finding, seen by one more tester.
    if (SOURCE_OF[a.kind] === SOURCE_OF[b.kind]) return false
    return SOURCE_OF[a.kind] === 'persona' ? repeatsDetection(a, b) : repeatsDetection(b, a)
  }
  if (a.subject !== undefined || b.subject !== undefined)
    return maskVolatile(a.subject ?? '') === maskVolatile(b.subject ?? '')
  const here = a.place.locator
  const there = b.place.locator
  if (here === undefined || there === undefined) {
    const bar = a.place.page === b.place.page ? Math.min(bars.words, bars.samePage) : bars.words
    return similarity(a.title, b.title) >= bar
  }
  return (
    a.place.page === b.place.page &&
    describe(here) === describe(there) &&
    similarity(a.title, b.title) > NEAR
  )
}

interface Group {
  bug: Bug
  readonly members: Bug[]
  readonly foundBy: string[]
}

const fromPersona = (bug: Bug): boolean => SOURCE_OF[bug.kind] === 'persona'

function join(group: Group, bug: Bug): void {
  group.members.push(bug)
  if (!group.foundBy.includes(bug.persona)) group.foundBy.push(bug.persona)
  if (fromPersona(bug) && !fromPersona(group.bug)) group.bug = bug
}

/** Findings from every run, the same defect found by several personas kept once. */
export function mergeBugs(
  runs: readonly PersonaRun[],
  bars: MergeBars = DEFAULT_BARS,
): MergedBug[] {
  const merged: Group[] = []
  for (const run of runs) {
    for (const bug of run.bugs) {
      // A report joins a group when it is the same as any member, not only the first.
      const same = merged.find((item) =>
        item.members.some((member) => sameFinding(member, bug, bars)),
      )
      if (same === undefined) merged.push({ bug, members: [bug], foundBy: [bug.persona] })
      else join(same, bug)
    }
  }
  return merged
    .map(({ bug, members, foundBy }) => ({
      bug,
      foundBy,
      alsoDetected: fromPersona(bug) && members.some((member) => !fromPersona(member)),
    }))
    .toSorted((a, b) => rank(a.bug) - rank(b.bug))
}

function countBy<K extends string>(
  keys: readonly K[],
  of: (item: MergedBug) => K,
  bugs: readonly MergedBug[],
): Record<K, number> {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>
  for (const item of bugs) counts[of(item)] += 1
  return counts
}

/** Personas run side by side, so the longest counts; the passes with no model come after them. */
function wall(runs: readonly PersonaRun[]): number {
  const longest = runs
    .filter((run) => run.model !== NO_MODEL)
    .reduce((max, run) => Math.max(max, run.durationMs), 0)
  const after = runs.filter((run) => run.model === NO_MODEL)
  return after.reduce((sum, run) => sum + run.durationMs, longest)
}

/** The report for runs that started together; `wallMs` as `wall` counts it. */
export function buildReport(
  head: ReportHead,
  runs: readonly PersonaRun[],
  bars: MergeBars = DEFAULT_BARS,
): Report {
  const bugs = mergeBugs(runs, bars)
  return {
    ...head,
    runs,
    bugs,
    totals: {
      bugs: bugs.length,
      reports: runs.reduce((sum, run) => sum + run.bugs.length, 0),
      bySeverity: countBy(SEVERITIES, (item) => item.bug.severity, bugs),
      bySource: countBy(SOURCES, (item) => SOURCE_OF[item.bug.kind], bugs),
      turns: runs.reduce((sum, run) => sum + run.turns, 0),
      costUsd: runs.reduce((sum, run) => sum + run.costUsd, 0),
      wallMs: wall(runs),
    },
  }
}
