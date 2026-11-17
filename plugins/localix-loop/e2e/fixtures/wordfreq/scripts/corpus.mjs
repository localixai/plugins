// The corpus, made from a seed so it is the same everywhere and never stored in the repository:
// words from a made-up vocabulary drawn by a Zipf law, some capitalized, between spaces,
// punctuation, digits and line breaks. Cached in the system's temp folder.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const VERSION = 1

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function corpus({ seed, megabytes, vocabulary, zipf }) {
  const dir = join(tmpdir(), 'localix-wordfreq')
  const path = join(dir, `v${VERSION}-${seed}-${megabytes}-${vocabulary}-${zipf}.txt`)
  if (existsSync(path)) return readFileSync(path)
  const random = rng(seed)
  const syllables = ['ka', 'lo', 'mi', 'ne', 'tu', 'ra', 'shi', 'po', 'ver', 'an', 'el', 'is', 'or', 'ul', 'th', 'qu', 'ex', 'ba', 'de', 'fo', 'gri', 'hy', 'jo', 'wa', 'zen', 'y', 'o', 'e']
  const words = []
  const seen = new Set()
  while (words.length < vocabulary) {
    let word = ''
    const parts = 1 + Math.floor(random() * 4)
    for (let i = 0; i < parts; i++) word += syllables[Math.floor(random() * syllables.length)]
    if (!seen.has(word)) {
      seen.add(word)
      words.push(word)
    }
  }
  const cdf = new Float64Array(vocabulary)
  let total = 0
  for (let i = 0; i < vocabulary; i++) cdf[i] = total += 1 / (i + 1) ** zipf
  const pick = () => {
    const x = random() * total
    let lo = 0
    let hi = vocabulary - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cdf[mid] < x) lo = mid + 1
      else hi = mid
    }
    return words[lo]
  }
  const punct = [', ', '. ', '; ', ': ', '! ', '? ', ' "', '" ', ' (', ') ', ' - ', "'", '\n', '\n\n', ' 42 ', ' 7. ', '/']
  const chunks = []
  let size = 0
  const limit = megabytes * 1024 * 1024
  while (size < limit) {
    let word = pick()
    const r = random()
    if (r < 0.08) word = word[0].toUpperCase() + word.slice(1)
    else if (r < 0.09) word = word.toUpperCase()
    const gap = random() < 0.82 ? ' ' : punct[Math.floor(random() * punct.length)]
    chunks.push(word, gap)
    size += word.length + gap.length
  }
  const text = Buffer.from(chunks.join(''), 'latin1')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path, text)
  return text
}

/** The plain answer, cached beside the corpus: words are runs of ASCII letters, lowercased. */
export function reference(text, k, key) {
  const path = join(tmpdir(), 'localix-wordfreq', `v${VERSION}-${key}-top${k}.json`)
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'))
  const counts = new Map()
  for (const match of text.toString('latin1').matchAll(/[A-Za-z]+/g)) {
    const word = match[0].toLowerCase()
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  const top = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, k)
  writeFileSync(path, JSON.stringify(top))
  return top
}
