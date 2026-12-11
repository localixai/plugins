/**
 * The macOS driver: an app in a twin. The tester reads the app's accessibility tree and acts by
 * ref; each action is recorded as a role-and-name locator that `agent-desktop find` resolves again
 * on replay. Video comes from `twin record`, screenshots at full resolution from `twin screenshot`.
 * The twin itself is made and prepared beforehand (agent-desktop installed, alerts closed).
 */
import { mkdirSync } from 'node:fs'

import type { Action, Checkpoint, Locator, Place, Step, Target } from '@test-anything/contracts'
import {
  candidates,
  compareCheckpoint,
  describe,
  lineage,
  unnamedControls,
  withPosition,
} from '@test-anything/core'

import type { ActRequest, Found, Observation, Session, SessionOptions } from '../driver.ts'
import { StepError } from '../driver.ts'
import { retry, settle } from '../settle.ts'
import { run } from '../sys.ts'
import { cloneTwin, removeTwin } from './fresh.ts'
import { agent, count, exec, resolve, snapshot } from './guest.ts'

interface Ctx {
  readonly twin: string
  readonly app: string
  readonly step: Step
}

function need(step: Step): Locator {
  if (step.locator === undefined) throw new StepError(`${step.action} needs an element`)
  return step.locator
}

const on = async (ctx: Ctx, verb: string, ...rest: string[]): Promise<void> => {
  await agent(ctx.twin, [verb, await resolve(ctx.twin, ctx.app, need(ctx.step)), ...rest])
}

async function openApp(twin: string, app: string, prepare: string | undefined): Promise<void> {
  await exec(twin, ['/usr/bin/open', '-a', app])
  await settle(
    async () => (await snapshot(twin, app).catch(() => ({ tree: '' }))).tree,
    500,
    15_000,
  )
  if (prepare !== undefined) await exec(twin, ['/bin/sh', '-c', prepare])
}

const PERFORM: Record<Action, (ctx: Ctx, prepare: string | undefined) => Promise<void>> = {
  open: (ctx, prepare) => openApp(ctx.twin, ctx.step.value ?? ctx.app, prepare),
  back: () =>
    Promise.reject(new StepError('back: a desktop app has no history; press a key instead')),
  click: (ctx) => on(ctx, 'click'),
  fill: async (ctx) => {
    await on(ctx, 'clear')
    await on(ctx, 'type', ctx.step.value ?? '')
  },
  select: (ctx) => on(ctx, 'select', ctx.step.value ?? ''),
  check: (ctx) => on(ctx, ctx.step.value === 'false' ? 'uncheck' : 'check'),
  press: async (ctx) => {
    await agent(ctx.twin, ['press', ctx.step.value ?? 'return', '--app', ctx.app])
  },
  expect: async (ctx) => {
    if ((await count(ctx.twin, ctx.app, need(ctx.step))) === 0)
      throw new StepError('expect: the element is not there')
  },
}

class MacosSession implements Session {
  private readonly started = Date.now()
  private last: { tree: string; refs: Map<string, string> } = { tree: '', refs: new Map() }
  /** The one detector a native app's tree allows: controls with no name, by where they are. */
  private readonly found = new Map<string, Found>()
  private done = 0
  constructor(
    private readonly target: Target,
    private readonly twin: string,
    private readonly video: string | undefined,
    /** Whether the unnamed-control detector looks (`--detectors` may leave it out). */
    private readonly names = true,
  ) {}

  async observe(): Promise<Observation> {
    await settle(
      async () => (this.last = await snapshot(this.twin, this.target.address)).tree,
      500,
      4000,
    )
    return { tree: this.last.tree, url: `app:${this.target.address}`, facts: [] }
  }

  private async locate(ref: string): Promise<Locator> {
    const found = lineage(this.last.tree, ref)
    if (found === undefined || !this.last.refs.has(ref))
      throw new StepError(`ref ${ref} is not in the last snapshot; take a new one`)
    const containers = found.ancestors.flatMap((node) =>
      node.name === undefined ? [] : [{ role: node.role, name: node.name }],
    )
    const options = candidates({
      role: found.node.role,
      ...(found.node.name === undefined ? {} : { name: found.node.name }),
      containers,
    })
    for (const option of options) {
      if ((await count(this.twin, this.target.address, option)) === 1) return option
    }
    const first = options[0]
    if (first === undefined) throw new StepError(`ref ${ref}: no locator`)
    const index =
      found.node.name === undefined ? 0 : this.sameBefore(found.node.role, found.node.name, ref)
    return withPosition(first, index)
  }

