/**
 * The detectors' findings as bugs of a report, numbered in the order they were first seen. The
 * persona is whoever was driving: a persona's name, or the flow a replay ran.
 */
import type { Bug } from '@test-anything/contracts'
import { detectedBug } from '@test-anything/core'

import type { Found } from './driver.ts'

export function asBugs(persona: string, found: readonly Found[]): Bug[] {
  return found.map((item, at) =>
    detectedBug(item.detection, {
      persona,
      n: at + 1,
      evidence: {
        ...(item.screenshot === undefined ? {} : { screenshot: item.screenshot }),
        console: [],
        network: [],
        atStep: item.atStep,
        atMs: item.atMs,
      },
    }),
  )
}
