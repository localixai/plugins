/** The scenario parser: defaults filled in, every problem reported with its path. */
import { expect, test } from 'bun:test'

import { captionsOf, glideMs, parseScenario, typingDelays } from '../src/index.ts'

test('a small scenario parses with the defaults', () => {
  const parsed = parseScenario({
    url: 'http://localhost:5173',
    steps: [
      { click: { role: 'button', name: 'New note' } },
      { type: 'Groceries', into: { placeholder: 'Title' }, enter: true },
      { caption: 'Notes save as you type' },
      { scroll: 600 },
      { click: [10, 20] },
    ],
  })
  expect(parsed.ok).toBe(true)
  if (!parsed.ok) return
  expect(parsed.value.viewport).toEqual({ width: 1280, height: 720, scale: 2 })
  expect(parsed.value.theme).toBe('dark')
  expect(parsed.value.steps[1]).toEqual({
    step: 'type',
    text: 'Groceries',
    into: { by: 'placeholder', value: 'Title' },
    enter: true,
  })
  expect(parsed.value.steps[4]).toEqual({ step: 'click', target: { by: 'point', x: 10, y: 20 } })
})

test('every problem is reported with its path', () => {
  const parsed = parseScenario({
    url: '',
    steps: [{ click: { rol: 'button' } }, { pause: -1 }, { hover: 'a', click: 'b' }, 7],
  })
  expect(parsed.ok).toBe(false)
  if (parsed.ok) return
  expect(parsed.error).toEqual([
    'url: an address, or twin:<name>',
    'steps[0].click: a target needs one of role, label, placeholder, text, testId, selector',
    'steps[1].pause: takes 0 to 60000 ms',
    'steps[2].a step has exactly one of goto, click, hover, type, press, scroll, waitFor, pause, caption, chapter, run; found 2',
    'steps[3].a step is an object such as {"click": {"role": "button"}}',
  ])
})

test('a phone film gets a phone viewport', () => {
  const parsed = parseScenario({ url: 'x', output: { aspect: '9:16' }, steps: [{ pause: 1 }] })
  expect(parsed.ok && parsed.value.viewport).toEqual({ width: 390, height: 844, scale: 3 })
})

test('typing is uneven but the same every take, near the asked speed', () => {
  const text = 'Buy oat milk, eggs and coffee beans.'
  const delays = typingDelays(text, 12)
  expect(typingDelays(text, 12)).toEqual(delays)
  expect(new Set(delays).size).toBeGreaterThan(5)
  const mean = delays.reduce((a, b) => a + b, 0) / delays.length
  expect(mean).toBeGreaterThan((1000 / 12) * 0.8)
  expect(mean).toBeLessThan((1000 / 12) * 1.5)
})

test('a longer glide takes longer, and none takes more than a second', () => {
  const o = { x: 0, y: 0 }
  expect(glideMs(o, { x: 100, y: 0 })).toBeLessThan(glideMs(o, { x: 800, y: 0 }))
  expect(glideMs(o, { x: 5000, y: 5000 })).toBeLessThanOrEqual(950)
  expect(glideMs(o, o)).toBe(0)
})

test('a chapter title is a signpost; a caption shows for its reading time', () => {
  const marks = [
    { kind: 'chapter' as const, text: 'Add cards', at: 1000 },
    { kind: 'caption' as const, text: 'Short', at: 9000 },
    { kind: 'caption' as const, text: 'Next', at: 15_000 },
  ]
  const shown = captionsOf(marks, [], 20_000)
  expect(shown[0]?.end).toBe(1000 + 1600)
  expect(shown[1]?.end).toBe(9000 + 2000)
  expect(shown[2]?.end).toBe(15_000 + 2000)
})

test('zoom: false keeps a step wide, and only steps the camera comes in for take it', () => {
  const parsed = parseScenario({
    url: 'http://localhost:5173',
    steps: [
      { hover: { text: 'Pricing' }, zoom: false },
      { scroll: 300, zoom: true },
    ],
  })
  expect(parsed.ok && parsed.value.steps).toEqual([
    { step: 'hover', target: { by: 'text', value: 'Pricing' }, zoom: false },
    { step: 'scroll', by: 300 },
  ])
  const wrong = parseScenario({ url: 'x', steps: [{ pause: 300, zoom: false }] })
  expect(wrong.ok).toBe(false)
})
