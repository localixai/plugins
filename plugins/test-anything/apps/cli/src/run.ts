/**
 * `test-anything run`: personas explore a target side by side, each a `claude -p` process with its
 * own driver and browser context. Each leaves `runs/<id>/<persona>/` (session, flow, video,
 * transcript, bug clips); the flows are copied to the tests folder. On a web app the phone pass
 * then walks every flow again at 390×844 with no model, and the report is written.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import type { Bug, PersonaRun, Target } from '@test-anything/contracts'
import { personaPrompt } from '@test-anything/core'
import type { MergeBars, Persona } from '@test-anything/core'

import { detectorFlags } from './choices.ts'

import { runClaude } from './claude.ts'
import { cutClip } from './clip.ts'
import type { DetectorOptions } from './driver.ts'
import type { SessionFile } from './recorder.ts'
import { writeReport } from './report.ts'
import { phonePass } from './phone-pass.ts'
import { prepareDriver, resizable } from './session.ts'
import { readJson } from './sys.ts'

export interface RunOptions {
  readonly target: Target
  /** Our presets or the caller's own testers (`choices.ts`). */
  readonly personas: readonly Persona[]
  readonly parallel: number
  readonly model: string
  readonly budget: number
  readonly out: string
  readonly tests: string
  readonly timeoutMs: number
  /** Walk the recorded flows again at a phone's width with the detectors (web apps only). */
  readonly phonePass: boolean
  readonly detectors: DetectorOptions
  readonly bars: MergeBars
}

/** This command's own entry, to start the MCP server with: the built file, or main.ts in development. */
const SELF = [process.execPath, ...process.execArgv, resolve(process.argv[1] ?? 'main.ts')]

function targetFor(persona: Persona, target: Target): Target {
  return persona.viewport === undefined ? target : { ...target, viewport: persona.viewport }
}

async function withClips(dir: string, session: SessionFile): Promise<Bug[]> {
  const bugs: Bug[] = []
  for (const bug of session.bugs) {
    const clip = `${bug.id}.mp4`
    const cut =
      session.video !== undefined &&
      (await cutClip(session.video, bug.evidence.atMs, join(dir, clip)))
    bugs.push(cut ? { ...bug, evidence: { ...bug.evidence, clip } } : bug)
  }
  return bugs
}

async function runPersona(persona: Persona, options: RunOptions): Promise<PersonaRun> {
  const dir = join(options.out, persona.id)
  mkdirSync(dir, { recursive: true })
  const target = targetFor(persona, options.target)
  const result = await runClaude({
    prompt: personaPrompt(persona, target.address, options.budget),
    model: options.model,
    maxTurns: options.budget + 15,
    server: {
      command: SELF[0] ?? 'node',
      args: [
        ...SELF.slice(1),
        'mcp',
        '--target-json',
        JSON.stringify(target),
        '--persona',
        persona.id,
        '--out',
        resolve(dir),
        ...detectorFlags(options.detectors),
      ],
    },
    transcript: join(dir, 'transcript.jsonl'),
    timeoutMs: options.timeoutMs,
  })
  const file = join(dir, 'session.json')
  const session = existsSync(file) ? await readJson<SessionFile>(file) : undefined
  const flow = join(dir, 'flow.json')
  if (existsSync(flow)) {
    mkdirSync(options.tests, { recursive: true })
    copyFileSync(flow, join(options.tests, `${persona.id}.flow.json`))
  }
  const video = session?.video === undefined ? undefined : relative(options.out, session.video)
  return {
    persona: persona.id,
    model: options.model,
    turns: result.turns,
    durationMs: result.durationMs,
    costUsd: result.costUsd,
    finished: session?.finished ?? false,
    summary: session?.summary || (result.error ?? ''),
    bugs:
      session === undefined
        ? []
        : [...(await withClips(dir, session)), ...(session.detected ?? [])],
    ...(existsSync(flow) ? { flow: relative(options.out, flow) } : {}),
    ...(video === undefined ? {} : { video }),
  }
}

/** Runs `tasks` with at most `limit` at a time, results in the input's order. */
async function pool<T>(tasks: readonly (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = []
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < tasks.length) {
      const at = next++
      const task = tasks[at]
      if (task !== undefined) results[at] = await task()
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, limit) }, worker))
  return results
}

export async function run(options: RunOptions): Promise<string> {
  const { personas } = options
  mkdirSync(options.out, { recursive: true })
  await prepareDriver(options.target)
  const startedAt = new Date().toISOString()
  const runs = await pool(
    personas.map((persona) => () => runPersona(persona, options)),
    options.parallel,
  )
  const flows = runs.flatMap((one) => (one.flow === undefined ? [] : [join(options.out, one.flow)]))
  if (options.phonePass && resizable(options.target))
    runs.push(await phonePass(options.target, flows, options.out, options.detectors))
  const replay = flows.length > 0 ? `test-anything replay --tests ${options.tests}` : undefined
  return writeReport(
    options.out,
    { target: options.target.address, startedAt, ...(replay === undefined ? {} : { replay }) },
    runs,
    options.bars,
  )
}
