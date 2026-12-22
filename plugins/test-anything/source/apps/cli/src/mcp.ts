/**
 * The MCP server over stdio, the plugin's one way in: the agent itself is the tester. `open` starts
 * a session on the app (and names the run's folder the first time), every successful action is
 * recorded as a step with a stable locator, bugs are kept with their evidence, and `finish` closes
 * the session, adds it to the run and writes the report. The agent may then `open` another session,
 * played another way, into the same run.
 */
import { join } from 'node:path'

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { Action, Target } from '@test-anything/contracts'
import { describe } from '@test-anything/core'

import type { DetectorOptions, Observation, Session } from './driver.ts'
import { StepError } from './driver.ts'
import { asBugs } from './findings.ts'
import { registerInspecting } from './inspect-tools.ts'
import { registerMatrix } from './matrix/tool.ts'
import { Recorder } from './recorder.ts'
import { RunFolder, dataFolder, defaultRunFolder } from './run-folder.ts'
import { openSession } from './session.ts'
import { readBase64 } from './sys.ts'
import { systemOf } from './desk/system.ts'
import { targetOf, twinOf } from './target.ts'
import type { BugInput, OpenChoice, Reply, Tools } from './tools.ts'
import { register, text } from './tools.ts'
import { VERSION } from './version.ts'

function show(observation: Observation): string {
  const facts = observation.facts.length === 0 ? '' : `\n${observation.facts.join('\n')}`
  return `url: ${observation.url}${facts}\n\n${observation.tree}`
}

/** A tool called with no session open, or an `open` that names no app. */
class NotOpen extends Error {}

/** A session under way: the target opening (or open) and what it records. */
interface Opened {
  readonly ready: Promise<Session>
  readonly recorder: Recorder
  readonly target: Target
  readonly detectors: DetectorOptions
}

function start(target: Target, recorder: Recorder, detectors: DetectorOptions): Opened {
  // The target opens while the tool call waits: a fresh twin takes longer than a client waits for
  // a handshake, so nothing else is held up by it.
  const ready = openSession(target, {
    videoDir: join(recorder.out, 'video'),
    evidenceDir: recorder.out,
    detectors,
  }).then(async (session) => {
    recorder.steps.push(await session.act({ action: 'open', value: target.address }))
    await recorder.save()
    return session
  })
  void ready.catch(() => undefined)
  return { ready, recorder, target, detectors }
}

/** The target `open` names; on a twin, its system asked of twin first. */
async function targetFor(choice: OpenChoice): Promise<Target> {
  const twin = twinOf(choice.address)
  const known = twin === undefined ? undefined : await systemOf(twin.twin, choice.os)
  if (known !== undefined && 'error' in known) throw new NotOpen(known.error)
  try {
    return targetOf(choice, known?.system)
  } catch (error) {
    throw new NotOpen(error instanceof Error ? error.message : String(error))
  }
}

class Tester implements Tools {
  private opened: Opened | undefined
  private closing: Promise<string | undefined> | undefined
  private folder: RunFolder | undefined

  constructor(private readonly data: string) {}

  /** The run, created by the first `open` in `out` or the data folder. */
  run(out?: string): RunFolder {
    this.folder ??= new RunFolder(out ?? defaultRunFolder(this.data))
    return this.folder
  }

  private need(): Opened {
    if (this.opened === undefined || this.closing !== undefined)
      throw new NotOpen('no session is open: call open with the app (a URL, or twin:NAME:APP)')
    return this.opened
  }

  /** Work on the open session, for the inspecting tools (`inspect-tools.ts`). */
  withSession(work: (session: Session, recorder: Recorder) => Promise<Reply>): Promise<Reply> {
    return this.guarded(async () => {
      const opened = this.need()
      return work(await opened.ready, opened.recorder)
    })
  }

  /** The open session's target and detectors, or the last one's once it finished. */
  lastTarget(): { target: Target; detectors: DetectorOptions } | undefined {
    return this.opened
  }

  /** Runs a tool's work; a call that needs a session and has none gets the reason. */
  private async guarded(work: () => Promise<Reply>): Promise<Reply> {
    try {
      return await work()
    } catch (error) {
      if (error instanceof NotOpen) return text(error.message, true)
      throw error
    }
  }

  /** With a session open, goes to an address; otherwise starts a session on the app named. */
  open(choice: OpenChoice): Promise<Reply> {
    if (this.opened !== undefined && this.closing === undefined)
      return this.act('open', undefined, choice.address)
    return this.guarded(async () => {
      const target = await targetFor(choice)
      const run = this.run(choice.out)
      const name = run.label(choice.as ?? 'agent')
      const recorder = new Recorder(join(run.dir, name), name, target)
      this.opened = start(target, recorder, choice.detectors ?? {})
      this.closing = undefined
      const ready = await this.opened.ready
      return text(`session ${name} in ${run.dir}\n${show(await ready.observe())}`)
    })
  }

