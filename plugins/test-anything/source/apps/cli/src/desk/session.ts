/**
 * An app on a twin, the same session on every system: the tester reads the app's accessibility
 * tree through the system's desk (`desk.ts`) and acts by ref; each action is recorded as a
 * role-and-name locator the desk resolves again on replay. Video comes from `twin record`,
 * screenshots from `twin screenshot`, so they work on any twin, Windows by its screen included.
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
import type { Desk, DeskAction, Tree, Where } from './desk.ts'
import { goneTree } from './dumped.ts'
import { cloneTwin, removeTwin } from './fresh.ts'
import { key, picture, type Space, startVideo, stopVideo, swipe, tap, type } from './screen.ts'

/** What the session looks for on its own: controls with no name, and what the system reports. */
interface Looking {
  readonly names: boolean
  readonly problems: boolean
}

/** What the tester reads on a system that gives no tree. */
const NO_TREE =
  '(this system gives no accessibility tree: look with screenshot, act with tap, swipe, type and press; run reads anything the machine can tell)'

type Perform = (session: DeskSession, step: Step, space: Space) => Promise<string | undefined>

const none = (work: Promise<void>): Promise<undefined> => work.then(() => undefined)

/**
 * Each action as the session does it; a screen step answers the value it keeps (the screen pixels
 * pressed), which a replay reads in the screen's space.
 */
const PERFORM: Record<Action, Perform> = {
  open: (session, step) => none(session.launch(step.value)),
  expect: (session, step) => none(session.expect(step.locator)),
  click: (session, step) => none(session.on('click', step)),
  fill: (session, step) => none(session.on('fill', step)),
  select: (session, step) => none(session.on('select', step)),
  check: (session, step) => none(session.on('check', step)),
  back: (session, step) => none(session.on('back', step)),
  press: (session, step) => none(session.press(step)),
  tap: (session, step, space) => tap(session.twin, step.value, space),
  swipe: (session, step, space) => swipe(session.twin, step.value, space),
  type: (session, step) => none(session.typeText(step.value ?? '')),
  run: (session, step) => none(session.run(step.value)),
}

class DeskSession implements Session {
  private readonly started = Date.now()
  private last: Tree = { tree: '', refs: new Map() }
  private readonly found = new Map<string, Found>()
  private done = 0
  /** Everything the system reported, in order, as a bug's console evidence. */
  private readonly reported = new Set<string>()
  private readonly target: Target
  readonly twin: string
  /** What the last `run` printed, shown with the next look. */
  private said: string | undefined
  constructor(
    where: Where,
    private readonly desk: Desk,
    private readonly video: string | undefined,
    private readonly looking: Looking,
  ) {
    this.target = where.target
    this.twin = where.twin
  }

  private get app(): string {
    return this.target.address
  }

  private get page(): string {
    return `app:${this.app}`
  }

  private async snapshot(): Promise<Tree> {
    const tree = this.desk.tree
    return tree === undefined ? { tree: '', refs: new Map() } : tree.snapshot(this.app)
  }

  async observe(): Promise<Observation> {
    await settle(async () => (this.last = await this.snapshot()).tree, 500, 4000)
    const said = this.said === undefined ? [] : [`run printed:\n${this.said}`]
    this.said = undefined
    const tree = this.desk.tree === undefined ? (this.desk.note ?? NO_TREE) : this.last.tree
    return { tree, url: this.page, facts: [...said, ...(await this.problems())] }
  }

  private count(locator: Locator): Promise<number> {
    const tree = this.desk.tree
    if (tree === undefined) throw new StepError(`${this.target.driver} gives no tree: tap instead`)
    return tree.count(this.app, locator)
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
      if ((await this.count(option)) === 1) return option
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
    const kept = await this.do({ ...draft, checkpoint: { url: '', aria: '', console: [] } }, 'shot')
    return {
      ...draft,
      ...(kept === undefined ? {} : { value: kept }),
      checkpoint: await this.checkpoint(),
    }
  }

  async perform(step: Step): Promise<void> {
    await this.do(step, 'screen')
  }

  /**
   * Does a step. A step that ends the app (a crash on a press) often fails as it lands, since the
   * element went with it: when the app is gone afterwards, the step did happen and is kept, so the
   * test, and its replay, reach the crash too.
   */
  private async do(step: Step, space: Space): Promise<string | undefined> {
    let kept: string | undefined
    try {
      kept = await PERFORM[step.action](this, step, space)
    } catch (error) {
      if (!(await this.gone())) throw error
    }
    this.done += 1
    return kept
  }

  /** Whether the app has stopped running: its tree says so. */
  private async gone(): Promise<boolean> {
    const read = await this.desk.tree?.snapshot(this.app).catch(() => undefined)
    return read !== undefined && read.tree === goneTree(this.app).tree
  }

