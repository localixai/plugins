/**
 * What a program does with a window besides pressing in it: it is scrolled, a text is brought into sight wherever it is, and one that
 * is to come is waited for. The window is a port, so this holds no platform.
 */
import type { Acting } from './acting.ts'
import { find } from './acting.ts'
import type { PagePort } from './page.ts'

type Input = Readonly<Record<string, unknown>>

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const seconds = (ms: number): string => `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}s`

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** One call under way: its page, what it was asked, what its agent knows of the tab, what it did. */
export interface Call extends Acting {
  readonly input: Input
  readonly report: string[]
}

/** Where a scroll goes, by the word an agent gives it. */
const WAYS = ['down', 'up', 'top', 'bottom'] as const

/** The page scrolled, or a control brought into view. */
export async function scrolled(call: Call, to: string): Promise<string> {
  const way = WAYS.find((one) => one === to.toLowerCase())
  const pane = words(call.input['within'])
  const at = way === undefined ? to : pane
  const found = at === '' ? null : await find(call, at, way === undefined ? 'hover' : 'in')
  if (found !== null && 'why' in found) throw new Error(found.why)
  const stand = await call.page.scroll({ to: way ?? 'here', ...found })
  if (way === undefined) return `Scrolled to ${at}.`
  if (!stand.moved)
    return `Nothing moved: this is the ${way === 'up' || way === 'top' ? 'top' : 'end'}.`
  if (stand.of === 0) return `Scrolled ${way}.`
  return `Scrolled ${way}: now at screen ${(stand.at + 1).toFixed(1)} of ${stand.of.toFixed(1)}.`
}

/** A text brought into sight, wherever in the page it is; `soon`: so long, in ms, it may still come by itself. */
export async function sought(
  call: Call,
  text: string,
  soon = 0,
): Promise<{ said: string; missed: boolean }> {
  const pane = words(call.input['within'])
  const found = pane === '' ? null : await find(call, pane, 'in')
  if (found !== null && 'why' in found) throw new Error(found.why)
  const { found: how, screens } = await call.page.seek({
    text,
    ...found,
    ...(soon > 0 ? { soon } : {}),
  })
  const after = screens > 0 ? ` (${screens} screens on)` : ''
  const SAID = {
    here: `Found "${text}"${after}: it is in sight.`,
    folded: `"${text}" is in the page but folded away (a closed section, a menu not open): open that first.`,
    none: `"${text}" is nowhere in the page${screens > 0 ? ', looked through to its end' : ''}.`,
    late: `"${text}" did not show in ${screens} screens, and the time ran out: \`scroll\` on, or look \`within\` one list.`,
  }
  return { said: SAID[how], missed: how !== 'here' }
}

/** Waits for a text to show, for so long. */
export async function waitFor(page: PagePort, wanted: string, most: number) {
  try {
    const { shown, ms } = await page.waitFor(wanted, most)
    const text = shown
      ? `"${wanted}" appeared after ${seconds(ms)}`
      : `"${wanted}" did not appear within ${seconds(most)}: the page may still be working; wait again, or read what it shows`
    return { shown, text }
  } catch (error) {
    return { shown: false, text: `Waiting for "${wanted}" failed: ${message(error)}` }
  }
}
