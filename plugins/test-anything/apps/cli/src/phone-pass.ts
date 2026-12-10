/**
 * The phone pass, the last part of every run on a web app: each flow the personas recorded is
 * walked again at 390×844 with no model, and the detectors look at every screen, so what breaks
 * only on a phone (a page wider than the screen) is found without a persona at that width. A step
 * that cannot be done on the small screen ends that flow's walk; what was found up to there stays.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Bug, PersonaRun, Target } from '@test-anything/contracts'
import { parseFlow } from '@test-anything/contracts'
import { NO_MODEL } from '@test-anything/core'

import type { DetectorOptions } from './driver.ts'
import { StepError } from './driver.ts'
import { asBugs } from './findings.ts'
import { openSession } from './session.ts'
import { readJson } from './sys.ts'

const PHONE_PASS = 'phone-pass'
const PHONE = { width: 390, height: 844 }
const SIDE_BY_SIDE = 3

/** Walks one flow at the phone's size; what the detectors found, screenshots under `name/`. */
async function walk(file: string, evidence: string, detectors: DetectorOptions): Promise<Bug[]> {
  const parsed = parseFlow(await readJson(file))
  if (!parsed.ok) return []
  const { name, target, steps } = parsed.value
  const dir = join(evidence, name)
  mkdirSync(dir, { recursive: true })
  const session = await openSession({ ...target, viewport: PHONE }, { evidenceDir: dir, detectors })
  try {
    for (const step of steps) {
      await session.perform(step)
      await session.checkpoint()
    }
  } catch (error: unknown) {
    if (!(error instanceof StepError)) throw error
  } finally {
    await session.close()
  }
  return asBugs(PHONE_PASS, session.detected()).map((bug) => {
    const { screenshot, ...rest } = bug.evidence
    return {
      ...bug,
      evidence: {
        ...rest,
        ...(screenshot === undefined ? {} : { screenshot: join(name, screenshot) }),
      },
    }
  })
}

/**
 * The phone pass over `flows` (the start page alone when there are none), as one more run of the
 * report with no model, no turns and no cost.
 */
export async function phonePass(
  target: Target,
  flows: readonly string[],
  out: string,
  detectors: DetectorOptions = {},
): Promise<PersonaRun> {
  const started = Date.now()
  const evidence = join(out, PHONE_PASS)
  mkdirSync(evidence, { recursive: true })
  const bugs: Bug[] = []
  if (flows.length === 0) {
    const session = await openSession(
      { ...target, viewport: PHONE },
      { evidenceDir: evidence, detectors },
    )
    await session.act({ action: 'open', value: target.address })
    await session.checkpoint()
    await session.close()
    bugs.push(...asBugs(PHONE_PASS, session.detected()))
  }
  // The walks are independent browsers, so they run side by side, a few at a time.
  for (let at = 0; at < flows.length; at += SIDE_BY_SIDE) {
    const batch = flows.slice(at, at + SIDE_BY_SIDE).map((flow) => walk(flow, evidence, detectors))
    for (const found of await Promise.all(batch)) bugs.push(...found)
  }
  return {
    persona: PHONE_PASS,
    model: NO_MODEL,
    turns: 0,
    durationMs: Date.now() - started,
    costUsd: 0,
    finished: true,
    summary: `Walked ${flows.length} recorded flows again at ${PHONE.width}×${PHONE.height} with no model.`,
    bugs: bugs.map((bug, at) => ({ ...bug, id: `${PHONE_PASS}-d${at + 1}` })),
  }
}
