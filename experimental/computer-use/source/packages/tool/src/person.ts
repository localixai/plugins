/**
 * What the agent asks of the person: a question before a press in an app, answered yes or no; and a call to do what is theirs alone
 * (a sign-in, a code), which is done or passed over. One at a time for each chat. Nothing is drawn here: whoever shows it to the
 * person (`followAsks`) hands back their press, and the agent has no way to it.
 */

/** How long a question stands before an answer to it is heard, in ms: a press that was on its way must not let the agent act. */
const MEANT_AFTER = 450

/** What kind it is: `asks`, whether the agent may; `calls`, the person is to do something themself. */
type AskKind = 'asks' | 'calls'

export interface HandsAsk {
  readonly kind: AskKind
  /** What the agent says, its lines told apart by a line separator (U+2028); after the first line break, what is really done. */
  readonly words: string
  /** The words of the button that lets it, or says that it is done. */
  readonly yes: string
  /** Yes; not heard while the question has only just come up (`MEANT_AFTER`). */
  readonly allow: () => void
  readonly refuse: () => void
}

type Asks = ReadonlyMap<string, HandsAsk>

let now: Asks = new Map()
const watchers = new Set<() => void>()

const put = (chat: string, ask: HandsAsk | null) => {
  const next = new Map(now)
  if (ask === null) next.delete(chat)
  else next.set(chat, ask)
  now = next
  for (const watcher of watchers) watcher()
}

/** How long a call of an agent's tool may wait for the person: some clients give one up after a
 *  minute, and the agent would hear of a failure where there is only a person who is away. */
const WAITS_MS = 45_000

/** The questions put, answered or not, until the agent has heard what was said. */
const asked = new Map<string, { readonly words: string; readonly said: Promise<boolean> }>()

function puts(
  chat: string,
  { kind, words, yes }: Pick<HandsAsk, 'kind' | 'words' | 'yes'>,
): Promise<boolean> {
  dropHandsAsk(chat)
  const since = Date.now()
  const said = new Promise<boolean>((resolve) => {
    const answer = (allowed: boolean) => {
      put(chat, null)
      resolve(allowed)
    }
    put(chat, {
      kind,
      words,
      yes,
      allow: () => {
        if (Date.now() - since >= MEANT_AFTER) answer(true)
      },
      refuse: () => answer(false),
    })
  })
  asked.set(chat, { words, said })
  return said
}

/**
 * Asks in that chat; its question before, if it still stands, is answered no. Null: the person has
 * not answered within `waits`, and the question stands on: asked the same again, the agent waits
 * for that one, or hears at once what was said meanwhile.
 */
export async function askHands(
  chat: string,
  words: string,
  yes: string,
  waits = WAITS_MS,
): Promise<boolean | null> {
  const stands = asked.get(chat)
  const said = stands?.words === words ? stands.said : puts(chat, { kind: 'asks', words, yes })
  let late: ReturnType<typeof setTimeout> | undefined
  const nobody = new Promise<null>((resolve) => {
    late = setTimeout(() => resolve(null), waits)
  })
  const heard = await Promise.race([said, nobody])
  clearTimeout(late)
  if (heard !== null && asked.get(chat)?.said === said) asked.delete(chat)
  return heard
}

/** Calls the person to do something themself, for as long as they take: whether they say it is done, or pass it over. `over`: it is
 *  seen to be done, and nobody need say so. */
export function callPerson(
  chat: string,
  words: string,
): { readonly said: Promise<boolean>; readonly over: () => void } {
  const said = puts(chat, { kind: 'calls', words, yes: 'Done' })
  return {
    said,
    over: () => {
      if (asked.get(chat)?.said === said) dropHandsAsk(chat)
    },
  }
}

/** The question is given up, and what was said to it is no answer to a later one: the turn that
 *  asked is over. */
export function dropHandsAsk(chat: string): void {
  now.get(chat)?.refuse()
  asked.delete(chat)
}

/** The question that stands in that chat. */
export const handsAskNow = (chat: string): HandsAsk | null => now.get(chat) ?? null

export const followHandsAsks = (watcher: () => void): (() => void) => {
  watchers.add(watcher)
  return () => void watchers.delete(watcher)
}
