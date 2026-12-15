import { homedir } from 'node:os'

// Words for matching a task against sessions: lower case, split at camelCase, kebab, snake and path
// separators, short words and stop words dropped, and every word cut to its first six letters. The
// cut is a crude stemmer that serves English and Russian alike ("sessions"/"session",
// "сессии"/"сессию"), which matters because a person writes tasks in their language and agents
// write briefs in English.

const STOP = new Set(
  (
    'the and for with that this from into you your are was were has have had not but all can will ' +
    'when what which who how use used using then than them they its our out one two also only just ' +
    'like make made new now get got see let set any each more most some such very via per both ' +
    'это как что для его она они так все уже или там тут нет при над под без про мне нам вам вот ' +
    'чтобы если когда где кто чем тоже ещё еще надо нужно можно будет было были есть был она оно'
  ).split(' '),
)

const STEM = 6

// Paths name their work by their last parts; the folders above them (the home folder, the
// workspace) are on every path and would make every brief look like every session.
const HOME = homedir()
// An absolute path or one from the home folder, not the inside of a relative one.
const ABS_PATH = /(?<![\w.@+-])(?:~|\/)(?:[\w.@+-]+\/)+[\w.@+-]*/g
const lastParts = (path) => ` ${path.split('/').filter(Boolean).slice(-3).join('/')}`

/** A text with the home folder dropped and each absolute path cut to its last three parts. */
export const plainPaths = (text) => (HOME.length > 1 ? String(text).split(HOME).join('~') : String(text)).replace(ABS_PATH, lastParts)

/**
 * The words of a text, in order, repeats kept. `surface`, a Map, gets each word's first whole form
 * ("typesc" → "typescript"), so what a person or a model reads is a word, not a stem.
 */
export function words(text, surface = null) {
  if (!text) return []
  const out = []
  const spaced = plainPaths(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
  for (const w of spaced.split(/[^\p{L}\p{N}]+/u)) {
    if (w.length < 3 || /^\d+$/.test(w) || STOP.has(w)) continue
    const stem = w.length > STEM ? w.slice(0, STEM) : w
    if (surface && !surface.has(stem)) surface.set(stem, w)
    out.push(stem)
  }
  return out
}

/** Adds each word of `text` to `bag` with weight `weight`; returns how many of them were new to it. */
export function addWords(bag, text, weight = 1) {
  let added = 0
  for (const w of words(text)) {
    const had = bag[w]
    if (had === undefined) added++
    bag[w] = (had || 0) + weight
  }
  return added
}

/** Keeps the `keep` heaviest entries of a bag, so a long session's vocabulary stays bounded. */
export function trimBag(bag, keep) {
  const keys = Object.keys(bag)
  if (keys.length <= keep) return bag
  keys.sort((a, b) => bag[b] - bag[a] || (a < b ? -1 : 1))
  const out = {}
  for (const k of keys.slice(0, keep)) out[k] = bag[k]
  return out
}

/** A text cut to `n` characters on one line, with an ellipsis where it was cut. */
export function clip(text, n) {
  const one = String(text ?? '').replace(/\s+/g, ' ').trim()
  return one.length > n ? `${one.slice(0, n - 1)}…` : one
}
