/**
 * What a person or an agent may choose instead of our defaults: the testers (our presets by id, a
 * persona file, or a brief of their own), which detectors look and how patient they are, and how
 * alike two reports must be to merge. Each flag is optional; with none, the presets and our values.
 */
import { readFileSync } from 'node:fs'

import type { Detector } from '@test-anything/contracts'
import { DETECTORS } from '@test-anything/contracts'
import type { MergeBars, Persona } from '@test-anything/core'
import { DEFAULT_BARS, findPersona } from '@test-anything/core'

import type { Args } from './args.ts'
import { numberFlag } from './args.ts'
import type { DetectorOptions } from './driver.ts'

function preset(id: string): Persona {
  const persona = findPersona(id)
  if (persona === undefined) throw new Error(`unknown persona ${id} (test-anything personas)`)
  return persona
}

/** A persona from a file: `{ "id", "brief", "title"?, "viewport"? }`, or a list of them. */
function fromFile(file: string): Persona[] {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
  const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed]
  return list.map((raw, at) => {
    const item = (raw ?? {}) as Record<string, unknown>
    const { id, brief, title, viewport } = item
    if (typeof id !== 'string' || typeof brief !== 'string')
      throw new Error(`${file}: persona ${at + 1} needs an "id" and a "brief"`)
    return {
      id,
      title: typeof title === 'string' ? title : id,
      brief,
      ...(typeof viewport === 'object' && viewport !== null
        ? { viewport: viewport as Persona['viewport'] & object }
        : {}),
    }
  })
}

/** The testers of a run: `--personas a,b`, `--persona-file f.json`, `--brief "…"`; first-time if none. */
export function castOf(args: Args): Persona[] {
  const ids = args.flags.get('personas')
  const file = args.flags.get('persona-file')
  const brief = args.flags.get('brief')
  const cast = [
    ...(ids === undefined ? [] : ids.split(',').map(preset)),
    ...(file === undefined ? [] : fromFile(file)),
    ...(brief === undefined ? [] : [{ id: 'custom', title: 'Custom tester', brief }]),
  ]
  return cast.length > 0 ? cast : [preset('first-time')]
}

/** `--detectors a,b` (or `none`) and `--stuck-ms`; every detector and 10 s when not given. */
export function detectorChoice(args: Args): DetectorOptions {
  const raw = args.flags.get('detectors')
  const only =
    raw === undefined
      ? undefined
      : raw === 'none'
        ? []
        : raw.split(',').map((name) => {
            const kind = DETECTORS.find((one) => one === name)
            if (kind === undefined)
              throw new Error(`unknown detector ${name}: ${DETECTORS.join(', ')}`)
            return kind
          })
  const stuck = args.flags.get('stuck-ms')
  return {
    ...(only === undefined ? {} : { only }),
    ...(stuck === undefined ? {} : { stuckMs: numberFlag(args, 'stuck-ms', 10_000) }),
  }
}

/** The same choice as flags again, for the MCP server a run starts per persona. */
export function detectorFlags(options: DetectorOptions): string[] {
  const only: readonly Detector[] | undefined = options.only
  return [
    ...(only === undefined ? [] : ['--detectors', only.length === 0 ? 'none' : only.join(',')]),
    ...(options.stuckMs === undefined ? [] : ['--stuck-ms', String(options.stuckMs)]),
  ]
}

/** `--merge-words` and `--merge-same-page`, shares of words in common between 0 and 1. */
export function mergeChoice(args: Args): MergeBars {
  const share = (key: string, fallback: number): number => {
    const value = numberFlag(args, key, fallback)
    if (value > 1) throw new Error(`--${key} is a share of words, at most 1`)
    return value
  }
  return {
    words: share('merge-words', DEFAULT_BARS.words),
    samePage: share('merge-same-page', DEFAULT_BARS.samePage),
  }
}
