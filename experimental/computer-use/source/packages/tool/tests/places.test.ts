/** The apps of one client: where it is now last, each app one place, what is needed no more given back, and a missing leave said plainly. */
import { expect, test } from 'bun:test'

import type { Desk } from '../src/desk.ts'
import { HELPER, placesOf } from '../src/places.ts'
import { ANY_MAC } from './support/desk-shell.ts'

const look = (name: string) => ({ spot: { app: { id: `com.${name.toLowerCase()}`, name } } })

const names = (places: ReturnType<typeof placesOf>) => places.under().map(({ name }) => name)

/** A desk that opens any app; `where`, what stands in front on a hold by now. */
function desk(where = 'Preview') {
  const [released, allowed]: [number[], string[]] = [[], []]
  let isUnread = false
  const port = {
    system: ANY_MAC,
    ask: async (_desk: number, what: string, args: Readonly<Record<string, unknown>> = {}) => {
      if (isUnread) throw 'reads'
      return what === 'where' ? look(where) : look(String(args['app']))
    },
    release: (one: number) => void released.push(one),
    allow: (what: string) => void allowed.push(what),
  } as unknown as Desk
  return { port, released, allowed, shuts: () => void (isUnread = true) }
}

test('an app that is opened again is one place, and the last', async () => {
  const at = desk()
  const places = placesOf(at.port)
  for (const app of ['Notes', 'Mail', 'Notes']) await places.go(app)
  expect(names(places)).toEqual(['Mail', 'Notes'])
  expect(at.released).toEqual([1])
})

test('a hold that has gone on to another app is that one’s alone', async () => {
  const at = desk()
  const places = placesOf(at.port)
  await places.go('Preview')
  const { desk: of } = await places.go('Notes')
  await places.moved(of)
  expect(names(places)).toEqual(['Preview'])
  expect(places.under()[0]?.desk).toBe(of)
})

test('past six apps the one it was in longest ago is given back', async () => {
  const at = desk()
  const places = placesOf(at.port)
  for (const app of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) await places.go(app)
  expect(names(places)).toEqual(['B', 'C', 'D', 'E', 'F', 'G'])
  expect(at.released).toEqual([1])
})

test('with no leave to read, the page it is given on is shown, and the agent is told its name', async () => {
  const at = desk()
  at.shuts()
  const places = placesOf(at.port)
  const why = await places.go('Notes').then(String, String)
  expect([why.includes(HELPER), why.includes(ANY_MAC.leaves.reads)]).toEqual([true, true])
  expect([at.allowed, names(places)]).toEqual([['reads'], []])
})
