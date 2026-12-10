/**
 * Plays a scenario's steps on a page as a person would — the pointer glides (real mouse moves,
 * so hover styles show), keys come at a typing pace, scrolls ease — and writes down what it did
 * and when on the timeline. In `check` mode the same steps run at once, to find a bad step in
 * seconds instead of after a full take.
 */
import type { Locator, Page } from 'playwright'

import type { Box, Glance, Layout, Mark, Point, Step, Target, TimelineEvent } from '@demo/contracts'
import { glideMs, graphemes, typingDelays } from '@demo/core'

import { resolveUrl } from './browser.ts'
import { now } from './capture.ts'
import { both, layoutOf, underPointer } from './layout.ts'
import { describe, locate } from './locate.ts'
import { sleep as rest } from './sys.ts'

export interface Player {
  readonly page: Page
  readonly base: string
  readonly film: boolean
  /** Wall ms of timeline 0. */
  origin: number
  pointer: Point
  readonly events: TimelineEvent[]
  readonly marks: Mark[]
  /** What was on screen around the target, for placing captions; read only when filming. */
  readonly glances: Glance[]
  /** The element the last action went to: a caption's glance looks around it. */
  focus?: Locator
  /** Things a check should tell the author: a target that matched more than one element. */
  readonly warnings: string[]
}

type Of<K extends Step['step']> = Extract<Step, { step: K }>

const t = (player: Player): number => now() - player.origin
/** Filming holds as long as asked; a check settles briefly, enough for an animation to start. */
const sleep = (player: Player, ms: number): Promise<void> =>
  rest(player.film ? ms : Math.min(ms, 120))
const timeout = (player: Player, ms = 10_000): number => (player.film ? ms : Math.min(ms, 4000))

/** Finds the target, waiting for it to appear; exact matching is decided once it has. */
const waitLocate = async (
  player: Player,
  target: Target,
  ms: number,
): Promise<{ locator: Locator; matches: number }> => {
  const deadline = performance.now() + ms
  for (;;) {
    const found = await locate(player.page, target)
    if (!found) throw new Error(`no locator for ${describe(target)}`)
    if (found.matches === 0 && performance.now() > deadline)
      throw new Error(`${describe(target)} did not appear within ${ms} ms`)
    if (found.matches > 0) {
      await found.locator.waitFor({
        state: 'visible',
        timeout: Math.max(deadline - performance.now(), 1),
      })
      return found
    }
    await rest(100)
  }
}

/** Waits for the target to show and brings it into view; the wait and any scroll are logged. */
interface Reached {
  readonly point: Point
  readonly box?: Box
  readonly locator?: Locator
}

const reach = async (player: Player, target: Target): Promise<Reached> => {
  if (target.by === 'point') return { point: { x: target.x, y: target.y } }
  const start = t(player)
  const found = await waitLocate(player, target, timeout(player))
  const { locator } = found
  if (found.matches > 1)
    player.warnings.push(
      `${describe(target)} matched ${found.matches} elements; the first was used`,
    )
  if (t(player) - start > 80) player.events.push({ on: 'wait', at: start, end: t(player) })
  const before = await locator.boundingBox()
  const size = player.page.viewportSize()
  const outside = before && size && (before.y < 0 || before.y + before.height > size.height)
  if (outside) await scrollBy(player, before.y - size.height * 0.35)
  const box = await locator.boundingBox()
  if (!box) throw new Error(`${describe(target)} has no box on screen`)
  return { point: aimAt(box), box, locator }
}

/**
 * Where a hand would click: the middle of a button, but near the start of the first line of a
 * big box (a text area, a card), not in its empty middle.
 */
const aimAt = (box: Box): Point => ({
  x: box.x + Math.min(box.width / 2, 160),
  y: box.y + Math.min(box.height / 2, 26),
})

/** What the camera frames while text goes into a box: its first lines, not all of a big one. */
const typingArea = (box: Box): Box => ({
  ...box,
  width: Math.min(box.width, 720),
  height: Math.min(box.height, 96),
})

