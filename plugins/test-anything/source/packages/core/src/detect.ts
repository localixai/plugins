/**
 * The detectors' rules, with no I/O: which controls of an accessibility tree have no name, what
 * makes a detected finding the same one again (so it is kept once), and how each is written up.
 * The driver gathers the raw facts from the screen; everything that decides lives here.
 */
import type { Bug, Detector, Evidence, Locator, Severity } from '@test-anything/contracts'

import { maskVolatile } from './checkpoint.ts'
import { describe } from './locator.ts'
import { parseTree } from './snapshot.ts'

/** A finding the driver made on its own, before it becomes a bug of the report. */
export interface Detection {
  readonly kind: Detector
  /** What makes it this finding: a message, an address, an element. */
  readonly subject: string
  readonly page: string
  readonly locator?: Locator
}

/** Roles a person operates; each needs a name a screen reader can say. */
const CONTROLS = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'checkbox',
  'radio',
  'combobox',
  'switch',
  'slider',
  'spinbutton',
  'menuitem',
  'tab',
])

/** Roles that only group or decorate, never worth naming a place by. */
const PLAIN = new Set(['generic', 'none', 'presentation', 'text', 'paragraph', 'document'])

/** Controls with no accessible name, each placed by its nearest named container. */
export function unnamedControls(tree: string): Locator[] {
  const found = new Map<string, Locator>()
  const open: { depth: number; role: string; name?: string }[] = []
  for (const node of parseTree(tree)) {
    while (open.length > 0 && (open.at(-1)?.depth ?? 0) >= node.depth) open.pop()
    if (CONTROLS.has(node.role) && (node.name === undefined || node.name === '')) {
      const container = open.findLast(
        (item) => !PLAIN.has(item.role) && item.name !== undefined && item.name !== '',
      )
      const locator: Locator =
        container?.name === undefined
          ? { role: node.role }
          : { role: node.role, within: { role: container.role, name: container.name } }
      found.set(describe(locator), locator)
    }
    open.push(node)
  }
  return [...found.values()]
}

/** One detected finding per key, wherever and however often it shows. */
export function detectionKey(detection: Detection): string {
  return `${detection.kind} ${maskVolatile(detection.subject)}`
}

interface Writeup {
  readonly title: string
  readonly severity: Severity
  readonly expected: string
}

const WRITEUP: Record<Detector, Writeup> = {
  'console-error': {
    title: 'Error in the console',
    severity: 'major',
    expected: 'No errors in the console',
  },
  'failed-request': {
    title: 'Request failed',
    severity: 'major',
    expected: 'Every request the page makes succeeds',
  },
  'broken-link': {
    title: 'Link to a page that does not exist',
    severity: 'minor',
    expected: 'Every link leads to a page that exists',
  },
  overflow: {
    title: 'Page scrolls sideways',
    severity: 'minor',
    expected: "The page fits the screen's width",
  },
  'unnamed-control': {
    title: 'Control without an accessible name',
    severity: 'minor',
    expected: 'Every control has a name a screen reader can say',
  },
  'missing-alt': {
    title: 'Image without alt text',
    severity: 'minor',
    expected: 'Every image has alt text (empty when it only decorates)',
  },
  'stuck-loading': {
    title: 'Loading never ends',
    severity: 'major',
    expected: 'A loading indicator goes away',
  },
  'clipped-text': {
    title: 'Content cut off',
    severity: 'minor',
    expected: 'Text and content fit the box that holds them, or the box scrolls',
  },
  'small-target': {
    title: 'Touch target too small',
    severity: 'minor',
    expected: 'Every control a finger presses is at least 44×44 px',
  },
  'under-fixed-bar': {
    title: 'Content hidden under a fixed bar',
    severity: 'major',
    expected: 'Content can be scrolled clear of a fixed bar at the start and the end of the page',
  },
  'safe-area': {
    title: 'Control in the notch or home-indicator area',
    severity: 'major',
    expected: "A fixed bar's controls stay clear of the device's safe areas",
  },
  'blank-screen': {
    title: 'Screen stays blank',
    severity: 'major',
    expected: 'The page paints something once it has loaded',
  },
}

/** A detection as a bug of the report, numbered within its session. */
export function detectedBug(
  detection: Detection,
  at: { readonly persona: string; readonly n: number; readonly evidence: Evidence },
): Bug {
  const writeup = WRITEUP[detection.kind]
  return {
    id: `${at.persona}-d${at.n}`,
    persona: at.persona,
    kind: detection.kind,
    place: {
      page: detection.page,
      ...(detection.locator === undefined ? {} : { locator: detection.locator }),
    },
    subject: detection.subject,
    title: `${writeup.title}: ${detection.subject}`,
    severity: writeup.severity,
    expected: writeup.expected,
    actual: detection.subject,
    reproduce: [],
    evidence: at.evidence,
  }
}