  /** How many elements with this role and name come before the ref in the tree. */
  private sameBefore(role: string, name: string, ref: string): number {
    const lines = this.last.tree.split('\n')
    const at = lines.findIndex((line) => line.includes(`[ref=${ref}]`))
    return lines.slice(0, at).filter((line) => line.includes(`- ${role} ${JSON.stringify(name)}`))
      .length
  }

  async act(request: ActRequest): Promise<Step> {
    const locator = request.ref === undefined ? undefined : await this.locate(request.ref)
    const draft = {
      action: request.action,
      ...(locator === undefined ? {} : { locator }),
      ...(request.value === undefined ? {} : { value: request.value }),
    }
    await this.perform({ ...draft, checkpoint: { url: '', aria: '', console: [] } })
    return { ...draft, checkpoint: await this.checkpoint() }
  }

  async perform(step: Step): Promise<void> {
    await PERFORM[step.action](
      { twin: this.twin, app: this.target.address, step },
      this.target.prepare,
    )
    this.done += 1
  }

  private async read(): Promise<Checkpoint> {
    const { tree } = await snapshot(this.twin, this.target.address)
    return { url: `app:${this.target.address}`, aria: tree, console: [] }
  }

  async waitFor(text: string): Promise<boolean> {
    return (await this.checkpoint()).aria.includes(text)
  }

  async checkpoint(): Promise<Checkpoint> {
    await settle(async () => (await this.read()).aria, 600, 5000)
    const now = await this.read()
    for (const locator of this.names ? unnamedControls(now.aria) : []) {
      const subject = `${describe(locator)} with no name`
      if (!this.found.has(subject))
        this.found.set(subject, {
          detection: { kind: 'unnamed-control', subject, page: now.url, locator },
          atStep: this.done,
          atMs: this.elapsedMs(),
        })
    }
    return now
  }

  async place(ref?: string): Promise<Place> {
    const page = `app:${this.target.address}`
    return ref === undefined ? { page } : { page, locator: await this.locate(ref) }
  }

  detected(): readonly Found[] {
    return [...this.found.values()]
  }

  matches(expected: Checkpoint, timeoutMs: number): Promise<{ ok: boolean; message: string }> {
    return retry(async () => {
      const difference = compareCheckpoint(expected, await this.read())
      return { ok: difference.ok, message: difference.ok ? '' : difference.message }
    }, timeoutMs)
  }

  /** Full size for evidence; for the tester's own look, half (the screen's points), to keep it light. */
  async screenshot(file: string, full: boolean): Promise<void> {
    const size = full ? [] : ['--max', String(this.target.viewport.width)]
    const ran = await run(['twin', 'screenshot', this.twin, '-o', file, ...size])
    if (ran.code !== 0) throw new StepError(`twin screenshot failed: ${ran.stderr}`)
  }

  evidence(): { console: string[]; network: string[] } {
    return { console: [], network: [] }
  }

  elapsedMs(): number {
    return Date.now() - this.started
  }

  async close(): Promise<string | undefined> {
    if (this.video !== undefined) await run(['twin', 'record', 'stop', this.twin])
    if (this.target.fresh === true) await removeTwin(this.twin)
    return this.video
  }
}

/** Clones the twin when the target asks for a fresh one, and starts recording when asked. */
export async function openMacos(target: Target, options: SessionOptions): Promise<Session> {
  if (target.twin === undefined) throw new Error('a macOS target names its twin: twin:<name>:<app>')
  const twin = target.fresh === true ? await cloneTwin(target.twin) : target.twin
  let video: string | undefined
  if (options.videoDir !== undefined) {
    mkdirSync(options.videoDir, { recursive: true })
    const said = (await run(['twin', 'record', 'start', twin, '--to', options.videoDir])).stdout
    video = /recording into (\S+)/.exec(said)?.[1]
  }
  const names = options.detectors?.only?.includes('unnamed-control') ?? true
  return new MacosSession(target, twin, video, names)
}
