/**
 * The driver as an MCP server over stdio (`test-anything mcp`): any coding agent can be a tester.
 * It opens the target, records every successful action as a step with a stable locator, keeps bugs
 * with their evidence, and on `finish` (or when the client goes away) closes the target so the
 * video is complete.
 */
import { join } from 'node:path'

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { Action, Target } from '@test-anything/contracts'
import { describe } from '@test-anything/core'

import { asBugs } from './findings.ts'
import { registerInspecting } from './inspect-tools.ts'
import { Recorder } from './recorder.ts'
import type { DetectorOptions, Observation, Session } from './driver.ts'
import { StepError } from './driver.ts'
import { openSession } from './session.ts'
import { readBase64 } from './sys.ts'
import type { BugInput, Reply, Tools } from './tools.ts'
import { register, text } from './tools.ts'
import { VERSION } from './version.ts'

function show(observation: Observation): string {
  const facts = observation.facts.length === 0 ? '' : `\n${observation.facts.join('\n')}`
  return `url: ${observation.url}${facts}\n\n${observation.tree}`
}

/** A tool called before `open` named the app. */
class NotOpen extends Error {}

/** A session under way: the target opening (or open) and what it records. */
interface Opened {
  readonly ready: Promise<Session>
  readonly recorder: Recorder
}

class Tester implements Tools {
  private closing: Promise<void> | undefined
  private opened: Opened | undefined

  constructor(
    private readonly start: (target: Target) => Opened,
    private readonly toTarget: (raw: string) => Target,
  ) {}

  begin(target: Target): void {
    this.opened = this.start(target)
  }

  private need(): Opened {
    if (this.opened === undefined)
      throw new NotOpen('call open first with the app: a URL, or twin:NAME:APP for a macOS app')
    return this.opened
  }

  private get ready(): Promise<Session> {
    return this.need().ready
  }

  private get recorder(): Recorder {
    return this.need().recorder
  }

  /** Work on the open session, for the inspecting tools (`inspect-tools.ts`). */
  withSession(work: (session: Session, recorder: Recorder) => Promise<Reply>): Promise<Reply> {
    return this.guarded(async () => work(await this.ready, this.recorder))
  }

  /** Runs a tool's work; one called before `open` gets the reason instead of an error. */
  private async guarded(work: () => Promise<Reply>): Promise<Reply> {
    try {
      return await work()
    } catch (error) {
      if (error instanceof NotOpen) return text(error.message, true)
      throw error
    }
  }

  /** The first `open` names the app and starts the session; later ones go to an address. */
  open(address: string): Promise<Reply> {
    if (this.opened !== undefined) return this.act('open', undefined, address)
    return this.guarded(async () => {
      this.begin(this.named(address))
      return this.snapshot()
    })
  }

  private named(address: string): Target {
    try {
      return this.toTarget(address)
    } catch (error) {
      throw new NotOpen(error instanceof Error ? error.message : String(error))
    }
  }

  act(action: Action, ref?: string, value?: string): Promise<Reply> {
    return this.guarded(() => this.step(action, ref, value))
  }

  private async step(action: Action, ref?: string, value?: string): Promise<Reply> {
    if (this.recorder.finished) return text('the session is finished', true)
    try {
      const session = await this.ready
      const step = await session.act({
        action,
        ...(ref === undefined ? {} : { ref }),
        ...(value === undefined ? {} : { value }),
      })
      this.recorder.steps.push(step)
      this.recorder.detected = asBugs(this.recorder.persona, session.detected())
      await this.recorder.save()
      const what = step.locator === undefined ? (step.value ?? '') : describe(step.locator)
      return text(`done: ${action} ${what}\n${show(await session.observe())}`)
    } catch (error) {
      if (!(error instanceof StepError)) throw error
      return text(`${error.message}\n${show(await (await this.ready).observe())}`, true)
    }
  }

  snapshot(): Promise<Reply> {
    return this.guarded(async () => text(show(await (await this.ready).observe())))
  }

  screenshot(full: boolean): Promise<Reply> {
    return this.guarded(async () => {
      const file = join(this.recorder.out, `view-${this.recorder.steps.length}.png`)
      await (await this.ready).screenshot(file, full)
      const data = await readBase64(file)
      return { content: [{ type: 'image', data, mimeType: 'image/png' }] }
    })
  }

  report(input: BugInput): Promise<Reply> {
    return this.guarded(() => this.record(input))
  }

  private async record(input: BugInput): Promise<Reply> {
    const n = this.recorder.bugs.length + 1
    const screenshot = `bug-${n}.png`
    const session = await this.ready
    await session.screenshot(join(this.recorder.out, screenshot), true)
    const seen = session.evidence()
    const { ref: at, ...bug } = input
    const place = await session.place(at).catch(async () => session.place())
    this.recorder.bugs.push({
      ...bug,
      kind: 'reported',
      place,
      id: `${this.recorder.persona}-${n}`,
      persona: this.recorder.persona,
      evidence: {
        screenshot,
        console: seen.console.slice(-8),
        network: seen.network.slice(-8),
        atStep: this.recorder.steps.length,
        atMs: session.elapsedMs(),
      },
    })
    await this.recorder.save()
    return text(`recorded bug ${n}: ${input.title}`)
  }

  /** Closes once, whoever asks first: `finish`, the client going away, or a signal. */
  close(summary: string | undefined): Promise<void> {
    this.closing ??= (async () => {
      if (this.opened === undefined) return
      if (summary !== undefined) {
        this.recorder.summary = summary
        this.recorder.finished = true
      }
      const session = await this.opened.ready.catch(() => undefined)
      const video = await session?.close()
      if (session !== undefined)
        this.recorder.detected = asBugs(this.recorder.persona, session.detected())
      if (video !== undefined) this.recorder.video = video
      await this.recorder.save()
    })()
    return this.closing
  }
}

export interface McpOptions {
  /** The app, when named on the command line; otherwise the first `open` names it. */
  readonly target?: Target
  readonly toTarget: (raw: string) => Target
  readonly persona: string
  readonly out: string
  readonly detectors?: DetectorOptions
}

/** Opens the target and records into `out`. */
function starter(options: McpOptions): (target: Target) => Opened {
  return (target) => {
    const recorder = new Recorder(options.out, options.persona, target)
    // The target opens while the client connects: a fresh twin takes longer than a client waits
    // for an MCP server's handshake, so the first tool call waits for it instead.
    const ready = openSession(target, {
      videoDir: join(options.out, 'video'),
      evidenceDir: options.out,
      ...(options.detectors === undefined ? {} : { detectors: options.detectors }),
    }).then(async (session) => {
      recorder.steps.push(await session.act({ action: 'open', value: target.address }))
      await recorder.save()
      return session
    })
    // A target that fails to open fails each tool call with its reason; nothing else waits on it.
    void ready.catch(() => undefined)
    return { ready, recorder }
  }
}

/** Serves one tester's session until the client disconnects. */
export async function serveMcp(options: McpOptions): Promise<void> {
  const tester = new Tester(starter(options), options.toTarget)
  if (options.target !== undefined) tester.begin(options.target)
  const stop = (): void => {
    void tester.close(undefined).then(() => process.exit(0))
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  process.stdin.on('end', stop)
  const server = new McpServer({ name: 'test-anything', version: VERSION })
  register(server, tester)
  registerInspecting(server, tester, options.out)
  await server.connect(new StdioServerTransport())
}
