/**
 * An app as the hands act in it (`PagePort`): each read and act is a
 * question of the desk (`desk.ts`), whose answers have the hands' shapes. What the agent wants asked of the person waits for their word
 * (`app-press.ts`), a command of the app's menu is a control named by its path, and a place of the
 * last picture is the control that stands under it (`app-place.ts`).
 */
import { boolean, fields } from './decode.ts'
import type { Acted, PagePort, ProbeAct, Snapshot } from '@computer-use/hands'
import { named as namedIn, readActed, readStand } from '@computer-use/hands'

import type { Desk, MenuCommand } from './desk.ts'
import { textOf } from './app-asked.ts'
import { keysIn } from './app-keys.ts'
import type { Args, AppUnder, Known } from './app-known.ts'
import { appNow, follow } from './app-known.ts'
import { placed } from './app-place.ts'
import type { Asks } from './app-press.ts'
import { presses, STEP } from './app-press.ts'
import { readsOf } from './app-reads.ts'

/** Before a menu command's path in its ref. */
const MENU = 'menu:'

const pathOf = ({ path }: MenuCommand): string => path.join(STEP)

const PRESSES: ReadonlySet<unknown> = new Set(['click', 'double', 'context'])
/** Whether a question of the desk's presses something, which may lead to more than is there at once. */
const isPress = (what: string, { op }: Args): boolean =>
  what === 'keys' || what === 'press-command' || (what === 'act' && PRESSES.has(op))
/** The desk's word that nothing has come of a press yet. */
const idles = fields({ idle: boolean })

/** The commands of the app's menu that can be chosen now, as controls. */
const menuOf = (app: string, items: readonly MenuCommand[]): Snapshot => ({
  epoch: 'menu',
  title: app,
  url: '',
  outline: '',
  elements: items
    .filter(({ on }) => on)
    .map((item) => ({ ref: `${MENU}${pathOf(item)}`, role: 'menuitem', name: pathOf(item) })),
})

/** `asks`: puts a question to the person; `known` outlives one call of the tool,
 *  since a control is read in one and pressed in another. */
export function appPage(shell: Desk, under: AppUnder, asks: Asks, known: Known): PagePort {
  const { desk } = under
  const ask = async (what: string, args: Args) => {
    const reply = await shell.ask(desk, what, args)
    follow(under, known, reply, shell.system.settings)
    if (isPress(what, args)) isIdle = idles(reply)?.idle === true
    return reply
  }
  const { outline, changed, ...reads } = readsOf(ask, known)
  const {
    wants: asked,
    word,
    command,
    pressed,
  } = presses({
    ask,
    outline,
    asks,
    changed,
    known,
    app: under,
  })
  const pressKeys = keysIn(ask, word, shell.system.signs)
  let came: string | null = null
  let isIdle = false
  let elsewhere: Promise<Snapshot> | null = null
  const anywhere = placed({ known, outline, ask, word, act: pressed })
  const acted = async (one: ProbeAct): Promise<Acted> => {
    if (one.ref.startsWith(MENU)) {
      if (one.op !== 'click') throw new Error('a menu command is only clicked')
      return command(one.ref.slice(MENU.length))
    }
    return anywhere(one)
  }
  return {
    snapshot: async (wants) => {
      const named = wants?.named
      if (named?.includes(STEP) !== true) return outline({ ...wants })
      const { name: app } = appNow(under, known)
      const here = menuOf(app, await shell.command(desk, named.split(STEP)))
      if ('ref' in namedIn(here.elements, named)) return here
      // It may stand in another menu, which the agent is told: all of them are read for that once.
      elsewhere ??= shell.commands(desk).then((all) => menuOf(app, all))
      return elsewhere
    },
    asks: asked,
    act: acted,
    // A control that is to come into sight is a browser's "here", and the desk's "view".
    scroll: async ({ to, ...place }) =>
      readStand(await ask('scroll', { ...place, to: to === 'here' ? 'view' : to })),
    type: async (text) => {
      await word({ does: 'Type', to: textOf(text), isLong: true })
      came = readActed(await ask('act', { op: 'insert', value: text })).adds ?? null
    },
    keys: async (keys, delay) => {
      const done = await pressKeys(keys, delay)
      came = done.came
      return done.pressed
    },
    came: () => came,
    idle: () => isIdle,
    changed,
    ...reads,
    commands: async () => (await shell.commands(desk)).filter(({ on }) => on).map(pathOf),
  }
}
