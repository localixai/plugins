/**
 * Tree access for a system whose tools only dump the whole tree (Android, Linux, Windows, an
 * iPhone through idb): every count and every action dumps it again and finds the locator in the
 * text (`findRefs`), and the desk acts on the element by the handle its dump kept for the ref.
 */
import type { Locator } from '@test-anything/contracts'
import { describe, findRefs } from '@test-anything/core'

import { StepError } from '../driver.ts'
import type { DeskAction, Tree, TreeAccess } from './desk.ts'

/** Does one action on the element a handle names (undefined: no element, a key to the app). */
export type OnHandle = (
  handle: string | undefined,
  action: DeskAction,
  value: string | undefined,
) => Promise<void>

/** The handle of the one element a locator names now, or a `StepError` saying why not. */
async function handleOf(tree: Tree, locator: Locator): Promise<string> {
  const refs = findRefs(tree.tree, locator)
  const ref = refs[0]
  const handle = ref === undefined ? undefined : tree.refs.get(ref)
  if (handle === undefined) throw new StepError(`no element ${describe(locator)} to act on`)
  return handle
}

/** How long a dump answers counts before the screen is read again, when nothing was done. */
const FRESH_MS = 1500

/**
 * A dump is slow (a second on Android), and finding a locator counts several candidates on the
 * same screen, so counts reuse the last dump until an action or `FRESH_MS`; a snapshot always
 * dumps again.
 */
export function dumpedTree(dump: (app: string) => Promise<Tree>, on: OnHandle): TreeAccess {
  let last: { tree: Tree; at: number } | undefined
  const fresh = async (app: string): Promise<Tree> => {
    last = { tree: await dump(app), at: Date.now() }
    return last.tree
  }
  const recent = (app: string): Promise<Tree> =>
    last !== undefined && Date.now() - last.at < FRESH_MS ? Promise.resolve(last.tree) : fresh(app)
  return {
    snapshot: fresh,
    count: async (app, locator) => findRefs((await recent(app)).tree, locator).length,
    act: async (app, action, locator, value) => {
      const handle = locator === undefined ? undefined : await handleOf(await recent(app), locator)
      last = undefined
      await on(handle, action, value)
    },
  }
}

/**
 * The tree of an app that is not running (it crashed, or was closed): one line that says so and
 * nothing to act on, so the tester sees it and a checkpoint records it.
 */
export function goneTree(app: string): Tree {
  return { tree: `- text ${JSON.stringify(`${app} is not running`)}`, refs: new Map() }
}
