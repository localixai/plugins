/**
 * A browser pretending to be a device: the screen's pixel density, touch and mobile layout as a
 * context's options, and the safe-area insets (the notch, the home indicator) pushed to Chromium
 * through the DevTools protocol, which Playwright has no option for.
 */
import type { Device, Target } from '@test-anything/contracts'
import type { BrowserContext, BrowserContextOptions, Page } from 'playwright'

/** The context options a target asks for: its screen and colour scheme, and its device if any. */
export function contextOptions(target: Target): BrowserContextOptions {
  const { device } = target
  return {
    viewport: target.viewport,
    // Playwright asks for light unless told; with no scheme named, the app shows its own default.
    colorScheme: target.colorScheme ?? 'no-preference',
    ...(device === undefined
      ? {}
      : { deviceScaleFactor: device.scale, isMobile: device.mobile, hasTouch: device.touch }),
  }
}

/** Gives the page the device's safe-area insets, so `env(safe-area-inset-*)` reads them. */
export async function applyInsets(
  context: BrowserContext,
  page: Page,
  device: Device | undefined,
): Promise<void> {
  if (device === undefined || (device.insets.top === 0 && device.insets.bottom === 0)) return
  const cdp = await context.newCDPSession(page)
  await cdp
    .send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: device.insets.top, bottom: device.insets.bottom, left: 0, right: 0 },
    })
    // A browser without the call (older Chromium, a remote Edge) shows the page without insets.
    .catch(() => undefined)
}
