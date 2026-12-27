// What a project refused or gave up, and the last words on it: the reason is there more often than in
// any README.

import { comments, search } from './github.mjs'

const REFUSED = [
  { what: 'pull requests closed without a merge', where: 'prs', add: 'is:closed is:unmerged' },
  { what: 'issues closed as not planned', where: 'issues', add: 'is:closed reason:"not planned"' },
]
const BOT = /\[bot\]$|-bot$/

/** `scope` is `owner/name`, or undefined for all of GitHub. */
export async function tried(store, words, scope, deep = 4) {
  return Promise.all(REFUSED.map(async ({ what, where, add }) => {
    const query = [words, scope && `repo:${scope}`, add].filter(Boolean).join(' ')
    const { total, items } = await search(store, where, query, { sort: 'comments' })
    store.log({ where: `refused ${where}`, query, total })
    const told = await Promise.all(items.slice(0, deep).map(async (item) => ({ ...item, last: item.comments ? (await comments(store, item.id)).filter((c) => !BOT.test(c.by ?? '')).slice(-2) : [] })))
    return { what, total, items: [...told, ...items.slice(deep, 10).map((item) => ({ ...item, last: [] }))] }
  }))
}
