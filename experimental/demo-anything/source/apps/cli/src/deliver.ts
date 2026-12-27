/**
 * The last mile, the same for every film: one ffmpeg pass composes the film and writes the MP4
 * (H.264, chapters, fast start), the frame sheet and the GIF's small lossless source with its
 * palette, counting black frames on the way; then the GIF and the poster, each a short pass.
 */
import { rm } from 'node:fs/promises'
import { join } from 'node:path'

import type { Output } from '@demo/contracts'
import type { Graph } from '@demo/core'
import { OUTPUT_LABELS, outputsGraph } from '@demo/core'

import { bytes, ffmpeg, probe } from './ffmpeg.ts'
import { GIF_FPS, encodeGif } from './gif.ts'
import { write } from './sys.ts'

export interface Report {
  readonly film: {
    path: string
    bytes: number
    width: number
    height: number
    fps: number
    seconds: number
  }
  readonly gif: { path: string; bytes: number; width: number; fps: number }
  readonly poster: string
  readonly sheet: string
  readonly renderMs: number
  /** Where the render's time went, in ms per stage. */
  readonly stages: Readonly<Record<string, number>>
  readonly blackFrames: number
  /** Where each caption sat: over the picture at the bottom or top, or in a band below it. */
  readonly captions?: readonly string[]
}

export interface Delivery {
  readonly dir: string
  readonly graph: Graph
  /** The MP4's chapters, as an ffmetadata file. */
  readonly chapters: string
  readonly output: Output
  /** The film's planned length in seconds. */
  readonly seconds: number
  /** When rendering started (performance.now), for the report. */
  readonly started: number
  /** Stages already timed before the film (drawing the overlays). */
  readonly stages: Record<string, number>
  readonly captions?: readonly string[]
}

/** H.264 as every player and GitHub plays it, tagged with the colours it holds. */
const VIDEO = [
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-crf',
  '20',
  '-profile:v',
  'high',
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-color_range',
  'tv',
  '-movflags',
  '+faststart',
]

/** The GIF's small source: lossless, quick to write and to read again. */
const GIF_SOURCE = ['-c:v', 'libx264rgb', '-preset', 'ultrafast', '-qp', '0']

/** Runs one stage and writes down how long it took. */
const timed = async <T>(
  stages: Record<string, number>,
  name: string,
  work: () => Promise<T>,
): Promise<T> => {
  const start = performance.now()
  const value = await work()
  stages[name] = Math.round(performance.now() - start)
  return value
}

/** The one pass's arguments: every input once, then each output mapped from its label. */
const passArgs = (
  dir: string,
  graph: Graph,
  out: { film: string; sheet: string; small: string; palette: string },
): string[] => {
  const labels = OUTPUT_LABELS
  const { film, sheet, small, palette } = out
  return [
    ...graph.inputs.flat(),
    '-i',
    join(dir, 'chapters.txt'),
    '-/filter_complex',
    join(dir, 'graph.txt'),
    '-loglevel',
    'info',
    '-nostats',
    '-threads',
    '4',
    '-map',
    labels.film,
    '-map_chapters',
    String(graph.inputs.length),
    ...VIDEO,
    film,
    '-map',
    labels.sheet,
    '-frames:v',
    '1',
    '-update',
    '1',
    sheet,
    '-map',
    labels.gif,
    ...GIF_SOURCE,
    small,
    '-map',
    labels.palette,
    '-frames:v',
    '1',
    '-update',
    '1',
    palette,
  ]
}

export const deliver = async (delivery: Delivery): Promise<Report> => {
  const { dir, graph, output, stages } = delivery
  const outputs = outputsGraph({
    from: graph.label,
    seconds: delivery.seconds,
    gifWidth: output.gifWidth,
    gifFps: GIF_FPS,
  })
  await write(join(dir, 'graph.txt'), `${graph.graph};\n${outputs}`)
  await write(join(dir, 'chapters.txt'), delivery.chapters)
  await write(join(dir, 'inputs.json'), JSON.stringify(graph.inputs))
  const film = join(dir, 'demo.mp4')
  const sheet = join(dir, 'sheet.png')
  const small = join(dir, 'gif-source.mkv')
  const palette = join(dir, 'palette.png')
  const log = await timed(stages, 'film', () =>
    ffmpeg(passArgs(dir, graph, { film, sheet, small, palette })),
  )
  const poster = join(dir, 'poster.png')
  const [gif] = await Promise.all([
    timed(stages, 'gif', () => encodeGif({ small, palette, out: join(dir, 'demo.gif'), output })),
    timed(stages, 'poster', () =>
      ffmpeg(['-sseof', '-0.25', '-i', film, '-frames:v', '1', '-update', '1', poster]),
    ),
  ])
  // The GIF's lossless source and palette are scratch: `render` makes them again from the take.
  await Promise.all([rm(small, { force: true }), rm(palette, { force: true })])
  const info = await probe(film)
  return {
    film: {
      path: film,
      bytes: bytes(film),
      width: info.width,
      height: info.height,
      fps: info.fps,
      seconds: info.seconds,
    },
    gif,
    poster,
    sheet,
    renderMs: Math.round(performance.now() - delivery.started),
    stages,
    blackFrames: (log.match(/black_start/g) ?? []).length,
    ...(delivery.captions ? { captions: delivery.captions } : {}),
  }
}
