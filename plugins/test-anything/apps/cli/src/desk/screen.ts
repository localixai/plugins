/**
 * The screen of any twin, through the `twin` command: taps, swipes, typing and keys, pictures and
 * video. A tap is given in the pixels of the tester's last look (where it saw the thing) and is
 * turned into the screen's pixels here, never by twin's memory of its last picture, which evidence
 * pictures change; the screen pixel is what a flow keeps, so a replay presses the same place
 * whatever size the tester looked at.
 */
import { readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { pointsOf } from '@test-anything/core'

import { StepError } from '../driver.ts'
import { run } from '../sys.ts'

/** Per twin: the width of the last picture taken, and of the screen itself, both in pixels. */
const widths = new Map<string, { shot?: number; screen?: number }>()

/** A PNG's width, from its header. */
async function widthOf(file: string): Promise<number> {
  return (await readFile(file)).readUInt32BE(16)
}

/** Shot pixels per screen pixel for the last picture of this twin (1 before any). */
function scaleOf(name: string): number {
  const known = widths.get(name)
  return known?.shot === undefined || known.screen === undefined ? 1 : known.shot / known.screen
}

/** The screen's own width, read once from a picture at full size before any other picture. */
async function measure(name: string): Promise<void> {
  if (widths.get(name)?.screen !== undefined) return
  const file = join(tmpdir(), `test-anything-${process.pid}-${name}-screen.png`)
  await twin(['screenshot', name, '-o', file, '--scale', '1'])
  widths.set(name, { screen: await widthOf(file) })
  await rm(file, { force: true })
}

async function twin(args: readonly string[]): Promise<string> {
  const ran = await run(['twin', ...args])
  if (ran.code !== 0) throw new StepError(`twin ${args[0]}: ${ran.stderr.trim() || 'failed'}`)
  return ran.stdout
}

function numbers(value: string | undefined, count: 2 | 4, action: string): number[] {
  const parsed = pointsOf(value, count)
  if (!parsed.ok) throw new StepError(`${action}: ${parsed.error}`)
  return parsed.value
}

/** Which pixels a point is read in: the last picture's (the tester's) or the screen's (a replay). */
export type Space = 'shot' | 'screen'

/** Taps at `x,y`; returns the screen pixel pressed, as `x,y`. */
export async function tap(name: string, value: string | undefined, space: Space): Promise<string> {
  const scale = space === 'screen' ? 1 : scaleOf(name)
  const [x = 0, y = 0] = numbers(value, 2, 'tap').map((n) => Math.round(n / scale))
  await twin(['click', name, String(x), String(y), '--space', 'screen'])
  return `${x},${y}`
}

/** Swipes from one point to another; returns both as screen pixels, `x1,y1,x2,y2`. */
export async function swipe(
  name: string,
  value: string | undefined,
  space: Space,
): Promise<string> {
  const points = numbers(value, 4, 'swipe')
  const scale = space === 'screen' ? 1 : scaleOf(name)
  const screen = points.map((n) => Math.round(n / scale))
  await twin(['drag', name, ...screen.map(String), '--space', 'screen'])
  return screen.join(',')
}

/** Types text into whatever has the focus. */
export async function type(name: string, text: string): Promise<void> {
  await twin(['type', name, text])
}

/** A key or a chord (`return`, `escape`, `cmd+t`; `back` and `gohome` on a phone). */
export async function key(name: string, combo: string): Promise<void> {
  await twin(['key', name, combo])
}

/**
 * A picture of the screen, at most `max` pixels on its long side (twin's 1568 when absent). The
 * tester's own look is the space its next tap or swipe is read in, so its width is kept; a picture
 * for evidence leaves that space as it was.
 */
export async function picture(
  name: string,
  file: string,
  max: number | undefined,
  look: boolean,
): Promise<void> {
  await measure(name)
  await twin(['screenshot', name, '-o', file, ...(max === undefined ? [] : ['--max', String(max)])])
  if (look) widths.set(name, { ...widths.get(name), shot: await widthOf(file) })
}

/** Starts recording into `dir`; the video's path. */
export async function startVideo(name: string, dir: string): Promise<string | undefined> {
  const said = (await run(['twin', 'record', 'start', name, '--to', dir])).stdout
  return /recording into (\S+)/.exec(said)?.[1]
}

export async function stopVideo(name: string): Promise<void> {
  await run(['twin', 'record', 'stop', name])
}
