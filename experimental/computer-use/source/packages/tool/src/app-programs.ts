/**
 * The tool `app` for one client: an agent's programs (`packages/hands`, `program/`) over the apps it is and has been in
 * (`app-tabs.ts`) and, where the system has such a place, what it shows over every app (`system-page.ts`).
 */
import type { KeyedTab, Picture, ProgramPorts } from '@computer-use/hands'
import { answered, APP_FIELDS, appGuide, Programs, Reads } from '@computer-use/hands'

import { appCommands } from './app-commands.ts'
import { appPage } from './app-page.ts'
import { AppTabs } from './app-tabs.ts'
import { fields, number, string } from './decode.ts'
import type { Desk, System } from './desk.ts'
import { askHands, callPerson, dropHandsAsk } from './person.ts'
import type { Places } from './places.ts'
import { ungiven } from './places.ts'
import { SYSTEM, systemPage } from './system-page.ts'

/** The tool as a client is told of it. */
export interface ToolInfo {
  readonly name: string
  readonly description: string
  readonly inputSchema: object
  readonly _meta: Readonly<Record<string, unknown>>
}

/** What a call of it is answered with. */
export interface ToolOutput {
  readonly text: string
  readonly isError: boolean
  readonly images?: readonly Picture[]
}

/** The tool as an agent of that system is told of it. */
export const appTool = (system: System): ToolInfo => ({
  name: 'app',
  description: appGuide(system),
  inputSchema: APP_FIELDS,
  // A client that looks tools up as they are needed has this one from the start: its first call would else be made without its
  // schema. One that knows no such word passes it over.
  _meta: { 'anthropic/alwaysLoad': true },
})

const UNSEEN = 'its window cannot be seen'

const isSystem = ({ key }: KeyedTab): boolean => key === SYSTEM

const picture = fields({ data: string, width: number, height: number })

/** The app's window, or what the system has open over every app, as it looks. */
async function pictureOf(shell: Desk, desk: number, place: 'app' | typeof SYSTEM) {
  const seen = await shell.ask(desk, 'picture', { place }).catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error)
    if (why === 'sees') shell.allow('sees')
    const said = { sees: ungiven(shell.system.leaves.sees), unseen: UNSEEN }[why] ?? why
    throw new Error(said, { cause: error })
  })
  const read = picture(seen)
  if (read === null) throw new Error(UNSEEN)
  const { data, width, height } = read
  return { picture: { mimeType: 'image/jpeg', data }, width, height }
}

/** The tool as it answers here: `goesOn`, what the call began is still under way, and nothing is finished by it. */
export interface AppTool {
  readonly info: ToolInfo
  readonly call: (
    input: Readonly<Record<string, unknown>>,
  ) => Promise<ToolOutput & { readonly goesOn?: true }>
}

/** The person has stopped the turn a program was begun in. */
const ENDED = 'the person has stopped it'

/** The tool in the chat `chat`, over its apps as they are at each call. */
export function appPrograms(shell: Desk, chat: string, places: Places): AppTool {
  const reads = new Reads()
  const tabs = new AppTabs(places.under, reads)
  /** For as long as they take: the program waits, and its calls come back meanwhile. */
  const asks = async (words: string, yes: string): Promise<boolean> => {
    for (;;) {
      const said = await askHands(chat, words, yes)
      if (said !== null) return said
    }
  }
  const page: ProgramPorts<KeyedTab>['page'] = (tab, asking) =>
    (isSystem(tab) ? systemPage : appPage)(shell, tabs.under(tab), asking, tabs.of(tab))
  const shoot = async (tab: KeyedTab) => {
    const { desk } = tabs.under(tab)
    // Its places are none to press: the outline names all there is.
    if (isSystem(tab)) return { ...(await pictureOf(shell, desk, SYSTEM)), lies: null }
    const { picture: shown, width, height } = await pictureOf(shell, desk, 'app')
    tabs.of(tab).picture = { width, height }
    // Its places are the desk's to find: it knows where the window stood as it was taken.
    return { picture: shown, width, height, lies: { x: 0, y: 0, scale: 1 } }
  }
  /** An act may have brought another app in front: the session is there now. */
  const follows = async (): Promise<void> => {
    for (const { name, desk } of places.under()) {
      const { over } = tabs.of({ key: name })
      if (over === null || over.desk !== desk || over.name === name) continue
      tabs.renamed(name, over.name)
      await places.moved(desk).catch((error: unknown) => {
        shell.warn(`the app that came in front was not looked at: ${String(error)}`)
      })
    }
  }
  const now = (): KeyedTab => ({ key: tabs.now().name })
  const programs = new Programs<KeyedTab>({
    now,
    open: async (name) => tabs.goes(await places.go(name)),
    ...(shell.system.commands === null ? {} : { commands: appCommands(shell) }),
    system: shell.system.over === null ? null : { key: SYSTEM },
    page,
    shoot,
    reads,
    did: follows,
    begins: () => {
      const had = places.under().length > 0
      const isEnded = places.ended?.()
      return () => {
        if (isEnded?.() === true) throw new Error(ENDED)
        // Taken back by the person meanwhile, it is worked in no more.
        if (had) tabs.now()
      }
    },
    asks,
    calls: (words) => callPerson(chat, words),
    turn: () => places.wrote?.() ?? null,
    unasks: () => dropHandsAsk(chat),
    clock: {
      now: () => performance.now(),
      date: Date.now,
      rest: (ms) => new Promise((done) => void setTimeout(done, ms)),
    },
  })
  return {
    info: appTool(shell.system),
    call: async (input) => {
      try {
        const done = await programs.call(input)
        const answer = answered(done)
        return {
          ...(typeof answer === 'string' ? { text: answer } : answer),
          isError: false,
          ...(done.goesOn === true ? { goesOn: true } : {}),
        }
      } catch (error) {
        return { text: error instanceof Error ? error.message : String(error), isError: true }
      }
    },
  }
}
