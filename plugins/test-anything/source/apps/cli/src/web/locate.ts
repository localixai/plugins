/**
 * From a ref the tester pointed at to a locator that will find the same element tomorrow: its role
 * and accessible name, scoped by a named container when the name repeats, a position only as the
 * last resort (`@test-anything/core` decides the order; this file counts matches in the page).
 */
import type { Locator } from '@test-anything/contracts'
import { candidates, lineage, parseLine, withPosition } from '@test-anything/core'
import type { Locator as PwLocator, Page } from 'playwright'

import { StepError } from '../driver.ts'

type Role = Parameters<Page['getByRole']>[0]

/** The Playwright locator for a recorded one. */
export function toPlaywright(page: Page, locator: Locator): PwLocator {
  const scope = locator.within
    ? page.getByRole(locator.within.role as Role, { name: locator.within.name, exact: true })
    : page
  const own =
    locator.name === undefined
      ? scope.getByRole(locator.role as Role)
      : scope.getByRole(locator.role as Role, { name: locator.name, exact: true })
  return locator.nth === undefined ? own : own.nth(locator.nth)
}

const PROBE = 'data-test-anything-probe'

/** Role and name from an element's own snapshot (its first line), found by a probe mark. */
async function head(
  page: Page,
  mark: number,
): Promise<{ role: string; name?: string } | undefined> {
  const text = await page.locator(`[${PROBE}="${mark}"]`).ariaSnapshot({ timeout: 2000 })
  return parseLine(text.split('\n')[0] ?? '')
}

/**
 * Marks the elements behind refs, since reading any element's own snapshot resets the page's refs:
 * every ref is resolved first, then each is read through its mark. Returns how to unmark them.
 */
async function markAll(page: Page, refs: readonly string[]): Promise<() => Promise<void>> {
  for (const [at, ref] of refs.entries()) {
    await page
      .locator(`aria-ref=${ref}`)
      .evaluate((el, [name, value]) => el.setAttribute(name, value), [PROBE, String(at)] as const)
  }
  return async () => {
    await page.evaluate(
      `document.querySelectorAll('[${PROBE}]').forEach((el) => el.removeAttribute('${PROBE}'))`,
    )
  }
}

/** The stable locator for the element behind `ref` in the snapshot the tester last saw. */
export async function locate(page: Page, tree: string, ref: string): Promise<Locator> {
  const target = page.locator(`aria-ref=${ref}`)
  if ((await target.count()) !== 1)
    throw new StepError(`ref ${ref} is not on the page any more; take a new snapshot`)
  const found = lineage(tree, ref)
  if (found === undefined) throw new StepError(`ref ${ref} is not an element you can act on`)
  const handle = await target.elementHandle()
  const ancestors = found.ancestors.flatMap((node) => (node.ref === undefined ? [] : [node.ref]))
  const unmark = await markAll(page, [ref, ...ancestors])
  const own = await head(page, 0)
  const containers: { role: string; name: string }[] = []
  for (const at of ancestors.keys()) {
    const named = await head(page, at + 1)
    if (named?.name !== undefined) containers.push({ role: named.role, name: named.name })
  }
  await unmark()
  if (own === undefined) throw new StepError(`ref ${ref} is not an element you can act on`)
  const options = candidates({
    role: own.role,
    ...(own.name === undefined ? {} : { name: own.name }),
    containers,
  })
  for (const option of options) {
    const matches = toPlaywright(page, option)
    if ((await matches.count()) !== 1) continue
    if (await matches.evaluate((el, wanted) => el === wanted, handle)) return option
  }
  const first = options[0]
  if (first === undefined) throw new StepError(`ref ${ref}: no locator`)
  const index = await toPlaywright(page, first).evaluateAll(
    (els, wanted) => els.indexOf(wanted),
    handle,
  )
  if (index < 0) throw new StepError(`ref ${ref}: its role and name do not find it`)
  return withPosition(first, index)
}
