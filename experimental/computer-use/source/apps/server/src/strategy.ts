/** What every system's strategy is to this server. */
import type { ToolOutput } from '@computer-use/tool'

/** Whoever carries the tool out on that system. */
export interface Strategy {
  readonly call: (
    input: Readonly<Record<string, unknown>>,
    given: AbortSignal,
  ) => Promise<ToolOutput>
  /** Nothing is asked of it any more. */
  readonly ends: () => void
}
