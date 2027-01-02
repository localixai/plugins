/**
 * The person's leave for a program to use the apps of this computer through the tool, before anything its agent's asks for is done.
 * Whoever holds the leaves the system gives would else lend them to any program that can reach it. What they have said is kept by
 * the strategy, which knows who it is that asks; of one they have said nothing of they are asked once, and their yes lets the very
 * call that waited go on, also where its client has come back for it meanwhile. A no holds for as long as that program stays connected.
 */
import type { AppTool } from './app-programs.ts'
import { askHands } from './person.ts'

/** Who asks, and what the person has said of them. */
export interface Client {
  /** null, nothing yet. */
  readonly said: () => boolean | null
  readonly let: (is: boolean) => void
}

const YES = 'Allow'
/** With what a program may take after it, within the minute in which clients give a call up. */
const WAITS_MS = 15_000

const asks = (computer: string): string =>
  `May it use the apps on this ${computer}?\nIt reads what they show and presses in them.`

const refused = (computer: string): string =>
  `The person does not let you use the apps of their ${computer}. They are asked again once you are started anew. ` +
  'Do without the apps, and do not reach them another way; where that cannot be, say so in a word and end.'
const waits = (computer: string): string =>
  `The person has been asked in a small window whether you may use the apps of their ${computer}, and has not answered yet: nothing was done. Call again with no \`program\` to wait for the answer: yours is kept, and done as they allow it.`

type Input = Parameters<AppTool['call']>[0]

interface Asking {
  readonly chat: string
  readonly computer: string
  /** What tells, later, whether whoever asks now has given it up by then. */
  readonly ended?: (() => () => boolean) | undefined
  /** So long one call waits for the person. */
  readonly most?: number
}

export function withLeave(tool: AppTool, client: Client, asking: Asking): AppTool {
  const { chat, computer, ended, most = WAITS_MS } = asking
  /** What was to be done as the person was asked, for a call that only waits on. */
  let kept: Input | null = null
  return {
    ...tool,
    call: async (given) => {
      const input =
        given['program'] === undefined && given['stop'] !== true ? (kept ?? given) : given
      kept = null
      const said = client.said()
      if (said === true) return tool.call(input)
      if (said === false) return { text: refused(computer), isError: true }
      const isEnded = ended?.()
      const may = await askHands(chat, asks(computer), YES, most)
      if (may === true) {
        client.let(true)
        return tool.call(input)
      }
      if (may === null) {
        kept = input
        return { text: waits(computer), isError: false }
      }
      // A question that went with its call was not answered.
      if (isEnded?.() !== true) client.let(false)
      return { text: refused(computer), isError: true }
    },
  }
}
