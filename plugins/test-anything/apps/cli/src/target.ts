/**
 * The app a session tests, from what the agent passes to `open`: an `http(s)://` address opens in a
 * browser, `twin:<name>:<app>` an app on a twin, whose system twin says (`desk/system.ts`). The
 * screen size and colour scheme are the agent's choice; ours are the defaults.
 */
import type { ColorScheme, SystemName, Target } from '@test-anything/contracts'
import { resolveDevices } from '@test-anything/core'

export interface TargetChoice {
  readonly address: string
  /** `WIDTHxHEIGHT`; 1280x800 in a browser, the size of the tester's own look on a twin. */
  readonly viewport?: string | undefined
  readonly colorScheme?: ColorScheme | undefined
  /** A browser only: a device preset (`iphone-17`) or a size; sets the screen, density and touch. */
  readonly device?: string | undefined
  /** A twin only: a shell command run on the machine once the app is up. */
  readonly prepare?: string | undefined
  /** A twin only: start from a fresh clone of it. */
  readonly fresh?: boolean | undefined
  /** A twin only: the system, for a machine attached by its screen (twin knows the others). */
  readonly os?: SystemName | undefined
  /** Windows only: the command that runs PowerShell on the machine (`ssh -p 2222 me@127.0.0.1`). */
  readonly shell?: string | undefined
}

/** The twin a `twin:<name>:<app>` address names, or undefined for a web address. */
export function twinOf(address: string): { twin: string; app: string } | undefined {
  const twin = /^twin:([\w.-]+):(.+)$/.exec(address)
  return twin ? { twin: twin[1] ?? '', app: twin[2] ?? '' } : undefined
}

/** The size the tester's own picture of each system is taken at, in the screen's points. */
const LOOK: Readonly<Record<SystemName, string>> = {
  macos: '1512x982',
  linux: '1280x800',
  windows: '1280x800',
  android: '412x915',
  ios: '402x874',
}

function size(raw: string): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(raw)
  if (!match) throw new Error(`viewport must look like 1280x800, not ${raw}`)
  return { width: Number(match[1]), height: Number(match[2]) }
}

/** The target: on a twin when `system` is given (the twin's, from `systemOf`), else in a browser. */
export function targetOf(choice: TargetChoice, system?: SystemName): Target {
  const twin = twinOf(choice.address)
  if (twin === undefined) return webTarget(choice)
  if (system === undefined) throw new Error(`which system ${twin.twin} runs is not known`)
  if (system === 'windows' && choice.shell === undefined)
    throw new Error(
      'a Windows app needs shell: the command that runs PowerShell on the machine (twin runs no agent there; see the skill)',
    )
  return {
    driver: system,
    twin: twin.twin,
    address: twin.app,
    ...(choice.prepare === undefined ? {} : { prepare: choice.prepare }),
    ...(choice.shell === undefined ? {} : { shell: choice.shell }),
    ...(choice.fresh === true ? { fresh: true } : {}),
    viewport: size(choice.viewport ?? LOOK[system]),
  }
}

/** A browser target: the address, and the screen from a device preset or a size. */
function webTarget(choice: TargetChoice): Target {
  if (!/^https?:\/\//.test(choice.address))
    throw new Error(`not an app to test: ${choice.address} (a URL, or twin:NAME:APP)`)
  const device = choice.device === undefined ? undefined : resolveDevices([choice.device])
  if (device?.ok === false) throw new Error(device.error)
  const preset = device?.value[0]
  return {
    driver: 'web',
    address: choice.address,
    viewport:
      preset === undefined
        ? size(choice.viewport ?? '1280x800')
        : { width: preset.width, height: preset.height },
    ...(preset === undefined ? {} : { device: preset.device }),
    ...(choice.colorScheme === undefined ? {} : { colorScheme: choice.colorScheme }),
  }
}
