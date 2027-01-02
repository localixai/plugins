/** Keys pressed in an app of the person's, all at once, or once they have said yes where the agent asks for that. */
import { readActed, readPressed } from '@computer-use/hands'

import { forChosen, keysOf } from './app-asked.ts'
import type { Args } from './app-known.ts'
import type { Word } from './app-word.ts'

/** `signs`: how the system writes keys that are held; `came`: what there is to say of an app that has come in front by them. */
export function keysIn(
  ask: (what: string, args: Args) => Promise<unknown>,
  word: Word,
  signs: boolean,
) {
  return async (keys: readonly string[], delay: number) => {
    const to = keys.map((chord) => keysOf(chord, signs)).join(' ')
    await word({ does: 'Press', to, of: () => forChosen(ask) })
    const reply = await ask('keys', { keys, delay })
    return { pressed: readPressed(reply), came: readActed(reply).adds ?? null }
  }
}
