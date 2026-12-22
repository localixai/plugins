/**
 * Stills from a film at chosen moments, full size or scaled, to look at what a viewer sees: the
 * sheet shows the whole film small, a still shows one moment as it plays.
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { ffmpeg } from './ffmpeg.ts'

export interface Stills {
  readonly film: string
  /** Film seconds. */
  readonly at: readonly number[]
  readonly out: string
  /** Scaled to this width; the film's own when none. */
  readonly width?: number | undefined
}

export const stills = async (request: Stills): Promise<string[]> => {
  await mkdir(request.out, { recursive: true })
  const scale = request.width ? ['-vf', `scale=${request.width}:-2:flags=lanczos`] : []
  const paths: string[] = []
  for (const at of request.at) {
    const path = join(request.out, `still-${at.toFixed(2)}s.png`)
    await ffmpeg(['-ss', String(at), '-i', request.film, '-frames:v', '1', ...scale, path])
    paths.push(path)
  }
  return paths
}
