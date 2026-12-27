// What the agent tells the loop at the end of a turn, in three tags.
//
// <loop-note>   one line: what this attempt changed and why (goes to the journal)
// <loop-human>  a decision only a person should make: the loop pauses and queues it
// <loop-stuck>  the goal cannot be reached as stated (say, a test contradicts it): the loop stops
// <loop-draft>  the change needs more turns: the loop keeps the files unscored, a few turns at most
//
// None of them can end the loop as "done": only the scorekeeper does that.

// Turns in a row a change may stay unscored as a draft. A draft never becomes the best: the turn
// after it is scored as one change with it, kept only if it beats the best, rolled back whole
// otherwise. It postpones a verdict and never changes one (L1).
export const MAX_DRAFTS = 3

const TAGS = ['loop-note', 'loop-human', 'loop-stuck', 'loop-draft']

function lastTag(text, tag) {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'gi')
  const found = [...text.matchAll(re)].at(-1)
  if (!found) return undefined
  const value = found[1].replace(/\s+/g, ' ').trim()
  return value === '' ? undefined : value.slice(0, 500)
}

/** `{ note, human, stuck, draft }` from the agent's last message; absent tags are undefined. */
export function readSignals(message) {
  const text = typeof message === 'string' ? message : ''
  const [note, human, stuck, draft] = TAGS.map((tag) => lastTag(text, tag))
  return { note, human, stuck, draft }
}
