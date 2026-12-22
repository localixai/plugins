/**
 * Flow files are parsed at the edge: a good one comes back whole, a bad one names the first field
 * that is wrong, with its path.
 */
import { expect, test } from 'bun:test'

import { parseFlow } from '../src/parse.ts'

const good = {
  format: 'test-anything/flow@1',
  name: 'n',
  persona: 'p',
  target: { driver: 'web', address: 'http://x/', viewport: { width: 390, height: 844 } },
  steps: [
    { action: 'open', value: '/', checkpoint: { url: '/', aria: '- main', console: [] } },
    {
      action: 'click',
      locator: { role: 'button', name: 'Go', within: { role: 'article', name: 'A' } },
      checkpoint: { url: '/', aria: '- main', console: ['boom'], screenshot: 'b/step-2.png' },
    },
  ],
}

test('a good flow parses whole', () => {
  const parsed = parseFlow(good)
  expect(parsed).toEqual({ ok: true, value: good as never })
})

test('a bad flow names the first wrong field', () => {
  const bad = { ...good, steps: [{ ...good.steps[0], action: 'hover' }] }
  expect(parseFlow(bad)).toEqual({
    ok: false,
    error:
      'flow.steps[0].action: expected one of open, click, fill, press, select, check, back, expect, tap, swipe, type, run',
  })
  expect(parseFlow({ ...good, format: 'x' }).ok).toBe(false)
  expect(
    parseFlow({ ...good, target: { ...good.target, viewport: { width: -1, height: 2 } } }),
  ).toEqual({
    ok: false,
    error: 'flow.target.viewport.width: expected a whole number',
  })
})

test('a flow keeps the colour scheme it was recorded in, and only a known one', () => {
  const dark = parseFlow({ ...good, target: { ...good.target, colorScheme: 'dark' } })
  expect(dark.ok && dark.value.target.colorScheme).toBe('dark')
  expect(parseFlow({ ...good, target: { ...good.target, colorScheme: 'sepia' } }).ok).toBe(false)
})

test('a flow keeps the device it was recorded on, so a replay sees the same screen', () => {
  const device = {
    name: 'iphone-17',
    scale: 3,
    mobile: true,
    touch: true,
    insets: { top: 59, bottom: 34 },
  }
  const parsed = parseFlow({ ...good, target: { ...good.target, device } })
  expect(parsed.ok && parsed.value.target.device).toEqual(device)
  const bad = { ...device, insets: { top: 59 } }
  expect(parseFlow({ ...good, target: { ...good.target, device: bad } })).toEqual({
    ok: false,
    error: 'flow.target.device.insets.bottom: expected a whole number',
  })
})
