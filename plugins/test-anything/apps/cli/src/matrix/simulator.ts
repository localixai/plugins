/**
 * The Safari lane: real Safari in an iOS Simulator that is already booted. The page opens with
 * `simctl openurl` and the screen is read with `simctl io screenshot`, so what is seen is what a
 * person on that iPhone or iPad sees, system bars and all. Safari has no DevTools endpoint here,
 * so this lane takes pictures only: the detectors run in the Chromium lane. A simulator is shared
 * with whoever booted it, so this lane never boots, shuts down, erases or re-themes one. `simctl`
 * cannot close a Safari tab: an address already open reuses its tab, any other opens a new one, and
 * this lane leaves every tab as it is, its own too.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { run, sleep } from '../sys.ts'
import type { Job, Lane, Shot } from './lane.ts'

/** How long a page may keep changing before its picture is taken anyway. */
const CAP_MS = 20_000
const FIRST_MS = 2500
const AGAIN_MS = 1200

interface Booted {
  readonly name: string
  readonly udid: string
}

async function simctl(args: readonly string[]): Promise<{ code: number; stdout: string }> {
  const ran = await run(['xcrun', 'simctl', ...args], { timeoutMs: 30_000 }).catch(() => undefined)
  return { code: ran?.code ?? 127, stdout: ran?.stdout ?? '' }
}

/** The simulators that are booted now. */
async function booted(): Promise<Booted[]> {
  const listed = await simctl(['list', 'devices', 'booted', '--json'])
  if (listed.code !== 0) return []
  const parsed = JSON.parse(listed.stdout) as { devices: Record<string, Booted[]> }
  return Object.values(parsed.devices).flat()
}

/** The picture's size in pixels, read from the PNG header. */
function pixels(file: string): string {
  const head = readFileSync(file)
  return `${head.readUInt32BE(16)}×${head.readUInt32BE(20)} px`
}

/**
 * Takes the screen once the page has shown: the picture differs from the one before the address
 * was opened and then holds still for two looks in a row. A page that is still loading is blank
 * and holds still too, so holding still alone is not enough. At the cap the last picture is kept.
 */
async function settled(udid: string, file: string, before: Buffer | undefined): Promise<void> {
  const grab = async (): Promise<Buffer> => {
    await simctl(['io', udid, 'screenshot', '--type=png', file])
    return readFileSync(file)
  }
  const start = Date.now()
  await sleep(FIRST_MS)
  let last = await grab()
  while (Date.now() - start < CAP_MS) {
    await sleep(AGAIN_MS)
    const now = await grab()
    if (now.equals(last) && (before === undefined || !now.equals(before))) return
    last = now
  }
}

/** `light` or `dark`, as the simulator is set now; it is read, never changed. */
async function appearance(udid: string): Promise<string> {
  const said = (await simctl(['ui', udid, 'appearance'])).stdout.trim()
  return said === 'dark' || said === 'light' ? said : 'unknown'
}

export const simulatorLane: Lane = {
  async unavailable() {
    const ran = await simctl(['help'])
    if (ran.code !== 0)
      return 'xcrun simctl is not available: install Xcode and run `xcode-select -s <Xcode>/Contents/Developer` (or set DEVELOPER_DIR)'
    if ((await booted()).length === 0)
      return 'no iOS Simulator is booted: boot one with `xcrun simctl boot <name>`'
    return undefined
  },
  async run(job: Job) {
    const shots: Shot[] = []
    const dir = join(job.run.dir, 'safari-ios')
    mkdirSync(dir, { recursive: true })
    for (const sim of await booted()) {
      const scheme = await appearance(sim.udid)
      const label = sim.name
        .replace(/[^\w]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase()
      for (const screen of job.screens) {
        const file = join(dir, `${label}-${screen.name.replace(/[^\w-]+/g, '-')}.png`)
        await simctl(['io', sim.udid, 'screenshot', '--type=png', file])
        const before = readFileSync(file)
        await simctl(['openurl', sim.udid, screen.url])
        await settled(sim.udid, file, before)
        shots.push({
          screen: screen.name,
          device: sim.name,
          scheme,
          size: pixels(file),
          lane: 'safari-ios',
          file: join('safari-ios', file.slice(dir.length + 1)),
          findings: 0,
        })
      }
    }
    return shots
  },
}
