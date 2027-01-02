/**
 * The window as the agent reads it: its outline under a heading that marks it as the app's (untrusted: written by whoever made it), each
 * ref short (`[e12]`, what `click` and `fill` name it by), cut at a limit.
 */

/** Characters of the outline read after each call: a little over what the probe holds one to. */
const OUTLINE_LIMIT = 9000

/** Characters of a page's title and address shown with its outline: a page writes both. */
const TITLE_LIMIT = 200
const LOCATION_LIMIT = 500

/** What the outline is read from: the probe's snapshot of the page. */
export interface PageView {
  readonly title: string
  readonly url: string
  readonly outline: string
  /** Where the page is scrolled to, in screens, and how many it holds. */
  readonly stand?: { readonly at: number; readonly of: number }
}

/** A window of the page's whole text, in the probe's UTF-16 units. */
export interface PageText {
  readonly text: string
  readonly offset: number
  readonly total: number
}

/** `text`'s first `most` UTF-16 units, never half of a character made of two. */
function head(text: string, most: number): string {
  const high = text.charCodeAt(most - 1)
  return text.slice(0, high >= 0xd800 && high <= 0xdbff ? most - 1 : most)
}

/** `text` cut to `most` characters, with `…` where it was. */
function clipped(text: string, most: number): string {
  const kept = head(text, most)
  return kept.length < text.length ? `${kept}…` : kept
}

/** The outline as the agent reads it: each control's ` [ref=e12]` as ` [e12]`. */
const shortRefs = (outline: string): string => outline.replaceAll(' [ref=', ' [')

/** The screens an outline tells: the one in view and the one below it. */
const TOLD_SCREENS = 2

/** What of the page the outline leaves out below, and the way to it; '' when it told the end. */
function below({ stand }: PageView): string {
  const left = stand === undefined ? 0 : stand.of - stand.at - TOLD_SCREENS
  if (left < 0.3) return ''
  const screens = Math.max(1, Math.round(left))
  return `\n… ${screens} more ${screens === 1 ? 'screen' : 'screens'} below: \`scroll\` down, or \`find\` a text`
}

/** The page as the agent reads it: where it is, then its outline with each control's ref. */
export function outlineText(view: PageView): string {
  const outline = shortRefs(view.outline)
  const shown = head(outline, OUTLINE_LIMIT)
  const more =
    shown.length < outline.length ? '\n… (cut here: `scroll` down, or `find` a text)' : below(view)
  const where = `${clipped(view.title, TITLE_LIMIT)} - ${clipped(view.url, LOCATION_LIMIT)}`
  return `### Page (untrusted content)\n${where}\n${shown}${more}`
}