  act(action: Action, ref?: string, value?: string): Promise<Reply> {
    return this.guarded(() => this.step(action, ref, value))
  }

  private async step(action: Action, ref?: string, value?: string): Promise<Reply> {
    const { ready, recorder } = this.need()
    const session = await ready
    try {
      const step = await session.act({
        action,
        ...(ref === undefined ? {} : { ref }),
        ...(value === undefined ? {} : { value }),
      })
      recorder.steps.push(step)
      recorder.detected = asBugs(recorder.persona, session.detected())
      await recorder.save()
      const what = step.locator === undefined ? (step.value ?? '') : describe(step.locator)
      return text(`done: ${action} ${what}\n${show(await session.observe())}`)
    } catch (error) {
      if (!(error instanceof StepError)) throw error
      return text(`${error.message}\n${show(await session.observe())}`, true)
    }
  }

  snapshot(): Promise<Reply> {
    return this.guarded(async () => text(show(await (await this.need().ready).observe())))
  }

  screenshot(full: boolean): Promise<Reply> {
    return this.guarded(async () => {
      const { ready, recorder } = this.need()
      const file = join(recorder.out, `view-${recorder.steps.length}.png`)
      await (await ready).screenshot(file, full)
      const data = await readBase64(file)
      return { content: [{ type: 'image', data, mimeType: 'image/png' }] }
    })
  }

  report(input: BugInput): Promise<Reply> {
    return this.guarded(async () => {
      const { ready, recorder } = this.need()
      const session = await ready
      const n = recorder.bugs.length + 1
      const screenshot = `bug-${n}.png`
      await session.screenshot(join(recorder.out, screenshot), true)
      const seen = session.evidence()
      const { ref: at, ...bug } = input
      const place = await session.place(at).catch(async () => session.place())
      recorder.bugs.push({
        ...bug,
        kind: 'reported',
        place,
        id: `${recorder.persona}-${n}`,
        persona: recorder.persona,
        evidence: {
          screenshot,
          console: seen.console.slice(-8),
          network: seen.network.slice(-8),
          atStep: recorder.steps.length,
          atMs: session.elapsedMs(),
        },
      })
      await recorder.save()
      return text(`recorded bug ${n}: ${input.title}`)
    })
  }

  finish(summary: string): Promise<Reply> {
    return this.guarded(async () => {
      const { recorder } = this.need()
      const page = await this.end(summary)
      const flow = this.folder
        ?.flows()
        .find((file) => file.endsWith(`${recorder.persona}.flow.json`))
      return text(
        `finished ${recorder.persona}: ${recorder.bugs.length} reported, ${recorder.detected.length} detected\n` +
          `${flow === undefined ? 'no flow kept (no steps after open)' : `flow: ${flow}`}\nreport: ${page ?? 'not written'}`,
      )
    })
  }

  /**
   * Closes the open session once, whoever asks first (`finish`, the client going away, a signal),
   * and adds it to the run; the report's path.
   */
  end(summary: string | undefined): Promise<string | undefined> {
    const opened = this.opened
    if (opened === undefined) return Promise.resolve(undefined)
    this.closing ??= (async () => {
      const { recorder } = opened
      if (summary !== undefined) {
        recorder.summary = summary
        recorder.finished = true
      }
      const session = await opened.ready.catch(() => undefined)
      const durationMs = session?.elapsedMs() ?? 0
      const video = await session?.close()
      if (session !== undefined) recorder.detected = asBugs(recorder.persona, session.detected())
      if (video !== undefined) recorder.video = video
      await recorder.save()
      const file = {
        persona: recorder.persona,
        target: recorder.target,
        steps: recorder.steps,
        bugs: recorder.bugs,
        detected: recorder.detected,
        finished: recorder.finished,
        summary: recorder.summary,
        ...(recorder.video === undefined ? {} : { video: recorder.video }),
      }
      return this.run().addSession(file, recorder.out, durationMs)
    })()
    return this.closing
  }
}

/** Serves the tester until the client disconnects; an open session is closed into the report. */
export async function serveMcp(data: string = dataFolder()): Promise<void> {
  const tester = new Tester(data)
  const stop = (): void => {
    void tester.end(undefined).finally(() => process.exit(0))
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  process.stdin.on('end', stop)
  const server = new McpServer({ name: 'test-anything', version: VERSION })
  register(server, tester)
  registerInspecting(server, tester)
  registerMatrix(server, tester)
  await server.connect(new StdioServerTransport())
}
