/**
 * The apps of one client, as they change: its agent opens one, or what it does in one brings another in front, and the work goes on
 * there. What it was in before is still held, so it can go back to it as to a tab of a browser. The last is where it is now.
 */
import type { AppUnder } from './app-known.ts'
import { fields, string } from './decode.ts'
import type { Desk } from './desk.ts'

/** So many apps are kept: past it the one it was in longest ago goes. */
const PLACES_MOST = 6

/** What the desk answers of a window it has taken, for as much of it as is of use here. */
const looked = fields({ spot: fields({ app: fields({ id: string, name: string }) }) })

/** The desk's word for a system that does not let it read other apps. */
const isUnread = (error: unknown): boolean => /^(Error: )?reads$/.test(String(error))

/** The session's own places: where it is and has been, and how it comes to another. */
export interface Places {
  /** Where it is now last; none, the person has taken it back. */
  readonly under: () => readonly AppUnder[]
  /** Opens an app by its name. */
  readonly go: (app: string) => Promise<AppUnder>
  /** What was done on that hold has brought another app in front of it. */
  readonly moved: (desk: number) => Promise<void>
  /** Whether the turn that began now has been ended by the person since; none, that is not known. */
  readonly ended?: () => () => boolean
  /** When the person last wrote in the chat, which tells one word of theirs from the next; none, that is not known. */
  readonly wrote?: () => number | null
}

interface Hold extends AppUnder {
  readonly id: string
}

/** The program of this plugin that has the leave, by the name the person finds it by. */
export const HELPER = 'Localix Computer Use'

/** What an agent is told where a leave is not given yet. */
export const ungiven = (leave: string): string =>
  `“${HELPER}” has no leave yet for ${leave}. That page is open before the person now: tell them to turn “${HELPER}” on there, which is theirs alone to do. Once they say it is done, run the same program again`

export function placesOf(desk: Desk): Required<Pick<Places, 'under' | 'go' | 'moved'>> {
  let holds: readonly Hold[] = []
  let desks = 0
  /** It is there from now on. The same app is one place, whatever window of it is held; and a hold that has gone on to another app
   *  is that one's alone. */
  const comes = (to: number, reply: unknown): Hold => {
    const app = looked(reply)?.spot.app
    if (app === undefined) throw new Error('the app that was opened could not be read')
    const hold = {
      desk: to,
      id: app.id,
      name: app.name,
      settings: app.id === desk.system.settings,
    }
    const before = holds
    const others = before.filter((each) => each.desk !== to && each.id !== app.id)
    holds = [...others, hold].slice(-PLACES_MOST)
    for (const each of before)
      if (!holds.some((one) => one.desk === each.desk)) desk.release(each.desk)
    return hold
  }
  return {
    under: () => holds,
    go: async (app) => {
      const to = (desks += 1)
      try {
        return comes(to, await desk.ask(to, 'go', { app }))
      } catch (error) {
        desk.release(to)
        if (!isUnread(error)) throw error
        desk.allow('reads')
        throw new Error(ungiven(desk.system.leaves.reads), { cause: error })
      }
    },
    moved: async (of) => void comes(of, await desk.ask(of, 'where')),
  }
}
