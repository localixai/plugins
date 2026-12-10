/**
 * A scenario aimed at a twin (`twin:<name>`): a desktop or phone app on its own screen. twin
 * does the hard parts itself — `twin do` glides the pointer and types at a pace, `twin record`
 * films at 60 fps with the pointer and click rings drawn, `twin record camera` zooms toward the
 * action — so this adapter translates steps, keeps the captions' times, and hands the camera
 * film to the same finish as a web film. Targets are points in the last full screenshot's pixels.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Aspect, Mark, Point, Scenario, Step, Target } from '@demo/contracts'
import { glideMs } from '@demo/core'

import { run } from './ffmpeg.ts'
import type { TwinTake } from './render.ts'
import { readJson, write } from './sys.ts'

const TITLE_MS = 1800

/** twin's camera presets by the film's shape. */
const PRESETS: { readonly [K in Aspect]: string } = {
  source: 'screen',
  '16:9': 'demo',
  '9:16': 'short',
  '1:1': 'square',
}

const twin = async (args: readonly string[]): Promise<unknown> => {
  const out = await run('twin', [...args, '--json'])
  return JSON.parse(out.slice(out.indexOf('{'))) as unknown
}

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined

interface Session {
  readonly name: string
  readonly dir: string
  origin: number
  pointer: Point
  readonly marks: Mark[]
}

const at = (session: Session): number => performance.now() - session.origin

/** Runs twin steps as one batch. */
const act = async (session: Session, steps: readonly object[]): Promise<void> => {
  const file = join(session.dir, 'step.json')
  await write(file, JSON.stringify(steps))
  await twin(['do', session.name, file])
}

const pointOf = (step: { readonly target: Target }): Point => {
  if (!('x' in step.target)) throw new Error('a twin target is a point [x, y] in screenshot pixels')
  return { x: step.target.x, y: step.target.y }
}

type Of<K extends Step['step']> = Extract<Step, { step: K }>

const STEPS: { readonly [K in Step['step']]: (session: Session, step: Of<K>) => Promise<void> } = {
  click: async (s, step) => {
    const to = pointOf(step)
    await act(s, [
      { click: [to.x, to.y], glide: Math.max(glideMs(s.pointer, to), 1) },
      { pause: 350 },
    ])
    s.pointer = to
  },
  hover: async (s, step) => {
    const to = pointOf(step)
    await act(s, [
      { move: [to.x, to.y], glide: Math.max(glideMs(s.pointer, to), 1) },
      { pause: 400 },
    ])
    s.pointer = to
  },
  type: async (s, step) => {
    if (step.into) await STEPS.click(s, { step: 'click', target: step.into })
    const keys: object[] = [{ type: step.text, cps: step.cps ?? 14 }]
    if (step.enter) keys.push({ pause: 250 }, { key: 'return' })
    await act(s, [...keys, { pause: 350 }])
  },
  press: (s, step) =>
    act(s, [{ key: step.key.toLowerCase().replace('meta', 'cmd') }, { pause: 400 }]),
  scroll: (s, step) =>
    act(s, [{ scroll: [s.pointer.x, s.pointer.y, step.by ?? 300] }, { pause: 300 }]),
  pause: (s, step) => act(s, [{ pause: step.ms }]),
  caption: async (s, step) => {
    const now = at(s)
    s.marks.push({
      kind: 'caption',
      text: step.text,
      at: now,
      ...(step.ms ? { until: now + step.ms } : {}),
      ...(step.hold ? { hold: true } : {}),
    })
  },
  chapter: async (s, step) => {
    s.marks.push({ kind: 'chapter', text: step.text, at: at(s) })
  },
  run: async (s, step) => {
    await run('twin', ['sh', s.name, '--', step.command])
  },
  goto: () => Promise.reject(new Error('goto is for web targets; a twin step opens apps with run')),
  waitFor: () => Promise.reject(new Error('waitFor is for web targets; use pause on a twin')),
}

const play = (session: Session, step: Step): Promise<void> =>
  (STEPS[step.step] as (session: Session, step: Step) => Promise<void>)(session, step)

export const filmTwin = async (scenario: Scenario, dir: string): Promise<{ recordMs: number }> => {
  const started = performance.now()
  const name = scenario.url.slice('twin:'.length)
  mkdirSync(join(dir, 'raw'), { recursive: true })
  const shown = await twin(['show', name])
  if (field(shown, 'state') !== 'running')
    throw new Error(`twin ${name} is not running: twin up ${name} --wait`)
  const session: Session = {
    name,
    dir,
    origin: performance.now(),
    pointer: { x: 400, y: 300 },
    marks: [],
  }
  await run('twin', ['screenshot', name, '-o', join(dir, 'setup.png')])
  for (const step of scenario.setup) await play(session, step)
  await twin([
    'record',
    'start',
    name,
    '--to',
    join(dir, 'raw'),
    '--fps',
    String(scenario.output.fps),
    '--clicks',
  ])
  session.origin = performance.now()
  session.marks.length = 0
  try {
    await act(session, [{ pause: scenario.title ? TITLE_MS : 500 }])
    for (const [index, step] of scenario.steps.entries()) {
      await play(session, step).catch((error: unknown) => {
        throw new Error(
          `step ${index} (${step.step}): ${(error as Error).message.split('\n')[0]}`,
          { cause: error },
        )
      })
    }
    await act(session, [{ pause: 1400 }])
  } finally {
    const stopped = await twin(['record', 'stop', name])
    await write(join(dir, 'stopped.json'), JSON.stringify(stopped, null, 2))
  }
  const stopped = await readJson<{ path: string; ms: number }>(join(dir, 'stopped.json'))
  const camera = await twin([
    'record',
    'camera',
    stopped.path,
    '--preset',
    PRESETS[scenario.output.aspect],
    '--zoom',
    String(scenario.output.zoom),
    '--keep-pauses',
    '--out',
    join(dir, 'camera.mp4'),
  ])
  const take: TwinTake = {
    output: scenario.output,
    titleMs: scenario.title ? TITLE_MS : 0,
    ...(scenario.title ? { title: scenario.title } : {}),
    video: String(field(camera, 'path')),
    duration: stopped.ms,
    marks: session.marks,
  }
  await write(join(dir, 'twin.json'), JSON.stringify(take, null, 2))
  return { recordMs: Math.round(performance.now() - started) }
}
