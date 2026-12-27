/**
 * A scenario's target as a Playwright locator: by role and name first, as a person sees it.
 * Names and texts match exactly when anything does (so "Note" is not "Search notes"), and as
 * a part of the text only when nothing matches exactly.
 */
import type { Locator, Page } from 'playwright'

import type { Target } from '@demo/contracts'

type Of<K extends Target['by']> = Extract<Target, { by: K }>
type Find = (page: Page, target: Target, exact: boolean) => Locator | undefined
type Role = Parameters<Page['getByRole']>[0]

const BY: {
  readonly [K in Target['by']]: (page: Page, target: Of<K>, exact: boolean) => Locator | undefined
} = {
  role: (page, t, exact) => page.getByRole(t.role as Role, t.name ? { name: t.name, exact } : {}),
  label: (page, t, exact) => page.getByLabel(t.value, { exact }),
  placeholder: (page, t, exact) => page.getByPlaceholder(t.value, { exact }),
  text: (page, t, exact) => page.getByText(t.value, { exact }),
  testId: (page, t) => page.getByTestId(t.value),
  selector: (page, t) => page.locator(t.value),
  point: () => undefined,
}

export interface Found {
  readonly locator: Locator
  /** How many elements matched when it was found; more than one is worth a warning. */
  readonly matches: number
}

/** The locator (the nth match when asked, the first otherwise), or none for a screen point. */
export const locate = async (page: Page, target: Target): Promise<Found | undefined> => {
  const find = BY[target.by] as Find
  const exact = find(page, target, true)
  if (!exact) return undefined
  const exactCount = await exact.count()
  const chosen = exactCount > 0 ? exact : (find(page, target, false) ?? exact)
  const matches = exactCount > 0 ? exactCount : await chosen.count()
  const nth = 'nth' in target && target.nth !== undefined ? target.nth : undefined
  return {
    locator: nth === undefined ? chosen.first() : chosen.nth(nth),
    matches: nth === undefined ? matches : 1,
  }
}

/** How a target reads in a message: `button "Add"`, `placeholder "Title"`, `(10, 20)`. */
export const describe = (target: Target): string => {
  if ('role' in target) return target.name ? `${target.role} "${target.name}"` : target.role
  if ('value' in target) return `${target.by} "${target.value}"`
  return `(${target.x}, ${target.y})`
}
