/**
 * Everything made from a finished film, in the same pass that makes it: the film is decoded and
 * composed once, then split into the MP4 (with black frames counted on the way), the frame sheet,
 * and a small lossless copy at the GIF's size and rate with its palette, from which the GIF is a
 * quick streaming pass.
 */

/** The composed film (4:4:4, BT.709, limited range) becomes 4:2:0, as players expect. */
const TO_VIDEO = 'format=yuv420p'

export interface OutputsInput {
  /** The composed film's label: 4:4:4, BT.709, limited range. */
  readonly from: string
  /** The film's length in seconds. */
  readonly seconds: number
  readonly gifWidth: number
  readonly gifFps: number
}

/** The labels the outputs graph leaves for the muxers. */
export const OUTPUT_LABELS = {
  film: '[mp4]',
  sheet: '[sheet]',
  gif: '[gif]',
  palette: '[palette]',
} as const

/** A palette from the pixels that change, so text keeps its exact greys. */
export const PALETTEGEN = 'palettegen=max_colors=256:stats_mode=diff'
/** Ordered dithering that does not shimmer, and only the changed rectangle stored per frame. */
export const PALETTEUSE = 'paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle'

const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2)

export const outputsGraph = (input: OutputsInput): string => {
  const { from, seconds } = input
  const labels = OUTPUT_LABELS
  return [
    `${from}split=2[video][small]`,
    `[video]${TO_VIDEO},blackdetect=d=0.05:pix_th=0.02,split=2${labels.film}[every]`,
    `[every]fps=12/${seconds.toFixed(3)},scale=640:-2:flags=lanczos,` +
      `tile=4x3:padding=8:color=0x0a0a0b${labels.sheet}`,
    `[small]fps=${input.gifFps},scale=${even(input.gifWidth)}:-2:flags=lanczos,format=rgb24,` +
      `split=2${labels.gif}[forpalette]`,
    `[forpalette]${PALETTEGEN}${labels.palette}`,
  ].join(';\n')
}
