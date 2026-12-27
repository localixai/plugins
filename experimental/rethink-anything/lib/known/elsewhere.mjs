// Places outside GitHub that answer without a key.

const json = async (url) => {
  const answer = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { accept: 'application/json' } })
  if (!answer.ok) throw new Error(`${new URL(url).host} answered ${answer.status}`)
  return answer.json()
}
const plain = (text) => (text ?? '').replace(/<[^>]+>/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&(quot|lt|gt|amp);/g, (_, name) => ({ quot: '"', lt: '<', gt: '>', amp: '&' })[name]).replace(/\s+/g, ' ').trim()

/** OpenAlex keeps an abstract as each word's places. */
export function abstract(index) {
  const words = []
  for (const [word, places] of Object.entries(index ?? {})) for (const at of places) words[at] = word
  return words.join(' ')
}

export const PLACES = {
  async papers(words) {
    const { meta, results } = await json(`https://api.openalex.org/works?${new URLSearchParams({ search: words, 'per-page': '12' })}`)
    return { total: meta.count, items: results.map((w) => ({ id: w.doi ?? w.id, url: w.open_access?.oa_url ?? w.doi ?? w.id, title: plain(w.title), date: w.publication_date, cited: w.cited_by_count, text: abstract(w.abstract_inverted_index).slice(0, 300) })) }
  },
  async hn(words) {
    const { nbHits, hits } = await json(`https://hn.algolia.com/api/v1/search?${new URLSearchParams({ query: words, tags: '(story,comment)', hitsPerPage: '15' })}`)
    return { total: nbHits, items: hits.map((h) => ({ id: `HN ${h.objectID}`, url: `https://news.ycombinator.com/item?id=${h.objectID}`, title: plain(h.title ?? `a comment on ${h.story_title}`), date: h.created_at.slice(0, 10), points: h.points ?? undefined, comments: h.num_comments ?? undefined, text: h.url ?? plain(h.story_text ?? h.comment_text).slice(0, 220) })) }
  },
  async npm(words) {
    const { total, objects } = await json(`https://registry.npmjs.org/-/v1/search?${new URLSearchParams({ text: words, size: '12' })}`)
    return { total, items: objects.map(({ package: p, downloads }) => ({ id: p.name, url: p.links?.repository ?? p.links?.npm, date: p.date?.slice(0, 10), downloads: downloads?.monthly, text: plain(p.description) })) }
  },
}

/** A Hacker News thread, or one comment with its answers, in the order of the page. */
export async function thread(id) {
  const flat = (item, depth) => [{ by: item.author, date: item.created_at?.slice(0, 10), depth, text: plain(item.title ? `${item.title} ${item.url ?? ''} ${item.text ?? ''}` : item.text) }, ...(item.children ?? []).flatMap((child) => flat(child, depth + 1))]
  return flat(await json(`https://hn.algolia.com/api/v1/items/${id}`), 0).filter((one) => one.text)
}
