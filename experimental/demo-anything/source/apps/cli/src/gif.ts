/**
 * The README's GIF, from the small lossless copy the film's pass left at the GIF's size and rate:
 * first with the palette made in that pass (a streaming pass, nothing held in memory); if it is
 * over the ceiling, fewer frames and then fewer pixels with a palette of their own, and last
 * `gifsicle --lossy` when it is installed.
 */
import type { Output } from '@demo/contracts'
import { PALETTEGEN, PALETTEUSE } from '@demo/core'

import { bytes, ffmpeg, has, run } from './ffmpeg.ts'

const TRIES = [
  { fps: 24, shrink: 1 },
  { fps: 20, shrink: 1 },
  { fps: 15, shrink: 1 },
  { fps: 15, shrink: 0.84 },
  { fps: 12, shrink: 0.72 },
] as const

/** The rate of the small copy the film's pass writes; the first try uses it as is. */
export const GIF_FPS = TRIES[0].fps

export interface GifJob {
  /** The small lossless copy, at `GIF_FPS` and the GIF's width. */
  readonly small: string
  readonly palette: string
  readonly out: string
  readonly output: Output
}

export interface Gif {
  readonly path: string
  readonly bytes: number
  readonly width: number
  readonly fps: number
}

const again = async (job: GifJob, width: number, fps: number): Promise<void> => {
  const even = Math.round(width / 2) * 2
  await ffmpeg([
    '-i',
    job.small,
    '-filter_complex',
    `fps=${fps},scale=${even}:-2:flags=lanczos,split[a][b];[a]${PALETTEGEN}[p];[b][p]${PALETTEUSE}`,
    job.out,
  ])
}

export const encodeGif = async (job: GifJob): Promise<Gif> => {
  const { output, out } = job
  await ffmpeg([
    '-i',
    job.small,
    '-i',
    job.palette,
    '-filter_complex',
    `[0:v][1:v]${PALETTEUSE}`,
    out,
  ])
  let last: Gif = { path: out, bytes: bytes(out), width: output.gifWidth, fps: GIF_FPS }
  for (const attempt of TRIES.slice(1)) {
    if (last.bytes <= output.gifMaxBytes) return last
    const width = Math.round(output.gifWidth * attempt.shrink)
    await again(job, width, attempt.fps)
    last = { path: out, bytes: bytes(out), width, fps: attempt.fps }
  }
  if (last.bytes > output.gifMaxBytes && has('gifsicle')) {
    await run('gifsicle', ['-O3', '--lossy=60', '-b', out])
    last = { ...last, bytes: bytes(out) }
  }
  return last
}
