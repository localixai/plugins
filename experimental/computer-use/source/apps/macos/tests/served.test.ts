/**
 * One line to the helper, over a Mac that is made up: a call is carried out and answered once, whoever asks is let by the person first,
 * their answer is of the question it was given to, and a call that is given up does nothing more.
 */
import { expect, test } from 'bun:test'

import type { Host } from '../src/host.ts'
import { serve } from '../src/served.ts'

interface Shown {
  readonly id: number
  readonly kind: string
  readonly words: string
  readonly from: string
}

const WINDOW = {
  epoch: '1.1',
  title: 'Notes',
  url: '',
  outline: '- button "Send" [ref=e1]',
  elements: [{ ref: 'e1', role: 'button', name: 'Send' }],
  tree: [{ r: 'button', n: 'Send', e: 'e1' }],
}
const ANSWERS: Readonly<Record<string, unknown>> = {
  go: { spot: { app: { id: 'com.apple.Notes', name: 'Notes' } } },
  outline: WINDOW,
  act: {},
  around: { shown: false, ms: 0 },
}

/** `isLet`: the person has let whoever asks before. */
function mac(isLet = true) {
  const at = {
    isLet,
    asked: [] as { what: string; args: Record<string, unknown> }[],
    shown: [] as (Shown | null)[],
    told: [] as { id: number; output: { text: string; isError: boolean } }[],
    released: [] as number[],
    isAway: false,
  }
  const host: Host = {
    ask: (_desk, what, args, done) => {
      at.asked.push({ what, args: JSON.parse(args) as Record<string, unknown> })
      queueMicrotask(() => done(false, JSON.stringify(ANSWERS[what] ?? {})))
    },
    release: (desk) => void at.released.push(desk),
    allow: () => undefined,
    isAway: () => at.isAway,
    show: (asked) => void at.shown.push(asked === null ? null : (JSON.parse(asked) as Shown)),
    client: () => 'Some Agent',
    isLet: () => at.isLet,
    lets: () => void (at.isLet = true),
    now: () => performance.now(),
    after: () => 0,
    clear: () => undefined,
    reply: (line) => void at.told.push(JSON.parse(line) as (typeof at.told)[number]),
    warn: () => undefined,
  }
  const served = serve(host)
  let calls = 0
  const call = (program: string) => {
    calls += 1
    served.hears(JSON.stringify({ kind: 'call', id: calls, input: { program } }))
    return calls
  }
  /** What a call was answered with, once it is. */
  const told = async (id: number) => {
    for (;;) {
      const found = at.told.find((one) => one.id === id)
      if (found !== undefined) return found.output
      await Bun.sleep(5)
    }
  }
  /** The question that stands, once it is past the moment in which a yes is not heard. */
  const question = async () => {
    while (at.shown.at(-1) === undefined || at.shown.at(-1) === null) await Bun.sleep(5)
    await Bun.sleep(500)
    return at.shown.at(-1)
  }
  const did = (what: string) => at.asked.filter((one) => one.what === what)
  return { at, served, call, told, question, did }
}

test('a program is carried out, and its call answered once', async () => {
  const { at, call, told, did, served } = mac()
  const { text, isError } = await told(call("open('Notes'); click('Send'); print('done')"))
  expect([isError, text.endsWith('done'), at.told.length]).toEqual([false, true, 1])
  expect(did('act')[0]?.args).toMatchObject({ op: 'click', ref: 'e1', quiet: false, agent: true })
  served.ends()
  expect(at.released).toEqual([1])
})

test('where the person is in another app, they are not taken from it', async () => {
  const { at, call, told, did, served } = mac()
  at.isAway = true
  await told(call("open('Notes')"))
  expect(did('go')[0]?.args).toMatchObject({ app: 'Notes', quiet: true })
  served.ends()
})

test('whoever the person has said nothing of is asked about first, by the name they know it by', async () => {
  const { at, call, told, question, served, did } = mac(false)
  const id = call("open('Notes'); print('in')")
  const asked = await question()
  expect([asked?.from, asked?.words.split('\n')[0], did('go').length]).toEqual([
    'Some Agent',
    'May it use the apps on this Mac?',
    0,
  ])
  served.answers(asked?.id ?? 0, true)
  expect((await told(id)).text).toEndWith('in')
  expect(at.isLet).toBe(true)
  served.ends()
})

test('a no is of that line alone, and is kept nowhere', async () => {
  const { at, call, told, question, served } = mac(false)
  const id = call("open('Notes')")
  served.answers((await question())?.id ?? 0, false)
  expect((await told(id)).isError).toBe(true)
  expect([(await told(call("open('Notes')"))).isError, at.isLet]).toEqual([true, false])
  served.ends()
})

test('an answer to a question that is gone is none to the one that stands', async () => {
  const { at, call, told, question, served, did } = mac()
  const id = call("open('Notes'); click('Send', { asks: 'Send it?' })")
  const asked = await question()
  expect(asked?.words).toBe('Send it?\nPress “Send” in Notes')
  served.answers((asked?.id ?? 0) - 1, true)
  await Bun.sleep(50)
  expect(did('act')).toEqual([])
  served.answers(asked?.id ?? 0, true)
  expect([(await told(id)).isError, at.shown.at(-1)]).toEqual([false, null])
  expect(did('act')).toHaveLength(1)
  served.ends()
})

test('a call that is given up takes its question back, and its program goes no further', async () => {
  const { at, call, told, question, served, did } = mac()
  const id = call(
    "open('Notes'); try { click('Send', { asks: 'Send it?' }) } catch {} click('Send')",
  )
  await question()
  served.hears(JSON.stringify({ kind: 'cancel', id }))
  expect((await told(id)).isError).toBe(true)
  expect([at.shown.at(-1), did('act')]).toEqual([null, []])
  served.ends()
})

test('the person is called with the words of what they are to do', async () => {
  const { call, told, question, served } = mac()
  const id = call("open('Notes'); yourTurn('Sign in'); print('on')")
  const asked = await question()
  expect([asked?.kind, asked?.words]).toEqual(['calls', 'Sign in'])
  served.answers(asked?.id ?? 0, true)
  expect((await told(id)).text).toEndWith('on')
  served.ends()
})