  async run(command: string | undefined): Promise<void> {
    if (command === undefined || command.trim() === '') throw new StepError('run needs a command')
    this.said = (await this.desk.run(command)).slice(-4000)
  }

  /** A key: on the element when one is named and the system has a tree, else to the screen. */
  press(step: Step): Promise<void> {
    if (step.locator !== undefined) return this.on('press', step)
    return key(this.twin, step.value ?? 'return')
  }

  typeText(text: string): Promise<void> {
    return this.desk.typeText ? this.desk.typeText(text) : type(this.twin, text)
  }

  launch(app: string | undefined): Promise<void> {
    return this.desk.launch(app ?? this.app, this.target.prepare)
  }

  on(action: DeskAction, step: Step): Promise<void> {
    const tree = this.desk.tree
    if (tree === undefined)
      return Promise.reject(
        new StepError(
          `${action}: ${this.target.driver} gives no tree; use tap, swipe, type, press`,
        ),
      )
    return tree.act(this.app, action, step.locator, step.value)
  }

  async expect(locator: Locator | undefined): Promise<void> {
    if (locator === undefined) throw new StepError('expect needs an element')
    if ((await this.count(locator)) === 0) throw new StepError('expect: the element is not there')
  }

  private async read(): Promise<Checkpoint> {
    const { tree } = await this.snapshot()
    return { url: this.page, aria: tree, console: [] }
  }

  async waitFor(text: string, timeoutMs: number): Promise<boolean> {
    const seen = await retry(async () => {
      const aria = (await this.read()).aria
      return { ok: aria.includes(text), message: '' }
    }, timeoutMs)
    return seen.ok
  }

  async checkpoint(): Promise<Checkpoint> {
    const aria = await settle(async () => (await this.read()).aria, 600, 5000)
    const now: Checkpoint = { url: this.page, aria, console: [] }
    for (const locator of this.looking.names ? unnamedControls(now.aria) : []) {
      const subject = `${describe(locator)} with no name`
      this.note(subject, { kind: 'unnamed-control', subject, page: now.url, locator })
    }
    await this.problems()
    return now
  }

  private note(subject: string, detection: Found['detection']): void {
    if (this.found.has(subject)) return
    this.found.set(subject, { detection, atStep: this.done, atMs: this.elapsedMs() })
  }

  /** New problems the system reported (a crash, a fatal log line), kept as console errors. */
  private async problems(): Promise<string[]> {
    if (!this.looking.problems || this.desk.problems === undefined) return []
    const said = await this.desk.problems(this.app).catch(() => [])
    for (const subject of said) {
      this.reported.add(subject)
      this.note(subject, { kind: 'console-error', subject, page: this.page })
    }
    return said
  }

  async place(ref?: string): Promise<Place> {
    return { page: this.page, ...(ref === undefined ? {} : { locator: await this.locate(ref) }) }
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

  /** A twin's screen is read from the app, not painted by a page: nothing to wait for. */
  painted(_minAgeMs?: number): Promise<void> {
    return Promise.resolve()
  }

  /**
   * Twin's size for evidence; for the tester's own look, the screen's size in points (its long
   * side). The look is the space the next tap is read in.
   */
  screenshot(file: string, full: boolean): Promise<void> {
    const { width, height } = this.target.viewport
    return picture(this.twin, file, full ? undefined : Math.max(width, height), !full)
  }

  evidence(): { console: string[]; network: string[] } {
    return { console: [...this.reported], network: [] }
  }

  elapsedMs(): number {
    return Date.now() - this.started
  }

  async close(): Promise<string | undefined> {
    if (this.video !== undefined) await stopVideo(this.twin)
    await this.desk.close?.()
    if (this.target.fresh === true) await removeTwin(this.twin)
    return this.video
  }
}

/** Makes the desk for a twin of one system. */
export type DeskMaker = (where: Where) => Promise<Desk>

/** Clones the twin when the target asks for a fresh one, starts recording when asked. */
export async function openOnTwin(
  target: Target,
  options: SessionOptions,
  make: DeskMaker,
): Promise<Session> {
  if (target.twin === undefined) throw new Error('an app target names its twin: twin:<name>:<app>')
  const twin = target.fresh === true ? await cloneTwin(target.twin) : target.twin
  const desk = await make({ twin, target })
  let video: string | undefined
  if (options.videoDir !== undefined) {
    mkdirSync(options.videoDir, { recursive: true })
    video = await startVideo(twin, options.videoDir)
  }
  const only = options.detectors?.only
  const looking = {
    names: only?.includes('unnamed-control') ?? true,
    problems: only?.includes('console-error') ?? true,
  }
  return new DeskSession({ twin, target }, desk, video, looking)
}
