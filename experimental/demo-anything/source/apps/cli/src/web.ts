/**
 * A web scenario, filmed or checked: the page opened and prepared off camera (its address, the
 * setup steps), then the steps played. Filming leaves a take folder; checking leaves only a
 * verdict per step, in seconds, with the page's accessibility tree when a step fails.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Scenario, Step } from '@demo/contracts'

import type { Stage } from './browser.ts'
import { closeStage, openStage } from './browser.ts'
import { concatList, now, startCapture } from './capture.ts'
import type { Player } from './play.ts'
import { playStep } from './play.ts'
import type { Take } from './edit.ts'
import { write } from './sys.ts'

const TITLE_MS = 1800

const prepare = async (scenario: Scenario): Promise<{ stage: Stage; player: Player }> => {
  const stage = await openStage(scenario)
  await stage.page.goto(scenario.url, { waitUntil: 'load' })
  await stage.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
  const { width, height } = scenario.viewport
  const pointer = { x: Math.round(width * 0.62), y: Math.round(height * 0.62) }
  await stage.page.mouse.move(pointer.x, pointer.y)
  const player: Player = {
    page: stage.page,
    base: scenario.url,
    film: false,
    origin: now(),
    pointer,
    events: [],
    marks: [],
    glances: [],
    warnings: [],
  }
  for (const step of scenario.setup) await playStep(player, step)
  return { stage, player }
}

const label = (step: Step): string => {
  const { step: name, ...rest } = step
  return `${name} ${JSON.stringify(rest)}`
}

export interface StepResult {
  readonly index: number
  readonly step: string
  readonly ms: number
  readonly error?: string
}

/** Plays every step at once; stops at the first that fails and returns the page's tree then. */
export const checkWeb = async (
  scenario: Scenario,
): Promise<{ results: StepResult[]; warnings: readonly string[]; aria?: string }> => {
  const { stage, player } = await prepare(scenario)
  const results: StepResult[] = []
  try {
    for (const [index, step] of scenario.steps.entries()) {
      const started = performance.now()
      try {
        await playStep(player, step)
        results.push({ index, step: label(step), ms: Math.round(performance.now() - started) })
      } catch (error) {
        const message = (error as Error).message.split('\n')[0] ?? 'failed'
        results.push({
          index,
          step: label(step),
          ms: Math.round(performance.now() - started),
          error: message,
        })
        return {
          results,
          warnings: player.warnings,
          aria: await stage.page.locator('body').ariaSnapshot(),
        }
      }
    }
    return { results, warnings: player.warnings }
  } finally {
    await closeStage(stage)
  }
}

/** Films the steps into `dir` as a take: frames, their list, the timeline and the settings. */
export const filmWeb = async (scenario: Scenario, dir: string): Promise<{ recordMs: number }> => {
  const started = performance.now()
  const { stage, player } = await prepare(scenario)
  try {
    mkdirSync(dir, { recursive: true })
    const capture = await startCapture(stage.page, join(dir, 'frames'))
    player.origin = capture.origin
    // What setup did happened off camera: the film's timeline starts empty.
    player.events.length = 0
    player.marks.length = 0
    player.glances.length = 0
    const filming: Player = Object.assign(player, { film: true })
    const lead = scenario.title ? TITLE_MS : 500
    await playStep(filming, { step: 'pause', ms: lead })
    for (const [index, step] of scenario.steps.entries()) {
      try {
        await playStep(filming, step)
      } catch (error) {
        throw new Error(
          `step ${index} (${label(step)}): ${(error as Error).message.split('\n')[0]}`,
          { cause: error },
        )
      }
    }
    await playStep(filming, { step: 'pause', ms: 1400 })
    const shots = await capture.stop()
    const end = now()
    const { width, height, scale } = scenario.viewport
    const timeline = {
      duration: end - capture.origin,
      width,
      height,
      scale,
      events: filming.events,
      marks: filming.marks,
      glances: filming.glances,
    }
    const take: Take = {
      output: scenario.output,
      titleMs: scenario.title ? TITLE_MS : 0,
      ...(scenario.title ? { title: scenario.title } : {}),
    }
    await write(join(dir, 'frames.txt'), concatList(shots, capture.origin, end))
    await write(join(dir, 'timeline.json'), JSON.stringify(timeline, null, 1))
    await write(join(dir, 'take.json'), JSON.stringify(take, null, 2))
    return { recordMs: Math.round(performance.now() - started) }
  } finally {
    await closeStage(stage)
  }
}

/** What a page offers to act on: its title, address and accessibility tree. */
export const inspectWeb = async (url: string, viewport: Scenario['viewport']): Promise<string> => {
  const stage = await openStage({ viewport, theme: 'dark' })
  try {
    await stage.page.goto(url, { waitUntil: 'load' })
    await stage.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
    const tree = await stage.page.locator('body').ariaSnapshot()
    return `# ${await stage.page.title()}\n# ${stage.page.url()}\n${tree}\n`
  } finally {
    await closeStage(stage)
  }
}
