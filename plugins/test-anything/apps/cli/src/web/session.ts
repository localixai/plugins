/**
 * The web driver: one Chromium context per session (its own cookies, storage and video), the page
 * read as Playwright's accessibility snapshot, actions done through stable locators, and the
 * developer-tools facts (console errors, failed requests, sideways overflow) gathered as they come.
 */
import type { Action, Checkpoint, Locator, Place, Step, Target } from '@test-anything/contracts'
import { compareCheckpoint } from '@test-anything/core'
import type { BrowserContext, Page } from 'playwright'

import { retry, settle } from '../settle.ts'
import type { ActRequest, Found, Observation, Session, SessionOptions } from '../driver.ts'
import { StepError } from '../driver.ts'
import { launchChromium } from './browser.ts'
import { clockAt, makeDeterministic } from './determinism.ts'
import { locate, toPlaywright } from './locate.ts'
import { Watch } from './watch.ts'

const ACTION_MS = 5000
const TREE_LIMIT = 16000
/** Runs in the page: how wide the document is against the screen. */
const OVERFLOW =
  '({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth })'

interface Ctx {
  readonly page: Page
  readonly base: string
  readonly step: Step
}

function need(step: Step): Locator {
  if (step.locator === undefined) throw new StepError(`${step.action} needs an element`)
  return step.locator
}

const PERFORM: Record<Action, (ctx: Ctx) => Promise<unknown>> = {
  open: ({ page, base, step }) => page.goto(new URL(step.value ?? '/', base).href),
  back: ({ page }) => page.goBack(),
  click: ({ page, step }) => toPlaywright(page, need(step)).click({ timeout: ACTION_MS }),
  fill: ({ page, step }) =>
    toPlaywright(page, need(step)).fill(step.value ?? '', { timeout: ACTION_MS }),
  select: ({ page, step }) =>
    toPlaywright(page, need(step)).selectOption(step.value ?? '', { timeout: ACTION_MS }),
  check: ({ page, step }) =>
    toPlaywright(page, need(step)).setChecked(step.value !== 'false', { timeout: ACTION_MS }),
  press: ({ page, step }) =>
    step.locator === undefined
      ? page.keyboard.press(step.value ?? 'Enter')
      : toPlaywright(page, step.locator).press(step.value ?? 'Enter', { timeout: ACTION_MS }),
  expect: ({ page, step }) =>
    toPlaywright(page, need(step)).waitFor({ state: 'visible', timeout: ACTION_MS }),
}

/** The address as a flow stores it: the path when it is on the target's own origin. */
function relative(base: string, url: string): string {
  const at = new URL(url)
  return at.origin === new URL(base).origin ? `${at.pathname}${at.search}${at.hash}` : url
}

class WebSession implements Session {
  private readonly started = Date.now()
  private readonly console: string[] = []
  private readonly network: string[] = []
  private seen = { console: 0, network: 0 }
  private checkpointed = 0
  private lastTree = ''
  private done = 0
  private readonly watch: Watch

  constructor(
    private readonly context: BrowserContext,
    private readonly page: Page,
    private readonly target: Target,
    options: SessionOptions,
  ) {
    const where = (url: string): string => relative(target.address, url)
    this.watch = new Watch(page, where, options.evidenceDir, options.detectors)
    page.on('console', (message) => {
      if (message.type() === 'error') this.console.push(message.text())
    })
    page.on('pageerror', (error) => this.console.push(`uncaught ${error.name}: ${error.message}`))
    page.on('response', (response) => {
      if (response.status() >= 400)
        this.network.push(
          `${response.status()} ${response.request().method()} ${relative(target.address, response.url())}`,
        )
    })
    page.on('requestfailed', (request) =>
      this.network.push(
        `failed ${request.method()} ${request.url()}: ${request.failure()?.errorText ?? ''}`,
      ),
    )
  }

  async observe(): Promise<Observation> {
    await settle(() => this.page.ariaSnapshot({ mode: 'ai' }), 500, 3000)
    // The detectors read the full tree, which resets the refs; the tester's tree comes after.
    await this.watch.scan(this.done, this.elapsedMs())
    const tree = await this.page.ariaSnapshot({ mode: 'ai' })
    this.lastTree = tree
    const facts = [
      ...this.console.slice(this.seen.console).map((line) => `console error: ${line}`),
      ...this.network.slice(this.seen.network).map((line) => `request failed: ${line}`),
      ...(await this.overflow()),
    ]
    this.seen = { console: this.console.length, network: this.network.length }
    const shown = tree.length > TREE_LIMIT ? `${tree.slice(0, TREE_LIMIT)}\n… (tree cut)` : tree
    return { tree: shown, url: this.page.url(), facts }
  }

