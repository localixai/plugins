/**
 * What a program asks of the person: whether it may, before an act or by itself (`ask`), and to do what is theirs alone (`yourTurn`).
 * However long they take, it is not the program's time; and what they say yes to is not done once the program has been ended.
 */
import { Unmet } from '@computer-use/program'

import { wordsAsked } from '../asks.ts'
import type { Going } from './going.ts'
import { noticed } from './names.ts'
import type { Place, Watch } from './watch.ts'
import { Kept, Work } from './work.ts'

/** Puts a question to the person, with the word of the button that says yes, and waits for as long as it takes. */
export type Asks = (question: string, yes: string) => Promise<boolean>

/** Calls the person to do what is theirs alone, with no end to how long they may take. `said`: that it is done, or that they pass it
 *  over; `over`: it is seen to be done, and they are called no more. */
export type Calls = (words: string) => {
  readonly said: Promise<boolean>
  readonly over: () => void
}

/** What the person was called to do and did not. */
const PASSED =
  'the person has passed it over, and it is not done: do not do it for them or go round it, and say what is left'

interface Asking {
  readonly asks: Asks
  readonly calls: Calls
  readonly now: () => number
  /** The run that calls something now. */
  readonly caller: () => Going
  readonly goesOn: (going: Going) => void
  /** The app it is in, and what that run is told of a look there. */
  readonly place: () => Place
  readonly calling: () => Watch
}

const wordsOf = (words: unknown, why: string): string => {
  if (typeof words !== 'string' || words.trim() === '') throw new Error(why)
  return wordsAsked(words)
}

export function personOf({ asks, calls, now, caller, goesOn, place, calling }: Asking) {
  const asking: Asks = async (question, yes) => {
    const going = caller()
    const since = now()
    const is = await asks(question, yes)
    going.end += now() - since
    if (is) goesOn(going)
    return is
  }
  return {
    asking,
    ask: async (question: unknown): Promise<boolean> => {
      const words = wordsOf(question, '`ask` is told the question, in words')
      const going = caller()
      goesOn(going)
      going.does = 'ask'
      const is = await asking(words, 'Yes')
      going.agreed = is ? words : null
      return is
    },
    /** `is`: what is so once they have done it, a function of the program's or what `has` takes. */
    yourTurn: async (what: unknown, is?: unknown): Promise<true | Unmet> => {
      const words = wordsOf(
        what,
        "`yourTurn` is told what the person is to do: yourTurn('Sign in to the shop')",
      )
      const going = caller()
      goesOn(going)
      going.does = `the person is called: ${words}`
      const [since, end] = [now(), going.end]
      going.end = Number.POSITIVE_INFINITY
      const { said, over } = calls(words)
      let isOver = false
      const work = new Work(place(), calling(), new Kept())
      const isSo = is === undefined ? [] : [noticed(work, is, () => isOver)]
      try {
        const isDone = await Promise.race([said, ...isSo])
        goesOn(going)
        return isDone || new Unmet(PASSED)
      } finally {
        isOver = true
        going.end = end + now() - since
        over()
      }
    },
  }
}
