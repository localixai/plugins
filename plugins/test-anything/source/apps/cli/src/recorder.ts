/**
 * What a persona's session leaves behind, written after every call so a run that is cut off still
 * has its steps and bugs: `session.json` (bugs, summary, video) and `flow.json` (the steps as a
 * deterministic test).
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Bug, Flow, Step, Target } from '@test-anything/contracts'
import { writeText } from './sys.ts'

export interface SessionFile {
  readonly persona: string
  readonly target: Target
  readonly steps: readonly Step[]
  readonly bugs: readonly Bug[]
  /** What the detectors found, apart from what the persona reported. */
  readonly detected: readonly Bug[]
  readonly finished: boolean
  readonly summary: string
  readonly video?: string
}

export class Recorder {
  readonly steps: Step[] = []
  readonly bugs: Bug[] = []
  detected: readonly Bug[] = []
  finished = false
  summary = ''
  video: string | undefined

  constructor(
    readonly out: string,
    readonly persona: string,
    readonly target: Target,
  ) {
    mkdirSync(out, { recursive: true })
  }

  flow(): Flow {
    return {
      format: 'test-anything/flow@1',
      name: this.persona,
      persona: this.persona,
      target: this.target,
      steps: this.steps,
    }
  }

  async save(): Promise<void> {
    const session: SessionFile = {
      persona: this.persona,
      target: this.target,
      steps: this.steps,
      bugs: this.bugs,
      detected: this.detected,
      finished: this.finished,
      summary: this.summary,
      ...(this.video === undefined ? {} : { video: this.video }),
    }
    await writeText(join(this.out, 'session.json'), JSON.stringify(session, null, 2))
    await writeText(join(this.out, 'flow.json'), `${JSON.stringify(this.flow(), null, 2)}\n`)
  }
}
