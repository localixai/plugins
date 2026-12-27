/**
 * The film's frame: how big it is and where the recording sits in it. A recording of the
 * film's own shape fills it; any other is fitted inside with a margin on a dark ground, so a
 * phone recording becomes a 9:16 film and a 16:10 window a 16:9 one without cropping a pixel.
 */
import type { Aspect, Output, Timeline } from '@demo/contracts'

export interface Frame {
  /** The film's size. */
  readonly width: number
  readonly height: number
  /** The recording's size inside it, and its top-left corner. */
  readonly content: {
    readonly width: number
    readonly height: number
    readonly x: number
    readonly y: number
  }
}

const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2)

/** The film's width over its height for each aspect; `source` keeps the recording's. */
const RATIOS: { readonly [K in Aspect]: (source: number) => number } = {
  source: (source) => source,
  '16:9': () => 16 / 9,
  '9:16': () => 9 / 16,
  '1:1': () => 1,
}

export const frameOf = (timeline: Timeline, output: Output): Frame => {
  const source = timeline.width / timeline.height
  const ratio = RATIOS[output.aspect](source)
  const tall = ratio < 1
  const width = even(tall ? output.size : output.size * ratio)
  const height = even(tall ? output.size / ratio : output.size)
  const same = Math.abs(ratio - source) / ratio < 0.01
  const room = same ? 1 : 0.94
  const fit = Math.min((width * room) / timeline.width, (height * room) / timeline.height)
  const content = { width: even(timeline.width * fit), height: even(timeline.height * fit) }
  return {
    width,
    height,
    content: {
      ...content,
      x: Math.round((width - content.width) / 2),
      y: Math.round((height - content.height) / 2),
    },
  }
}

/**
 * The same frame with a band of `band` pixels kept free below the picture, for captions that
 * would cover the content anywhere over it: the recording shrinks to fit above the band.
 */
export const withBand = (frame: Frame, band: number): Frame => {
  // The same margin on the top and the sides as the band leaves below, at most: the picture is
  // then a window on its stage, never cut by the film's edge.
  const margin = Math.round(Math.min(band * 0.5, Math.min(frame.width, frame.height) * 0.04))
  const room = frame.height - band - margin
  const fit = Math.min(
    (frame.width - 2 * margin) / frame.content.width,
    room / frame.content.height,
    1,
  )
  const width = even(frame.content.width * fit)
  const height = even(frame.content.height * fit)
  return {
    ...frame,
    content: {
      width,
      height,
      x: Math.round((frame.width - width) / 2),
      y: margin + Math.max(0, Math.round((room - height) / 2)),
    },
  }
}
