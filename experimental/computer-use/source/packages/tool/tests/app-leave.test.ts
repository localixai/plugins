/** No program's agent touches an app before the person has let it: asked once, a yes lets the call that waited go on, a no holds. */
import { afterEach, expect, test } from 'bun:test'

import { withLeave } from '../src/app-leave.ts'
import { appTool } from '../src/app-programs.ts'
import { dropHandsAsk, followHandsAsks, handsAskNow } from '../src/person.ts'
import { ANY_MAC } from './support/desk-shell.ts'

let chats = 0
let chat = ''
afterEach(() => dropHandsAsk(chat))

function tool(isOver = false, most?: number) {
  chat = `leave-${(chats += 1)}`
  const ran: unknown[] = []
  const kept: { said: boolean | null } = { said: null }
  const own = {
    info: appTool(ANY_MAC),
    call: async (input: Readonly<Record<string, unknown>>) => {
      ran.push(input['program'])
      return { text: 'done', isError: false }
    },
  }
  const client = {
    said: () => kept.said,
    let: (is: boolean) => void (kept.said = is),
  }
  const { call } = withLeave(own, client, {
    chat,
    computer: 'Mac',
    ended: () => () => isOver,
    ...(most === undefined ? {} : { most }),
  })
  return { ran, kept, call: () => call({ program: 'open("Notes")' }), waits: () => call({}) }
}

/** The question, once it stands and is past the moment in which a yes is not heard. */
const asked = async () => {
  await new Promise<void>((resolve) => {
    const look = () => {
      if (handsAskNow(chat) === null) return
      unfollow()
      resolve()
    }
    const unfollow = followHandsAsks(look)
    look()
  })
  await Bun.sleep(600)
  return handsAskNow(chat)
}

test('a yes lets the call that waited go on, and is not asked again', async () => {
  const { ran, call } = tool()
  const first = call()
  const ask = await asked()
  const [words] = ask?.words.split('\n') ?? []
  expect([words, ran]).toEqual(['May it use the apps on this Mac?', []])
  ask?.allow()
  expect((await first).text).toBe('done')
  await call()
  expect([ran.length, handsAskNow(chat)]).toEqual([2, null])
})

test('a no holds, with nothing done and nothing asked anew', async () => {
  const { ran, call } = tool()
  const first = call()
  ;(await asked())?.refuse()
  expect((await first).isError).toBe(true)
  expect([(await call()).isError, handsAskNow(chat), ran]).toEqual([true, null, []])
})

test('a call that only waits on has what was to be done, once it is allowed', async () => {
  const { ran, call, waits } = tool(false, 2000)
  // The client comes back before the person has answered.
  expect((await call()).text).toContain('Call again with no `program`')
  const again = waits()
  ;(await asked())?.allow()
  expect([(await again).text, ran]).toEqual(['done', ['open("Notes")']])
})

test('a question that goes with its call is no answer', async () => {
  const { ran, kept, call } = tool(true)
  const first = call()
  await asked()
  dropHandsAsk(chat)
  expect([(await first).isError, kept.said, ran]).toEqual([true, null, []])
})
