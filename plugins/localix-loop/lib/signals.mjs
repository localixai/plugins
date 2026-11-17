// What the agent tells the loop at the end of a turn, in three tags.
//
// <loop-note>   one line: what this attempt changed and why (goes to the journal)
// <loop-human>  a decision only a person should make: the loop pauses and queues it
// <loop-stuck>  the goal cannot be reached as stated (say, a test contradicts it): the loop stops
//
// None of them can end the loop as "done": only the scorekeeper does that.

const TAGS = ['loop-note', 'loop-human', 'loop-stuck']

function lastTag(text, tag) {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'gi')
  const found = [...text.matchAll(re)].at(-1)
  if (!found) return undefined
  const value = found[1].replace(/\s+/g, ' ').trim()
  return value === '' ? undefined : value.slice(0, 500)
}

/** `{ note, human, stuck }` from the agent's last message; absent tags are undefined. */
export function readSignals(message) {
  const text = typeof message === 'string' ? message : ''
  const [note, human, stuck] = TAGS.map((tag) => lastTag(text, tag))
  return { note, human, stuck }
}
