/**
 * The web driver's detectors: what a page shows wrong with no judgment needed. It listens to the
 * console and the network as they happen, and after every step looks at the page once (sideways
 * overflow, images without alt, controls without a name, loading that never ends, links to pages
 * that do not exist). Each finding is kept once, stamped with the step and a screenshot.
 */
import { join } from 'node:path'

import type { Detector, Locator } from '@test-anything/contracts'
import { DETECTORS, GEOMETRY_DETECTORS } from '@test-anything/contracts'
import type { Detection } from '@test-anything/core'
import { MIN_TARGET, detectionKey, geometryDetections, unnamedControls } from '@test-anything/core'
import type { Page } from 'playwright'

import type { DetectorOptions, Found } from '../driver.ts'
import { sleep } from '../sys.ts'
import { readGeometry } from './geometry.ts'

/** How long a loading indicator may stay before it counts as stuck. */
const STUCK_MS = 10_000
const LINK_MS = 5000
const MAX_LINKS = 40
const SUBJECT_CHARS = 200

/** Runs in the page: the facts the detectors need, gathered in one pass. */
const PROBE = `(() => {
  const say = (el) => {
    const id = el.id ? '#' + el.id : ''
    const text = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40)
    return el.tagName.toLowerCase() + id + (text ? ' "' + text + '"' : '')
  }
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const root = document.documentElement
  const client = root.clientWidth
  const over = (el) => el && el !== document.body && el.getBoundingClientRect().right > client + 1
  let wide = ''
  if (root.scrollWidth > client + 1)
    for (const el of document.body.querySelectorAll('*'))
      if (over(el) && !over(el.parentElement)) { wide = say(el); break }
  const images = [...document.images].filter((i) => !i.hasAttribute('alt') && shown(i))
    .map((i) => i.currentSrc || i.src)
  const busy = [...document.querySelectorAll(
    '[aria-busy="true"], [role="progressbar"]:not([aria-valuenow]), [class*="spinner" i]')]
    .concat([...document.body.querySelectorAll('*')].filter((el) =>
      el.children.length === 0 && /^\\s*loading\\b/i.test(el.textContent || '')))
    .filter(shown).map(say)
  const links = [...document.querySelectorAll('a[href]')]
    .filter((a) => a.href.startsWith(location.origin + '/'))
    .map((a) => ({ href: a.href.split('#')[0], name: (a.textContent || '').trim().replace(/\\s+/g, ' ') }))
  return { scroll: root.scrollWidth, client, wide, images, busy: [...new Set(busy)], links }
})()`

interface Probe {
  readonly scroll: number
  readonly client: number
  readonly wide: string
  readonly images: readonly string[]
  readonly busy: readonly string[]
  readonly links: readonly { href: string; name: string }[]
}

const cut = (text: string): string =>
  text.length > SUBJECT_CHARS ? `${text.slice(0, SUBJECT_CHARS)}…` : text

/** Chromium's own line for a failed resource; the network detector says it with the address. */
const RESOURCE_LINE = /^Failed to load resource/

export class Watch {
  private readonly found = new Map<string, Found>()
  private readonly queued: Detection[] = []
  private readonly checked = new Set<string>()
  private readonly loading = new Map<string, number>()
  private readonly enabled: ReadonlySet<Detector>
  private readonly stuckMs: number
  private readonly minTarget: number

  constructor(
    private readonly page: Page,
    private readonly where: (url: string) => string,
    private readonly dir: string | undefined,
    options: DetectorOptions = {},
  ) {
    this.enabled = new Set(options.only ?? DETECTORS)
    this.stuckMs = options.stuckMs ?? STUCK_MS
    this.minTarget = options.minTarget ?? MIN_TARGET
    page.on('console', (message) => {
      if (message.type() === 'error' && !RESOURCE_LINE.test(message.text()))
        this.queue('console-error', cut(message.text()))
    })
    page.on('pageerror', (error) =>
      this.queue('console-error', cut(`uncaught ${error.name}: ${error.message}`)),
    )
    page.on('response', (response) => {
      if (response.status() < 400) return
      const request = response.request()
      const kind = request.resourceType() === 'document' ? 'broken-link' : 'failed-request'
      const subject = `${response.status()} ${request.method()} ${this.where(response.url())}`
      this.queue(kind, subject)
    })
    page.on('requestfailed', (request) => {
      const reason = request.failure()?.errorText ?? ''
      if (reason !== 'net::ERR_ABORTED')
        this.queue('failed-request', `${request.method()} ${this.where(request.url())}: ${reason}`)
    })
  }

