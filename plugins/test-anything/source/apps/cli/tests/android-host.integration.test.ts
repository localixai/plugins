/**
 * How the Android lane treats the device, against a pretend `twin` and `adb`: it starts a stopped
 * twin and stops it again, leaves a running one running, finds the twin's own emulator among
 * several, forwards Chrome's DevTools socket and the app's port, and puts the screen back.
 */
import { expect, setDefaultTimeout, test } from 'bun:test'

import { screenOf } from '@test-anything/core'
import { PRESETS } from '@test-anything/core'

import { AndroidHost, androidTwins, findTools } from '../src/matrix/android-host.ts'
import { androidLane } from '../src/matrix/android.ts'
import { installFakes } from './support/fake-android.ts'

// Each test starts a score of small scripts it has just written: on a busy Mac the system checks
// every new one before it runs, which can take seconds.
setDefaultTimeout(60_000)

const SAVED_PATH = process.env['PATH']

async function visit(state: 'running' | 'stopped'): Promise<string[]> {
  const fake = installFakes(state)
  try {
    const tools = findTools()
    if (tools.twin === undefined || tools.adb === undefined) throw new Error('fakes not found')
    const [twin] = await androidTwins(tools.twin)
    if (twin === undefined) throw new Error('no twin')
    const host = await AndroidHost.open({ twin: tools.twin, adb: tools.adb }, twin)
    const endpoint = await host.chrome()
    await host.reach('4200')
    await host.screen({ width: 1080, height: 2400, density: 420 })
    await host.release()
    expect(endpoint).toMatch(/^http:\/\/127\.0\.0\.1:4\d{3}$/)
    return fake.calls()
  } finally {
    process.env['PATH'] = SAVED_PATH
  }
}

test('a stopped twin is started for the run and stopped after it', async () => {
  const calls = await visit('stopped')
  expect(calls).toContain('twin up droid --wait')
  expect(calls.at(-1)).toBe('twin down droid')
})

test('a running twin is left running', async () => {
  const calls = await visit('running')
  expect(calls.some((call) => call.startsWith('twin up'))).toBe(false)
  expect(calls.some((call) => call.startsWith('twin down'))).toBe(false)
})

test("the twin's own emulator is the one driven, not the other emulator", async () => {
  const calls = await visit('running')
  expect(
    calls
      .filter((call) => call.includes('wm size'))
      .every((call) => call.includes('emulator-5554')),
  ).toBe(true)
  expect(
    calls.some((call) => call.includes('forward tcp:') && call.includes('emulator-5554')),
  ).toBe(true)
  expect(calls).toContain('adb -s emulator-5554 reverse tcp:4200 tcp:4200')
})

test('the screen, the forwards and the reverses are put back as found', async () => {
  const calls = await visit('running')
  const at = (text: string): number => calls.findIndex((call) => call.includes(text))
  expect(at('wm size reset')).toBeGreaterThan(at('wm size 1080x2400'))
  expect(at('wm density reset')).toBeGreaterThan(-1)
  expect(at('forward --remove')).toBeGreaterThan(at('wm size reset'))
  expect(at('reverse --remove tcp:4200')).toBeGreaterThan(-1)
})

test('a preset becomes the screen size and density the device is set to', () => {
  const fold = PRESETS.find((item) => item.device.name === 'fold-closed')
  if (fold === undefined) throw new Error('no preset')
  expect(screenOf(fold)).toEqual({ width: 903, height: 2315, density: 420 })
})

test('the lane says why it cannot run when there is no twin or no phone', async () => {
  const fake = installFakes('running')
  try {
    const laptops = PRESETS.filter((item) => !item.device.mobile)
    expect(await androidLane.unavailable({ devices: laptops })).toContain('no desktop screen')
    expect(await androidLane.unavailable({ devices: PRESETS, twin: 'nope' })).toContain(
      'no Android twin named nope',
    )
    expect(await androidLane.unavailable({ devices: PRESETS })).toBeUndefined()
  } finally {
    process.env['PATH'] = SAVED_PATH
    expect(fake.calls().length).toBeGreaterThan(0)
  }
})