/** The pointer glides to `to` along an eased path, one real mouse move per frame. */
const glide = async (player: Player, to: Point): Promise<void> => {
  const from = player.pointer
  const ms = player.film ? glideMs(from, to) : 0
  if (ms === 0) {
    await player.page.mouse.move(to.x, to.y)
    player.pointer = to
    return
  }
  const at = t(player)
  player.events.push({ on: 'move', at, end: at + ms, from, to })
  for (let elapsed = 0; elapsed < ms; elapsed = t(player) - at) {
    const u = elapsed / ms
    const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2
    await player.page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
    await rest(16)
  }
  await player.page.mouse.move(to.x, to.y)
  player.pointer = to
}

/** The page around the target, read only when filming (a check has no camera to plan). */
const look = (player: Player, locator?: Locator): Promise<Layout | undefined> =>
  player.film ? layoutOf(player.page, locator) : Promise.resolve(undefined)

/** Notes what is on screen around `locator` (else the last target) now. */
const glance = async (
  player: Player,
  locator?: Locator,
  layout?: Layout,
): Promise<Glance | undefined> => {
  if (!player.film) return undefined
  if (locator) player.focus = locator
  const at = t(player)
  // The last target may be gone (a menu that closed, a card that turned): then the glance looks
  // around what is under the pointer, where the viewer's eye is.
  const live = player.focus && (await player.focus.count().catch(() => 0)) > 0
  const focus = live ? player.focus : await underPointer(player.page, player.pointer)
  const [seen, box] = await Promise.all([
    layout ?? layoutOf(player.page, focus),
    focus?.boundingBox().catch(() => null),
  ])
  const noted: Glance = { at, ...(box ? { box } : {}), layout: seen }
  player.glances.push(noted)
  return noted
}

/**
 * The viewer is shown what a step reached, from `at` until now: the camera may come in on it,
 * unless the author said no. Whether it is small enough to come closer to is the edit's choice.
 */
const lookAt = (player: Player, at: number, seen?: Glance, zoom?: false): void => {
  const box = seen?.box
  if (!box || zoom === false) return
  const layout = seen.layout
  player.events.push({ on: 'look', at, end: t(player), box, layout })
}

/** Clicks like a hand; the layout is read while the pointer moves and again after the click. */
const press = async (
  player: Player,
  reached: Reached,
  zoom?: false,
): Promise<Layout | undefined> => {
  const { point, box, locator } = reached
  const [before] = await Promise.all([look(player, locator), glide(player, point)])
  await sleep(player, 90)
  const at = t(player)
  await player.page.mouse.down()
  await sleep(player, 70)
  await player.page.mouse.up()
  // Read once things have settled: a menu or a dialog the click opens is laid out by then.
  await sleep(player, 380)
  const after = await look(player)
  const layout = before && after ? both(before, after) : undefined
  await glance(player, locator, layout)
  const framed = box && box.width <= 720 && box.height <= 200 ? box : undefined
  player.events.push({
    on: 'click',
    at,
    point,
    ...(framed ? { box: framed } : {}),
    ...(layout ? { layout } : {}),
    ...(zoom === false ? { zoom } : {}),
  })
  return layout
}

/** An eased scroll by `dy`, in wheel steps one frame apart. */
const scrollBy = async (player: Player, dy: number): Promise<void> => {
  const at = t(player)
  const ms = player.film ? Math.min(1400, 450 + Math.abs(dy) * 0.6) : 0
  if (ms === 0) {
    await player.page.mouse.wheel(0, dy)
    await player.page.waitForTimeout(120)
    return
  }
  const scrollY = (): Promise<number> => player.page.evaluate(() => window.scrollY)
  const from = await scrollY()
  let done = 0
  for (let elapsed = 0; elapsed < ms; elapsed = t(player) - at) {
    const u = elapsed / ms
    const target = dy * (u * u * u * (u * (u * 6 - 15) + 10))
    await player.page.mouse.wheel(0, target - done)
    done = target
    await rest(16)
  }
  await player.page.mouse.wheel(0, dy - done)
  await rest(250)
  // An inner scroller leaves the window still: the requested distance is the best measure then.
  const moved = (await scrollY()) - from
  player.events.push({ on: 'scroll', at, end: t(player), dy: moved === 0 ? dy : moved })
}