  private async overflow(): Promise<string[]> {
    const { scroll, client } = await this.page.evaluate<{ scroll: number; client: number }>(
      OVERFLOW,
    )
    return scroll > client + 1
      ? [`the page is ${scroll} px wide on a ${client} px wide screen (sideways scrolling)`]
      : []
  }

  async act(request: ActRequest): Promise<Step> {
    const locator =
      request.ref === undefined ? undefined : await locate(this.page, this.lastTree, request.ref)
    const value =
      request.action === 'open' && request.value !== undefined
        ? relative(this.target.address, new URL(request.value, this.target.address).href)
        : request.value
    const draft = {
      action: request.action,
      ...(locator === undefined ? {} : { locator }),
      ...(value === undefined ? {} : { value }),
    }
    await this.perform({ ...draft, checkpoint: { url: '', aria: '', console: [] } })
    return { ...draft, checkpoint: await this.checkpoint() }
  }

  async perform(step: Step): Promise<void> {
    try {
      await clockAt(this.context, this.done)
      await PERFORM[step.action]({ page: this.page, base: this.target.address, step })
      this.done += 1
    } catch (error) {
      if (error instanceof StepError) throw error
      const text = error instanceof Error ? error.message.split('\n')[0] : String(error)
      throw new StepError(`${step.action} failed: ${text}`)
    }
  }

  private async read(): Promise<Checkpoint> {
    const aria = await this.page.ariaSnapshot()
    return {
      url: relative(this.target.address, this.page.url()),
      aria,
      console: this.console.slice(this.checkpointed),
    }
  }

  async waitFor(text: string, timeoutMs: number): Promise<boolean> {
    const seen = await this.page
      .getByText(text)
      .first()
      .waitFor({ state: 'visible', timeout: timeoutMs })
      .then(
        () => true,
        () => false,
      )
    await this.watch.scan(this.done, this.elapsedMs())
    return seen
  }

  async checkpoint(): Promise<Checkpoint> {
    await settle(async () => (await this.read()).aria)
    const now = await this.read()
    this.checkpointed = this.console.length
    await this.watch.scan(this.done, this.elapsedMs())
    return now
  }

  async matches(
    expected: Checkpoint,
    timeoutMs: number,
  ): Promise<{ ok: boolean; message: string }> {
    const result = await retry(async () => {
      const difference = compareCheckpoint(expected, await this.read())
      return { ok: difference.ok, message: difference.ok ? '' : difference.message }
    }, timeoutMs)
    this.checkpointed = this.console.length
    await this.watch.scan(this.done, this.elapsedMs())
    return result
  }

  async screenshot(file: string, full: boolean): Promise<void> {
    await this.page.screenshot({ path: file, fullPage: full })
  }

  async place(ref?: string): Promise<Place> {
    const locator = ref === undefined ? undefined : await locate(this.page, this.lastTree, ref)
    return {
      page: relative(this.target.address, this.page.url()),
      ...(locator === undefined ? {} : { locator }),
    }
  }

  detected(): readonly Found[] {
    return this.watch.all()
  }

  evidence(): { console: string[]; network: string[] } {
    return { console: [...this.console], network: [...this.network] }
  }

  elapsedMs(): number {
    return Date.now() - this.started
  }

  async close(): Promise<string | undefined> {
    const video = this.page.video()
    await this.watch.finish(this.done, () => this.elapsedMs()).catch(() => undefined)
    await this.context.close()
    await this.context.browser()?.close()
    return video === null ? undefined : await video.path()
  }
}

export async function openWeb(target: Target, options: SessionOptions): Promise<Session> {
  const browser = await launchChromium()
  const context = await browser.newContext({
    viewport: target.viewport,
    // Playwright asks for light unless told; with no scheme named, the app shows its own default.
    colorScheme: target.colorScheme ?? 'no-preference',
    ...(options.videoDir === undefined
      ? {}
      : { recordVideo: { dir: options.videoDir, size: target.viewport } }),
  })
  await makeDeterministic(context)
  const page = await context.newPage()
  return new WebSession(context, page, target, options)
}
