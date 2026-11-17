// topWords(bytes, k): the k most frequent words of a text, as [word, count] pairs, most frequent
// first, ties in ascending order of the word. A word is a run of ASCII letters, lowercased; every
// other byte separates words. bytes is a Uint8Array of the text (one byte per character).

export function topWords(bytes, k) {
  const text = new TextDecoder('latin1').decode(bytes)
  const counts = new Map()
  for (const word of text.split(/[^A-Za-z]+/)) {
    if (word === '') continue
    const lower = word.toLowerCase()
    counts.set(lower, (counts.get(lower) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k)
}
