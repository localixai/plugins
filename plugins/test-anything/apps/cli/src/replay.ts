/**
 * `test-anything replay`: a recorded flow run with no model. Each step is done by its locator, then
 * the screen must reach the recorded checkpoint (tree, address, console errors; a baseline image
 * when the flow has one) within the timeout. The first step that does not stops the flow with what
 * differed and a screenshot. `--update` records the checkpoints again instead of comparing.
 */
import { mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import type { Bug, Checkpoint, ColorScheme, Flow, Step } from '@test-anything/contracts'
import { parseFlow } from '@test-anything/contracts'
import { describe, pixelDifference } from '@test-anything/core'
import { PNG } from 'pngjs'

import type { DetectorOptions, Session } from './driver.ts'
import { StepError } from './driver.ts'
import { asBugs } from './findings.ts'
import { openSession } from './session.ts'
import { readBytes, readJson, writeText } from './sys.ts'

export interface ReplayOptions {
  readonly files: readonly string[]
  readonly base?: string
  /** Overrides the colour scheme the flow was recorded with. */
  readonly colorScheme?: ColorScheme
  readonly detectors?: DetectorOptions
  readonly update: boolean
  readonly screenshots: boolean
  readonly out: string
  readonly timeoutMs: number
}

export interface FlowResult {
  readonly flow: string
  readonly passed: boolean
  readonly steps: number
  readonly done: number
  readonly failure?: {
    readonly step: number
    readonly what: string
    readonly message: string
    readonly screenshot: string
  }
  /** What the detectors found while the flow ran, passed or not; screenshots in `evidence`. */
  readonly detected: readonly Bug[]
  readonly evidence: string
  readonly ms: number
}

const MAX_PIXELS = 0.002

async function sameImage(
  baseline: string,
  session: Session,
  scratch: string,
): Promise<string | undefined> {
  await session.screenshot(scratch, false)
  const want = PNG.sync.read(await readBytes(baseline))
  const got = PNG.sync.read(await readBytes(scratch))
  const share = pixelDifference(want, got)
  return share <= MAX_PIXELS
    ? undefined
    : `screenshot differs from ${baseline} in ${(share * 100).toFixed(2)}% of pixels`
}

function what(step: Step): string {
  return `${step.action} ${step.locator === undefined ? (step.value ?? '') : describe(step.locator)}`.trim()
}

interface Pass {
  readonly session: Session
  readonly file: string
  readonly flow: Flow
  readonly options: ReplayOptions
}

/** Checks one step's checkpoint, or records it again; returns the failure message or the new step. */
async function settleStep(
  pass: Pass,
  step: Step,
  at: number,
): Promise<{ step: Step } | { error: string }> {
  const { session, options, file } = pass
  if (options.update) {
    const fresh: Checkpoint = await session.checkpoint()
    if (!options.screenshots) return { step: { ...step, checkpoint: fresh } }
    const image = join(`${file.replace(/\.flow\.json$/, '')}.baseline`, `step-${at + 1}.png`)
    mkdirSync(dirname(image), { recursive: true })
    await session.screenshot(image, false)
    return {
      step: {
        ...step,
        checkpoint: { ...fresh, screenshot: join(basename(dirname(image)), basename(image)) },
      },
    }
  }
  const seen = await session.matches(step.checkpoint, options.timeoutMs)
  if (!seen.ok) return { error: seen.message }
  if (step.checkpoint.screenshot === undefined) return { step }
  const scratch = join(options.out, `${pass.flow.name}-step-${at + 1}-now.png`)
  const differs = await sameImage(join(dirname(file), step.checkpoint.screenshot), session, scratch)
  return differs === undefined ? { step } : { error: differs }
}

async function replayFlow(file: string, flow: Flow, options: ReplayOptions): Promise<FlowResult> {
  const started = Date.now()
  const target = {
    ...flow.target,
    ...(options.base === undefined ? {} : { address: options.base }),
    ...(options.colorScheme === undefined ? {} : { colorScheme: options.colorScheme }),
  }
  const evidence = join(options.out, `${flow.name}-detected`)
  mkdirSync(evidence, { recursive: true })
  const session = await openSession(target, {
    evidenceDir: evidence,
    ...(options.detectors === undefined ? {} : { detectors: options.detectors }),
  })
  const pass: Pass = { session, file, flow, options }
  const steps: Step[] = []
  let failure: FlowResult['failure']
  try {
    for (const [at, step] of flow.steps.entries()) {
      const outcome = await session.perform(step).then(
        () => settleStep(pass, step, at),
        (error: unknown) => {
          if (error instanceof StepError) return { error: error.message }
          throw error
        },
      )
      if ('step' in outcome) {
        steps.push(outcome.step)
        continue
      }
      const screenshot = join(options.out, `${flow.name}-step-${at + 1}.png`)
      await session.screenshot(screenshot, true)
      failure = { step: at + 1, what: what(step), message: outcome.error, screenshot }
      break
    }
  } finally {
    await session.close()
  }
  if (options.update && failure === undefined)
    await writeText(file, `${JSON.stringify({ ...flow, steps }, null, 2)}\n`)
  return {
    flow: flow.name,
    passed: failure === undefined,
    steps: flow.steps.length,
    done: steps.length,
    ...(failure === undefined ? {} : { failure }),
    detected: asBugs(flow.name, session.detected()),
    evidence,
    ms: Date.now() - started,
  }
}

export async function replay(options: ReplayOptions): Promise<FlowResult[]> {
  mkdirSync(options.out, { recursive: true })
  const results: FlowResult[] = []
  for (const file of options.files) {
    const parsed = parseFlow(await readJson(file))
    if (!parsed.ok) throw new Error(`${file}: ${parsed.error}`)
    results.push(await replayFlow(file, parsed.value, options))
  }
  await writeText(join(options.out, 'replay.json'), JSON.stringify(results, null, 2))
  return results
}

function findings(result: FlowResult): string {
  return result.detected
    .map((bug) => `\n  detected after step ${bug.evidence.atStep}: ${bug.title}`)
    .join('')
}

/**
 * One line a flow, and for a failure the step, the difference and the screenshot; then what the
 * detectors found, which never fails a flow on its own.
 */
export function formatResults(results: readonly FlowResult[]): string {
  return results
    .map((result) => {
      const time = `${(result.ms / 1000).toFixed(1)} s`
      if (result.failure === undefined)
        return `PASS ${result.flow} (${result.steps} steps, ${time})${findings(result)}`
      const { step, what: doing, message, screenshot } = result.failure
      return `FAIL ${result.flow} at step ${step}/${result.steps} (${doing}), ${time}\n${message}\nscreenshot: ${screenshot}${findings(result)}`
    })
    .join('\n')
}
