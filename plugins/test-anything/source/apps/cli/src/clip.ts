/**
 * A short clip of a session's video ending just after a bug was reported, cut by ffmpeg into a
 * small H.264 file a browser plays inline. No clip when ffmpeg or the video is missing.
 */
import { existsSync } from 'node:fs'

import { run, which } from './sys.ts'

const BEFORE_MS = 10000
const AFTER_MS = 1500

export async function cutClip(video: string, atMs: number, out: string): Promise<boolean> {
  if (!existsSync(video) || which('ffmpeg') === undefined) return false
  const from = Math.max(0, atMs - BEFORE_MS) / 1000
  const length = (Math.min(atMs, BEFORE_MS) + AFTER_MS) / 1000
  const ran = await run([
    'ffmpeg',
    '-y',
    '-loglevel',
    'error',
    '-ss',
    from.toFixed(2),
    '-i',
    video,
    '-t',
    length.toFixed(2),
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '30',
    '-pix_fmt',
    'yuv420p',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    out,
  ])
  return ran.code === 0 && existsSync(out)
}
