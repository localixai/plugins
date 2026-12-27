/**
 * Captions and chapter titles placed in film time. A caption shows for its reading time (1.2 s
 * plus 60 ms a character, at least 2 s), for the author's `ms`, or with `hold` until the next mark;
 * a chapter title shows briefly as a signpost. Every mark ends where the next begins and with the
 * film. Chapters also become the MP4's chapter list.
 */
import type { CaptionLife, Mark } from '@demo/contracts'

import type { Span } from './retime.ts'
import { filmTime } from './retime.ts'

export interface Shown {
  readonly kind: Mark['kind']
  readonly text: string
  /** Film ms. */
  readonly at: number
  readonly end: number
}

/** Which marks also open a chapter of the MP4; every mark shows on screen. */
const IN_CHAPTERS: { readonly [K in Mark['kind']]: boolean } = { caption: false, chapter: true }

/** A caption's reading time: 1.2 s plus 60 ms a character, at least 2 s. */
export const LIFE_DEFAULTS: CaptionLife = { base: 1200, perChar: 60, min: 2000 }

/** How long a caption is on screen when the author gave no length: its reading time. */
export const captionLife = (text: string, life: CaptionLife = LIFE_DEFAULTS): number =>
  Math.max(life.min, life.base + life.perChar * text.length)

/** How long each kind shows by default, in film ms. */
const LIFE: { readonly [K in Mark['kind']]: (text: string, life: CaptionLife) => number } = {
  caption: captionLife,
  chapter: (text) => Math.min(2400, Math.max(1600, 900 + 55 * text.length)),
}

/** The film ms a mark asks to end at, before the next mark and the film's end cut it short. */
const ownEnd = (mark: Mark, at: number, spans: readonly Span[], life: CaptionLife): number => {
  if (mark.hold) return Infinity
  const own = LIFE[mark.kind](mark.text, life)
  if (mark.until === undefined) return at + own
  return Math.max(filmTime(spans, mark.until), at + Math.min(own, 2600))
}

export const captionsOf = (
  marks: readonly Mark[],
  spans: readonly Span[],
  duration: number,
  life: CaptionLife = LIFE_DEFAULTS,
): Shown[] => {
  const end = filmTime(spans, duration)
  return marks.map((mark, i) => {
    const at = filmTime(spans, mark.at)
    const next = marks[i + 1]
    const cut = next ? filmTime(spans, next.at) : end
    return {
      kind: mark.kind,
      text: mark.text,
      at,
      end: Math.max(at, Math.min(ownEnd(mark, at, spans, life), cut, end)),
    }
  })
}

/** The MP4's chapters, as an ffmetadata file. */
export const chaptersText = (
  marks: readonly Mark[],
  spans: readonly Span[],
  duration: number,
): string => {
  const chapters = marks.filter((mark) => IN_CHAPTERS[mark.kind])
  const end = Math.round(filmTime(spans, duration))
  const body = chapters.map((mark, i) => {
    const next = chapters[i + 1]
    const start = Math.round(filmTime(spans, mark.at))
    const stop = next ? Math.round(filmTime(spans, next.at)) : end
    const title = mark.text.replace(/[=;#\\\n]/g, (ch) => `\\${ch}`)
    return `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${start}\nEND=${stop}\ntitle=${title}\n`
  })
  return `;FFMETADATA1\n${body.join('')}`
}