const typeText = async (player: Player, step: Of<'type'>): Promise<void> => {
  let box: Box | undefined
  let clicked: Layout | undefined
  if (step.into) {
    const reached = await reach(player, step.into)
    clicked = await press(player, reached, step.zoom)
    box = reached.box
  }
  box ??= await player.page.evaluate(() => {
    const r = document.activeElement?.getBoundingClientRect()
    return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : undefined
  })
  const delays = typingDelays(step.text, step.cps ?? 14)
  const at = t(player)
  if (!player.film) await player.page.keyboard.type(step.text)
  else
    for (const [i, ch] of graphemes(step.text).entries()) {
      await sleep(player, delays[i] ?? 0)
      await player.page.keyboard.type(ch)
    }
  const end = t(player)
  const typed = await look(player)
  const layout = clicked && typed ? both(clicked, typed) : typed
  await glance(player, undefined, layout)
  if (box)
    player.events.push({
      on: 'type',
      at,
      end,
      box: typingArea(box),
      ...(layout ? { layout } : {}),
      ...(step.zoom === false ? { zoom: step.zoom } : {}),
    })
  if (step.enter) {
    await sleep(player, 280)
    player.events.push({ on: 'press', at: t(player), key: 'Enter' })
    await player.page.keyboard.press('Enter')
  }
  await sleep(player, 350)
}

const STEPS: { readonly [K in Step['step']]: (player: Player, step: Of<K>) => Promise<void> } = {
  goto: async (player, step) => {
    const at = t(player)
    await player.page.goto(resolveUrl(step.url, player.base), { waitUntil: 'load' })
    await player.page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined)
    player.events.push({ on: 'navigate', at, end: t(player) })
  },
  click: async (player, step) => {
    await press(player, await reach(player, step.target), step.zoom)
  },
  hover: async (player, step) => {
    const reached = await reach(player, step.target)
    await glide(player, reached.point)
    const at = t(player)
    const seen = await glance(player, reached.locator)
    await sleep(player, 500)
    lookAt(player, at, seen, step.zoom)
  },
  type: typeText,
  press: async (player, step) => {
    player.events.push({ on: 'press', at: t(player), key: step.key })
    await player.page.keyboard.press(step.key)
    await sleep(player, 400)
  },
  scroll: async (player, step) => {
    if (step.by !== undefined) await scrollBy(player, step.by)
    if (!step.to) {
      await glance(player)
      return
    }
    const reached = await reach(player, step.to)
    const height = player.page.viewportSize()?.height ?? 0
    await scrollBy(player, reached.point.y - height * 0.4)
    const at = t(player)
    lookAt(player, at, await glance(player, reached.locator), step.zoom)
  },
  waitFor: async (player, step) => {
    const at = t(player)
    await waitLocate(player, step.target, timeout(player, step.timeout))
    player.events.push({ on: 'wait', at, end: t(player) })
  },
  pause: async (player, step) => {
    const at = t(player)
    await sleep(player, step.ms)
    player.events.push({ on: 'pause', at, end: t(player) })
  },
  caption: async (player, step) => {
    const at = t(player)
    player.marks.push({
      kind: 'caption',
      text: step.text,
      at,
      ...(step.ms ? { until: at + step.ms } : {}),
      ...(step.hold ? { hold: true } : {}),
    })
    await glance(player)
  },
  chapter: async (player, step) => {
    player.marks.push({ kind: 'chapter', text: step.text, at: t(player) })
  },
  run: async () => {
    throw new Error('run is for twin targets (twin:<name>); a web scenario uses setup steps')
  },
}

export const playStep = (player: Player, step: Step): Promise<void> =>
  (STEPS[step.step] as (player: Player, step: Step) => Promise<void>)(player, step)
