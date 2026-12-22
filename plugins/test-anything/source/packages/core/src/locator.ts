/**
 * The locator rules: an element is found by role and accessible name, as a person and a screen
 * reader name it, never by coordinates or CSS. When that matches more than one element, the
 * nearest uniquely named container scopes it; a position among equals is the last resort and
 * marks the locator weak, so the report can say which recorded steps may break for no reason.
 */
import type { Locator } from '@test-anything/contracts'

/** What a driver knows about the element a tester pointed at. */
export interface Pointed {
  readonly role: string
  readonly name?: string
  /** Its named ancestors, nearest first. */
  readonly containers: readonly { readonly role: string; readonly name: string }[]
}

/** Roles that only group or decorate, never worth scoping by. */
const PLAIN = new Set(['generic', 'none', 'presentation', 'text', 'paragraph', 'document'])

/**
 * Locators to try, most stable first. The driver counts matches for each and keeps the first that
 * finds exactly one element; when none does, it takes the first with a position (`withPosition`).
 */
export function candidates(pointed: Pointed): Locator[] {
  const own: Locator = {
    role: pointed.role,
    ...(pointed.name === undefined || pointed.name === '' ? {} : { name: pointed.name }),
  }
  const scoped = pointed.containers
    .filter((container) => !PLAIN.has(container.role) && container.name !== '')
    .map((container) => ({ ...own, within: { role: container.role, name: container.name } }))
  return [own, ...scoped]
}

/** The same locator, pinned to a position among its equal matches. */
export function withPosition(locator: Locator, nth: number): Locator {
  return { ...locator, nth }
}

/** A position pins it, and so does a missing name: either breaks when the page changes shape. */
export function isWeak(locator: Locator): boolean {
  return locator.nth !== undefined || locator.name === undefined
}

/** How a person would say it: `button "Add to cart" in article "Coffee mug"`. */
export function describe(locator: Locator): string {
  const own = locator.name === undefined ? locator.role : `${locator.role} "${locator.name}"`
  const within =
    locator.within === undefined ? '' : ` in ${locator.within.role} "${locator.within.name}"`
  const nth = locator.nth === undefined ? '' : ` (match #${locator.nth + 1})`
  return `${own}${within}${nth}`
}
