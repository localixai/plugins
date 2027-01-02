/**
 * One MCP server as the helper serves it: its agent's calls carried out by the tool over this Mac's desk, one tool for as long as the
 * line to it stands. A call it gives up, or the line's end, ends the program that runs and takes back what the person is asked.
 */
import type { FromHelper } from '@computer-use/macos'
import { serverSaid } from '@computer-use/macos'
import type { AppTool, Client, HandsAsk } from '@computer-use/tool'
import {
  appPrograms,
  dropHandsAsk,
  followHandsAsks,
  handsAskNow,
  placesOf,
  withLeave,
} from '@computer-use/tool'

import { macDesk } from './desk.ts'
import type { Host, Served } from './host.ts'

type CallOutput = Awaited<ReturnType<AppTool['call']>>

/** Each line has an engine of its own, so one name is enough for whose questions they are. */
const CHAT = 'client'

/** A program that goes on after its call was answered is waited for by another call soon. Where none comes, whoever asked is gone: the
 *  person has stopped their agent between two calls, and no client tells of that. */
const LEFT_MS = 90_000

/** Who asks. A yes is kept for the next line of the same program too, a no for as long as this one stands. */
function clientOf(host: Host): Client {
  /** Said on this line. */
  let now: boolean | null = null
  return {
    said: () => now ?? (host.isLet() ? true : null),
    let: (is) => {
      now = is
      if (is) host.lets()
    },
  }
}

/** The person's small window follows the question that stands. An answer is of the very one it was given to. */
function asksOf(host: Host) {
  let shown: HandsAsk | null = null
  let id = 0
  const unfollow = followHandsAsks(() => {
    const ask = handsAskNow(CHAT)
    if (ask === shown) return
    shown = ask
    id += 1
    if (ask === null) return host.show(null)
    const { kind, words, yes } = ask
    host.show(JSON.stringify({ id, kind, words, yes, from: host.client() }))
  })
  return {
    unfollow,
    answers: (to: number, is: boolean) => {
      if (to !== id) return
      if (is) shown?.allow()
      else shown?.refuse()
    },
  }
}

export function serve(host: Host): Served {
  const desk = macDesk(host)
  const places = placesOf(desk)
  const asks = asksOf(host)
  /** How often a call was given up: what began before is over. */
  let givenUp = 0
  const waiting = new Set<number>()
  const ended = () => {
    const before = givenUp
    return () => givenUp !== before
  }
  const gives = () => {
    givenUp += 1
    dropHandsAsk(CHAT)
  }
  let left: ReturnType<typeof setTimeout> | undefined
  /** One that waits for the person does nothing meanwhile, and they may take long. */
  const leaves = () => {
    left = setTimeout(() => (handsAskNow(CHAT) === null ? gives() : leaves()), LEFT_MS)
  }
  const tool = withLeave(appPrograms(desk, CHAT, { ...places, ended }), clientOf(host), {
    chat: CHAT,
    computer: desk.system.computer,
    ended,
  })
  const call = async (id: number, input: Readonly<Record<string, unknown>>) => {
    waiting.add(id)
    clearTimeout(left)
    const output = await tool
      .call(input)
      .catch((error: unknown): CallOutput => ({ text: String(error), isError: true }))
    waiting.delete(id)
    const { text, isError, images, goesOn } = output
    if (goesOn === true && waiting.size === 0) leaves()
    const told = { text, isError, ...(images === undefined ? {} : { images }) }
    host.reply(JSON.stringify({ kind: 'done', id, output: told } satisfies FromHelper))
  }
  return {
    hears: (line) => {
      const said = serverSaid(line)
      if (said === null) host.warn('a line of the server could not be read')
      else if (!('input' in said)) {
        if (waiting.has(said.id)) gives()
      } else void call(said.id, said.input)
    },
    answers: asks.answers,
    ends: () => {
      gives()
      clearTimeout(left)
      asks.unfollow()
      for (const { desk: one } of places.under()) desk.release(one)
    },
  }
}
