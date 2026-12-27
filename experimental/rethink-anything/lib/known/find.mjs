// One question asked in several wordings, the answers joined.

import { search } from './github.mjs'
import { PLACES } from './elsewhere.mjs'

export const WHERE = ['repos', 'code', 'issues', 'prs', ...Object.keys(PLACES)]
const QUALIFIER = /^-?[a-z-]+:\S+$/i
const terms = (query) => query.toLowerCase().split(/\s+/).filter((word) => word && !QUALIFIER.test(word))

/** The same query with one word left out each time, when all of them together found nothing. */
export function looser(query) {
  const words = query.split(/\s+/).filter(Boolean)
  const free = words.filter((word) => !QUALIFIER.test(word))
  return free.length < 3 ? [] : free.filter((word) => word.length > 2).slice(0, 5).map((left) => words.filter((word) => word !== left).join(' '))
}

/** How much a result is about the words, and not a page that lists every word there is. */
export function about(item, words) {
  const name = (item.id + ' ' + (item.title ?? '')).toLowerCase()
  const text = `${item.text ?? ''} ${(item.topics ?? []).join(' ')}`.toLowerCase()
  if (!words.length) return 1
  const hit = words.reduce((sum, word) => sum + (name.includes(word) ? 1.5 : text.slice(0, 180).includes(word) ? 1 : text.includes(word) ? 0.3 : 0), 0) / words.length
  return hit / (1 + Math.max(0, text.length - 400) / 400)
}

/** Joins ranked lists: a result found by several wordings, high in each and about the words, comes first. */
export function join(answers) {
  const all = new Map()
  for (const { query, items, readme } of answers) {
    items.forEach((item, rank) => {
      const one = all.get(item.id) ?? all.set(item.id, { ...item, score: 0, by: new Set() }).get(item.id)
      // Found by its README: how well it fits is GitHub's order alone, its description says nothing of it.
      one.score += (readme ? 0.7 : 0.2 + about(item, terms(query))) / (rank + 8)
      one.by.add(query)
    })
  }
  const weight = (item) => 1 + Math.log10(1 + (item.stars ?? item.points ?? item.cited ?? item.comments ?? (item.downloads ?? 0) / 100)) / 4
  return [...all.values()].map((one) => ({ ...one, by: one.by.size, score: one.score * weight(one) })).sort((a, b) => b.score - a.score)
}

const ask = (store, where, query) => where in PLACES ? store.answer(`${where} ${query}`, () => PLACES[where](query)) : search(store, where, query)

/** Most projects do not say in their description what they are searched for; their README does. */
const README = 'in:name,description,topics,readme'

/** Every query in one place. `asked` says what each found, the loosened ones too. */
export async function find(store, where, queries) {
  const asked = []
  const answers = []
  await Promise.all(queries.map(async (query) => {
    const one = async (words, from, readme) => {
      try {
        const { total, items } = await ask(store, where, readme ? `${words} ${README}` : words)
        asked.push({ where, query: words, total, ...(from && { from }), ...(readme && { readme }) })
        answers.push({ query: words, items, readme })
        return total
      } catch (error) {
        asked.push({ where, query: words, failed: error.message, ...(from && { from }), ...(readme && { readme }) })
        return undefined
      }
    }
    const [plain, deep] = await Promise.all([one(query), where === 'repos' && !/\bin:/.test(query) ? one(query, undefined, true) : 0])
    if (plain === 0 && !deep) await Promise.all(looser(query).map((words) => one(words, query)))
  }))
  for (const entry of asked) store.log(entry)
  return { asked, items: join(answers) }
}
