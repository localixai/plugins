/**
 * Whether a persona's report is about what a detector found. Personas still report things the
 * driver detects ("Shipping info link leads to 404" beside "404 GET /shipping.html"); such a
 * report is the same finding when its title speaks of that kind of defect and it names the same
 * thing: a word of the detector's subject, or the role of the element (a "field" is a textbox).
 * A page-wide finding (overflow) needs only the same page.
 */
import type { Bug, Detector, Kind } from '@test-anything/contracts'
import { ALL_DETECTORS } from '@test-anything/contracts'

import { words } from './words.ts'

/** The words a tester uses for each kind of defect a detector finds. */
const SPOKEN: Record<Detector, readonly string[]> = {
  'console-error': ['console', 'error', 'errors', 'exception', 'typeerror', 'throws', 'crash'],
  'failed-request': [
    'request',
    'requests',
    'network',
    'fetch',
    'missing',
    'failed',
    'fails',
    '404',
  ],
  'broken-link': ['link', 'links', 'broken', 'missing', 'exist', 'found', '404'],
  overflow: ['sideways', 'horizontal', 'horizontally', 'overflow', 'overflows', 'wider', 'scroll'],
  'unnamed-control': ['accessible', 'label', 'unlabeled', 'unlabelled', 'name', 'screen', 'aria'],
  'missing-alt': ['alt', 'alternative'],
  'stuck-loading': ['loading', 'load', 'loads', 'spinner', 'forever', 'never', 'stuck', 'hangs'],
  'clipped-text': ['cut', 'clipped', 'truncated', 'overflows', 'hidden', 'text'],
  'small-target': ['tiny', 'small', 'tap', 'touch', 'target', 'press'],
  'under-fixed-bar': ['covered', 'hidden', 'behind', 'under', 'overlaps', 'obscured', 'bar'],
  'blank-screen': ['blank', 'empty', 'white', 'nothing', 'black', 'renders'],
  'safe-area': ['notch', 'safe', 'home', 'indicator', 'island', 'bar'],
}

/** Findings about the whole page rather than one thing on it. */
const PAGE_WIDE: ReadonlySet<Detector> = new Set(['overflow'])

/** Words of a subject that say nothing about which thing it is. */
const GENERIC = new Set(['get', 'post', 'put', 'patch', 'delete', 'html', 'json', 'js', 'css'])

/** What testers call an element of each role. */
const ROLE_WORDS: Readonly<Record<string, readonly string[]>> = {
  textbox: ['field', 'input', 'box', 'textbox', 'email', 'search'],
  combobox: ['select', 'dropdown', 'combobox', 'menu'],
  button: ['button', 'icon', 'toggle'],
  checkbox: ['checkbox', 'check', 'tick'],
  link: ['link'],
  img: ['image', 'picture', 'photo', 'logo', 'img'],
}

const isDetector = (kind: Kind): kind is Detector => ALL_DETECTORS.some((one) => one === kind)

/** The words that name the thing a detector found. */
function topic(found: Bug, kind: Detector): string[] {
  const spoken = new Set(SPOKEN[kind])
  return [...words(found.subject ?? '')]
    .filter((word) => !spoken.has(word) && !GENERIC.has(word) && !/^\d+$/.test(word))
    .flatMap((word) => [word, ...(ROLE_WORDS[word] ?? [])])
}

/** Whether `report`, a persona's, is the defect the detector finding `found` already holds. */
export function repeatsDetection(report: Bug, found: Bug): boolean {
  const kind = found.kind
  if (!isDetector(kind)) return false
  const title = words(report.title)
  if (!SPOKEN[kind].some((word) => title.has(word))) return false
  const mine = report.place.locator
  const theirs = found.place.locator
  if (mine !== undefined && theirs !== undefined && mine.role !== theirs.role) return false
  if (PAGE_WIDE.has(kind)) return report.place.page === found.place.page
  const about = words(`${report.title} ${report.actual}`)
  return topic(found, kind).some((word) => about.has(word))
}
