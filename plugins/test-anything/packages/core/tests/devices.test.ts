/**
 * The device presets: a request names presets, groups, `core`, `all` or a bare size, and an
 * unknown name is refused with the list of valid ones.
 */
import { expect, test } from 'bun:test'

import { CORE_DEVICES, PRESETS, resolveDevices } from '@test-anything/core'

const names = (tokens: string[]): string[] => {
  const result = resolveDevices(tokens)
  if (!result.ok) throw new Error(result.error)
  return result.value.map((preset) => preset.device.name)
}

test('a group is every preset of that kind, and a name is that one', () => {
  expect(names(['foldables'])).toEqual(['fold-closed', 'fold-open'])
  expect(names(['iphone-17'])).toEqual(['iphone-17'])
  expect(names(['core'])).toEqual([...CORE_DEVICES])
  expect(names(['all'])).toHaveLength(PRESETS.length)
})

test('a request names a device once however often it is asked for', () => {
  expect(names(['phones', 'iphone-17', 'phones'])).toEqual(names(['phones']))
})

test('a bare size is a device: a phone width is touch, a wide one a desktop', () => {
  const result = resolveDevices(['390x844', '1600x900'])
  if (!result.ok) throw new Error(result.error)
  const [phone, desktop] = result.value
  expect(phone?.device).toMatchObject({ mobile: true, touch: true })
  expect(desktop?.device).toMatchObject({ mobile: false, touch: false })
})

test('an unknown device is refused and the valid ones are listed', () => {
  const result = resolveDevices(['iphone-99'])
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error).toContain('iphone-17')
})

test('the presets cover the screens the matrix promises, each once', () => {
  const widths = new Set(PRESETS.map((preset) => `${preset.width}x${preset.height}`))
  for (const size of [
    '344x882',
    '700x840',
    '768x1024',
    '820x1180',
    '1024x768',
    '1180x820',
    '1366x1024',
  ])
    expect(widths.has(size)).toBe(true)
  expect(new Set(PRESETS.map((preset) => preset.device.name)).size).toBe(PRESETS.length)
})
