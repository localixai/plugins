/**
 * The browser lane: one session per device and colour scheme, each a Chromium-family browser with
 * that device's screen, density, touch and safe areas emulated, walking the screens one after
 * another with the detectors looking. It runs on the same web driver as every other session, so
 * what it records is a flow that `replay` walks again with no model, on that device. The same code
 * serves Chromium here and Edge on a Windows machine reached through its DevTools endpoint.
 */
import { join } from 'node:path'

import type { ColorScheme, LaneName, Target } from '@test-anything/contracts'
import { parseFlow } from '@test-anything/contracts'
import type { Preset } from '@test-anything/core'

import type { BrowserChoice, Session } from '../driver.ts'
import { StepError } from '../driver.ts'
import { asBugs } from '../findings.ts'
import { Recorder } from '../recorder.ts'
import { openSession } from '../session.ts'
import { readJson } from '../sys.ts'
import type { Job, Lane, Screen, Shot } from './lane.ts'
import { MATRIX_DETECTORS } from './lane.ts'

/** A name safe in a file name. */
const slug = (text: string): string => text.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '')

const SETTLE_TEXT_MS = 8000

function targetFor(job: Job, preset: Preset, scheme: ColorScheme): Target {
  return {
    driver: 'web',
    address: job.base,
    viewport: { width: preset.width, height: preset.height },
    device: preset.device,
    colorScheme: scheme,
  }
}

interface Taken {
  readonly screen: string
  readonly file: string
  readonly findings: number
}

/** Brings a session to `screen`, waits for its text, and takes its picture. */
async function shoot(
  session: Session,
  recorder: Recorder,
  screen: Screen,
  job: Job,
): Promise<Taken> {
  const before = session.detected().length
  recorder.steps.push(await session.act({ action: 'open', value: screen.url }))
  if (screen.waitFor !== undefined) await session.waitFor(screen.waitFor, SETTLE_TEXT_MS)
  for (const control of screen.click ?? []) {
    const draft = {
      action: 'click' as const,
      locator: { role: control.role ?? 'button', name: control.name },
    }
    await session.perform({ ...draft, checkpoint: { url: '', aria: '', console: [] } })
    recorder.steps.push({ ...draft, checkpoint: await session.checkpoint() })
  }
  await session.painted(job.settleMs)
  const file = `${slug(screen.name) || 'screen'}.png`
  await session.screenshot(join(recorder.out, file), job.full)
  return { screen: screen.name, file, findings: session.detected().length - before }
}

/** Walks a recorded flow on this device; each step that changes the screen is a picture. */
async function walkFlow(
  session: Session,
  recorder: Recorder,
  flowFile: string,
  job: Job,
): Promise<Taken[]> {
  const parsed = parseFlow(await readJson(flowFile))
  if (!parsed.ok) return []
  const taken: Taken[] = []
  for (const [at, step] of parsed.value.steps.entries()) {
    const before = session.detected().length
    try {
      await session.perform(step)
      await session.checkpoint()
    } catch (error) {
      if (error instanceof StepError) break
      throw error
    }
    if (step.action === 'fill' || step.action === 'expect' || step.action === 'press') continue
    const screen = `${parsed.value.name} #${at + 1} ${step.action}`
    const file = `${slug(screen)}.png`
    await session.painted(job.settleMs)
    await session.screenshot(join(recorder.out, file), job.full)
    taken.push({ screen, file, findings: session.detected().length - before })
  }
  return taken
}

/** Which lane a session belongs to and which browser it uses. */
interface Via {
  readonly lane: LaneName
  readonly choice: BrowserChoice
}

async function oneDevice(job: Job, via: Via, preset: Preset, scheme: ColorScheme): Promise<Shot[]> {
  const target = targetFor(job, preset, scheme)
  const name = job.run.label(
    scheme === 'no-preference'
      ? `matrix-${preset.device.name}`
      : `matrix-${preset.device.name}-${scheme}`,
  )
  const recorder = new Recorder(join(job.run.dir, name), name, target)
  const session = await openSession(target, {
    evidenceDir: recorder.out,
    detectors: { ...job.detectors, only: job.detectors.only ?? MATRIX_DETECTORS },
    browser: via.choice,
    deterministic: job.deterministic,
  })
  const taken: Taken[] = []
  try {
    for (const screen of job.screens) taken.push(await shoot(session, recorder, screen, job))
    for (const flow of job.flows) taken.push(...(await walkFlow(session, recorder, flow, job)))
  } finally {
    const durationMs = session.elapsedMs()
    await session.close()
    recorder.detected = asBugs(name, session.detected())
    recorder.finished = true
    recorder.summary = `${preset.device.name} ${preset.width}×${preset.height}, ${scheme}: ${taken.length} screens, ${recorder.detected.length} findings`
    await recorder.save()
    const file = {
      persona: name,
      target,
      steps: recorder.steps,
      bugs: [],
      detected: recorder.detected,
      finished: true,
      summary: recorder.summary,
    }
    await job.run.addSession(file, recorder.out, durationMs)
  }
  const size = `${preset.width}×${preset.height}`
  return taken.map((item) => ({
    ...item,
    file: join(name, item.file),
    device: preset.device.name,
    scheme: scheme === 'no-preference' ? 'default' : scheme,
    size,
    lane: via.lane,
  }))
}

/** A lane over a Chromium-family browser; `choice` says which and how it is reached. */
export function browserLane(lane: LaneName, choice: (job: Job) => BrowserChoice): Lane {
  return {
    unavailable: () => Promise.resolve(undefined),
    async run(job) {
      const shots: Shot[] = []
      for (const preset of job.devices)
        for (const scheme of job.schemes)
          shots.push(...(await oneDevice(job, { lane, choice: choice(job) }, preset, scheme)))
      return shots
    },
  }
}
