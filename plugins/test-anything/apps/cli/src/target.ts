/**
 * The app a session tests, from what the agent passes to `open`: an `http(s)://` address opens in a
 * browser, `twin:<name>:<app>` an app in a macOS twin. The screen size and colour scheme are the
 * agent's choice; ours are the defaults.
 */
import type { ColorScheme, Target } from '@test-anything/contracts'

export interface TargetChoice {
  readonly address: string
  /** `WIDTHxHEIGHT`; 1280x800 in a browser, the twin's display (1512x982) for an app. */
  readonly viewport?: string | undefined
  readonly colorScheme?: ColorScheme | undefined
  /** A twin only: a shell command run in the guest before the app opens. */
  readonly prepare?: string | undefined
  /** A twin only: start from a fresh clone of its base image. */
  readonly fresh?: boolean | undefined
}

function size(raw: string): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(raw)
  if (!match) throw new Error(`viewport must look like 1280x800, not ${raw}`)
  return { width: Number(match[1]), height: Number(match[2]) }
}

export function targetOf(choice: TargetChoice): Target {
  const twin = /^twin:([\w-]+):(.+)$/.exec(choice.address)
  if (twin) {
    return {
      driver: 'macos',
      twin: twin[1] ?? '',
      address: twin[2] ?? '',
      ...(choice.prepare === undefined ? {} : { prepare: choice.prepare }),
      ...(choice.fresh === true ? { fresh: true } : {}),
      viewport: size(choice.viewport ?? '1512x982'),
    }
  }
  if (!/^https?:\/\//.test(choice.address))
    throw new Error(`not an app to test: ${choice.address} (a URL, or twin:NAME:APP)`)
  return {
    driver: 'web',
    address: choice.address,
    viewport: size(choice.viewport ?? '1280x800'),
    ...(choice.colorScheme === undefined ? {} : { colorScheme: choice.colorScheme }),
  }
}
