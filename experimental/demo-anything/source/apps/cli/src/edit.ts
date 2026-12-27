/**
 * An edit on disk: `edit.json` read and checked, and a take's own edit spelled out, so an agent
 * starts from what the camera and the cutter chose and changes only what it wants.
 */
import { join } from 'node:path'

import type { Edit, Output, Timeline } from '@demo/contracts'
import type { TakeBase } from '@demo/core'
import { autoEdit, parseEdit } from '@demo/core'

import { readJson, readText } from './sys.ts'

/** A web take's settings, beside its frames. */
export interface Take {
  readonly output: Output
  readonly title?: string
  readonly titleMs: number
}

export const readEdit = async (path: string | undefined): Promise<Edit> => {
  if (path === undefined) return {}
  let raw: unknown
  try {
    raw = JSON.parse(await readText(path))
  } catch (error) {
    throw new Error(`${path}: not JSON (${(error as Error).message})`, { cause: error })
  }
  const parsed = parseEdit(raw)
  if (!parsed.ok) throw new Error(`${path}:\n  ${parsed.error.join('\n  ')}`)
  return parsed.value
}

/** A web take's timeline and settings: what an edit is laid over. */
export const readBase = async (dir: string): Promise<TakeBase> => {
  const timeline = await readJson<Timeline>(join(dir, 'timeline.json'))
  const take = await readJson<Take>(join(dir, 'take.json'))
  return { timeline, output: take.output, title: take.title, titleMs: take.titleMs }
}

/** The edit a web take gets by itself, as JSON to change and pass back with `--edit`. */
export const autoEditText = async (dir: string): Promise<string> =>
  JSON.stringify(autoEdit(await readBase(dir)), null, 2)
