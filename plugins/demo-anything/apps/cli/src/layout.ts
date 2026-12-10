/**
 * What is on screen around an action, read from the page at the moment of the step: the groups
 * the target sits in (its row, form, list, toolbar), nearest first, and every box the camera must
 * keep whole — each line of visible text, the text in a field, a small control. Each reader runs
 * in the page on its own (Playwright sends the function's source), so none uses an outer helper.
 */
import type { ElementHandle, Locator, Page } from 'playwright'

import type { Box, Layout, Point } from '@demo/contracts'
import { lineAtoms } from '@demo/core'

/** In the page: every visible piece of text, as far as its scrolling ancestors let it show. */
const readText = (): Box[] => {
  const clips = new Map<Element, DOMRect>()
  const clipOf = (e: Element | null): DOMRect => {
    if (!e || e === document.documentElement) return new DOMRect(0, 0, innerWidth, innerHeight)
    const known = clips.get(e)
    if (known) return known
    const outer = clipOf(e.parentElement)
    const style = getComputedStyle(e)
    const r = e.getBoundingClientRect()
    const clipped = style.overflowX !== 'visible' || style.overflowY !== 'visible'
    const x = clipped ? Math.max(outer.x, r.x) : outer.x
    const y = clipped ? Math.max(outer.y, r.y) : outer.y
    const right = clipped ? Math.min(outer.right, r.right) : outer.right
    const bottom = clipped ? Math.min(outer.bottom, r.bottom) : outer.bottom
    const clip = new DOMRect(x, y, right - x, bottom - y)
    clips.set(e, clip)
    return clip
  }
  const out: Box[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = walker.nextNode(); node && out.length < 2000; node = walker.nextNode()) {
    const parent = node.parentElement
    const style = parent && getComputedStyle(parent)
    if (!node.textContent?.trim() || !style || style.visibility === 'hidden') continue
    if (Number(style.opacity) <= 0.05) continue
    range.selectNodeContents(node)
    const clip = clipOf(parent)
    for (const r of range.getClientRects()) {
      const x = Math.max(r.x, clip.x)
      const y = Math.max(r.y, clip.y)
      const width = Math.min(r.right, clip.right) - x
      const height = Math.min(r.bottom, clip.bottom) - y
      if (width > 0 && height > 0) out.push({ x, y, width, height })
    }
  }
  return out
}

/** In the page: in each field, the text it shows (value or placeholder); a small field whole. */
const readFields = (): Box[] => {
  const canvas = document.createElement('canvas').getContext('2d')
  const fields = document.querySelectorAll<HTMLInputElement>(
    'input:not([type=checkbox]):not([type=radio]), textarea',
  )
  return [...fields].flatMap((input) => {
    const r = input.getBoundingClientRect()
    const style = getComputedStyle(input)
    if (!canvas || r.width <= 0 || r.height <= 0 || style.visibility === 'hidden') return []
    canvas.font = style.font
    const words = (input.value || input.placeholder).split('\n')[0] ?? ''
    const left = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)
    const width = Math.min(canvas.measureText(words).width, r.width - left)
    const text = { x: r.x + left, y: r.y, width, height: Math.min(r.height, 64) }
    const small = r.width <= innerWidth * 0.35 && r.height <= 64
    return [...(width > 0 ? [text] : []), ...(small ? [r.toJSON() as Box] : [])]
  })
}

/** In the page: every small control on screen, whole. */
const readControls = (): Box[] =>
  [
    ...document.querySelectorAll(
      'button, select, img, svg, video, canvas, input[type=checkbox], input[type=radio], ' +
        '[role=button], [role=checkbox], [role=switch], [role=tab], [role=img]',
    ),
  ]
    .filter((c) => getComputedStyle(c).visibility !== 'hidden')
    .map((c) => c.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0)
    .filter((r) => r.x < innerWidth && r.y < innerHeight)
    .filter((r) => r.width <= innerWidth * 0.5 && r.height <= innerHeight * 0.5)
    .map((r) => r.toJSON() as Box)

/** In the page: the groups around `el` (or the focused element), nearest first, cut to the view. */
const readGroups = (el: Element | null): Box[] => {
  const group =
    'form, fieldset, ul, ol, nav, header, footer, aside, section, article, dialog, table, li, tr, ' +
    '[role=group], [role=listbox], [role=list], [role=listitem], [role=option], [role=toolbar], ' +
    '[role=dialog], [role=tablist], [role=radiogroup], [role=menu], [role=region], [role=search], ' +
    '[role=navigation], [role=row], [role=form]'
  const start = el ?? document.activeElement
  const own = start?.getBoundingClientRect()
  const floor = own ? own.width * own.height * 1.2 : 0
  const chain: Element[] = []
  for (let e = start?.parentElement; e && e !== document.body; e = e.parentElement) chain.push(e)
  const boxes = chain
    .filter((e) => {
      const display = getComputedStyle(e).display
      const row = (display.includes('flex') || display.includes('grid')) && e.children.length >= 2
      return row || e.matches(group)
    })
    .map((e) => {
      const r = e.getBoundingClientRect()
      const x = Math.max(0, r.x)
      const y = Math.max(0, r.y)
      return {
        x,
        y,
        width: Math.min(innerWidth, r.right) - x,
        height: Math.min(innerHeight, r.bottom) - y,
      }
    })
    .filter((box) => box.width > 0 && box.height > 0 && box.width * box.height > floor)
  return boxes.filter((box, i) => {
    const last = boxes[i - 1]
    return !last || last.width !== box.width || last.height !== box.height
  })
}

const tenth = (n: number): number => Math.round(n * 10) / 10
const rounded = (box: Box): Box => ({
  x: tenth(box.x),
  y: tenth(box.y),
  width: tenth(box.width),
  height: tenth(box.height),
})

const handleOf = (
  target: Locator | ElementHandle<Element>,
): Promise<ElementHandle<Element> | null> =>
  'elementHandle' in target
    ? target.elementHandle({ timeout: 1000 }).catch(() => null)
    : Promise.resolve(target)

const groupsOf = async (page: Page, target?: Locator | ElementHandle<Element>): Promise<Box[]> => {
  const el = target ? await handleOf(target) : null
  return el ? el.evaluate(readGroups) : page.evaluate(readGroups, null)
}

/** The element under the pointer at `at` (viewport pixels), if any. */
export const underPointer = async (
  page: Page,
  at: Point,
): Promise<ElementHandle<Element> | undefined> => {
  const handle = await page.evaluateHandle(({ x, y }) => document.elementFromPoint(x, y), at)
  return handle.asElement() ?? undefined
}

/** The layout around `target` (or the focused element) right now. */
export const layoutOf = async (
  page: Page,
  target?: Locator | ElementHandle<Element>,
): Promise<Layout> => {
  const [text, fields, controls, groups] = await Promise.all([
    page.evaluate(readText),
    page.evaluate(readFields),
    page.evaluate(readControls),
    groupsOf(page, target),
  ])
  return {
    groups: groups.map(rounded),
    atoms: [...lineAtoms(text), ...fields, ...controls].map(rounded),
  }
}

/** Two readings of one action, before and after: its groups as first seen, every atom of both. */
export const both = (before: Layout, after: Layout): Layout => ({
  groups: before.groups,
  atoms: [...before.atoms, ...after.atoms],
})