  private queue(kind: Detector, subject: string, locator?: Locator): void {
    if (!this.enabled.has(kind)) return
    this.queued.push({
      kind,
      subject,
      page: this.where(this.page.url()),
      ...(locator === undefined ? {} : { locator }),
    })
  }

  /**
   * Looks at the page after a step. Names are judged on the full accessibility tree: the tree a
   * tester reads leaves out the names of controls it cannot reach (behind a dialog, say).
   */
  async scan(atStep: number, atMs: number): Promise<void> {
    const tree = await this.page.ariaSnapshot().catch(() => '')
    const probe = await this.page.evaluate<Probe>(PROBE).catch(() => undefined)
    for (const locator of unnamedControls(tree))
      this.queue('unnamed-control', describeControl(locator), locator)
    if (probe !== undefined) {
      this.fromProbe(probe, atMs)
      if (this.enabled.has('broken-link')) await this.links(probe.links)
    }
    await this.geometry()
    await this.stamp(atStep, atMs)
  }

  /** The geometry detectors, when any is on: they measure the page, so they cost a scroll each. */
  /** A finding the session makes itself, outside a scan (a screen that never painted). */
  async flag(kind: Detector, subject: string, atStep: number, atMs: number): Promise<void> {
    this.queue(kind, subject)
    await this.stamp(atStep, atMs)
  }

  private async geometry(): Promise<void> {
    if (!GEOMETRY_DETECTORS.some((kind) => this.enabled.has(kind))) return
    const facts = await readGeometry(this.page)
    if (facts === undefined) return
    this.queued.push(
      ...geometryDetections(facts, {
        page: this.where(this.page.url()),
        kinds: this.enabled,
        minTarget: this.minTarget,
      }),
    )
  }

  private fromProbe(probe: Probe, atMs: number): void {
    // The widest element names the overflow; the same one on two routes is one defect.
    if (probe.wide !== '')
      this.queue(
        'overflow',
        `${probe.wide} (${probe.scroll} px wide on a ${probe.client} px screen)`,
      )
    for (const image of probe.images) this.queue('missing-alt', this.where(image))
    const present = new Set(probe.busy)
    for (const seen of this.loading.keys()) if (!present.has(seen)) this.loading.delete(seen)
    for (const busy of probe.busy) {
      const since = this.loading.get(busy) ?? atMs
      this.loading.set(busy, since)
      if (atMs - since >= this.stuckMs)
        this.queue('stuck-loading', `${busy} (still shown after ${this.stuckMs / 1000} s)`)
    }
  }

  private async links(links: Probe['links']): Promise<void> {
    const fresh = links.filter((link) => !this.checked.has(link.href)).slice(0, MAX_LINKS)
    for (const link of fresh) {
      this.checked.add(link.href)
      const status = await this.page
        .context()
        .request.get(link.href, { failOnStatusCode: false, timeout: LINK_MS })
        .then((response) => response.status())
        .catch(() => 0)
      if (status >= 400 || status === 0)
        this.queue(
          'broken-link',
          `${status === 0 ? 'no answer' : status} GET ${this.where(link.href)}`,
          link.name === '' ? undefined : { role: 'link', name: link.name },
        )
    }
  }

  private async stamp(atStep: number, atMs: number): Promise<void> {
    for (const detection of this.queued.splice(0)) {
      const key = detectionKey(detection)
      if (this.found.has(key)) continue
      const screenshot = this.dir === undefined ? undefined : `detected-${this.found.size + 1}.png`
      if (screenshot !== undefined && this.dir !== undefined)
        await this.page.screenshot({ path: join(this.dir, screenshot) }).catch(() => undefined)
      this.found.set(key, {
        detection,
        atStep,
        atMs,
        ...(screenshot === undefined ? {} : { screenshot }),
      })
    }
  }

  /**
   * Before the session ends: a loading indicator seen too recently to judge is given the rest of
   * its time, then looked at once more.
   */
  async finish(atStep: number, atMs: () => number): Promise<void> {
    if (this.loading.size === 0) return
    const first = Math.min(...this.loading.values())
    const wait = first + this.stuckMs - atMs()
    if (wait > 0) await sleep(wait)
    await this.scan(atStep, atMs())
  }

  all(): Found[] {
    return [...this.found.values()]
  }
}

function describeControl(locator: Locator): string {
  return locator.within === undefined
    ? `${locator.role} with no name`
    : `${locator.role} with no name in ${locator.within.role} "${locator.within.name}"`
}
