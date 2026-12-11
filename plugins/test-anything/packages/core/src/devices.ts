/**
 * The devices a web app is tried on, as presets with real CSS sizes: phones from 320 to 440 wide,
 * a foldable closed and open, tablets in both turns, laptops. A request names presets, groups of
 * them, or a bare `WIDTHxHEIGHT`; the table is ours, any size is the caller's to ask for. No I/O.
 */
import type { Device, Result } from '@test-anything/contracts'

export const DEVICE_GROUPS = ['phones', 'foldables', 'tablets', 'laptops'] as const
export type DeviceGroup = (typeof DEVICE_GROUPS)[number]

export interface Preset {
  readonly group: DeviceGroup
  readonly width: number
  readonly height: number
  readonly device: Device
}

const NONE = { top: 0, bottom: 0 }
/** An iPhone with a Dynamic Island and the home indicator. */
const ISLAND = { top: 59, bottom: 34 }
const IPAD = { top: 24, bottom: 20 }

function preset(
  group: DeviceGroup,
  name: string,
  size: readonly [number, number],
  options: { scale: number; mobile?: boolean; insets?: Device['insets'] },
): Preset {
  const mobile = options.mobile ?? group !== 'laptops'
  return {
    group,
    width: size[0],
    height: size[1],
    device: { name, scale: options.scale, mobile, touch: mobile, insets: options.insets ?? NONE },
  }
}

export const PRESETS: readonly Preset[] = [
  preset('phones', 'phone-320', [320, 568], { scale: 2 }),
  preset('phones', 'galaxy-360', [360, 800], { scale: 3 }),
  preset('phones', 'iphone-se', [375, 667], { scale: 2 }),
  preset('phones', 'iphone-14', [390, 844], { scale: 3, insets: { top: 47, bottom: 34 } }),
  preset('phones', 'pixel-412', [412, 915], { scale: 2.625 }),
  preset('phones', 'iphone-17', [402, 874], { scale: 3, insets: ISLAND }),
  preset('phones', 'iphone-max-430', [430, 932], { scale: 3, insets: ISLAND }),
  preset('foldables', 'fold-closed', [344, 882], { scale: 2.625 }),
  preset('foldables', 'fold-open', [700, 840], { scale: 2 }),
  preset('tablets', 'tablet-768', [768, 1024], { scale: 2, insets: IPAD }),
  preset('tablets', 'ipad-air-820', [820, 1180], { scale: 2, insets: IPAD }),
  preset('tablets', 'tablet-1024-land', [1024, 768], { scale: 2, insets: IPAD }),
  preset('tablets', 'ipad-air-1180-land', [1180, 820], { scale: 2, insets: IPAD }),
  preset('tablets', 'ipad-pro-1366-land', [1366, 1024], { scale: 2, insets: IPAD }),
  preset('laptops', 'laptop-1280', [1280, 800], { scale: 2 }),
  preset('laptops', 'laptop-1440', [1440, 900], { scale: 2 }),
  preset('laptops', 'laptop-1920', [1920, 1080], { scale: 1 }),
]

/** The default spread: one of each kind of screen, so a first look is a handful of cells. */
export const CORE_DEVICES: readonly string[] = [
  'iphone-se',
  'iphone-17',
  'fold-closed',
  'tablet-768',
  'laptop-1440',
]

const SIZE = /^(\d{2,5})x(\d{2,5})$/

/** A phone-sized bare size is touch and mobile; anything wider than a tablet is a desktop. */
function adHoc(width: number, height: number): Preset {
  const group = width < 700 ? 'phones' : width < 1400 ? 'tablets' : 'laptops'
  return preset(group, `${width}x${height}`, [width, height], {
    scale: 2,
    mobile: group !== 'laptops',
  })
}

/** The presets a request names: a preset, a group (`phones`), `all`, `core`, or `390x844`. */
export function resolveDevices(tokens: readonly string[]): Result<Preset[], string> {
  const found = new Map<string, Preset>()
  for (const token of tokens) {
    const name = token.trim().toLowerCase()
    const size = SIZE.exec(name)
    const group = DEVICE_GROUPS.find((item) => item === name)
    const named = PRESETS.filter((item) => item.device.name === name)
    const chosen: readonly Preset[] =
      name === 'all'
        ? PRESETS
        : name === 'core'
          ? PRESETS.filter((item) => CORE_DEVICES.includes(item.device.name))
          : group !== undefined
            ? PRESETS.filter((item) => item.group === group)
            : size !== null
              ? [adHoc(Number(size[1]), Number(size[2]))]
              : named
    if (chosen.length === 0)
      return {
        ok: false,
        error: `unknown device ${token}: use ${PRESETS.map((item) => item.device.name).join(', ')}, a group (${DEVICE_GROUPS.join(', ')}), all, core, or WIDTHxHEIGHT`,
      }
    for (const item of chosen) found.set(item.device.name, item)
  }
  return { ok: true, value: [...found.values()] }
}

/** The physical screen an Android device is set to for a preset: pixels and dots per inch. */
export function screenOf(item: Preset): {
  readonly width: number
  readonly height: number
  readonly density: number
} {
  return {
    width: Math.round(item.width * item.device.scale),
    height: Math.round(item.height * item.device.scale),
    density: Math.round(item.device.scale * 160),
  }
}
