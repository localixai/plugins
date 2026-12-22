/**
 * The contact sheet's page: every cell labelled with screen, device, size, scheme and lane, cells
 * with findings outlined, a screen's cells together, and a skipped lane named with its reason.
 */
import { expect, test } from 'bun:test'

import type { SheetCell } from '@test-anything/core'
import { renderSheet } from '@test-anything/core'

const cell = (screen: string, device: string, findings = 0): SheetCell => ({
  screen,
  device,
  size: '390×844',
  scheme: 'dark',
  lane: 'chrome',
  file: `${device}/${screen}.png`,
  findings,
})

test('each cell carries its label and a flagged one is outlined with its count', () => {
  const page = renderSheet({
    title: 'App',
    cells: [cell('home', 'iphone-17', 3), cell('home', 'tablet-768')],
    skipped: [],
    thumbHeight: 400,
  })
  expect(page).toContain('home · iphone-17 · 390×844 · dark · chrome<b>3 found</b>')
  expect(page).toContain('<figure class="bad">')
  expect(page).toContain('src="iphone-17/home.png"')
  expect(page).toContain('2 screens, 1 with findings')
})

test('screens are grouped, and a skipped lane is named with why', () => {
  const page = renderSheet({
    title: 'App',
    cells: [cell('home', 'a'), cell('cart', 'a'), cell('home', 'b')],
    skipped: [{ lane: 'safari-ios', reason: 'no simulator is booted' }],
    thumbHeight: 400,
  })
  expect(page.match(/<h2>/g)).toHaveLength(2)
  expect(page.indexOf('src="b/home.png"')).toBeLessThan(page.indexOf('<h2>cart</h2>'))
  expect(page).toContain('safari-ios: no simulator is booted')
})

test('text in a label cannot break the page', () => {
  const page = renderSheet({
    title: '<script>x</script>',
    cells: [cell('"><img src=x>', 'a')],
    skipped: [],
    thumbHeight: 400,
  })
  expect(page).not.toContain('<script>')
  expect(page).not.toContain('"><img')
})
