/** The desk of macOS: the tool's contract over what the helper's Swift answers. */
import { MACOS } from '@computer-use/macos'
import type { Desk, MenuCommand } from '@computer-use/tool'
import { array, boolean, fields, string } from '@computer-use/tool'

import type { Host } from './host.ts'

type Args = Readonly<Record<string, unknown>>

const commands = fields({ items: array<MenuCommand>(fields({ path: array(string), on: boolean })) })

/** What is asked of no window is of no hold on one either. */
const NO_DESK = 0

export function macDesk(host: Host): Desk {
  const asked = (desk: number, what: string, args: Args) =>
    new Promise<unknown>((resolve, reject) => {
      host.ask(desk, what, JSON.stringify(args), (failed, answer) => {
        if (failed) reject(new Error(answer))
        else resolve(JSON.parse(answer))
      })
    })
  /** Where the person is in another app, its agent takes neither their keys nor what is in front, but for what they have just said
   *  yes to. */
  const ask = (desk: number, what: string, args: Args = {}) =>
    asked(desk, what, { quiet: host.isAway(), agent: true, ...args })
  const menu = async (desk: number, args: Args) => {
    const read = commands(await ask(desk, 'commands', args))
    if (read === null) throw new Error('the menus could not be read')
    return read.items
  }
  return {
    system: MACOS,
    ask,
    tell: (what, args) => asked(NO_DESK, what, args),
    command: (desk, path) => menu(desk, { path }),
    commands: (desk) => menu(desk, {}),
    release: host.release,
    allow: host.allow,
    warn: host.warn,
  }
}
