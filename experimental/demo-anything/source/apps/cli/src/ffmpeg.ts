/** Runs ffmpeg and ffprobe, failing with the end of what they said. */
import { statSync } from 'node:fs'

import { spawnText, which } from './sys.ts'

export const run = async (command: string, args: readonly string[]): Promise<string> => {
  const { code, out, err } = await spawnText(command, args)
  if (code !== 0)
    throw new Error(`${command} failed (${code}):\n${err.split('\n').slice(-12).join('\n')}`)
  return `${out}${err}`
}

export const ffmpeg = (args: readonly string[]): Promise<string> =>
  run('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'error', ...args])

export interface Probe {
  readonly width: number
  readonly height: number
  readonly fps: number
  readonly seconds: number
  readonly frames: number
}

export const probe = async (file: string): Promise<Probe> => {
  const out = await run('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-count_packets',
    '-show_entries',
    'stream=width,height,avg_frame_rate,nb_read_packets:format=duration',
    '-of',
    'json',
    file,
  ])
  const json = JSON.parse(out) as {
    streams: { width: number; height: number; avg_frame_rate: string; nb_read_packets?: string }[]
    format: { duration: string }
  }
  const stream = json.streams[0]
  const [n, d] = (stream?.avg_frame_rate ?? '0/1').split('/').map(Number)
  return {
    width: stream?.width ?? 0,
    height: stream?.height ?? 0,
    fps: d ? Math.round(((n ?? 0) / d) * 100) / 100 : 0,
    seconds: Number(json.format.duration),
    frames: Number(stream?.nb_read_packets ?? 0),
  }
}

export const bytes = (file: string): number => statSync(file).size

/** Whether a program is on PATH. */
export const has = (command: string): boolean => which(command)
