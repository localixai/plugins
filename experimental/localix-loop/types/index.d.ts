// The state contract of localix-loop's mod: the loop as its panel draws it.

/** One iteration as the panel draws it. */
export type LoopStep = {
  n: number
  kind: 'baseline' | 'kept' | 'discarded' | 'overfit' | 'draft' | 'tamper' | 'error' | 'nochange'
  score?: number
}

/** The loop's `ui.json`, written by the judge after every iteration. */
export type LoopView = {
  id: string
  goal: string
  status: 'active' | 'paused' | 'stopped' | 'done'
  stopReason?: string
  iteration: number
  maxIterations: number
  best?: number
  baseline?: number
  max?: number
  target?: number
  direction: 'higher' | 'lower'
  kept: number
  discarded: number
  human: { n: number; question: string }[]
  last?: { n: number; kind: LoopStep['kind']; score?: number; line: string }
  history: LoopStep[]
  startedAt: string
  updatedAt: string
}

declare module 'claude-code' {
  interface PluginState {
    'localix-loop': {
      view: Shaped<LoopView | null>
    }
  }
}
